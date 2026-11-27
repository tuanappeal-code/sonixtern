// E2E: cli-session-remove voi sid gia phai tra loi that (khong success gia)
const out={};
try{
  let s=state.sessions.find(x=>x.agent==='devin');
  if(!s){s=await sonix.call('create',{name:'RM test',agent:'devin',cwd:'H:\\CODE',mode:'manual'})}
  try{
    const r=await sonix.call('cli-session-remove',s.id,'nonexistent-session-zzz');
    out.result={ok:true,r}; // khong nen toi day
  }catch(e){out.result={ok:false,err:String(e.message)}}
  // list devin sessions that — kiem tra devinSessions(s.cwd) hoat dong
  const l=await sonix.call('cli-sessions',s.id);
  out.listCount=l.sessions.length;
  out.listSample=l.sessions.slice(0,3).map(x=>x.id+' | '+x.title);
}catch(e){out.error=String(e&&e.message||e)}
return out;
