// Probe: devin/claude co bat mouse reporting (?100xh) va alt screen (?1049h) khong
// -> quyet dinh wheel cuon duoc xterm hay bi CLI an.
const pty = require('H:/SonixTerminal-3.0/node_modules/node-pty');
const agent = process.argv[2] || 'devin';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const raw = [];
const term = pty.spawn('cmd.exe', ['/d', '/s', '/c', agent], { name: 'xterm-256color', cols: 120, rows: 34, cwd: 'H:\\CODE', env: { ...process.env } });
term.onData(d => raw.push(d));
(async () => {
  for (let i = 0; i < 40; i++) { await sleep(500); if (raw.join('').length > 3000) break; }
  await sleep(1500);
  const b = raw.join('');
  const modes = {};
  for (const m of ['1000', '1002', '1003', '1006', '1015', '1047', '1048', '1049', '2004']) {
    modes['?' + m + 'h'] = b.includes('\x1b[?' + m + 'h');
    modes['?' + m + 'l'] = b.includes('\x1b[?' + m + 'l');
  }
  console.log(JSON.stringify({ agent, bytes: b.length, modes }, null, 1));
  try { term.kill(); } catch {}
  process.exit(0);
})();
