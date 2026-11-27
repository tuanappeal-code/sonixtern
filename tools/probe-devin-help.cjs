// Probe Devin CLI /help inside a real PTY — non-destructive (just /help + /quit later).
const pty=require('node-pty');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const t=pty.spawn('C:\\Users\\manht\\AppData\\Local\\devin\\cli\\bin\\devin.exe',[],{name:'xterm-256color',cols:120,rows:40,cwd:'H:\\CODE',env:process.env});
let hist='';
t.onData(d=>{hist+=d;if(hist.length>400000)hist=hist.slice(-300000)});
(async()=>{
  await sleep(9000);                 // chờ REPL khởi động
  t.write('/help');await sleep(300);t.write('\r');
  await sleep(4000);
  // lấy màn hình qua alt screen — in ra phần cuối history
  const plain=hist.replace(/\x1b\[[0-9;?]*[a-zA-Z]|\x1b\][^\x07]*\x07/g,'').replace(/[\x00-\x08\x0b-\x1f\x7f]/g,'');
  console.log(plain.split('\n').slice(-70).join('\n'));
  t.write('/quit');await sleep(300);t.write('\r');
  await sleep(1500);t.kill();process.exit(0);
})();
