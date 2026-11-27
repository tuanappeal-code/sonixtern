// Đọc buffer phiên Claude gần nhất + test cli-sessions đúng chữ ký
const out={steps:[]};
function textOf(t){const b=t.buffer.active;let s='';for(let j=Math.max(0,b.length-80);j<b.length;j++){const l=b.getLine(j);if(l)s+=l.translateToString(true)+'\n'}return s}
try{
  // phiên claude đang mở (từ E2E trước hoặc user)
  const sess=state.sessions.filter(s=>s.agent==='claude');
  out.claudeSessions=sess.map(s=>({id:s.id.slice(0,8),name:s.name,status:s.status}));
  for(const s of sess){
    const rec=terms.get(s.id);
    if(rec&&rec.term){out['buf_'+s.id.slice(0,8)]=textOf(rec.term).slice(-3000)}
  }
  // cli-sessions đúng chữ ký: truyền session id
  if(sess[0]){
    const old=await sonix.call('cli-sessions',sess[0].id);
    out.oldList={agent:old.agent,count:(old.sessions||[]).length,first:(old.sessions||[]).slice(0,3).map(x=>({name:x.name,at:x.at,id:x.id&&x.id.slice(0,8)}))};
  }
  const dv=state.sessions.filter(s=>s.agent==='devin');
  if(dv[0]){
    const od=await sonix.call('cli-sessions',dv[0].id);
    out.oldListDevin={count:(od.sessions||[]).length,first:(od.sessions||[]).slice(0,3).map(x=>x.name)};
  }
}catch(e){out.error=String(e&&e.message||e)}
return out;
