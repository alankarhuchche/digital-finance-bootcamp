// chat.ts
// The page assistant: a robot on every topic page that answers questions from that page's text.
// It is always in exactly one state, held in data-state on the root:
//   away     off stage, before its first entrance
//   resting  standing at the bottom right
//   open     on top of the question panel
//   hidden   in the tunnel at the edge of the window, until the reader brings it back
// CSS does all the movement from that attribute, so quick clicks can't strand it between states.
// Apart from one introduction per browser, it moves and makes sounds only when the reader acts.

import { robotSvg, type Mood } from './assistant/robot';
import { readPrefs, savePrefs } from './assistant/prefs';
import { play } from './assistant/sound';

type State = 'away' | 'resting' | 'open' | 'hidden';

export interface ChatWidgetOptions {
  /** The server holds curated context for this topic; send no page text. */
  serverContext?: boolean;
  /** Editable starter questions shown when the panel opens. Without them, the sections in view supply two. */
  suggestions?: string[];
}

const SETTLE_MS = 1200;        // let the page settle before the introduction
const BUBBLE_MS = 15_000;      // the panel repeats what the bubble says, so it can fold by itself
const ANSWER_LIMIT_MS = 30_000;
const GREETING = 'Questions about this page? Ask me. I answer only from what’s written here, and I’ll say so when something isn’t covered.';

let assistant: { open: (question: string) => void; destroy: () => void } | null = null;
// The interactive scene the reader last used. Sent with each question so the server can
// add that scene's curated explanation. Only a short identifier leaves the browser.
let currentScene: string | null = null;

export function setChatScene(scene: string | null): void {
  currentScene = scene && /^[a-z0-9-]{1,40}$/.test(scene) ? scene : null;
}

export function destroyChatWidget(): void {
  assistant?.destroy();
  assistant = null;
  currentScene = null;
}

// Opens the panel with an editable question; the visitor still chooses to send it.
export function openChatWithQuestion(question: string): boolean {
  assistant?.open(question);
  return assistant !== null;
}

