// E2E Claude round 2: start + verify TUI boots + submit 1 Enter
const out={steps:[]};
function sleep(ms){return new Promise(r=>setTimeout(r,ms))}
function textOf(t){const b=t.buffer.active;let s='';for(let j=Math.max(0,b.length-100);j<b.length;j++){const l=b.getLine(j);if(l)s+=l.translateToString(true)+'\n'}return s}
try{
  const s=await sonix.call('create',{name:'E2E Claude2',agent:'claude',cwd:'H:\\',mode:'manual'});
  out.steps.push('created');
  await sonix.call('start',s.id,false);
  selected=s.id;render();const t=ensure(s.id).term;
  // chờ TUI boot — Claude Code hiện prompt ❯ hoặc banner
  let booted=false,txt='';
  for(let i=0;i<90&&!booted;i++){await sleep(500);txt=textOf(t);if(/❯|Claude Code|Tip:|cwd:|Welcome/i.test(txt))booted=true}
  out.steps.push('booted='+booted);
  out.bootTail=txt.slice(-1200);
  if(booted){
    await sonix.call('submit-prompt',s.id,'Reply with exactly: SONIX_OK',false);
    let ok=false;
    for(let i=0;i<120&&!ok;i++){await sleep(500);const x=textOf(t);if(/SONIX_OK/.test(x))ok=true}
    out.oneEnterWorks=ok;
    out.tail=textOf(t).slice(-1500);
  }
}catch(e){out.error=String(e&&e.message||e)}
return out;
