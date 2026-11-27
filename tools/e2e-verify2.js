// E2E verify2: dung duong submit that (submit-prompt) khi devin con "Starting session…"
// Dump layout bottom-14 dong + vi tri cursor de chot rule phat hien pending dung.
const out={steps:[]};
function sleep(ms){return new Promise(r=>setTimeout(r,ms))}
function lines(t,n=16){const b=t.buffer.active,L=[];for(let j=Math.max(0,b.length-n);j<b.length;j++){const l=b.getLine(j);L.push(l?l.translateToString(true):'')}return L}
function dump(t){
  const b=t.buffer.active,L=lines(t,16);
  const marks=L.map((l,i)=>/^\s*[❭›❯>▌│┃|]/.test(l)?i:-1).filter(i=>i>=0);
  return {cursor:{x:b.cursorX,y:b.cursorY,viewportY:b.viewportY,baseY:b.baseY,len:b.length},marks,tail:L};
}
try{
  const s=await sonix.call('create',{name:'E2E Verify2',agent:'devin',cwd:'H:\\CODE',mode:'manual'});
  await sonix.call('start',s.id,false);
  selected=s.id;render();const t=ensure(s.id).term;
  // khong cho boot xong — submit ngay khi composer vua hien (dang "Starting session…")
  let seen=false;
  for(let i=0;i<40&&!seen;i++){await sleep(300);const x=lines(t,25).join('\n');if(/Ask Devin/.test(x))seen=true}
  out.steps.push('composer-seen='+seen);
  const prompt='PROBEMARK2 reply exactly PONG99';
  const r=await sonix.call('submit-prompt',s.id,prompt,true);
  out.submitRet=r;
  await sleep(800);out.afterSubmit1=dump(t);
  await sleep(2500);out.afterSubmit2=dump(t);
  out.pendingCheck=composerPending(t,prompt.replace(/\s+/g,' ').trim().slice(-24));
  // thu nghiem: cursor-line co chua fragment khong
  const b=t.buffer.active,frag=prompt.slice(-24);
  const cy=b.viewportY+b.cursorY, cl=b.getLine(cy);
  out.cursorLineText=cl?cl.translateToString(true):null;
  out.cursorHasFrag=!!(cl&&cl.translateToString(true).includes(frag.slice(-12)));
  // bay gio thu Enter tay de xem man hinh submitted
  api.input(s.id,'\r');await sleep(1500);out.afterManualEnter=dump(t);
  out.sid=s.id;
}catch(e){out.error=String(e&&e.message||e)}
return out;
