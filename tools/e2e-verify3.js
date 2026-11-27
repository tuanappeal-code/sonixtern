// E2E verify3: do vi tri CURSOR khi text con trong composer vs sau khi submit
const out={steps:[]};
function sleep(ms){return new Promise(r=>setTimeout(r,ms))}
function lines(t,n=16){const b=t.buffer.active,L=[];for(let j=Math.max(0,b.length-n);j<b.length;j++){const l=b.getLine(j);L.push(l?l.translateToString(true):'')}return L}
function cursorInfo(t){
  const b=t.buffer.active,abs=b.viewportY+b.cursorY;
  const cl=b.getLine(abs),cl2=b.getLine(b.cursorY);
  return {cursorX:b.cursorX,cursorY:b.cursorY,viewportY:b.viewportY,baseY:b.baseY,len:b.length,
    absLine:cl?cl.translateToString(true):null,yLine:cl2?cl2.translateToString(true):null};
}
try{
  // dung lai phien devin dang mo neu co
  let s=state.sessions.find(x=>x.agent==='devin'&&x.running);
  if(!s){s=await sonix.call('create',{name:'E2E V3',agent:'devin',cwd:'H:\\CODE',mode:'manual'});await sonix.call('start',s.id,false)}
  selected=s.id;render();const t=ensure(s.id).term;
  for(let i=0;i<60;i++){await sleep(400);if(/Ask Devin|Guide Devin/i.test(lines(t,25).join('\n')))break}
  await sleep(1500);
  out.beforeType=cursorInfo(t);
  // go text vao composer, KHONG enter
  api.input(s.id,'CURSORCHK tail fragment zz9');
  await sleep(1000);
  out.whilePending=cursorInfo(t);
  out.tailPending=lines(t,12);
  api.input(s.id,'\x15');await sleep(800); // Ctrl+U xoa
  out.afterClear=cursorInfo(t);
  out.sid=s.id;
}catch(e){out.error=String(e&&e.message||e)}
return out;
