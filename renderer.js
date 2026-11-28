'use strict';
// Sonix Terminal 3.0 — renderer: tabs, sessions, terminal panes, layout.
const $=id=>document.getElementById(id), api=window.sonix;
const names={claude:'Claude Code',devin:'Devin',powershell:'PowerShell'};
const icons={claude:'✳',devin:'◆',powershell:'❯'};
const commands={
  claude:['/help','/status','/usage','/context','/model','/compact','/permissions','/resume'],
  devin:['/help','/usage','/context','/status','/session-stats','/list-sessions','/model','/compact','/mode','/resume'],
  powershell:['Get-Location','git status','git diff']
};
const modeHelp={
  manual:'Giữ nguyên chính sách xác nhận của CLI (không truyền cờ mode).',
  edit:'Claude acceptEdits · Devin accept-edits — tự duyệt sửa file trong workspace.',
  auto:'Claude auto · Devin smart — tự duyệt các hành động an toàn theo CLI.',
  full:'CẢNH BÁO: bypass toàn bộ xác nhận. AI có thể sửa file ngoài dự án.'
};
let state,agent='claude',selected=null,cliInfo=null,stats={};
const kfmt=n=>n>=1e6?(n/1e6).toFixed(n>=1e7?0:1)+'M':n>=1e3?Math.round(n/1e3)+'k':String(n);
const sizeFmt=b=>b>=1048576?(b/1048576).toFixed(1)+' MB':Math.max(1,Math.round(b/1024))+' KB';
// Thanh dung lượng ngữ cảnh (giống /context của CLI): token đang dùng / cửa sổ tối đa
function ctxBar(ctx,max,extra){
  const pct=Math.min(100,Math.round(ctx/max*100));
  const w=el('div','','ctx'+(pct>=85?' hot':pct>=60?' warn':''));
  const bar=el('div','','ctx-bar');const fill=el('i');fill.style.width=pct+'%';bar.append(fill);
  w.append(bar,el('span',`${kfmt(ctx)} / ${kfmt(max)} · ${pct}%`+(extra?' · '+extra:''),'ctx-txt'));
  return w;
}
async function loadStats(){try{stats=await api.call('session-stats')||{};paintStats()}catch{}}
function paintStats(){
  for(const d of document.querySelectorAll('.session[data-id]')){
    const st=stats[d.dataset.id],slot=d.querySelector('.ctx-slot');if(!slot)continue;
    if(st&&st.max)slot.replaceChildren(ctxBar(st.ctx,st.max,sizeFmt(st.size)+(st.turns?' · '+st.turns+' lượt':'')));
    else if(st&&st.size)slot.replaceChildren(el('span','Bản ghi '+sizeFmt(st.size),'ctx-txt'));
    else slot.replaceChildren(el('span','Chưa có dữ liệu ngữ cảnh','ctx-txt'));
  }
}
const terms=new Map();

function notice(s){$('notice').textContent=s}
function el(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
function button(label,fn){const b=el('button',label);b.onclick=e=>{e.stopPropagation();Promise.resolve(fn()).catch(err=>notice(err.message))};return b}
function current(){return state?.sessions?.find(s=>s.id===selected)}
function cwd(){return state.root+($('project').value?'\\'+$('project').value:'')}

// ---------- terminal panes ----------
function ensure(id){
  if(terms.has(id))return terms.get(id);
  const pane=el('div','','terminal-pane');$('terminals').append(pane);
  const term=new Terminal({fontFamily:'Consolas, "Cascadia Mono", monospace',fontSize:14,cursorBlink:true,scrollback:8000,
    theme:{background:'#0b0f14',foreground:'#dbe4f0',cursor:'#35c4c9',selectionBackground:'#26405e'}});
  const fit=new FitAddon.FitAddon();term.loadAddon(fit);term.open(pane);
  term.onData(d=>api.input(id,d));
  term.onResize(({cols,rows})=>api.resize(id,cols,rows));
  const t={term,fit,pane};terms.set(id,t);return t;
}
function fitActive(){
  if(!selected||!terms.has(selected))return;
  const t=terms.get(selected);
  requestAnimationFrame(()=>{try{
    if(t.pane.clientWidth&&t.pane.clientHeight){t.fit.fit();api.resize(selected,t.term.cols,t.term.rows)}
  }catch{}});
}

// ---------- layout: 2 nút mũi tên thu gọn 2 thanh bên ----------
function applyLayoutState(){
  const main=$('appMain');
  const lOff=localStorage.getItem('sonix.leftCollapsed')==='1';
  const rOff=localStorage.getItem('sonix.rightCollapsed')==='1';
  main.classList.toggle('left-collapsed',lOff);
  main.classList.toggle('right-collapsed',rOff);
  $('toggleLeftSidebar').textContent=lOff?'▶':'◀';
  $('toggleRightSidebar').textContent=rOff?'◀':'▶';
  $('toggleLeftSidebar').classList.toggle('active',lOff);
  $('toggleRightSidebar').classList.toggle('active',rOff);
  $('toggleLeftSidebar').setAttribute('aria-expanded',String(!lOff));
  $('toggleRightSidebar').setAttribute('aria-expanded',String(!rOff));
  $('toggleLeftSidebar').title=lOff?'Mở thanh trái':'Thu gọn thanh trái';
  $('toggleRightSidebar').title=rOff?'Mở thanh phải':'Thu gọn thanh phải';
  fitActive();setTimeout(fitActive,240);
}
function setupLayout(){
  $('toggleLeftSidebar').onclick=()=>{const off=localStorage.getItem('sonix.leftCollapsed')==='1';localStorage.setItem('sonix.leftCollapsed',off?'0':'1');applyLayoutState()};
  $('toggleRightSidebar').onclick=()=>{const off=localStorage.getItem('sonix.rightCollapsed')==='1';localStorage.setItem('sonix.rightCollapsed',off?'0':'1');applyLayoutState()};
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey&&!e.shiftKey&&e.key.toLowerCase()==='b'){e.preventDefault();$('toggleLeftSidebar').click()}
    if(e.ctrlKey&&e.altKey&&e.key.toLowerCase()==='b'){e.preventDefault();$('toggleRightSidebar').click()}
  });
  applyLayoutState();
}

