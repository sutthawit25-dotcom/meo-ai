// Clicks the cat with the real Windows mouse and reports what happened. Usage: node tests/windows/clicks.mjs <app dir> <label>
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, appendFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';

const [dir = '.', label = 'app', part = 'clicks'] = process.argv.slice(2);
const zz = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (line) => { console.log(`${label}: ${line}`); appendFileSync('windows-clicks.txt', `${label}: ${line}\n`); };

const ps = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(import.meta.dirname, 'mouse.ps1')], { stdio: ['pipe', 'pipe', 'inherit'] });
const lines = createInterface({ input: ps.stdout })[Symbol.asyncIterator]();
await lines.next();
const mouse = async (cmd) => { ps.stdin.write(`${cmd}\n`); return (await lines.next()).value; };
const lag = async (what) => say(`mouse delay ms (median, 95%, worst) ${what}: ${await mouse('lag 300')}`);
if (part === 'clicks') await lag('without MEO');

const data = mkdtempSync(join(tmpdir(), 'meo-'));
writeFileSync(join(data, 'settings.json'), JSON.stringify({ alwaysOnTop: !process.env.OFF, hideInFullscreen: part === 'after', position: { x: 500, y: 600 } }));
const exe = join(resolve(dir), 'node_modules', 'electron', 'dist', 'electron.exe');
const app = spawn(exe, [resolve(dir), `--user-data-dir=${data}`, '--remote-debugging-port=9333', '--inspect=9334'], { stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; app.stdout.on('data', (d) => { log += d; }); app.stderr.on('data', (d) => { log += d; });

async function connect(port, pick) {
  for (let i = 0; i < 60; i++) {
    try {
      const target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(pick);
      if (target) {
        const ws = new WebSocket(target.webSocketDebuggerUrl);
        await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
        let id = 0; const waiting = new Map();
        ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d.result?.result?.value); waiting.delete(d.id); };
        return (expression) => new Promise((done) => {
          const n = ++id; waiting.set(n, done); setTimeout(() => done(undefined), 5000);
          ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
        });
      }
    } catch { /* not up yet */ }
    await zz(500);
  }
  throw new Error(`no debugger on ${port}\n${log}`);
}
const follow = `globalThis.__t = {}; meo.onView((v) => { __t.v = v; }); meo.onLayout((l) => { __t.l = l; }); meo.init().then((i) => { __t.v ??= i.view; __t.l ??= i.layout; })`;
let page = await connect(9333, (t) => t.type === 'page' && t.url.includes('pet'));
await zz(2500); await page(follow);
const main = await connect(9334, () => true);
await zz(4000);
const info = async () => JSON.parse((await page(`JSON.stringify({ v: __t.v, l: { foot: __t.l.foot, scale: __t.l.scale }, x: screenX, y: screenY })`)) ?? 'null');
const spot = (i, up = 22) => [Math.round(i.x + i.l.foot.x), Math.round(i.y + i.l.foot.y - up * i.l.scale)];
const open = () => page(`document.querySelectorAll('button').length > 0`);
const park = async () => { await mouse('to 40 40'); await zz(300); };
const wait = async (ok, ms) => { for (const end = Date.now() + ms; Date.now() < end; await zz(60)) { const i = await info(); if (i && ok(i.v)) return i; } return null; };
const close = async () => { for (let k = 0; k < 40 && await open(); k++) { await park(); await zz(250); } };
const power = (event) => main(`process.getBuiltinModule('module').createRequire(process.execPath)('electron').powerMonitor.emit('${event}')`);

