// Browser checks for /topic/bank-accounting, driven over the Chrome DevTools Protocol.
// Needs no packages: Node 22 or later (built-in WebSocket) and a local Chromium or Chrome.
//
//   npm run dev
//   node tests/accounting/browser-check.mjs --url http://localhost:5173
//
// Options: --chromium <binary> (default: $CHROMIUM, then a Playwright cache, then Chrome),
// --screens <dir> to save screenshots, --page <url> to check another address such as the
// single-file export (file:///…/bank-accounting-lab.html). Exits non-zero if any check fails.
// npm test does not run this file because it needs a browser and a running server.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:5173' },
    page: { type: 'string' },
    chromium: { type: 'string' },
    screens: { type: 'string' },
  },
});
const base = args.page ?? args.url.replace(/\/$/, '') + '/topic/bank-accounting';

function findChromium() {
  if (args.chromium) return args.chromium;
  if (process.env.CHROMIUM) return process.env.CHROMIUM;
  for (const cache of [join(homedir(), 'Library/Caches/ms-playwright'), join(homedir(), '.cache/ms-playwright')]) {
    if (!existsSync(cache)) continue;
    for (const dir of readdirSync(cache).filter((d) => d.startsWith('chromium')).sort().reverse())
      for (const sub of readdirSync(join(cache, dir), { withFileTypes: true }).filter((d) => d.isDirectory())) {
        for (const name of ['chrome-headless-shell', 'chrome', 'Chromium.app/Contents/MacOS/Chromium']) {
          const bin = join(cache, dir, sub.name, name);
          if (existsSync(bin)) return bin;
        }
      }
  }
  for (const bin of ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/chromium', '/usr/bin/google-chrome'])
    if (existsSync(bin)) return bin;
  throw Error('No Chromium found. Pass --chromium or set CHROMIUM.');
}

// ── Browser and protocol plumbing
const profile = await mkdtemp(join(tmpdir(), 'bank-accounting-check-'));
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
  chrome.on('exit', (code) => reject(Error('Chromium exited with ' + code + '\n' + log)));
  setTimeout(() => reject(Error('Chromium did not start\n' + log)), 20000);
});
const ws = new WebSocket(endpoint);
await new Promise((resolve, reject) => ((ws.onopen = resolve), (ws.onerror = reject)));
let lastId = 0;
const pending = new Map();
const listeners = new Set();
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(Error(msg.error.message));
    else resolve(msg.result);
  } else for (const f of listeners) f(msg);
};
const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const id = ++lastId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const page = (method, params) => send(method, params, sessionId);
const event = (method) =>
  new Promise((resolve) => {
    const f = (msg) => msg.sessionId === sessionId && msg.method === method && (listeners.delete(f), resolve(msg.params));
    listeners.add(f);
  });
const errors = [];
// The dev server forwards /api/ to the site backend, which a local run does not start.
// Those failures are listed in the report but not counted.
const backendCalls = new Set();
listeners.add((msg) => {
  if (msg.sessionId !== sessionId) return;
  if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error')
    errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
  // Failed loads reach the browser log, not the page console.
  if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
    const { source, text, url = '' } = msg.params.entry;
    const path = url ? new URL(url).pathname : '';
    if (source === 'network' && path.startsWith('/api/')) backendCalls.add(path);
    else errors.push(text + (url ? ' · ' + url : ''));
  }
});
await page('Page.enable');
await page('Runtime.enable');
await page('Log.enable');
// Page-side helpers. textContent, not innerText, so CSS capitals do not change what is compared.
await page('Page.addScriptToEvaluateOnNewDocument', {
  source: `window.__la = {
    text: (sel) => (document.querySelector(sel)?.textContent ?? '').replace(/\\s+/g, ' ').trim(),
    card: (heading) => (document.getElementById(heading)?.closest('.la-card')?.textContent ?? '').replace(/\\s+/g, ' '),
    rows: () => [...document.querySelectorAll('.la-gl tbody tr')].map((tr) =>
      Object.fromEntries([...tr.children].map((td) => [td.dataset.label, td.textContent.replace(/\\s+/g, ' ').trim()]))),
    eyebrow: () => document.getElementById('la-step-heading')?.previousElementSibling?.textContent ?? '',
    goTo(id) {
      for (let i = 0; i < 20 && !this.eyebrow().endsWith(id); i++) document.getElementById('la-next')?.click();
      if (!this.eyebrow().endsWith(id)) throw Error('Step ' + id + ' not reached. At: ' + this.eyebrow());
    },
  };`,
});

