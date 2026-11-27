// Probe 2: submit prompt KHI devin dang "Starting session…" — tai hien \r bi nuot.
// Chay: node tools\probe-busy.js
const pty = require('H:/SonixTerminal-3.0/node_modules/node-pty');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const strip = s => s.replace(/\x1b\[[0-9;?]*[a-zA-Z]|\x1b\][^\x07]*(\x07|\x1b\\)|\x1b[()][0-9A-B]|\x1b[=>#][0-9]?/g, '');

const raw = [];
let lastOutputAt = Date.now();
const term = pty.spawn('cmd.exe', ['/d', '/s', '/c', 'devin'], { name: 'xterm-256color', cols: 120, rows: 34, cwd: 'H:\\CODE', env: { ...process.env } });
term.onData(d => { raw.push(d); lastOutputAt = Date.now(); });
const screen = () => strip(raw.join('')).replace(/\r/g, '\n').split('\n').filter(l => l.trim()).slice(-14).join('\n');
function waitForQuiet({ quiet = 220, min = 300, max = 6000 } = {}) {
  return new Promise(resolve => {
    const t0 = Date.now();
    (function poll() {
      const el = Date.now() - t0, sil = Date.now() - lastOutputAt;
      if ((el >= min && sil >= quiet) || el >= max) return resolve(el < max);
      setTimeout(poll, 40);
    })();
  });
}

const out = { steps: [] };
(async () => {
  // Cho TUI render composer nhung "Starting session…" co the van chay
  await sleep(3500);
  out.steps.push({ t: 'T+3.5s screen', s: screen() });

  // submit text that vao luc CLI co the chua san sang — giong user bam som
  const text = 'PROBEMARK reply with exactly PONG42';
  term.write('\x1b[200~' + text + '\x1b[201~');
  const settled = await waitForQuiet();
  out.steps.push({ t: 'after paste, quietSettled=' + settled, s: screen() });
  term.write('\r');
  await sleep(1800);
  out.steps.push({ t: 'after Enter1 +1.8s', s: screen() });
  await sleep(4000);
  out.steps.push({ t: 'after Enter1 +5.8s', s: screen() });
  // Enter lan 2 nhu user lam
  term.write('\r');
  await sleep(2500);
  out.steps.push({ t: 'after Enter2 +2.5s', s: screen() });

  fs.writeFileSync('probe-busy-raw.bin', Buffer.concat(raw.map(Buffer.from)));
  fs.writeFileSync('probe-busy-result.json', JSON.stringify(out, null, 2));
  console.log('done — xem probe-busy-result.json');
  try { term.kill(); } catch {}
  process.exit(0);
})().catch(e => { console.log('ERR', e); try { term.kill(); } catch {} process.exit(1); });
