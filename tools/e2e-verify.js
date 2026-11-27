// E2E verify: tao phien devin, dua text vao composer KHONG Enter -> composerPending phai true,
// roi gui \r -> pending false. Test logic xac minh man hinh moi.
const out={steps:[]};
function sleep(ms){return new Promise(r=>setTimeout(r,ms))}
function textOf(t,n=14){const b=t.buffer.active;let s='';for(let j=Math.max(0,b.length-n);j<b.length;j++){const l=b.getLine(j);if(l)s+=l.translateToString(true)+'\n'}return s}
try{
  const s=await sonix.call('create',{name:'E2E Verify',agent:'devin',cwd:'H:\\CODE',mode:'manual'});
  await sonix.call('start',s.id,false);
  selected=s.id;render();const t=ensure(s.id).term;
  let booted=false;
  for(let i=0;i<120&&!booted;i++){await sleep(500);const x=textOf(t,30);if(/Ask Devin|Devin CLI|❭|›/.test(x))booted=true}
  out.steps.push('booted='+booted);
  out.bootTail=textOf(t,20).slice(-600);
  out.bracketed=t.modes.bracketedPasteMode;
  if(!booted)return out;
  // cho TUI on dinh
  await sleep(2000);
  // GIA LAP trang thai "pending": dua text vao composer nhu user go, KHONG Enter
  const probe='TESTPEND marker abcxyz 12345';
  api.input(s.id,probe);
  await sleep(1200);
  out.pendingDetected=composerPending(t,probe.replace(/\s+/g,' ').trim().slice(-24));
  out.tailPending=textOf(t,14).slice(-500);
  // giai phong: Ctrl+U xoa composer (khong gui that)
  api.input(s.id,'\x15');
  await sleep(800);
  out.clearedAfterCtrlU=!composerPending(t,probe.replace(/\s+/g,' ').trim().slice(-24));
  out.tailCleared=textOf(t,14).slice(-400);
  out.sid=s.id;
}catch(e){out.error=String(e&&e.message||e)}
return out;
