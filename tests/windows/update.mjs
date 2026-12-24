// Installs the published version, presses update once and looks at what comes out. Usage: node tests/windows/update.mjs <old setup.exe> <release dir>
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, basename } from 'node:path';

const [oldSetup, release] = process.argv.slice(2);
const wanted = JSON.parse(readFileSync('package.json', 'utf8')).version;
const zz = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const say = (line) => { console.log(line); appendFileSync('windows-update.txt', `${line}\n`); };
const ok = (what, good, more = '') => { if (!good) bad++; say(`${good ? 'PASS' : 'FAIL'} ${what} ${more}`); };
const ps = (command) => execFileSync('powershell', ['-NoProfile', '-Command', command], { encoding: 'utf8' }).trim();

const data = join(process.env.APPDATA, 'MEO AI');
execFileSync(oldSetup, ['/S']); await zz(4000);
/** Where Windows says the app was installed. */
const home = ps(`$k = Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' | Where-Object { $_.DisplayName -like 'MEO AI*' }; ($k.UninstallString -split '"')[1] | Split-Path`);
const exe = join(home, 'MEO AI.exe'); say(`installed in ${home}`);
const version = () => { try { return ps(`(Get-Item '${exe}').VersionInfo.ProductVersion`); } catch { return ''; } };
const running = () => Number(ps(`@(Get-Process 'MEO AI' -ErrorAction SilentlyContinue).Count`));
const stop = async () => { ps(`Stop-Process -Name 'MEO AI' -Force -ErrorAction SilentlyContinue; exit 0`); await zz(2000); };

/** The new files, served the way GitHub would. */
createServer((request, response) => {
  const file = join(release, basename(decodeURIComponent(new URL(request.url, 'http://x').pathname)));
  if (!existsSync(file)) { response.writeHead(404).end(); return; }
  const { size } = statSync(file); const range = /bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
  if (range) {
    const from = Number(range[1]), to = range[2] ? Number(range[2]) : size - 1;
    response.writeHead(206, { 'content-length': to - from + 1, 'content-range': `bytes ${from}-${to}/${size}`, 'accept-ranges': 'bytes' });
    createReadStream(file, { start: from, end: to }).pipe(response);
  } else { response.writeHead(200, { 'content-length': size, 'accept-ranges': 'bytes' }); createReadStream(file).pipe(response); }
}).listen(8123);

async function open() {
  const app = spawn(exe, ['--remote-debugging-port=9333'], { stdio: 'ignore', detached: true }); app.unref();
  for (let i = 0; i < 60; i++, await zz(500)) {
    try {
      const target = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((t) => t.type === 'page' && t.url.includes('pet'));
      if (!target) continue;
      const ws = new WebSocket(target.webSocketDebuggerUrl);
      await new Promise((yes, no) => { ws.onopen = yes; ws.onerror = no; });
      let id = 0; const waiting = new Map();
      ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d.result?.result?.value); waiting.delete(d.id); };
      await zz(3000);
      return (expression) => new Promise((done) => { const n = ++id; waiting.set(n, done); setTimeout(() => done(undefined), 8000); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
    } catch { /* not up yet */ }
  }
  throw new Error('the installed app never showed its window');
}
const look = async (page) => JSON.parse(await page(`meo.init().then((i) => JSON.stringify({ id: i.bundle.manifest.id, name: i.layout.name, hat: i.layout.hat, scale: i.layout.scale, all: i.characters.map((c) => c.id), update: i.layout.update }))`) ?? 'null');

const before = version(); ok('published version installs', before !== '' && !before.startsWith(wanted), before);
await open(); say(`settings folder there: ${existsSync(data)}`);
await stop(); mkdirSync(data, { recursive: true });
writeFileSync(join(data, 'settings.json'), JSON.stringify({ character: 'siamese', names: { siamese: 'โมจิ' }, hat: 'cap', scale: 3, hideInFullscreen: false }));
writeFileSync(join(home, 'resources', 'app-update.yml'), 'provider: generic\nurl: http://127.0.0.1:8123/\nupdaterCacheDirName: meo-ai-updater\n');
let page = await open(); const was = await look(page); say(`before: ${JSON.stringify(was)}`);
await page(`meo.update()`); const start = Date.now();
while (Date.now() - start < 240_000 && version() !== wanted && !version().startsWith(`${wanted}.`)) await zz(1500);
ok('one press on update installs the new version', version().startsWith(wanted), `${before} -> ${version()} in ${Math.round((Date.now() - start) / 1000)} s`);
let back = 0; for (let k = 0; k < 40 && !back; k++) { await zz(1500); back = running(); }
ok('it opens again by itself', back > 0, `${back} processes`);
await zz(8000); ok('and stays open', running() > 0);
await stop(); page = await open(); const is = await look(page); say(`after: ${JSON.stringify(is)}`);
ok('cat, name, hat and size are kept', is.id === 'siamese' && is.name === 'โมจิ' && is.hat === 'cap' && is.scale === was.scale);
ok('all ten animals are there', is.all.length === 10, is.all.join(' '));
for (const id of is.all) {
  await page(`meo.selectCharacter('${id}')`); await zz(1500); const now = await look(page);
  const seen = await page(`new Promise((r) => { const c = document.querySelector('canvas'); r(!!c && c.width > 0 && c.height > 0); })`);
  await page(`meo.action('play')`); await zz(1500);
  const playing = JSON.parse(await page(`meo.init().then((i) => JSON.stringify([i.view.state, i.view.animation]))`) ?? '[]');
  ok(`${id} appears and plays`, now.id === id && seen && playing[1] === 'play', playing.join('/'));
}
await stop(); const uninstall = join(home, 'Uninstall MEO AI.exe');
execFileSync(uninstall, ['/S']); for (let k = 0; k < 20 && existsSync(exe); k++) await zz(1000);
ok('uninstalls cleanly', !existsSync(exe));
say(bad ? `${bad} problem(s)` : 'everything passed'); process.exit(bad ? 1 : 0);