// ---------- Liquid Glass: viên kính trượt theo tab đang chọn ----------
function movePill(){
  const pill=$('tabPill'),a=document.querySelector('#tabs button.active');
  if(!pill||!a)return;
  const w=pill.parentElement.getBoundingClientRect(),b=a.getBoundingClientRect();
  if(!pill.dataset.ready){pill.style.transition='none';requestAnimationFrame(()=>{pill.style.transition='';pill.dataset.ready='1'})}
  pill.style.width=b.width+'px';pill.style.transform=`translateX(${b.left-w.left}px)`;
  pill.classList.remove('wobble');void pill.offsetWidth;pill.classList.add('wobble');
}
window.addEventListener('resize',()=>requestAnimationFrame(movePill));

// ---------- render ----------
async function refresh(){state=await api.call('state');render()}
async function projects(){
  const list=await api.call('projects');
  $('project').replaceChildren(new Option('Thư mục gốc',''),...list.map(p=>new Option(p,p)));
}
function statusLine(s){
  const wrap=el('span','','st'+(s.remote?' rm':s.running?' on':''));
  wrap.append(el('span','','dot'),el('span',s.remote?'Termius điều khiển':s.running?'Đang chạy':s.mode+' · đã dừng'));
  return wrap;
}
function render(){
  if(!state)return;
  $('root').textContent=state.root;$('root').title=state.root;
  $('rootShort').textContent=state.root.split(/[\\/]/).pop()||state.root;
  $('tabs').replaceChildren(...Object.keys(names).map(a=>{
    const b=button(icons[a]+' '+names[a],()=>{agent=a;selected=state.sessions.find(s=>s.agent===a)?.id||null;render();fitActive()});
    b.setAttribute('role','tab');if(a===agent)b.className='active';return b;
  }));
  requestAnimationFrame(movePill);
  const list=state.sessions.filter(s=>s.agent===agent);
  $('sessionCount').textContent=list.length?`(${list.length})`:'';
  $('sessions').replaceChildren(...list.map(s=>{
    const d=el('div','','session'+(s.id===selected?' active':''));d.dataset.id=s.id;
    d.onclick=()=>{selected=s.id;render()};
    d.append(el('strong',icons[s.agent]+' '+s.name),el('small',s.cwd),statusLine(s),el('div','','ctx-slot'));
    const ops=el('div','','ops');
    ops.append(
      button('Đổi tên',async()=>{
        $('dlgTitle').textContent='Đổi tên phiên';
        $('name').value=s.name;$('newPath').textContent='';$('newMode').textContent='';
        $('createDialog').onclose=async()=>{
          if($('createDialog').returnValue!=='ok')return;
          try{await api.call('rename',s.id,$('name').value);await refresh()}catch(e){notice(e.message)}
        };
        $('createDialog').showModal();
      }),
      button('Xóa',async()=>{
        $('cfMsg').textContent=`Xóa phiên "${s.name}"? Lịch sử CLI (.claude / devin) không bị xóa.`;
        $('confirmDialog').onclose=async()=>{
          if($('confirmDialog').returnValue!=='ok')return;
          try{await api.call('remove',s.id);if(selected===s.id)selected=null;await refresh()}catch(e){notice(e.message)}
        };
        $('confirmDialog').showModal();
      })
    );
    d.append(ops);
    return d;
  }));
  paintStats();
  const s=current();
  $('title').textContent=s?s.name:'Chọn phiên';
  $('cwd').textContent=s?`${s.cwd} · ${s.mode}${s.cliSessionId?' · id '+s.cliSessionId.slice(0,8):''}`:'';
  $('empty').hidden=!!s;
  for(const t of terms.values())t.pane.classList.remove('active');
  if(s){ensure(s.id).pane.classList.add('active');fitActive()}
  $('start').disabled=!s||s.running;
  $('resume').disabled=!s||s.running||agent==='powershell';
  $('stop').disabled=!s||!s.running;
  $('commands').replaceChildren(...commands[agent].map(c=>{
    const b=button(c,()=>{api.input(s.id,c);ensure(s.id).term.focus()});
    b.disabled=!s?.running;return b;
  }));
  $('modeHelp').textContent=modeHelp[$('mode').value];
  $('applyMode').disabled=!s||s.running;
  renderCliBadge();
  $('usage').replaceChildren(...['claude','devin'].map(a=>{
    const ss=state.sessions.filter(x=>x.agent===a);
    const sec=ss.reduce((n,x)=>n+x.seconds,0);
    const d=el('div','','usage-card');
    d.append(el('span',icons[a]+' '+names[a]),
      el('strong',Math.floor(sec/3600)+'h '+Math.floor(sec%3600/60)+'m'),
      el('small',ss.reduce((n,x)=>n+x.starts,0)+' lượt mở · '+ss.length+' phiên'),
      el('small','Thời gian mở Terminal, không phải thời gian AI xử lý.'));
    return d;
  }));
  if(window.syncChat)syncChat();
  renderOldSessions(s);
}
async function renderOldSessions(s){
  const box=$('oldSessions');
  if(!s||s.agent==='powershell'){box.replaceChildren(el('p','Chọn phiên Claude/Devin để xem hội thoại cũ.','muted'));return}
  box.replaceChildren(el('p','Đang tải…','muted'));
  try{
    const r=await api.call('cli-sessions',s.id);
    box.replaceChildren();
    if(r.note)box.append(el('p',r.note,'muted'));
    if(!r.sessions.length&&!r.note)box.append(el('p','Chưa có hội thoại nào trong thư mục này.','muted'));
    for(const o of r.sessions){
      const d=el('div','','old-sess');
      const title=el('span',o.title,'old-title');title.title=o.id;
      const meta=o.mtime?new Date(o.mtime).toLocaleString('vi-VN')+' · '+sizeFmt(o.size):(o.when||'');
      d.append(title,el('small',meta+(o.id?' · '+o.id.slice(0,8):'')));
      if(o.ctx)d.append(ctxBar(o.ctx,o.max||200000));
      const ops=el('div','','ops');
      ops.append(
        button('Resume',async()=>{
          try{await api.call('cli-session-bind',s.id,o.id);await start(true)}
          catch(e){notice(e.message)}
        }),
        button('Xóa',async()=>{
          $('cfMsg').textContent=`Xóa hội thoại "${o.title.slice(0,60)}"? File lịch sử Claude sẽ bị xóa vĩnh viễn.`;
          $('confirmDialog').onclose=async()=>{
            if($('confirmDialog').returnValue!=='ok')return;
            try{await api.call('cli-session-remove',s.id,o.id);renderOldSessions(s);notice('Đã xóa hội thoại.')}catch(e){notice(e.message)}
          };
          $('confirmDialog').showModal();
        })
      );
      d.append(ops);
      box.append(d);
    }
  }catch(e){box.replaceChildren(el('p',e.message,'muted'))}
}
function renderCliBadge(){
  const b=$('cliBadge');
  if(agent==='powershell'){b.textContent='powershell.exe';b.className='cli-badge ok';b.title='PowerShell hệ thống';return}
  const c=cliInfo?.[agent];
  if(!c){b.textContent='đang dò CLI…';b.className='cli-badge';b.title='';return}
  if(!c.found){b.textContent=`${agent} CLI: không tìm thấy`;b.className='cli-badge miss';b.title='Cài CLI chính thức rồi khởi động lại Sonix hoặc chờ dò lại.'}
  else{b.textContent=c.version?`${agent}: ${c.version}`:`${agent} CLI: có`;b.className='cli-badge ok';b.title=c.path}
}