/** Jumps onto the cat and presses the right button; the menu must open. */
async function pressMenu(delay, i) {
  const [x, y] = spot(i ?? await info());
  await mouse(`to ${x} ${y}`); await zz(delay); await mouse('down 2'); await zz(60); await mouse('up 2'); await zz(350);
  return open();
}
if (part === 'clicks') {
await lag('with MEO sitting');
await page(`meo.action('sleep')`); await zz(800);
for (const delay of [10, 30, 80]) {
  let ok = 0; const n = 15;
  for (let k = 0; k < n; k++) { await close(); if (await pressMenu(delay)) ok++; }
  say(`cat sitting still, pressed ${delay} ms after the mouse arrived: ${ok}/${n}`);
}
// left click and drag
await close(); await page(`meo.action('wake')`); await zz(1500);
{ let ok = 0; for (let k = 0; k < 6; k++) { await park(); await zz(1500); const [x, y] = spot(await info()); await mouse(`to ${x} ${y}`); await zz(60); const seq = (await info()).v.seq; await mouse('down 1'); await zz(50); await mouse('up 1'); await zz(300); if ((await info()).v.seq !== seq) ok++; } say(`left click gets an answer: ${ok}/6`); }
{ let ok = 0; for (let k = 0; k < 5; k++) { await park(); await zz(600); const [x, y] = spot(await info()); await mouse(`to ${x} ${y}`); await zz(80); await mouse('down 1'); const tx = 250 + k * 90; for (let q = 1; q <= 12; q++) { await mouse(`to ${Math.round(x + (tx - x) * q / 12)} ${Math.round(y - 60 * q / 12)}`); await zz(20); } await zz(120); await mouse('up 1'); await zz(250); const j = await info(); if (Math.abs(j.x + j.l.foot.x - tx) < 70) ok++; else say(`  drag miss ${JSON.stringify(j)}`); await zz(1500); } say(`drag moves the cat: ${ok}/5`); }
}
if (part === 'moving') {
// walking
{ let ok = 0, n = 0; for (const end = Date.now() + 90_000; n < 8 && Date.now() < end;) { await close(); const i = await wait((v) => v.moving, 30_000); if (!i) continue; n++; const [ax, ay] = spot(i); await mouse(`to ${ax} ${ay}`); await zz(350); if (await pressMenu(120)) ok++; } say(`cat walking, a person's pace: ${ok}/${n}`); }
await close(); await wait((v) => v.moving, 30_000); await lag('with MEO walking');
// a slow computer: the drawing side is busy most of the time
await page(`globalThis.__busy = setInterval(() => { const t = performance.now(); while (performance.now() - t < 220) {} }, 250)`);
{ let ok = 0; for (let k = 0; k < 10; k++) { await close(); await page(`meo.action('sleep')`); const i = await info(); const [x, y] = spot(i); await park(); await mouse(`to ${x} ${y}`); await zz(120); await mouse('down 2'); await zz(60); await mouse('up 2'); await zz(900); if (await open()) ok++; } say(`very slow computer: ${ok}/10`); }
await page(`clearInterval(globalThis.__busy)`);
}
const wm = (code) => main(`(() => { const { BrowserWindow, screen, powerMonitor } = process.getBuiltinModule('module').createRequire(process.execPath)('electron'); const win = BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'MEO'); ${code} })()`);
if (part === 'front') {
// Writing in a chat program must not leave the cat behind it.
const front = async () => { const [x, y] = spot(await info()); return mouse(`front ${x} ${y}`); };
const BROWSERS = { chrome: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', edge: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' };
const over = async () => { const f = await front(); return f !== 'MEO' && f !== 'none' && f !== 'Program Manager'; };
const chat = async (kind) => {
  await wm(`win.hide(); return 1`); await zz(300);
  const p = BROWSERS[kind]
    ? spawn(BROWSERS[kind], [`--user-data-dir=${mkdtempSync(join(tmpdir(), kind))}`, '--no-first-run', '--no-default-browser-check', '--window-position=0,0', '--window-size=1020,725', 'data:text/html,<title>CHAT</title><body><textarea style="position:fixed;bottom:0;left:0;width:300px;height:60px">'], { stdio: 'ignore' })
    : spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(import.meta.dirname, 'chat.ps1'), kind], { stdio: 'ignore' });
  let there = false; for (let k = 0; k < 60 && !there; k++) { await zz(250); there = await over(); }
  await zz(1000); say(`${kind}: covers the place of the cat: ${there} (${await front()})`);
  await wm(`win.showInactive(); return 1`); await zz(700); return p;
};
const box = JSON.parse(await wm(`const a = screen.getPrimaryDisplay().workArea; return JSON.stringify([a.x + 60, a.y + a.height - 24])`));
const type = async () => { await mouse(`to ${box[0]} ${box[1]}`); await zz(150); await mouse('down 1'); await zz(50); await mouse('up 1'); };
const check = async (what) => { // how long the cat is behind, looking for 4 seconds
  const start = Date.now(); let back = null, behind = 0, looks = 0; const seen = new Set();
  while (Date.now() - start < 4000) { const f = await front(); looks++; seen.add(f); if (f === 'MEO') back ??= Date.now() - start; else { behind++; back = null; } await zz(40); }
  say(`${back === null ? 'BEHIND' : 'front '} ${what}: ${back === null ? 'stays behind' : `in front for good after ${back} ms`} (${behind} of ${looks} looks behind)`);
};
await page(`meo.action('sleep')`); await zz(1500);
await check('nothing else open');
for (const kind of (process.env.KINDS ?? 'ordinary,chrome,edge,topmost').split(',')) {
  const p = await chat(kind);
  await check(`${kind} opened`);
  for (let k = 1; k < 4; k++) { await type(); await check(`${kind}, clicked to write, time ${k}`); }
  await mouse('sink out'); await type(); await check(`${kind}, cat thrown out of the top group`);
  await mouse('sink bottom'); await type(); await check(`${kind}, cat thrown to the very back`);
  await wm(`win.hide(); return 1`); await zz(700); await wm(`win.showInactive(); return 1`); await type(); await check(`${kind}, after hiding and showing`);
  await page(`meo.action('wake')`); await zz(300); const [x, y] = spot(await info()); await mouse(`to ${x} ${y}`); await zz(300); const { seq } = (await info()).v; await mouse('down 1'); await zz(60); await mouse('up 1'); await zz(400);
  say(`${(await info()).v.seq !== seq ? 'ok   ' : 'DEAD '} ${kind}, click on the cat above it`); await park(); await page(`meo.action('sleep')`); await zz(1500);
  p.kill(); if (BROWSERS[kind]) spawn('taskkill', ['/f', '/im', kind === 'edge' ? 'msedge.exe' : 'chrome.exe']); await zz(2500);
}
}
if (part === 'after') {
// Whatever the owner did before, the next click and the next drag must still work.
const button = async (label) => JSON.parse((await page(`(() => { const b = [...document.querySelectorAll('button')].find((e) => (e.innerText + e.title + (e.ariaLabel ?? '')).includes('${label}')); if (!b) return 'null'; const r = b.getBoundingClientRect(); return JSON.stringify([screenX + r.x + r.width / 2, screenY + r.y + r.height / 2]); })()`)) ?? 'null');
const press = async (label) => { const at = await button(label); if (!at) { say(`  no button ${label}: ${await page(`[...document.querySelectorAll('button')].map((b) => b.innerText + '/' + b.title + '/' + b.ariaLabel).join(' | ')`)}`); return; } await mouse(`to ${Math.round(at[0])} ${Math.round(at[1])}`); await zz(250); await mouse('down 1'); await zz(60); await mouse('up 1'); await zz(500); };
const menu = async () => { await pressMenu(200); };
const again = async () => { try { page = await connect(9333, (t) => t.type === 'page' && t.url.includes('pet')); await page(follow); await zz(300); } catch { /* reported below */ } };
const healthy = async (what) => {
  await close(); await park(); await zz(3500);
  let [x, y] = spot(await info()); await mouse(`to ${x} ${y}`); await zz(300);
  const { seq } = (await info()).v; await mouse('down 1'); await zz(60); await mouse('up 1'); await zz(300); const click = (await info()).v.seq !== seq;
  await park(); await zz(3000); [x, y] = spot(await info()); await mouse(`to ${x} ${y}`); await zz(200); await mouse('down 1'); await zz(60);
  for (let q = 1; q <= 8; q++) { await mouse(`to ${x + q * 8 * (x > 500 ? -1 : 1)} ${y - q * 4}`); await zz(20); }
  await zz(120); const drag = (await info()).v.state === 'DRAGGED'; await mouse('up 1'); await zz(300);
  const good = click && drag; say(`${good ? 'ok  ' : 'DEAD'} after ${what}: click ${click}, drag ${drag}`);
  if (!good) { await page(`location.reload()`); await zz(4000); await again(); }
};
const cat = async () => spot(await info());
await healthy('starting');
for (let k = 1; k < 4; k++) {
  await wm(`globalThis.__film = new BrowserWindow({ frame: false, fullscreen: true, backgroundColor: '#203040' }); globalThis.__film.setAlwaysOnTop(true); return 1`); await zz(5000);
  const gone = !(await wm(`return win.isVisible()`)); await wm(`globalThis.__film.destroy(); return 1`); await zz(4000);
  await healthy(`a full screen film (${gone ? 'hidden meanwhile' : 'NOT hidden'}), time ${k}`);
}
await wm(`win.hide(); return 1`); await zz(1500); await wm(`win.showInactive(); return 1`); await zz(1200); await healthy('hiding and showing the window behind its back');
await menu(); await press('เปลี่ยน'); await press('เมนคูน'); await zz(2500); await healthy('choosing another cat');
await menu(); await press('เปลี่ยน'); await press('ดัลเมเชี่ยน'); await zz(2500); await healthy('choosing a dog');
await menu(); await press('เล่น'); await zz(6000); await healthy('play in the menu');
await menu(); await press('นอน'); await zz(2000); await healthy('sleep in the menu');
await menu(); await press('อาหาร'); await zz(300); { const at = await page(`(() => { const r = document.querySelector('[data-hit] button').getBoundingClientRect(); return JSON.stringify([screenX + r.x + r.width / 2, screenY + r.y + r.height / 2]); })()`); const [bx, by] = JSON.parse(at); await mouse(`to ${Math.round(bx)} ${Math.round(by)}`); await zz(250); await mouse('down 1'); await zz(60); await mouse('up 1'); } await zz(6000); await healthy('feeding');
await menu(); await press('แต่งตัว'); await zz(500); await healthy('looking at the wardrobe');
await menu(); await zz(8500); await healthy('a menu that closes by itself');
{ const at = await page(`1`); await menu(); const more = JSON.parse(await page(`(() => { const b = [...document.querySelectorAll('button')].at(-1).getBoundingClientRect(); return JSON.stringify([screenX + b.x + b.width / 2, screenY + b.y + b.height / 2]); })()`)); await mouse(`to ${Math.round(more[0])} ${Math.round(more[1])}`); await zz(250); await mouse('down 1'); await zz(60); await mouse('up 1'); await zz(1200); await mouse('to 40 40'); await zz(200); await mouse('down 1'); await zz(60); await mouse('up 1'); await zz(800); await healthy('the big menu, closed by clicking elsewhere'); }
{ const [x, y] = await cat(); await mouse(`to ${x} ${y}`); await zz(200); await mouse('down 3'); await zz(60); await mouse('up 3'); await healthy('a click with the wheel'); }
{ const [x, y] = await cat(); await mouse(`to ${x} ${y}`); await zz(200); for (let k = 0; k < 8; k++) { await mouse('down 1'); await zz(20); await mouse('up 1'); await zz(30); } await healthy('eight quick clicks'); }
{ const [x, y] = await cat(); await mouse(`to ${x} ${y}`); await zz(200); await mouse('down 1'); await zz(3000); await mouse('up 1'); await healthy('a long press'); }
{ const [x, y] = await cat(); await mouse(`to ${x} ${y}`); await zz(200); await mouse('down 2'); await zz(50); for (let k = 1; k < 9; k++) { await mouse(`to ${x + k * 20} ${y - k * 10}`); await zz(20); } await mouse('up 2'); await healthy('dragging with the right button'); }
{ const [x, y] = await cat(); await mouse(`to ${x} ${y}`); await zz(200); await mouse('down 1'); await zz(30); await mouse('to 40 40'); await zz(30); await mouse('up 1'); await healthy('throwing the cat away in one go'); }
{ const [x, y] = await cat(); await mouse(`to ${x} ${y}`); await zz(200); await mouse('down 1'); await zz(60); await mouse(`to ${x + 30} ${y - 20}`); await zz(200); await mouse('down 2'); await zz(60); await mouse('up 1'); await zz(60); await mouse('up 2'); await healthy('both buttons while dragging'); }
{ const [x, y] = await cat(); await mouse(`to ${x} ${y}`); await zz(200); await mouse('down 1'); await zz(60); await mouse(`to ${x + 30} ${y - 20}`); await zz(200); await power('lock-screen'); await zz(300); await mouse('up 1'); await zz(500); await power('unlock-screen'); await zz(500); await healthy('locking the computer during a drag'); }
{ const [x, y] = await cat(); await mouse(`to ${x} ${y}`); await zz(200); await mouse('down 1'); await zz(60); await wm(`win.hide(); return 1`); await zz(200); await mouse('up 1'); await zz(300); await wm(`win.showInactive(); return 1`); await healthy('disappearing under a pressed button'); }
{ await wm(`screen.emit('display-metrics-changed', {}, screen.getPrimaryDisplay(), ['workArea']); return 1`); await healthy('a change of display'); }
{ await wm(`win.setAlwaysOnTop(false); return 1`); await zz(2500); await healthy('losing its place on top'); }
{ await page(`meo.askName()`); await zz(2500); await wm(`for (const w of BrowserWindow.getAllWindows()) if (w !== win) w.close(); return 1`); await zz(800); await healthy('giving a name'); }
}
if (part === 'held') {
// Another mouse button is stuck down (a worn switch, mouse or remote control software): the cat must still answer.
await page(`globalThis.__e = []; for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'gotpointercapture', 'lostpointercapture', 'mousedown', 'mouseup', 'contextmenu']) addEventListener(t, (e) => { const l = t + '/' + e.button + '/' + e.buttons; if (__e.at(-1) !== l) __e.push(l); }, true); 1`);
const events = async () => (await page(`__e.splice(0).join(' ')`));
for (const [name, held] of [['nothing', 0], ['the wheel', 3], ['a side button', 4], ['the right button', 2]]) {
  await park(); await page(`meo.action('wake')`); await zz(5000); await close();
  if (held) { await mouse(`down ${held}`); await zz(200); }
  let [x, y] = spot(await info()); await mouse(`to ${x} ${y}`); await zz(300); await events();
  let { seq } = (await info()).v; await mouse('down 1'); await zz(60); await mouse('up 1'); await zz(300);
  const click = (await info()).v.seq !== seq; const seen = await events();
  await park(); await zz(3500); const from = await info(); [x, y] = spot(from); await mouse(`to ${x} ${y}`); await zz(200); await mouse('down 1'); await zz(60);
  for (let q = 1; q <= 12; q++) { await mouse(`to ${x + q * 12} ${y - q * 5}`); await zz(20); }
  await zz(120); const carried = (await info()).v.state === 'DRAGGED'; await mouse('up 1'); await zz(300); const dropped = (await info()).v.state !== 'DRAGGED';
  if (held) await mouse(`up ${held}`);
  say(`${name} held down: left click ${click ? 'works' : 'DEAD'}, drag ${carried && dropped ? 'works' : 'DEAD'} (${seen})`);
}
}
if (part === 'trouble') {
/** Asked to jump, a healthy cat jumps and then goes on with something else. A frozen one stays in the first pose. */
const alive = async () => { await page(`meo.action('jump')`); await zz(300); const { seq } = (await info()).v; return Boolean(await wait((v) => v.seq !== seq, 12_000)); };
say(`cat goes on by itself: ${await alive()}`);
// a busy moment of the program must not hold up the mouse of the whole computer
await main(`globalThis.__b = setInterval(() => { const t = performance.now(); while (performance.now() - t < 40) {} }, 50); 1`);
await park(); await lag('while MEO itself is very busy');
await main(`clearInterval(globalThis.__b); 1`); await zz(500);
// locked and unlocked, but Windows never says it was unlocked
say(`lock message sent: ${await power('lock-screen')}`); await zz(1500); await mouse('to 300 300'); await zz(1500); await mouse('to 420 320'); await zz(2500);
say(`after a lock without an unlock message, the cat goes on by itself: ${await alive()}`);
await power('unlock-screen'); await zz(1000);
say(`after a normal unlock: ${await alive()}`);
// the drawing side hangs for good
await close(); page(`while (true) {}`); await zz(1000);
{ let back = false; for (let k = 0; k < 25 && !back; k++) { await mouse(`to ${300 + (k % 2) * 60} 300`); await zz(1000); try { const t = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((q) => q.type === 'page' && q.url.includes('pet')); if (t) { page = await Promise.race([connect(9333, (q) => q.type === 'page' && q.url.includes('pet')), zz(3000).then(() => null)]) ?? page; back = (await Promise.race([page('1 + 1'), zz(1500)])) === 2; } } catch { /* still down */ } if (back) { say(`frozen drawing recovers after about ${k + 1} s`); } } if (!back) say('frozen drawing: never recovers'); else { await zz(2500); await page(follow); await zz(500); say(`click after recovering: ${await pressMenu(100) ? 'works' : 'FAILS'}`); } }
}
say(`app log: ${log.split('\n').filter((l) => /\[(overlay|desktop|character)\]/.test(l)).slice(0, 5).join(' | ') || 'clean'}`);
await zz(1500); if (['held', 'after', 'front'].includes(part)) try { console.log(readFileSync(join(data, 'meo.log'), 'utf8')); } catch { /* an older version */ }
app.kill(); ps.kill(); process.exit(0);
