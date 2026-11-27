// E2E verify5: gia lap '\r bi nuot' — chi paste text vao composer, KHONG enter.
// confirmSubmitted phai: phat hien pending -> cho man hinh tinh -> api.input('\r') -> submit.
const out={timeline:[]};
function sleep(ms){return new Promise(r=>setTimeout(r,ms))}
function lines(t,n=14){const b=t.buffer.active,L=[];for(let j=Math.max(0,b.length-n);j<b.length;j++){const l=b.getLine(j);L.push(l?l.translateToString(true):'')}return L}
try{
  let s=state.sessions.find(x=>x.agent==='devin'&&x.running);
  if(!s)return {error:'no devin session'};
  selected=s.id;render();const t=ensure(s.id).term;
  const p2='RETRYCHK say HELLO88';
  // paste text vao composer QUA input (khong qua submit-prompt) — mo phong Enter bi nuot
  api.input(s.id,p2);
  await sleep(1200);
  const frag=p2.slice(-24);
  out.timeline.push('pending ngay sau paste: '+composerPending(t,frag));
  // chay confirmSubmitted (giam cap 20s cho test nhanh — nhung giu nguyen ham that, chi do)
  const t0=Date.now();let snap='',stable=0,pendHist=[];
  let fired=false;
  while(Date.now()-t0<25000){
    if(!composerPending(t,frag)){out.timeline.push('cleared tai '+(Date.now()-t0)+'ms');break}
    const s2=tailLines(t,12).join('\n');
    stable=s2===snap?stable+1:0;snap=s2;
    if(stable>=2){api.input(s.id,'\r');stable=0;fired=true;out.timeline.push('fired \\r tai '+(Date.now()-t0)+'ms')}
    await sleep(1500);
  }
  out.fired=fired;
  out.finalPending=composerPending(t,frag);
  out.finalTail=lines(t,16).join('\n');
}catch(e){out.error=String(e&&e.message||e)}
return out;