// ---------- actions ----------
async function start(resume){
  const s=current();if(!s)return;
  ensure(s.id);
  const r=await api.call('start',s.id,resume);
  await refresh();
  if(r?.started===false&&r.reason==='declined')notice('Đã hủy mở phiên Full Access.');
}
$('applyMode').onclick=async()=>{try{await api.call('mode',selected,$('mode').value);await refresh()}catch(e){notice(e.message)}};
$('start').onclick=()=>start(false).catch(e=>notice(e.message));
$('resume').onclick=()=>start(true).catch(e=>notice(e.message));
$('stop').onclick=()=>api.call('stop',selected).catch(e=>notice(e.message));
// 📜 Hội thoại: đọc transcript THẬT của CLI (TUI không cho cuộn lịch sử)
$('transcript').onclick=async()=>{
  const s=current();if(!s)return;
  const box=$('transcriptBody');
  box.replaceChildren(el('p','Đang đọc bản ghi của CLI…','muted'));
  $('transcriptDialog').showModal();
  try{
    const r=await api.call('transcript-read',s.id);
    box.replaceChildren();
    if(r.note)box.append(el('p',r.note,'muted'));
    if(!r.entries?.length&&!r.note)box.append(el('p','Chưa có nội dung hội thoại.','muted'));
    for(const e of r.entries||[]){
      const d=el('div','','msg '+e.who);
      const tm=e.time?new Date(e.time).toLocaleString('vi-VN'):'';
      d.append(el('small',(e.who==='user'?'Bạn':names[s.agent]||'Agent')+(tm?' · '+tm:'')),el('pre',e.text));
      box.append(d);
    }
    box.scrollTop=box.scrollHeight;
  }catch(e){box.replaceChildren(el('p',e.message,'muted'))}
};
// ⟳ Vẽ lại: resize nudge — buộc ConPTY/TUI repaint khi màn hình như "đứng"
$('repaint').onclick=()=>{
  const s=current(),t=s&&terms.get(s.id);
  if(!s||!t)return;
  try{t.fit.fit()}catch{}
  api.resize(s.id,t.term.cols,t.term.rows);
  notice('Đã yêu cầu CLI vẽ lại màn hình.');
};
$('mode').onchange=()=>{$('modeHelp').textContent=modeHelp[$('mode').value]};
$('folder').onclick=async()=>{state=await api.call('folder');await projects();render()};
$('new').onclick=()=>{
  $('dlgTitle').textContent='Phiên làm việc mới';
  $('name').value=names[agent]+' '+new Date().toLocaleDateString('vi-VN');
  $('newPath').textContent='Thư mục: '+cwd();
  $('newMode').textContent='Mode: '+$('mode').value;
  $('createDialog').onclose=async()=>{
    if($('createDialog').returnValue!=='ok')return;
    try{
      const s=await api.call('create',{name:$('name').value,agent,cwd:cwd(),mode:$('mode').value});
      selected=s.id;await refresh();await start(false);
    }catch(e){notice(e.message)}
  };
  $('createDialog').showModal();
};
$('remote').onclick=async()=>{
  const info=await api.call('remote');
  $('remoteInfo').replaceChildren();
  const box=$('remoteInfo');
  box.append(el('p',(info.ready?'Sonix Host đang chạy (loopback 127.0.0.1)':'Host chưa sẵn sàng')+' — SSH vào cùng tài khoản Windows qua Termius/Tailscale, rồi chạy:'));
  const cmd='node "%USERPROFILE%\\.sonix-remote\\remote-client.js"';
  const row=el('div','','copy-row');
  const code=el('code',cmd);
  const cpBtn=button('⧉ Copy',async()=>{await api.call('clipboard-write',cmd);notice('Đã copy lệnh remote.')});
  row.append(code,cpBtn);box.append(row);
  box.append(el('p','Thêm số thứ tự hoặc ID phiên để kết nối. Ctrl+] để rời phiên — phiên vẫn chạy trên máy chính.'));
  $('remoteDialog').showModal();
};

