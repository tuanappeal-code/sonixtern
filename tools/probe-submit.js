// Probe: tai hien loi "Enter 2 lan" tren PTY that, khong qua app.
// Chay: node tools\probe-submit.js <devin|claude>
// Do: (1) CLI co bat ?2004h khong (2) nhanh nao bi nuot '\r' (3) retry '\r' co cuu duoc khong.
const pty = require('H:/SonixTerminal-3.0/node_modules/node-pty');
const fs = require('fs');
const agent = process.argv[2] || 'devin';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const strip = s => s.replace(/\x1b\[[0-9;?]*[a-zA-Z]|\x1b\][^\x07]*(\x07|\x1b\\)|\x1b[()][0-9A-B]|\x1b[=>#][0-9]?/g, '');

const raw = [];
let lastOutputAt = Date.now();
const term = pty.spawn('cmd.exe', ['/d', '/s', '/c', agent], { name: 'xterm-256color', cols: 120, rows: 34, cwd: 'H:\\CODE', env: { ...process.env } });
term.onData(d => { raw.push(d); lastOutputAt = Date.now(); });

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
function waitForOutput(ms) {
  const mark = lastOutputAt, t0 = Date.now();
  return new Promise(res => { (function p() {
    if (lastOutputAt > mark) return res(true);
    if (Date.now() - t0 >= ms) return res(false);
    setTimeout(p, 40);
  })(); });
}
const screen = () => strip(raw.join('')).replace(/\r/g, '\n').split('\n').filter(l => l.trim()).slice(-18).join('\n');

async function typedSubmit(text) { // nhanh go tung cum 16 ky tu (bracketed=false)
  for (let i = 0; i < text.length; i += 16) { term.write(text.slice(i, i + 16)); if (i + 16 < text.length) await sleep(14); }
  await waitForQuiet();
  term.write('\r');
}
async function pasteSubmit(text) { // nhanh bracketed paste (bracketed=true)
  const body = text.replace(/\n/g, '\r');
  term.write('\x1b[200~');
  for (let i = 0; i < body.length; i += 4096) { term.write(body.slice(i, i + 4096)); if (i + 4096 < body.length) await sleep(5); }
  term.write('\x1b[201~');
  await waitForQuiet();
  term.write('\r');
}

const out = { agent };
(async () => {
  // cho TUI boot
  for (let i = 0; i < 60; i++) { await sleep(500); if (Date.now() - lastOutputAt > 1200 && raw.join('').length > 500) break; }
  const bytes = raw.join('');
  out.bracketedPasteEnabled = bytes.includes('\x1b[?2004h');
  out.bootTail = screen();

  // Test 1: dung lenh noi bo /usage de khong ton quota task — submit xem co mo man hinh usage khong
  const cmd = '/usage';
  const useTyped = !out.bracketedPasteEnabled; // app chon nhanh theo flag nay
  out.pathUsed = useTyped ? 'typed-chunks' : 'bracketed-paste';
  if (useTyped) await typedSubmit(cmd); else await pasteSubmit(cmd);
  const delivered1 = await waitForOutput(1800);
  out.afterEnter1 = { newOutput: delivered1, tail: screen() };
  if (!delivered1) {
    // retry nhu fix du kien
    term.write('\r');
    const delivered2 = await waitForOutput(1800);
    out.afterEnter2 = { newOutput: delivered2, tail: screen() };
    out.retryFixed = delivered2;
  }
  fs.writeFileSync(`probe-${agent}-raw.bin`, Buffer.concat(raw.map(Buffer.from)));
  fs.writeFileSync(`probe-${agent}-result.json`, JSON.stringify(out, null, 2));
  console.log(JSON.stringify({ bracketed: out.bracketedPasteEnabled, path: out.pathUsed, delivered1, retry: out.retryFixed ?? null }));
  try { term.kill(); } catch {}
  process.exit(0);
})().catch(e => { console.log('ERR', e); try { term.kill(); } catch {} process.exit(1); });
