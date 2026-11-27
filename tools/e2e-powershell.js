// E2E: create PowerShell session → start → submit-prompt with ONE Enter → verify execution.
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const out={steps:[]};
try{
  // create session at workspace root
  const s=await sonix.call('create',{name:'E2E PS '+Date.now()%10000,agent:'powershell',cwd:'H:\\',mode:'manual'});
  out.steps.push('created '+s.id);
  const r=await sonix.call('start',s.id,false);
  out.steps.push('start='+JSON.stringify(r));
  selected=s.id;render();const t=ensure(s.id).term;
  // chờ powershell boot
  let ok=false,hist='';
  for(let i=0;i<40&&!ok;i++){await sleep(300);const b=t.buffer.active;let txt='';for(let j=Math.max(0,b.length-b.rows);j<b.length;j++){const l=b.getLine(j);if(l)txt+=l.translateToString(true)+'\n'}if(/PS [A-Z]:|>/.test(txt))ok=true}
  out.steps.push('prompt-seen='+ok);
  // submit qua composer path
  const res=await sonix.call('submit-prompt',s.id,'echo ONE_ENTER_TEST_77',false);
  out.steps.push('submit='+JSON.stringify(res));
  let seen=false;
  for(let i=0;i<30&&!seen;i++){await sleep(250);const b=t.buffer.active;let txt='';for(let j=0;j<b.length;j++){const l=b.getLine(j);if(l)txt+=l.translateToString(true)+'\n'}if(txt.includes('ONE_ENTER_TEST_77'))seen=true}
  out.oneEnterWorks=seen;
  // multi-line bị chặn khi không bracketed
  try{await sonix.call('submit-prompt',s.id,'echo a\necho b',false);out.multiGuard='MISSING'}catch(e){out.multiGuard='blocked:'+e.message.slice(0,60)}
  await sonix.call('stop',s.id);
  out.steps.push('stopped');
  return out;
}catch(e){out.error=e.message;return out}
