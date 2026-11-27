'use strict';
// E2E unit test: the same submit algorithm main.js uses, against a REAL powershell PTY.
// Verifies text lands in the shell and executes with ONE Enter — no double Enter needed.
// Run: node tools\test-submit.cjs   (from project root, after npm install)
const pty=require('node-pty');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

function waitForQuiet(rec,{quiet=220,min=300,max=6000}={}){
  return new Promise(resolve=>{
    const t0=Date.now();
    (function poll(){
      const elapsed=Date.now()-t0,silence=Date.now()-rec.lastOutputAt;
      if((elapsed>=min&&silence>=quiet)||elapsed>=max)return resolve(elapsed<max);
      setTimeout(poll,40);
    })();
  });
}
async function submit(rec,text,bracketed){
  const multi=text.includes('\n');
  if(bracketed){
    const body=text.replace(/\n/g,'\r');
    rec.term.write('\x1b[200~');
    for(let i=0;i<body.length;i+=4096){rec.term.write(body.slice(i,i+4096));if(i+4096<body.length)await sleep(5)}
    rec.term.write('\x1b[201~');
  }else{
    for(let i=0;i<text.length;i+=16){rec.term.write(text.slice(i,i+16));if(i+16<text.length)await sleep(14)}
  }
  await waitForQuiet(rec);
  rec.term.write('\r');
  await waitForQuiet(rec,{quiet:120,min:0,max:1200});
}

const term=pty.spawn('powershell.exe',['-NoLogo','-NoProfile'],{name:'xterm-256color',cols:100,rows:30,cwd:process.cwd(),env:process.env});
const rec={term,lastOutputAt:Date.now(),history:''};
term.onData(d=>{rec.lastOutputAt=Date.now();rec.history+=d});

let failures=0;
async function expect(cmd,mustContain,label){
  rec.history='';
  await waitForQuiet(rec,{quiet:400,min:300,max:8000});
  await submit(rec,cmd,false);
  const t0=Date.now();
  while(Date.now()-t0<6000){
    if(rec.history.includes(mustContain)){console.log('PASS '+label);return}
    await sleep(120);
  }
  failures++;
  console.log('FAIL '+label+' — không thấy "'+mustContain+'" trong output');
  console.log('--- output tail ---\n'+rec.history.slice(-600));
}
async function expectWrite(text,mustContain,label){
  rec.history='';
  await term.write(text);
  const t0=Date.now();
  while(Date.now()-t0<5000){
    if(rec.history.includes(mustContain)){return}
    await sleep(100);
  }
  console.log('WARN: setup write chưa thấy output ('+label+')');
}

(async()=>{
  console.log('Spawning powershell PTY, chờ prompt…');
  await sleep(1500);
  await expectWrite('$global:__sx=0\r','>','init var');
  await expect('echo SONIX_ONE_ENTER_OK','SONIX_ONE_ENTER_OK','single-line submit thực thi với 1 Enter');
  const vi='echo "Xin chào tiếng Việt ươơ"';await expectWrite('[Console]::OutputEncoding=[Text.Encoding]::UTF8\r','>','utf8');
  await expect(vi,'Xin chào','tiếng Việt một dòng');
  await expect('$x=1+2; echo "KQ:$x"','KQ:3','lệnh phức tạp');
  await expect('echo DONE_MARKER_42','DONE_MARKER_42','submit lần 4 — không để lại text treo trong input');
  if(failures){console.log(failures+' test FAILED');process.exit(1)}
  console.log('ALL PASS — một lần Enter là đủ.');
  term.kill();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