async function js(expression) {
  const r = await page('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}
async function until(expression, timeout = 5000) {
  for (const end = Date.now() + timeout; Date.now() < end; await new Promise((r) => setTimeout(r, 50)))
    if (await js(expression)) return;
  throw Error('Timed out waiting for ' + expression);
}
const within = (promise, ms, what) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(Error(what + ' took over ' + ms + 'ms')), ms))]);
async function open(query) {
  const loaded = event('Page.loadEventFired');
  await page('Page.navigate', { url: base + query });
  await within(loaded, 15000, 'Loading ' + base + query);
  await until('!!document.getElementById("la-step-heading")');
}
async function press(key, shift = false) {
  const code = { Tab: 9, Enter: 13 }[key];
  const k = { key, code: key, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code, modifiers: shift ? 8 : 0 };
  await page('Input.dispatchKeyEvent', { type: 'keyDown', ...k, ...(key === 'Enter' ? { text: '\r' } : {}) });
  await page('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
}
async function viewport(width, height, mobile = false) {
  await page('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
}
const reducedMotion = (on) => page('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: on ? 'reduce' : '' }] });
// Scrolls the card holding `heading` to the top and lets transitions finish before capturing.
async function shot(name, heading) {
  if (!args.screens) return;
  await js(`document.getElementById('${heading}').closest('.la-card').scrollIntoView({ block: 'start' })`);
  await new Promise((r) => setTimeout(r, 500));
  await mkdir(args.screens, { recursive: true });
  const { data } = await page('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(args.screens, name + '.png'), Buffer.from(data, 'base64'));
}

// ── Checks
const results = [];
// The single-file export keeps one address: the lab writes no history on file pages.
const offline = base.startsWith('file:');
async function check(name, fn, skip = '') {
  if (skip) return results.push([null, name, skip]);
  try {
    results.push([true, name, (await within(Promise.resolve().then(fn), 30000, name)) ?? '']);
  } catch (e) {
    results.push([false, name, e.message.split('\n')[0]]);
  }
}
function expect(ok, message) {
  if (!ok) throw Error(message);
}
const row = (rows, entity, account) => {
  const r = rows.find((x) => x.Entity === entity && x.Account.startsWith(account));
  expect(r, 'no row for ' + entity + ' · ' + account);
  return r;
};
const same = (r, want) => {
  for (const [k, v] of Object.entries(want)) expect(r[k] === v, r.Account + ' ' + k + ' is ' + r[k] + ', expected ' + v);
};

await viewport(1440, 900);

await check('Cash deposit posts teller cash and customer deposits, each £0 to £1,000', async () => {
  await open('?chapter=cash');
  await js('__la.goTo("D01-post")');
  const rows = await js('__la.rows()');
  expect(rows.length === 2, rows.length + ' rows');
  same(row(rows, 'Customer’s bank', 'Cash on hand · teller tills'), { Debit: '£1,000', Opening: '£0', Resulting: '£1,000' });
  same(row(rows, 'Customer’s bank', 'Customer deposits'), { Credit: '£1,000', Opening: '£0', Resulting: '£1,000' });
  expect((await js('__la.card("la-sub-heading")')).includes('£1,000'), 'subledger does not show £1,000');
  await shot('desktop-deposit-posting', 'la-step-heading');
});

await check('A £980 count opens a £20 exception and leaves the customer’s £1,000 booked', async () => {
  await js('__la.goTo("D01-match")');
  await js(`(() => { const i = document.getElementById('la-count-till'); i.value = '980'; i.form.requestSubmit(); })()`);
  expect((await js('__la.text("#la-count-result-till")')) === '£20 short. Exception open.', 'count result');
  const still = await js('__la.card("la-open-heading")');
  expect(still.includes('£20 short') && still.includes('Customer’s account shows £1,000'), still.slice(0, 160));
  await js('__la.goTo("W01")');
  const later = await js('__la.card("la-open-heading")');
  expect(later.includes('£20 short') && later.includes('Customer’s account shows £800'), 'exception not carried to the withdrawal');
});

await check('A receipt matched to the wrong customer fails while the count agrees', async () => {
  await open('?chapter=cash');
  await js('__la.goTo("D01-match")');
  await js(`(() => { const s = document.getElementById('la-cash-sample'); s.value = 'other'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  expect((await js('__la.card("la-open-heading")')).includes('receipt names Customer, posting names Beneficiary'), 'no wrong-customer exception');
});

await check('Faster Payments settles £50 net in reserves after £100 out and £50 back', async () => {
  await open('?chapter=faster-payments');
  await js('__la.goTo("FPS-settle")');
  const rows = await js('__la.rows()');
  expect(rows.length === 8, rows.length + ' rows');
  same(row(rows, 'Customer’s bank', 'Reserves at Bank of England'), { Credit: '£50', Opening: '£500', Resulting: '£450' });
  same(row(rows, 'Beneficiary’s bank', 'Reserves at Bank of England'), { Debit: '£50', Opening: '£200', Resulting: '£250' });
  same(row(rows, 'Bank of England', 'Reserve account · Customer’s bank'), { Debit: '£50', Opening: '£500', Resulting: '£450' });
  same(row(rows, 'Bank of England', 'Reserve account · Beneficiary’s bank'), { Credit: '£50', Opening: '£200', Resulting: '£250' });
  await shot('desktop-fps-settlement', 'la-gl-heading');
});

await check('At the cut-off a resend and a refund are refused and nothing is sent twice', async () => {
  await open('?chapter=exceptions');
  await js('__la.goTo("P-205-silent")');
  const history = () => js(`[...document.querySelectorAll('summary')].map((s) => s.textContent).find((t) => /history/i.test(t))`);
  const before = [await history(), await js('__la.card("la-proof-heading")')];
  expect(before[1].includes('Blocked · no rejection or cancellation on file'), 'decision table does not block');
  for (const kind of ['retry', 'refund']) {
    await js(`document.querySelector('[data-try="${kind}"]').click()`);
    const status = await js('__la.text(".la-try .la-check-status")');
    expect(status.startsWith('Refused.'), kind + ': ' + status);
  }
  expect((await history()) === before[0], 'history changed');
  const evidence = await js('__la.card("la-proof-heading")');
  expect(!evidence.includes('Attempt 2'), 'a second attempt appears in the evidence');
  expect(!(await js('__la.card("la-open-heading")')).includes('attempt 2'), 'a second attempt is open');
  await shot('desktop-missing-confirmation', 'la-proof-heading');
});

await check('A cancellation request allows no refund until the correspondent confirms it', async () => {
  await open('?chapter=exceptions');
  const pick = (v) =>
    js(`(() => { const s = document.getElementById('la-variant'); s.value = '${v}'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await pick('cancel');
  await js('__la.goTo("P-205-request")');
  await js(`document.querySelector('[data-try="refund"]').click()`);
  const status = await js('__la.text(".la-try .la-check-status")');
  expect(status.startsWith('Refused.'), 'refund after the request: ' + status);
  expect((await js('__la.card("la-proof-heading")')).includes('Sent · no answer yet'), 'request not shown as sent');
  await js('__la.goTo("P-205-cancel")');
  expect((await js('__la.card("la-proof-heading")')).includes('Cancelled (camt.029 CNCL)'), 'cancellation missing from the evidence');
  await js('__la.goTo("P-205-refund")');
  expect((await js('__la.card("la-open-heading")')).includes('owes Customer £2,000'), 'Customer not refunded');
  // Too late: the payment closes on its own evidence and the request stays open beside it.
  await pick('recall');
  await js('__la.goTo("P-205-pending")');
  const decide = await js('__la.card("la-proof-heading")');
  expect(decide.includes('Not allowed · payment settled'), 'refund not refused once paid');
  expect(decide.includes('Allowed · the cancellation request stays open on its own'), 'close does not keep the request open');
  expect((await js('__la.card("la-open-heading")')).includes('pending (camt.029 PDCR)'), 'pending request not listed');
});

await check('A statement sample that fails item matching is never shown as matched', async () => {
  await open('?chapter=international');
  await js('__la.goTo("P-205-stmt")');
  await js(`(() => { const s = document.getElementById('la-sample'); s.value = 'missing'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  const still = await js('__la.card("la-open-heading")');
  expect(still.includes('P-205 · missing entry') && !still.includes('matched on the statement'), still.slice(0, 160));
  expect((await js('__la.card("la-proof-heading")')).includes('camt.053 · missing entry'), 'evidence still shows a match');
  expect((await js('__la.text(".la-checks")')).includes('$3,000, Nostro $3,000 · agrees'), 'balance check');
});

await check('Old and hash chapter links open the right chapter', async () => {
  await open('?chapter=correspondent');
  expect((await js('location.search')) === '?chapter=international', 'alias not rewritten');
  expect((await js('__la.text("#la-heading")')) === 'International payment', 'wrong chapter');
  await open('#chapter-exceptions');
  expect((await js('__la.text("#la-heading")')) === 'Missing confirmation', 'hash link');
}, offline && 'not applicable to the single-file export');

await check('Back and forward move between chapters', async () => {
  await open('?chapter=cash');
  await js('document.getElementById("la-ch-2").click()');
  await js('document.getElementById("la-ch-8").click()');
  expect((await js('location.search')) === '?chapter=digital', 'chapter links do not update the address');
  await js('history.back()');
  await until('__la.text("#la-heading") === "UK Faster Payments"');
  await js('history.forward()');
  await until('__la.text("#la-heading") === "Digital money"');
}, offline && 'not applicable to the single-file export');

await check('Keyboard: Tab reaches the step controls and Enter advances with focus kept', async () => {
  await open('?chapter=on-us');
  await js('document.getElementById("la-ch-8").focus()');
  await press('Tab');
  expect((await js('document.activeElement.id')) === 'la-next', 'Tab after the chapter list lands on ' + (await js('document.activeElement.id')));
  const before = await js('__la.text("#la-step-heading")');
  await press('Enter');
  expect((await js('__la.text("#la-step-heading")')) !== before, 'Enter did not advance');
  expect((await js('document.activeElement.id')) === 'la-next', 'focus moved to ' + (await js('document.activeElement.id')));
  expect((await js('getComputedStyle(document.activeElement).outlineStyle')) !== 'none', 'no visible focus outline');
});

await check('Reduced motion: no animation runs and the posted state still reads', async () => {
  await open('?chapter=cash');
  await js('__la.goTo("D01-post")');
  const moving = `[...document.querySelectorAll('.la-work *')].filter((x) => getComputedStyle(x).animationName !== 'none').length`;
  expect((await js(moving)) > 0, 'no animation without the preference, so this check proves nothing');
  await reducedMotion(true);
  await open('?chapter=cash');
  await js('__la.goTo("D01-post")');
  expect((await js(moving)) === 0, 'animations still run');
  expect((await js('__la.text(".la-gl")')).includes('Posted'), 'no static posted marker');
  await reducedMotion(false);
});

await viewport(375, 812, true);

await check('Phone: the withdrawal journal sits under the controls with no sideways scroll', async () => {
  await open('?chapter=cash');
  await js('__la.goTo("W01")');
  const m = await js(`(() => {
    const controls = document.getElementById('la-step-heading').closest('.la-card').getBoundingClientRect();
    const gl = document.getElementById('la-gl-heading').closest('.la-card').getBoundingClientRect();
    const cells = [...document.querySelectorAll('.la-gl [data-label="Opening"], .la-gl [data-label="Resulting"]')].map((c) => c.getBoundingClientRect());
    return { gap: gl.top - controls.bottom, wide: document.documentElement.scrollWidth - innerWidth, hidden: cells.filter((r) => !r.width || r.right > innerWidth).length, cells: cells.length };
  })()`);
  expect(m.wide <= 0, 'page scrolls sideways by ' + m.wide + 'px');
  expect(m.gap >= 0 && m.gap <= 24, 'journal is ' + m.gap + 'px below the controls');
  expect(m.cells === 4 && m.hidden === 0, m.hidden + ' of ' + m.cells + ' balance cells off screen');
  const rows = await js('__la.rows()');
  same(row(rows, 'Customer’s bank', 'Customer deposits'), { Debit: '£200', Opening: '£1,000', Resulting: '£800' });
  await shot('phone-withdrawal', 'la-step-heading');
});

await check('Phone: a chapter jump stops below the site menu button', async () => {
  await js('document.getElementById("la-next-ch").click()');
  await until('__la.text("#la-heading") === "Same-bank payment"');
  await new Promise((r) => setTimeout(r, 300));
  const m = await js(`({ menu: document.querySelector('.hamburger')?.getBoundingClientRect().bottom ?? 0, heading: document.getElementById('la-heading').getBoundingClientRect().top })`);
  expect(m.heading >= m.menu, 'heading at ' + m.heading + 'px, menu button ends at ' + m.menu + 'px');
}, offline && 'the single-file export has no site menu button');

await check('No console errors, uncaught exceptions or failed loads', () => {
  expect(errors.length === 0, errors.slice(0, 3).join(' | '));
  if (backendCalls.size) return 'not counted: ' + [...backendCalls].join(', ') + ' failed with no site backend running';
});

const version = (await send('Browser.getVersion')).product;
ws.close();
chrome.kill();
await rm(profile, { recursive: true, force: true });
for (const [ok, name, detail] of results)
  console.log((ok === null ? 'SKIP ' : ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' · ' + detail : ''));
const count = (want) => results.filter(([ok]) => ok === want).length;
const failed = count(false);
console.log(version + ' · ' + count(true) + ' passed, ' + failed + ' failed, ' + count(null) + ' skipped');
process.exit(failed ? 1 : 0);
