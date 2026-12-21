// Browser checks for the page assistant, driven over the Chrome DevTools Protocol.
// Needs no packages: Node 22 or later (built-in WebSocket) and a local Chromium or Chrome.
//
//   npm run dev
//   node tests/assistant/browser-check.mjs --url http://localhost:5173
//
// Options: --chromium <binary> (default: $CHROMIUM, then a Playwright cache, then Chrome) and
// --screens <dir> to save screenshots. Exits non-zero if any check fails. /api/ is answered inside
// the page, so it needs no backend and never calls the AI model.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: { url: { type: 'string', default: 'http://localhost:5173' }, chromium: { type: 'string' }, screens: { type: 'string' } },
});
const base = args.url.replace(/\/$/, '');

function findChromium() {
  if (args.chromium ?? process.env.CHROMIUM) return args.chromium ?? process.env.CHROMIUM;
  for (const cache of [join(homedir(), 'Library/Caches/ms-playwright'), join(homedir(), '.cache/ms-playwright')].filter(existsSync))
    for (const dir of readdirSync(cache).filter((d) => d.startsWith('chromium')).sort().reverse())
      for (const sub of readdirSync(join(cache, dir)))
        for (const name of ['chrome-headless-shell', 'chrome', 'Chromium.app/Contents/MacOS/Chromium'])
          if (existsSync(join(cache, dir, sub, name))) return join(cache, dir, sub, name);
  const bin = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/chromium', '/usr/bin/google-chrome'].find(existsSync);
  if (!bin) throw Error('No Chromium found. Pass --chromium or set CHROMIUM.');
  return bin;
}

