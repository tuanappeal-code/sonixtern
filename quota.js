'use strict';
// Usage Band — đọc hạn mức THẬT từ chính màn hình /usage và /context của CLI.
// Người dùng bấm "Đọc từ CLI" → Sonix gõ lệnh bằng đường submit-prompt an toàn,
// quét nội dung terminal buffer, parse % và thời gian reset, rồi Esc đóng panel.
// Không bao giờ hiển thị số giả: trường không đọc được hiển thị '—'.
(()=>{
const store=new Map();
let quotaBusy=false;
const key=id=>'sonix.quota.'+id;

function load(id){
  if(store.has(id))return store.get(id);
  try{const v=JSON.parse(localStorage.getItem(key(id))||'null');if(v){store.set(id,v);return v}}catch{}
  return null;
}
function save(id,v){store.set(id,v);try{localStorage.setItem(key(id),JSON.stringify(v))}catch{}}

function screenText(){
  const s=current();const t=s&&terms.get(s.id)?.term;
  if(!t)return'';
  const b=t.buffer.active,out=[];
  for(let i=Math.max(0,b.length-t.rows*3);i<b.length;i++){
    const l=b.getLine(i);if(l)out.push(l.translateToString(true));
  }
  return out.join('\n');
}
const sleepMs=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(regex,ms){
  const t0=Date.now();
  while(Date.now()-t0<ms){
    if(regex.test(screenText()))return true;
    await sleepMs(200);
  }
  return regex.test(screenText());
}

// ---- parse: chịu được nhiều layout /usage của Claude Code & Devin ----
function parseUsageScreen(text){
  const res={};
  const lines=text.split('\n').map(l=>l.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g,'').trim()).filter(Boolean);
  const grab=(re)=>{const m=text.match(re);return m?m[0]:null};
  for(let i=0;i<lines.length;i++){
    const l=lines[i],near=lines.slice(i,Math.min(i+3,lines.length)).join(' ');
    const pct=near.match(/(\d{1,3})\s*%/);
    const reset=near.match(/(?:reset[s]?|renew[s]?|làm mới)[:\s]*([^\n%]{0,40})/i);
    if(/(5\s*h(?:our)?|phiên|session|current)/i.test(l)&&!/week/i.test(l)){
      if(pct&&res.fiveHour==null)res.fiveHour={pct:+pct[1],reset:reset?reset[1].trim():null};
    }
    if(/(week|weekly|7\s*-?\s*day|tuần)/i.test(l)){
      if(pct)res.week={pct:+pct[1],reset:reset?reset[1].trim():null};
    }
  }
  return res;
}
function parseContextScreen(text){
  const lines=text.split('\n').map(l=>l.trim()).filter(Boolean);
  for(const l of lines){
    if(!/context|token|window|k\s*\/\s*\d/i.test(l))continue;
    const frac=l.match(/(\d[\d.,]*)\s*([kKmM])?\s*\/\s*(\d[\d.,]*)\s*([kKmM])/);
    const pct=l.match(/(\d{1,3})\s*%/);
    if(frac){
      const num=v=>{let n=parseFloat(v.replace(',','.'));return n};
      const used=num(frac[1])*(frac[2]?1000:1);
      const max=num(frac[3])*(frac[4]?1000:1);
      if(max>0)return{used,max,pct:pct?+pct[1]:Math.round(used/max*100)};
    }
    if(pct&&/context/i.test(l))return{pct:+pct[1]};
  }
  const anyPct=text.match(/(\d{1,3})\s*%\s*(?:of\s*)?(?:context|window)/i);
  if(anyPct)return{pct:+anyPct[1]};
  return null;
}

async function readQuota(){
  const s=current();
  if(!s||!s.running||s.remote||quotaBusy||agent==='powershell')return;
  quotaBusy=true;notice('Đang đọc /usage & /context từ CLI…');
  try{
    const t=terms.get(s.id)?.term;
    const bracketed=!!t?.modes?.bracketedPasteMode;
    const out={updated:Date.now()};
    // /usage
    await api.call('submit-prompt',s.id,'/usage',bracketed);
    const gotU=await waitFor(/%|usage|limit|session|quota|acu|credit/i,4500);
    if(gotU)Object.assign(out,parseUsageScreen(screenText()));
    api.input(s.id,'\x1b');           // Esc đóng panel /usage
    await sleepMs(600);
    // /context (Claude); Devin có thể không có → bỏ qua lỗi
    try{
      await api.call('submit-prompt',s.id,'/context',bracketed);
      const gotC=await waitFor(/%|context|token|window/i,4000);
      if(gotC)out.context=parseContextScreen(screenText());
      api.input(s.id,'\x1b');
      await sleepMs(400);
    }catch{}
    if(!out.fiveHour&&!out.week&&!out.context){
      notice('CLI không trả về màn hình quota nhận diện được — xem trực tiếp /usage trong Terminal.');
    }else{
      const prev=load(s.id)||{};
      save(s.id,{fiveHour:out.fiveHour??prev.fiveHour??null,week:out.week??prev.week??null,context:out.context??prev.context??null,updated:out.updated});
      notice('Đã đọc hạn mức từ màn hình CLI.');
    }
    paintUsageBand();
  }catch(e){
    notice('Không đọc được quota: '+e.message);
  }finally{quotaBusy=false;paintUsageBand()}
}

function pctCls(p){return p==null?'':p<60?'':p<85?' warn':' hot'}
function paintUsageBand(){
  const band=$('usageBand');
  if(!band)return;
  const s=current();
  const show=!!s&&agent!=='powershell';
  band.hidden=!show;
  if(!show)return;
  const q=s?load(s.id):null;
  band.replaceChildren();
  const mk=(label,o,fmt)=>{
    const d=el('div','','usage-metric');
    d.append(el('span',label,'label'));
    const val=o?.pct!=null?o.pct+'%':'—';
    const v=el('span',val,'value'+(o?.pct!=null?pctCls(o.pct):''));
    d.append(v);
    if(fmt&&o)d.append(el('span',fmt,'detail'));
    return d;
  };
  band.append(
    mk('5h:',q?.fiveHour,q?.fiveHour?.reset||''),
    mk('Week:',q?.week,q?.week?.reset||''),
    mk('Context:',q?.context,q?.context?.max?`${Math.round(q.context.used/1000)}k/${Math.round(q.context.max/1000)}k`:'')
  );
  band.append(el('span','','spacer'));
  if(q?.updated)band.append(el('span','đọc '+new Date(q.updated).toLocaleTimeString('vi-VN'),'stamp'));
  const b=button(quotaBusy?'…':'↻ Đọc từ CLI',readQuota);
  b.disabled=quotaBusy||!s?.running||!!s?.remote;
  b.title='Gõ /usage và /context trong CLI rồi đọc màn hình — dữ liệu thật từ CLI chính thức';
  band.append(b);
  band.append(el('span','từ màn hình CLI — không phải số giả lập','hint'));
}
window.paintUsageBand=paintUsageBand;
window.refreshUsageBand=paintUsageBand;
})();