/** @param referenceFor the page text to answer a question from. Called when one is sent, so it sees the page as the reader left it. */
export function renderChatWidget(
  parent: HTMLElement,
  moduleId: string,
  moduleTitle: string,
  referenceFor: (question: string) => string,
  opts: ChatWidgetOptions = {}
): void {
  destroyChatWidget();

  const life = new AbortController();
  const { signal } = life;
  const root = document.createElement('div');
  root.className = 'pa';
  // The greeting is announced from a region that is always there: one that appears with its text
  // already in it is often not read out. The visible copy is then left out of the reading order.
  root.innerHTML = `
    <p class="sr-only" role="status"></p>
    <div class="pa-stage">
      <div class="pa-bubble">
        <p class="pa-bubble-text" aria-hidden="true">${GREETING}</p>
        <div class="pa-bubble-actions">
          <button type="button" class="pa-bubble-ask">Ask a question</button>
          <button type="button" class="pa-bubble-hide">Hide me</button>
        </div>
      </div>
      <div class="pa-track">
        <button type="button" class="pa-bot" aria-label="Ask about this page" aria-expanded="false" aria-controls="chatPanel">${robotSvg}</button>
        <button type="button" class="pa-dismiss" aria-label="Hide the assistant" title="Hide">✕</button>
        <button type="button" class="pa-dock" aria-label="Bring back the page assistant" title="Bring back the assistant">
          <svg viewBox="0 0 48 52" aria-hidden="true" focusable="false">
            <path d="M0 52V25A25 25 0 0 1 25 0h23v52z" fill="#5B82A8"/>
            <path d="M0 30h8M3.5 13.5l7 4.6M14 2.8l4 7.2M28 0v7.5M41 0v7.5M0 42h8" stroke="#0E2A43" stroke-width="1.6"/>
            <path d="M8 52V27A19 19 0 0 1 27 8h21v44z" fill="#06182A"/>
            <g class="pa-dock-eyes" fill="#8FE0CF"><rect x="20" y="24" width="6" height="11" rx="3"/><rect x="34" y="24" width="6" height="11" rx="3"/></g>
          </svg>
        </button>
      </div>
    </div>
    <div class="pa-panel" id="chatPanel" role="dialog" aria-label="Ask about this page" tabindex="-1">
      <div class="pa-panel-inner">
        <div class="pa-head">
          <span class="pa-title">Ask about this page</span>
          <button type="button" class="pa-sound" aria-label="Sound">
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path class="pa-sound-on" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/><path class="pa-sound-off" d="M16 9.5l5 5M21 9.5l-5 5"/>
            </svg>
          </button>
          <button type="button" class="pa-hide" aria-label="Hide the assistant">Hide</button>
          <button type="button" class="pa-close" aria-label="Close">✕</button>
        </div>
        <div class="chat-messages" role="log" aria-live="polite">
          <div class="chat-msg chat-msg-bot">Ask me about <strong></strong>. I answer from this page only, and I’ll tell you when it doesn’t cover something.</div>
          <div class="chat-suggest" role="group" aria-label="Suggested questions"></div>
        </div>
        <form class="chat-input-row">
          <input class="chat-input" type="text" aria-label="Your question" placeholder="Type a question…" autocomplete="off" maxlength="1000" />
          <button class="chat-send" aria-label="Send">→</button>
        </form>
        <p class="pa-foot">Google Gemini writes these answers and can get things wrong. Leave out customer and confidential details.</p>
      </div>
    </div>`;

  const find = <T extends HTMLElement = HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
  const status = find('[role="status"]');
  const stage = find('.pa-stage');
  const bubble = find('.pa-bubble');
  const bot = find('.pa-bot');
  const dismiss = find('.pa-dismiss');
  const dock = find('.pa-dock');
  const panel = find('.pa-panel');
  const sound = find('.pa-sound');
  const messages = find('.chat-messages');
  const starters = find('.chat-suggest');
  const input = find<HTMLInputElement>('.chat-input');
  find('.chat-msg strong').textContent = moduleTitle;

  let state: State;
  let busy = false;
  let asked = false;
  let opener: HTMLElement | null = null;   // the page's own button, when one opened the panel
  let moodTimer: ReturnType<typeof setTimeout> | undefined;
  let bubbleTimer: ReturnType<typeof setTimeout> | undefined;

  function foldBubble(): void {
    clearTimeout(bubbleTimer);
    delete root.dataset.greeting;
    bubble.inert = true;
    status.textContent = '';
  }

  function setState(next: State): void {
    state = next;
    root.dataset.state = next;
    bot.inert = next === 'away' || next === 'hidden';
    dismiss.inert = next !== 'resting';
    dock.inert = next !== 'hidden';
    panel.inert = next !== 'open';
    bot.setAttribute('aria-expanded', String(next === 'open'));
    foldBubble();
  }

  function setMood(mood: Mood, then?: Mood): void {
    clearTimeout(moodTimer);
    root.dataset.mood = mood;
    if (then) moodTimer = setTimeout(() => { root.dataset.mood = then; }, 2200);
  }

  /** Where the reader last left it, or off stage if they haven't met. */
  function takePlace(): void {
    const { met, hidden } = readPrefs();
    setState(hidden ? 'hidden' : met ? 'resting' : 'away');
    setMood(hidden ? 'asleep' : 'idle');
  }

  function open(question?: string): void {
    if (state !== 'open') {
      play('open');
      const from = document.activeElement;
      opener = question !== undefined && from instanceof HTMLElement && from !== document.body ? from : null;
    }
    savePrefs({ met: true });
    setState('open');
    if (!asked) offerStarters();
    if (!busy) setMood('listening');
    if (question !== undefined) input.value = question;
    // On a touch screen, focusing the box brings up a keyboard that covers the suggestions.
    const typing = question !== undefined || !matchMedia('(pointer: coarse)').matches;
    (typing ? input : panel).focus({ preventScroll: true });
  }

  function close(): void {
    // "Ask about this" buttons can open the panel while the assistant is hidden. It then goes back.
    const { hidden } = readPrefs();
    if (hidden) play('leave');
    setState(hidden ? 'hidden' : 'resting');
    if (!busy) setMood('idle');
    (opener?.isConnected ? opener : hidden ? dock : bot).focus({ preventScroll: true });
  }

  function hide(): void {
    savePrefs({ hidden: true, met: true });
    play('leave');
    setState('hidden');
    if (!busy) setMood('asleep');
    dock.focus({ preventScroll: true });
  }

  function bringBack(): void {
    savePrefs({ hidden: false });
    play('return');
    setState('resting');
    if (!busy) setMood('pleased', 'idle');
    bot.focus({ preventScroll: true });
  }

  // ── Introduction, once per browser

  async function introduce(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve, SETTLE_MS));
    // In a tab opened in the background, nobody would see it.
    if (document.hidden) await new Promise(resolve => document.addEventListener('visibilitychange', resolve, { once: true, signal }));
    if (signal.aborted || state !== 'away') return;
    takePlace();   // they may have met in another tab by now
    if (state !== 'away') return;
    const able = await canAnswer(signal);
    if (signal.aborted || state !== 'away') return;
    setState('resting');
    if (!able) { setMood('asleep'); return; }
    savePrefs({ met: true });
    setMood('pleased', 'idle');
    bubble.inert = false;
    root.dataset.greeting = '';
    status.textContent = GREETING;
    const from = scrollY;
    const foldLater = (ms: number) => { clearTimeout(bubbleTimer); bubbleTimer = setTimeout(foldBubble, ms); };
    const greeting = () => root.dataset.greeting !== undefined;
    foldLater(BUBBLE_MS);
    for (const type of ['pointerenter', 'focusin']) stage.addEventListener(type, () => clearTimeout(bubbleTimer), { signal });
    for (const type of ['pointerleave', 'focusout']) stage.addEventListener(type, () => { if (greeting()) foldLater(BUBBLE_MS / 2); }, { signal });
    addEventListener('scroll', () => { if (greeting() && Math.abs(scrollY - from) > innerHeight * 0.8) foldBubble(); }, { signal, passive: true });
  }

  // ── Questions

  function offerStarters(): void {
    starters.replaceChildren(...(opts.suggestions?.slice(0, 4) ?? sectionStarters(parent)).map(question => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chat-suggest-btn';
      button.textContent = question;
      return button;
    }));
  }

  function say(role: 'user' | 'bot', text: string): HTMLElement {
    const el = document.createElement('div');
    el.className = `chat-msg chat-msg-${role}`;
    el.textContent = text;
    messages.append(el);
    return el;
  }

  /** Scrolls the log to a question and its answer, or to the answer alone when both don't fit. */
  function bringUp(question: HTMLElement, answer: HTMLElement): void {
    const top = (el: HTMLElement) => el.getBoundingClientRect().top;
    const fits = top(answer) + answer.offsetHeight - top(question) <= messages.clientHeight - 24;
    messages.scrollTop += top(fits ? question : answer) - top(messages) - 12;
  }

  async function ask(question: string): Promise<{ text: string; mood: Mood; retry?: boolean }> {
    const request = new AbortController();
    const limit = setTimeout(() => request.abort(), ANSWER_LIMIT_MS);
    signal.addEventListener('abort', () => request.abort(), { once: true });
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          moduleId, moduleTitle, question,
          moduleContent: opts.serverContext ? '' : referenceFor(question),
          sceneId: currentScene ?? undefined,
        }),
        signal: request.signal,
      });
      if (res.status === 503) return { text: 'I can’t answer questions here yet. Everything on the page still works.', mood: 'asleep' };
      if (res.status === 502) return { text: 'I can’t answer right now because the AI model isn’t available. Everything on the page still works.', mood: 'asleep' };
      if (res.status === 429) return { text: `I’ve answered as many questions as I can for now. Try again ${waitFor(res.headers.get('Retry-After'))}. Your question is back in the box.`, mood: 'unsure', retry: true };
      if (!res.ok) throw Error(`HTTP ${res.status}`);
      const { answer } = await res.json() as { answer?: string };
      if (!answer) throw Error('empty answer');
      // The server's prompt fixes the first wording. The server itself sends the other two.
      return { text: answer, mood: /^(That isn.t covered|Sorry|No response)/.test(answer) ? 'unsure' : 'pleased' };
    } catch {
      return { text: 'I couldn’t reach the server. Your question is back in the box if you want to try again.', mood: 'unsure', retry: true };
    } finally {
      clearTimeout(limit);
    }
  }

  async function send(): Promise<void> {
    const question = input.value.trim();
    if (!question || busy) return;
    busy = asked = true;
    input.value = '';
    starters.replaceChildren();
    const asking = say('user', question);
    const reply = say('bot', 'Reading this page…');
    reply.classList.add('chat-msg-pending');
    bringUp(asking, reply);
    setMood('thinking');

    const { text, mood, retry } = await ask(question);
    if (signal.aborted) return;
    busy = false;
    reply.classList.remove('chat-msg-pending');
    reply.textContent = text;
    bringUp(asking, reply);
    if (retry && !input.value) input.value = question;
    if (state !== 'hidden') play(mood === 'pleased' ? 'answer' : 'unsure');
    // If the reader closed the panel while waiting, it keeps the look until they come back.
    setMood(mood, state === 'open' && mood !== 'asleep' ? 'listening' : undefined);
  }

  // ── Wiring

  const on = (el: HTMLElement, type: string, fn: () => void) => el.addEventListener(type, fn, { signal });
  on(bot, 'click', () => (state === 'open' ? close() : open()));
  on(find('.pa-bubble-ask'), 'click', () => open());
  on(find('.pa-close'), 'click', close);
  on(dock, 'click', bringBack);
  for (const el of [dismiss, find('.pa-hide'), find('.pa-bubble-hide')]) on(el, 'click', hide);

  const showSound = () => {
    const on = !readPrefs().muted;
    sound.setAttribute('aria-pressed', String(on));
    sound.title = on ? 'Sound is on' : 'Sound is off';
  };
  on(sound, 'click', () => { savePrefs({ muted: !readPrefs().muted }); showSound(); play('answer'); });
  showSound();

  // A suggestion fills the box for the reader to edit; it never sends on its own.
  starters.addEventListener('click', event => {
    const button = (event.target as Element).closest('button');
    if (!button) return;
    input.value = button.textContent ?? '';
    input.focus({ preventScroll: true });
  }, { signal });
  find('form').addEventListener('submit', event => { event.preventDefault(); void send(); }, { signal });
  root.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (state === 'open') close();
    else if (root.dataset.greeting !== undefined) { foldBubble(); bot.focus({ preventScroll: true }); }
  }, { signal });

  // Its eyes follow a mouse that comes near, and only then.
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const eyes = root.querySelector<SVGElement>('.rb-eyes')!;
    let frame = 0;
    addEventListener('pointermove', event => {
      if (frame || state === 'hidden' || state === 'away' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const box = bot.getBoundingClientRect();
        const dx = event.clientX - (box.left + box.width * 0.6);
        const dy = event.clientY - (box.top + box.height / 2);
        const limit = (n: number, max: number) => Math.max(-max, Math.min(max, n / 30)).toFixed(1);
        eyes.style.translate = Math.hypot(dx, dy) < 340 ? `${limit(dx, 5)}px ${limit(dy, 3)}px` : '';
      });
    }, { signal, passive: true });
  }

  takePlace();
  parent.appendChild(root);
  if (root.dataset.state === 'away') void introduce();

  assistant = {
    open,
    destroy() {
      life.abort();
      clearTimeout(moodTimer);
      clearTimeout(bubbleTimer);
      root.remove();
    },
  };
}