// ---------- events ----------
api.remoteChange(()=>refresh());
api.cliStatus(v=>{cliInfo=v;renderCliBadge()});
api.output((id,d)=>{const t=terms.get(id);if(t)t.term.write(d,()=>{if(window.queueChatPaint)queueChatPaint(id)})});
api.exit(id=>{
  const t=terms.get(id);if(t)t.term.writeln('\r\n\x1b[90m[Phiên đã kết thúc]\x1b[0m');
  refresh();
});
window.addEventListener('resize',()=>fitActive());

// ---------- boot ----------
(async()=>{
  state=await api.call('state');
  await projects();
  selected=state.sessions.find(s=>s.agent===agent)?.id||null;
  setupLayout();render();loadStats();setInterval(loadStats,15000);
  cliInfo=await api.call('cli-status');renderCliBadge();
  setInterval(async()=>{
    state=await api.call('state');
    if(!document.querySelector('dialog[open]')){
      const ss=state.sessions;
      ['claude','devin'].forEach((a,i)=>{
        const node=$('usage').children[i]?.querySelector('strong');
        if(node){const sec=ss.filter(x=>x.agent===a).reduce((n,x)=>n+x.seconds,0);node.textContent=Math.floor(sec/3600)+'h '+Math.floor(sec%3600/60)+'m'}
      });
    }
  },5000);
})().catch(e=>notice(e.message));
