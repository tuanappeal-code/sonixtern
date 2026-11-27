// Probe: devin co nhan PageUp/arrow de cuon transcript khong?
const pty = require('H:/SonixTerminal-3.0/node_modules/node-pty');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const strip = s => s.replace(/\x1b\[[0-9;?]*[a-zA-Z]|\x1b\][^\x07]*(\x07|\x1b\\)|\x1b[()][0-9A-B]|\x1b[=>#][0-9]?/g, '');
const raw = [];
const term = pty.spawn('cmd.exe', ['/d', '/s', '/c', 'devin'], { name: 'xterm-256color', cols: 120, rows: 34, cwd: 'H:\\CODE', env: { ...process.env } });
term.onData(d => raw.push(d));
const screen = () => strip(raw.join('')).replace(/\r/g, '\n').split('\n').filter(l => l.trim()).slice(-14).join('\n');
(async () => {
  for (let i = 0; i < 60; i++) { await sleep(500); if (/Ask Devin/.test(strip(raw.join('')))) break; }
  await sleep(1000);
  // thu cac phim cuon pho bien cua TUI
  const tests = { PageUp: '\x1b[5~', 'Ctrl+Up': '\x1b[1;5A', 'Alt+Up': '\x1b[1;3A', 'Ctrl+b': '\x02', 'Shift+Up': '\x1b[1;2A' };
  for (const [name, seq] of Object.entries(tests)) {
    const before = screen();
    term.write(seq);
    await sleep(900);
    const after = screen();
    console.log('=== ' + name + ' changed=' + (before !== after));
    if (before !== after) console.log('SAU:', after.slice(-400));
  }
  try { term.kill(); } catch {}
  process.exit(0);
})();