/**
 * When to ask again after a 429, from Retry-After in seconds, which the server sends with its limits on
 * questions. A 429 without it gets a plain estimate.
 */
function waitFor(retryAfter: string | null): string {
  const seconds = Number(retryAfter);
  if (!retryAfter || !Number.isFinite(seconds) || seconds <= 0) return 'in a few minutes';
  if (seconds <= 60) return 'in a minute';
  if (seconds < 3600) return `in about ${Math.ceil(seconds / 60)} minutes`;
  const hours = Math.round(seconds / 3600);
  return hours === 1 ? 'in about an hour' : `in about ${hours} hours`;
}

/** An empty question tells us whether the server can answer, without calling the AI model. Never counted or refused by the server’s limits. */
async function canAnswer(signal: AbortSignal): Promise<boolean> {
  try {
    const res = await fetch('/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"question":""}', signal,
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Starter questions for the section the reader has reached and the one after it. A chapter's own question
 * is used where it has one. They name the section so that they fit what the reader is looking at.
 */
function sectionStarters(page: HTMLElement): string[] {
  const headings = [...page.querySelectorAll<HTMLElement>('#topicBody h2, #topicBody h3.block-heading')]
    .filter(h => !h.parentElement?.querySelector('.quiz-card'));
  const reached = headings.filter(h => h.getBoundingClientRect().top < innerHeight / 2).length - 1;
  const from = Math.max(0, Math.min(reached, headings.length - 2));
  return headings.slice(from, from + 2).map(h => {
    const title = [...h.childNodes].filter(n => !(n instanceof Element && n.classList.contains('sr-only'))).map(n => n.textContent).join('').trim();
    return h.closest('section')?.querySelector<HTMLElement>('.chh-ask')?.dataset.question ?? `Explain “${title}” in plain terms`;
  });
}
