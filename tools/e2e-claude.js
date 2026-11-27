// E2E Claude: tạo phiên, start, submit 1 Enter, verify phản hồi + phiên cũ
const out={steps:[]};
function sleep(ms){return new Promise(r=>setTimeout(r,ms))}
function textOf(t){const b=t.buffer.active;let s='';for(let j=Math.max(0,b.length-120);j<b.length;j++){const l=b.getLine(j);if(l)s+=l.translateToString(true)+'\n'}return s}
try{
  const s=await sonix.call('create',{name:'E2E Claude',agent:'claude',cwd:'H:\\',mode:'manual'});
  out.steps.push('created '+s.id);
  const r=await sonix.call('start',s.id,false);
  out.steps.push('start='+JSON.stringify(r));
  selected=s.id;render();const t=ensure(s.id).term;
  // chờ claude boot (banner / prompt)
  let booted=false;
  for(let i=0;i<60&&!booted;i++){await sleep(500);const txt=textOf(t);if(/Claude Code|claude|❯|>/.test(txt)&&txt.length>50)booted=true}
  out.steps.push('booted='+booted);
  // submit prompt đơn giản qua 1 Enter
  const before=textOf(t).length;
  const res=await sonix.call('submit-prompt',s.id,'Reply with exactly: SONIX_OK',false);
  out.steps.push('submit='+JSON.stringify(res));
  // chờ phản hồi
  let replied=false;
  for(let i=0;i<90&&!replied;i++){await sleep(500);const txt=textOf(t);if(/SONIX_OK/i.test(txt))replied=true}
  out.oneEnterWorks=replied;
  // danh sách phiên cũ
  const old=await sonix.call('cli-sessions','claude','H:\\');
  out.oldSessions={agent:'claude',count:old?.length,first:old&&old[0]&&{name:old[0].name,at:old[0].at}};
  const oldD=await sonix.call('cli-sessions','devin','H:\\');
  out.oldSessionsDevin={count:oldD?.length,first:oldD&&oldD[0]&&oldD[0].name};
  await sonix.call('stop',s.id);out.steps.push('stopped');
}catch(e){out.error=String(e&&e.message||e)}
return out;