// ── Browser and protocol plumbing
const profile = await mkdtemp(join(tmpdir(), 'assistant-check-'));
const chrome = spawn(findChromium(), ['--headless', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', 'about:blank'], {
  stdio: ['ignore', 'ignore', 'pipe'],
});
const endpoint = await new Promise((resolve, reject) => {
  let log = '';
  chrome.stderr.on('data', (d) => {
    log += d;
    const m = log.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) resolve(m[1]);
  });
  setTimeout(() => reject(Error('Chromium did not start\n' + log)), 20000).unref();
});
const ws = new WebSocket(endpoint);
await new Promise((resolve, reject) => ((ws.onopen = resolve), (ws.onerror = reject)));
let lastId = 0;
const pending = new Map();
const errors = [];
let loaded = () => {};
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(data);
  if (msg.id) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(Error(msg.error.message));
    else resolve(msg.result);
  } else if (msg.method === 'Page.loadEventFired') loaded();
  else if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
  else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') errors.push(msg.params.entry.text + ' · ' + msg.params.entry.url);
};
const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    pending.set(++lastId, { resolve, reject });
    ws.send(JSON.stringify({ id: lastId, method, params, sessionId }));
  });
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const page = (method, params) => send(method, params, sessionId);
for (const domain of ['Page', 'Runtime', 'Log']) await page(domain + '.enable');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function js(expression) {
  const r = await page('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}
async function until(expression, timeout = 6000) {
  for (const end = Date.now() + timeout; Date.now() < end; await sleep(40)) if (await js(expression)) return;
  throw Error('Timed out waiting for ' + expression);
}
async function press(key, shift = false) {
  const code = { Tab: 9, Enter: 13, Escape: 27 }[key];
  const k = { key, code: key, windowsVirtualKeyCode: code, modifiers: shift ? 8 : 0 };
  await page('Input.dispatchKeyEvent', { type: 'keyDown', ...k, ...(key === 'Enter' ? { text: '\r' } : {}) });
  await page('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
}
async function viewport(width, height, touch = false) {
  await page('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: touch });
  await page('Emulation.setTouchEmulationEnabled', { enabled: touch });
}
const reducedMotion = (on) => page('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'prefers-reduced-motion', value: on ? 'reduce' : '' }] });

// Stands in for the server and counts sounds. `mode` picks what the server does with a question, and
// `hold` keeps it waiting. `retryAfter` is sent with an error status. A check's own setup runs here
// too, before any of the page's scripts.
await page('Page.addScriptToEvaluateOnNewDocument', {
  source: `window.t = { asks: [], checks: 0, sounds: 0, mode: 'answer', answer: 'An answer from the page.', hold: false, hidden: false, retryAfter: null };
  eval(sessionStorage.getItem('setup') ?? '');
  const network = window.fetch;
  window.fetch = async (url, init) => {
    if (!String(url).includes('/api/')) return network(url, init);
    if (!String(url).includes('/api/chat')) return new Response('{}');
    const body = JSON.parse(init.body);
    body.question ? t.asks.push(body) : t.checks++;
    do await new Promise((resolve) => setTimeout(resolve, 20)); while (t.hold && !init.signal?.aborted);
    if (init.signal?.aborted) throw new DOMException('', 'AbortError');
    if (t.mode === 'offline') throw new TypeError('Failed to fetch');
    if (typeof t.mode === 'number') return new Response('{"error":"x"}', { status: t.mode, headers: t.retryAfter ? { 'Retry-After': t.retryAfter } : {} });
    return new Response(JSON.stringify({ answer: t.mode === 'uncovered' ? "That isn't covered on this page." : t.answer }));
  };
  const Audio = window.AudioContext;
  window.AudioContext = class extends Audio { createOscillator() { t.sounds++; return super.createOscillator(); } };
  Object.defineProperty(document, 'hidden', { get: () => t.hidden });
  window.pa = {
    root: () => document.querySelector('.pa'),
    find: (s) => document.querySelector('.pa ' + s),
    state: () => document.querySelector('.pa')?.dataset.state,
    mood: () => document.querySelector('.pa')?.dataset.mood,
    greeting: () => document.querySelector('.pa')?.dataset.greeting !== undefined,
    prefs: () => JSON.parse(localStorage.getItem('dfl-assistant-v1')),
    last: () => [...document.querySelectorAll('.pa .chat-msg')].at(-1).textContent,
    moving: () => document.querySelector('.pa').getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length,
    box: (s) => { const r = document.querySelector('.pa ' + s).getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; },
    ask: (q) => { document.querySelector('.chat-input').value = q; document.querySelector('.chat-send').click(); },
  };`,
});
// Opens a page as a reader with these saved choices. null is a first visit.
async function visit(path, prefs = { met: true }, setup = '') {
  for (const url of ['/about', path]) {
    const done = new Promise((r) => (loaded = r));
    await page('Page.navigate', { url: base + url });
    await done;
    if (url !== path) await js(`localStorage.clear(); ${prefs ? `localStorage.setItem('dfl-assistant-v1', '${JSON.stringify(prefs)}');` : ''} sessionStorage.setItem('setup', ${JSON.stringify(setup)});`);
  }
  await until('!!pa.root()');
}
const click = (selector) => js(`document.querySelector('${selector}').click()`);
async function shot(name) {
  if (!args.screens) return;
  await mkdir(args.screens, { recursive: true });
  await writeFile(join(args.screens, name + '.png'), Buffer.from((await page('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
}

// ── Checks
const results = [];
async function check(name, fn) {
  await viewport(1280, 800);
  await reducedMotion(false);
  try {
    results.push([true, name, (await Promise.race([fn(), sleep(60000).then(() => { throw Error('took over a minute'); })])) ?? '']);
  } catch (e) {
    results.push([false, name, e.message.split('\n')[0]]);
  }
}
function expect(ok, message) {
  if (!ok) throw Error(message);
}

await check('introduces itself once, without sound or taking focus', async () => {
  await visit('/topic/forms-of-money', null);
  await until('pa.greeting()');
  expect(/only from what’s written here/.test(await js(`pa.find('[role=status]').textContent`)), 'the greeting is not announced');
  await sleep(1200);
  await shot('1-greeting');
  expect((await js('t.sounds')) === 0, 'it made a sound nobody asked for');
  expect(await js('document.activeElement === document.body'), 'it took focus');
  await click('a[href="/topic/cbdc"]');
  await until(`location.pathname === '/topic/cbdc' && !!pa.root()`);
  expect((await js('pa.state()')) === 'resting', 'on the next page it was not already there');
  await sleep(2000);
  expect(!(await js('pa.greeting()')) && (await js('t.checks')) === 1, 'it introduced itself twice');
});

await check('does not invite questions the server can’t answer', async () => {
  await visit('/topic/forms-of-money', null, 't.mode = 503');
  await until(`pa.state() === 'resting'`);
  expect((await js('pa.mood()')) === 'asleep' && !(await js('pa.greeting()')), 'it invited questions');
  expect(!(await js('pa.prefs()?.met')), 'it used up its introduction');
});

await check('waits for a background tab to be looked at', async () => {
  await visit('/topic/forms-of-money', null, 't.hidden = true');
  await sleep(2000);
  expect((await js('pa.state()')) === 'away', 'it performed to an empty room');
  await js(`t.hidden = false; document.dispatchEvent(new Event('visibilitychange'))`);
  await until('pa.greeting()');
});

await check('answers from the page, and only when asked', async () => {
  await visit('/topic/forms-of-money');
  await click('.pa-bot');
  expect((await js('document.activeElement.className')) === 'chat-input', 'the question box is not focused');
  const starters = await js(`[...document.querySelectorAll('.chat-suggest-btn')].map((b) => b.textContent)`);
  expect(starters.length === 2 && starters[0].includes('Six forms, compared'), 'starters: ' + starters);
  await click('.chat-suggest-btn');
  expect((await js(`pa.find('.chat-input').value`)) === starters[0] && (await js('t.asks.length')) === 0, 'a suggestion should fill the box and wait');
  await js('t.hold = true');
  await press('Enter');
  await until(`pa.mood() === 'thinking'`);
  expect((await js('pa.last()')) === 'Reading this page…', 'no sign that it is working');
  await js('t.hold = false');
  await until(`pa.last() === 'An answer from the page.'`);
  expect((await js('pa.mood()')) === 'pleased' && (await js('t.sounds')) > 0, 'no reaction to the answer');
  await sleep(500);
  await shot('2-answer');
  return starters.join(' / ');
});

await check('admits what it can’t do, and gives the question back', async () => {
  await visit('/topic/forms-of-money');
  await click('.pa-bot');
  for (const [mode, said, kept] of [['uncovered', /isn't covered/, ''], [503, /can’t answer questions here yet/, ''], [502, /can’t answer right now/, ''], ['offline', /back in the box/, 'Why?']]) {
    await js(`t.mode = ${JSON.stringify(mode)}; pa.ask('Why?')`);
    await until(`!document.querySelector('.chat-msg-pending') && pa.mood() !== 'thinking'`);
    expect(said.test(await js('pa.last()')), mode + ': ' + (await js('pa.last()')));
    expect((await js(`pa.find('.chat-input').value`)) === kept, mode + ': the box holds the wrong text');
    expect(['unsure', 'asleep'].includes(await js('pa.mood()')), mode + ': it looks pleased');
  }
});

await check('says when to ask again after too many questions', async () => {
  await visit('/topic/forms-of-money');
  await click('.pa-bot');
  for (const [retryAfter, when] of [['20', 'in a minute'], ['200', 'in about 4 minutes'], ['43200', 'in about 12 hours'], [null, 'in a few minutes']]) {
    await js(`t.mode = 429; t.retryAfter = ${JSON.stringify(retryAfter)}; pa.ask('Why?')`);
    await until(`!document.querySelector('.chat-msg-pending') && pa.mood() !== 'thinking'`);
    const said = await js('pa.last()');
    expect(said === `I’ve answered as many questions as I can for now. Try again ${when}. Your question is back in the box.`, retryAfter + ': ' + said);
    expect((await js(`pa.find('.chat-input').value`)) === 'Why?', retryAfter + ': the question is not back in the box');
    expect((await js('pa.mood()')) === 'unsure', retryAfter + ': it looks ' + (await js('pa.mood()')));
  }
  expect((await js('t.asks.length')) === 4, 'it asked again by itself');
  await shot('5-too-many');
});

await check('hides with a sound, stays hidden across pages, and comes back', async () => {
  await visit('/topic/forms-of-money');
  await click('.pa-bot');
  await js('t.sounds = 0');
  await click('.pa-hide');
  await until('t.sounds > 0');
  await sleep(1300);
  const dock = await js(`pa.box('.pa-dock')`);
  expect(dock.right <= 1280 && dock.left > 1200 && dock.width >= 44 && dock.height >= 44, 'the tunnel is not at the edge: ' + JSON.stringify(dock));
  expect((await js(`getComputedStyle(pa.find('.pa-bot')).visibility`)) === 'hidden', 'the robot is still there');
  await shot('3-hidden');
  await click('a[href="/topic/cbdc"]');
  await until(`location.pathname === '/topic/cbdc' && pa.state() === 'hidden'`);
  await visit('/topic/regulation', await js('pa.prefs()'));
  expect((await js('pa.state()')) === 'hidden', 'it came back by itself');
  await click('.pa-dock');
  await until('t.sounds > 0');
  await sleep(900);
  const bot = await js(`pa.box('.pa-bot')`);
  expect(bot.left > 1100 && bot.right <= 1280 && bot.bottom <= 800, 'it did not return to its place');
  expect((await js('document.activeElement.className')) === 'pa-bot' && !(await js('pa.prefs().hidden')), 'focus or the saved choice is wrong');
});

await check('“Ask about this” works while it is hidden', async () => {
  await visit('/topic/gbtd', { met: true, hidden: true });
  await js(`document.querySelector('.chh-ask').focus()`);
  await press('Enter');
  expect((await js('pa.state()')) === 'open', 'the panel did not open');
  expect((await js(`pa.find('.chat-input').value`)) === (await js(`document.querySelector('.chh-ask').dataset.question`)), 'the question is not in the box');
  await press('Escape');
  expect((await js('pa.state()')) === 'hidden', 'it did not go back into hiding');
  expect((await js('document.activeElement.className')) === 'chh-ask', 'focus did not return to the button');
});

await check('sound can be turned off, and stays off', async () => {
  await visit('/topic/forms-of-money');
  await click('.pa-bot');
  await click('.pa-sound');
  expect((await js(`pa.find('.pa-sound').getAttribute('aria-pressed')`)) === 'false', 'the button does not show it');
  await visit('/topic/forms-of-money', await js('pa.prefs()'));
  await click('.pa-bot');
  await js(`pa.ask('Why?')`);
  await until(`pa.mood() === 'pleased'`);
  await click('.pa-hide');
  await click('.pa-dock');
  await sleep(300);
  expect((await js('t.sounds')) === 0, 'it made a sound');
});

await check('works from the keyboard', async () => {
  await visit('/topic/forms-of-money');
  const reach = async (shift) => {
    const seen = [];
    for (let i = 0; i < 12; i++) {
      await press('Tab', shift);
      seen.push(await js(`document.activeElement.closest('.pa') ? document.activeElement.className : ''`));
    }
    return [...new Set(seen.filter(Boolean))].sort().join(' ');
  };
  await js(`pa.find('.pa-bot').focus()`);
  await press('Tab', true);
  expect((await reach()) === 'pa-bot pa-dismiss', 'controls of the closed panel can be reached');
  await js(`pa.find('.pa-bot').focus()`);
  await press('Enter');
  expect((await js('pa.state()')) === 'open' && (await js(`pa.find('.pa-bot').getAttribute('aria-expanded')`)) === 'true', 'Enter did not open it');
  const open = await reach(true);
  expect(['pa-sound', 'pa-hide', 'pa-close', 'chat-suggest-btn'].every((c) => open.includes(c)), 'reached only ' + open);
  await js(`pa.find('.chat-input').focus()`);
  await press('Escape');
  expect((await js('pa.state()')) === 'resting' && (await js('document.activeElement.className')) === 'pa-bot', 'Escape did not close it');
});

await check('quick clicks can’t strand it between states', async () => {
  await visit('/topic/forms-of-money');
  // A fixed sequence, so a failure can be repeated.
  let seed = 7;
  for (let i = 0; i < 60; i++) {
    seed = (seed * 16807) % 2147483647;
    await js(`[...document.querySelectorAll('.pa-bot, .pa-close, .pa-hide, .pa-dock, .pa-dismiss')].filter((b) => !b.closest('[inert]')).at(${seed % 5} % 2)?.click()`);
    await sleep(seed % 140);
  }
  for (const [selector, state] of [['.pa-hide, .pa-dismiss', 'hidden'], ['.pa-dock', 'resting'], ['.pa-bot', 'open'], ['.pa-close', 'resting']]) {
    await js(`[...document.querySelectorAll('${selector}')].find((b) => !b.closest('[inert]'))?.click()`);
    await sleep(1300);
    const now = await js(`({ state: pa.state(), bot: getComputedStyle(pa.find('.pa-bot')).visibility, dock: getComputedStyle(pa.find('.pa-dock')).visibility, panel: pa.box('.pa-panel').height, left: pa.box('.pa-bot').left })`);
    const right = { hidden: now.bot === 'hidden' && now.dock === 'visible' && !now.panel, resting: now.bot === 'visible' && now.dock === 'hidden' && !now.panel && now.left > 1100, open: now.bot === 'visible' && now.dock === 'hidden' && now.panel > 200 }[state];
    expect(now.state === state && right, state + ': ' + JSON.stringify(now));
  }
});

await check('leaving the page mid-answer is clean', async () => {
  await visit('/topic/forms-of-money');
  await click('.pa-bot');
  await js(`t.hold = true; pa.ask('Why?')`);
  await click('a[href="/topic/cbdc"]');
  await until(`location.pathname === '/topic/cbdc' && !!pa.root()`);
  await js('t.hold = false');
  await sleep(500);
  expect((await js(`document.querySelectorAll('.pa').length`)) === 1 && (await js('pa.state()')) === 'resting', 'the old one is still there');
  expect((await js(`document.querySelectorAll('.pa .chat-msg').length`)) === 1, 'the old conversation followed');
});

await check('is still while it rests, and moves at once with reduced motion', async () => {
  await visit('/topic/forms-of-money');
  await sleep(1000);
  expect((await js('pa.moving()')) === 0, 'something moves with nobody using it');
  await reducedMotion(true);
  for (const [selector, state] of [['.pa-dismiss', 'hidden'], ['.pa-dock', 'resting'], ['.pa-bot', 'open']]) {
    await click(selector);
    await sleep(60);
    expect((await js('pa.state()')) === state && (await js('pa.moving()')) === 0, state + ' is animated');
  }
  await js(`t.hold = true; pa.ask('Why?')`);
  await until(`pa.mood() === 'thinking'`);
  expect((await js('pa.moving()')) === 0, 'thinking is animated');
});

await check('fits a phone', async () => {
  for (const [width, height] of [[375, 667], [320, 568], [667, 375]]) {
    const size = width + '×' + height + ': ';
    await viewport(width, height, true);
    await visit('/topic/forms-of-money', null);
    await until('pa.greeting()');
    await sleep(1200);
    const small = `[...document.querySelectorAll('.pa button')].filter((b) => !b.closest('[inert]') && b.checkVisibility({ visibilityProperty: true })).map((b) => [b.className, b.getBoundingClientRect()]).filter(([, r]) => r.width < 44 || r.height < 44).map(([c]) => c)`;
    const bubble = await js(`pa.box('.pa-bubble')`);
    expect(bubble.left >= 0 && bubble.top >= 0 && bubble.right <= width, size + 'the greeting runs off the screen');
    expect(!(await js(small)).length, size + 'too small to tap: ' + (await js(small)));
    await click('.pa-bubble-ask');
    await sleep(500);
    await js(`t.answer = 'An answer from the page. '.repeat(12); pa.ask('Why?')`);
    await until(`pa.mood() === 'pleased'`);
    const shown = await js(`pa.box('.chat-messages').bottom - pa.box('.chat-msg:last-child').top`);
    expect(shown > 72, size + 'under three lines of the answer show');
    const [panel, bot] = [await js(`pa.box('.pa-panel')`), await js(`pa.box('.pa-bot')`)];
    expect(bot.top >= 0 && panel.bottom <= height + 1 && panel.left >= 0 && panel.right <= width, size + 'the open panel does not fit');
    expect(!(await js(small)).length, size + 'too small to tap: ' + (await js(small)));
    expect((await js('document.documentElement.scrollWidth')) <= width, size + 'the page scrolls sideways');
    if (width === 375) await shot('4-phone');
  }
  await viewport(375, 667, true);
  await visit('/topic/forms-of-money');
  await click('.pa-bot');
  expect((await js('document.activeElement.className')) === 'pa-panel', 'opening it brings up the keyboard');
  expect((await js(`parseFloat(getComputedStyle(pa.find('.chat-input')).fontSize)`)) >= 16, 'iOS will zoom in on the question box');
  await click('.pa-close');
  await js(`document.getElementById('app').inert = true`);
  expect(!(await js(`pa.root().checkVisibility()`)), 'it covers the open menu');
  await js(`document.getElementById('app').inert = false`);
  await page('Emulation.setEmulatedMedia', { media: 'print' });
  expect(!(await js(`pa.root().checkVisibility()`)), 'it is printed over the text of every page');
});

await check('is given the words on the page, including those drawn by visuals', async () => {
  const sent = async (question) => {
    await js(`pa.ask(${JSON.stringify(question)})`);
    await until(`!document.querySelector('.chat-msg-pending')`);
    return (await js('t.asks.at(-1).moduleContent')).replace(/\s+/g, ' ').toLowerCase();
  };
  const onPage = `(scope) => { const w = document.createTreeWalker(document.querySelector(scope), NodeFilter.SHOW_TEXT), out = []; for (let n; (n = w.nextNode()); ) { const text = n.textContent.replace(/\\s+/g, ' ').trim(); if (text.length > 3 && !n.parentElement.closest('.quiz-card, nav, button, svg, [aria-hidden=true]') && n.parentElement.checkVisibility()) out.push(text); } return out; }`;

  await visit('/topic/forms-of-money');
  const reference = await sent('Why?');
  const missing = (await js(`(${onPage})('#topicBody')`)).filter((text) => !reference.includes(text.toLowerCase()));
  expect(missing.join() === 'Knowledge check,Who carries the risk of holding a stablecoin?', 'not sent: ' + missing);

  // These keep their words in code. The longest sentence each one shows has to reach the assistant.
  for (const [topic, visual] of [['swift-bank-gateway', 'swift-role-map'], ['what-actually-moves', 'what-moves-visual'], ['gbtd', 'gbtd-explorer']]) {
    await visit('/topic/' + topic);
    const at = await js(`import('/src/content/modules/${{ 'swift-bank-gateway': '25-swift-bank-gateway', 'what-actually-moves': '24-what-actually-moves', gbtd: '26-gbtd' }[topic]}.ts').then((m) => Object.values(m).find((x) => x?.blocks).blocks.findIndex((b) => b.kind === '${visual}'))`);
    const shown = (await js(`(${onPage})('#topicBody > section:nth-of-type(${at + 1})')`)).sort((a, b) => b.length - a.length)[0];
    expect(shown?.length > 40, topic + ': no text found in the visual');
    expect((await sent(shown)).includes(shown.toLowerCase()), topic + ': not sent: ' + shown);
  }

  await visit('/topic/privacy');
  await js(`[...document.querySelectorAll('#topicBody .block-heading')].find((h) => h.textContent.startsWith('Use-case privacy lens')).scrollIntoView()`);
  expect(/screen now: [^#]*use-case privacy lens.*## use-case privacy lens/.test(await sent('Explain this')), 'the section on screen is not sent');

  await visit('/topic/bank-accounting?chapter=cash');
  await until(`!!document.getElementById('la-step-heading')`);
  expect((await sent('Explain this step')).includes((await js(`document.getElementById('la-step-heading').textContent`)).toLowerCase()), 'the lab’s current step is not sent');
  expect((await sent('How does lending create a deposit?')).includes('chapter 7'), 'another lab chapter can’t be asked about');

  await visit('/topic/stablecoins');
  expect((await sent('Why?')) === '', 'page text is sent although the server holds its own');
});

if (errors.length) results.push([false, 'no console errors', errors.slice(0, 3).join(' | ')]);
else results.push([true, 'no console errors', '']);

ws.close();
chrome.kill();
await new Promise((r) => chrome.on('exit', r));
await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
for (const [ok, name, note] of results) console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note ? '\n      ' + note : ''));
const failed = results.filter(([ok]) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
