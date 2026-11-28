'use strict';
// Composer riêng phía dưới — cùng PTY gốc, không API, không phiên AI riêng.
// Enter gửi MỘT lần · Shift+Enter xuống dòng · Ctrl+V dán · 📎 đính kèm ảnh · kéo-thả ảnh.
const chatViews=new Map();
function chatState(id){if(!chatViews.has(id))chatViews.set(id,{draft:'',waiting:false,files:[],confirmTok:0});return chatViews.get(id)}

function syncChat(){
  if(!state)return;
  const s=current(),isAI=agent!=='powershell';
  $('composer').hidden=!isAI;
  const old=$('draft').dataset.session||'';
  if(old!==(s?.id||'')){$('draft').dataset.session=s?.id||'';$('draft').value=s?chatState(s.id).draft:'';autoGrow()}
  const st=chatState(s?.id||'');
  const enabled=!!s?.running&&!s.remote&&!st.waiting;
  $('draft').disabled=!s||!!s.remote;
  $('sendPrompt').disabled=!enabled;
  $('pasteBtn').disabled=!s||!!s.remote;
  $('attachBtn').disabled=!s||!!s.remote;
  $('composerHint').textContent=
    s?.remote?'Termius đang điều khiển phiên — ngắt điện thoại để gửi từ máy tính.'
    :!s?.running?'Bấm ▶ Mở hoặc ↻ Resume trước khi gửi.'
    :st.waiting?'Đang gửi…'
    :'Enter gửi · Shift+Enter xuống dòng · Ctrl+V / 📎 / kéo-thả để đính kèm ảnh';
  paintAttachments();
  if(window.paintUsageBand)window.paintUsageBand();
}

function autoGrow(){const ta=$('draft');ta.style.height='auto';ta.style.height=Math.min(ta.scrollHeight,200)+'px'}
$('draft').oninput=()=>{if(selected)chatState(selected).draft=$('draft').value;autoGrow()};

// Chèn text vào vị trí con trỏ của composer
function insertText(t){
  const ta=$('draft'),a=ta.selectionStart??ta.value.length,b=ta.selectionEnd??ta.value.length;
  ta.value=ta.value.slice(0,a)+t+ta.value.slice(b);
  ta.selectionStart=ta.selectionEnd=a+t.length;
  ta.dispatchEvent(new Event('input'));ta.focus();
}

// ---------- ảnh đính kèm (chip có ảnh xem trước) ----------
function addAttachment(f){
  if(!selected||!f?.path)return;
  const c=chatState(selected);
  if(c.files.some(x=>x.path===f.path))return;
  if(c.files.length>=10){notice('Tối đa 10 ảnh mỗi lần gửi.');return}
  c.files.push(f);paintAttachments();
}
function paintAttachments(){
  const box=$('attachments'),c=selected?chatState(selected):null;
  const files=c?.files||[];
  box.hidden=!files.length;
  box.replaceChildren(...files.map((f,i)=>{
    const chip=el('div','','att');
    if(f.thumb){const im=new Image();im.src=f.thumb;im.alt='';chip.append(im)}else chip.append(el('span','🖼','att-ico'));
    const name=el('span',f.path.split(/[\\/]/).pop(),'att-name');name.title=f.path;chip.append(name);
    const x=el('button','✕','att-x');x.title='Bỏ ảnh này';x.onclick=e=>{e.preventDefault();c.files.splice(i,1);paintAttachments()};
    chip.append(x);return chip;
  }));
}
// Ảnh trong clipboard → main lưu PNG ra %TEMP%\sonix-clips → đính kèm (gửi đường dẫn file cho CLI đọc).
async function pasteImage(){
  const r=await api.call('clipboard-read-image');
  if(!r||!r.path)return false;
  addAttachment(r);notice('Đã đính kèm ảnh từ clipboard.');
  return true;
}
$('pasteBtn').onclick=async()=>{
  try{
    if(await pasteImage())return;
    const t=await api.call('clipboard-read');
    if(t){insertText(t);return}
    notice('Clipboard trống.');
  }catch(e){notice('Không đọc được clipboard: '+e.message)}
};
$('attachBtn').onclick=async()=>{
  try{const list=await api.call('pick-images');for(const f of list)addAttachment(f);if(list.length)notice(`Đã đính kèm ${list.length} ảnh.`);$('draft').focus()}
  catch(e){notice(e.message)}
};
// Kéo-thả ảnh vào khung soạn
const cbox=$('composeBox');
cbox.addEventListener('dragover',e=>{if(e.dataTransfer?.types?.includes('Files')){e.preventDefault();cbox.classList.add('drop')}});
cbox.addEventListener('dragleave',()=>cbox.classList.remove('drop'));
cbox.addEventListener('drop',async e=>{
  cbox.classList.remove('drop');
  const files=[...(e.dataTransfer?.files||[])];if(!files.length)return;
  e.preventDefault();
  for(const f of files){
    const p=api.pathForFile(f);if(!p)continue;
    const r=await api.call('image-thumb',p);
    if(r)addAttachment(r);else insertText((p.includes(' ')?`"${p}"`:p)+' ');
  }
});

// --- Xác minh submit bằng màn hình (buffer xterm thật) ---
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function tailLines(term,n){
  const b=term.buffer.active,L=[];
  for(let j=Math.max(0,b.length-n);j<b.length;j++){const l=b.getLine(j);L.push(l?l.translateToString(true):'')}
  return L;
}
// Vùng ô nhập của CLI = các dòng nằm giữa 2 đường kẻ cuối màn hình (Claude: ──── > text ────;
// Devin/khung hộp: ╭ … ╰). Không dựa vào con trỏ vì TUI (Ink) hay ẩn/đặt con trỏ chỗ khác.
const SEP=/^[\s│|]*(?:[─━═]{8,}|[╭╰┌└])/;
const norm=x=>x.replace(/[\s│|]+/g,'');
function composerRegion(term){
  const L=tailLines(term,40);
  let hi=-1,lo=-1;
  for(let i=L.length-1;i>=0;i--){if(SEP.test(L[i])){if(hi<0)hi=i;else{lo=i;break}}}
  if(lo<0||hi-lo>12)return null;
  return L.slice(lo+1,hi).join('\n');
}
function composerPending(term,frag){
  const reg=composerRegion(term);
  if(reg!=null)return /\[Pasted text/i.test(reg)||norm(reg).includes(norm(frag));
  const b=term.buffer.active;
  for(const y of [b.viewportY+b.cursorY,b.cursorY]){
    const l=b.getLine(y);
    if(l&&norm(l.translateToString(true)).includes(norm(frag)))return true;
  }
  return false;
}
// Enter bị CLI nuốt (đang bận / coi Enter là một phần của paste) → text còn nằm trong ô nhập của CLI.
// Chạy NGẦM: kiểm mỗi 0,4s; ô nhập còn chữ và màn hình đứng yên ~0,8s → bấm Enter hộ (cách nhau ≥1,2s).
// Lần gửi mới huỷ vòng kiểm cũ (token).
async function confirmSubmitted(id,term,prompt,c,tok){
  const frag=prompt.replace(/\s+/g,' ').trim().slice(-24);
  if(norm(frag).length<3)return true;
  const t0=Date.now();let snap='',stable=0,lastEnter=Date.now();
  await sleep(450);
  while(Date.now()-t0<90000){
    if(c.confirmTok!==tok)return true;
    if(!terms.has(id)||!composerPending(term,frag))return true;
    const s2=tailLines(term,14).join('\n');
    stable=s2===snap?stable+1:0;snap=s2;
    if(stable>=2&&Date.now()-lastEnter>=1200){api.input(id,'\r');lastEnter=Date.now();stable=0}
    await sleep(400);
  }
  return !composerPending(term,frag);
}

// Làm sạch: \r lẻ → xuống dòng, tab → 2 dấu cách, bỏ ký tự điều khiển (trước đây bị từ chối cả tin).
function clean(t){return t.replace(/\r\n?/g,'\n').replace(/\t/g,'  ').replace(/[\x00-\x08\x0b-\x1f\x7f]/g,'')}

async function sendPrompt(){
  const s=current();
  if(!s?.running||s.remote){notice(s?'Phiên chưa chạy — bấm ▶ Mở hoặc ↻ Resume.':'Chọn phiên trước.');return}
  const c=chatState(s.id),t=terms.get(s.id)?.term,value=$('draft').value;
  if(!t||c.waiting)return;
  const files=c.files.slice();
  let prompt=clean(value).trim();
  if(files.length)prompt=(prompt?prompt+'\n':'')+files.map(f=>f.path.includes(' ')?`"${f.path}"`:f.path).join(' ');
  if(!prompt)return;
  const bracketed=!!t.modes.bracketedPasteMode;
  if(prompt.includes('\n')&&!bracketed)prompt=prompt.replace(/\s*\n\s*/g,' '); // CLI không nhận paste nhiều dòng → gộp 1 dòng
  c.waiting=true;
  c.draft='';c.files=[];if(selected===s.id){$('draft').value='';autoGrow()}
  syncChat();
  try{
    await api.call('submit-prompt',s.id,prompt,bracketed);
    const tok=++c.confirmTok;
    notice('Đã gửi.');
    confirmSubmitted(s.id,t,prompt,c,tok).then(ok=>{
      if(c.confirmTok===tok&&!ok)notice('CLI đang bận lâu — yêu cầu nằm sẵn trong ô nhập của CLI, bấm Enter trong Terminal khi nó rảnh.');
    });
  }catch(e){
    notice(e.message);
    // gửi thất bại → trả lại chữ + ảnh (nếu người dùng chưa gõ gì mới)
    if(!c.draft){c.draft=value;if(selected===s.id){$('draft').value=value;autoGrow()}}
    if(!c.files.length)c.files=files;
  }finally{
    c.waiting=false;syncChat();
    if(selected===s.id)$('draft').focus();
  }
}
$('sendPrompt').onclick=sendPrompt;
$('draft').onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();sendPrompt()}
};
// Dán: có ảnh → đính kèm; có text → mặc định textarea.
$('draft').addEventListener('paste',e=>{
  const hasImg=[...(e.clipboardData?.items||[])].some(i=>i.type.startsWith('image/'));
  const t=e.clipboardData?.getData('text');
  if(hasImg&&!t){e.preventDefault();pasteImage().catch(()=>notice('Không đọc được ảnh trong clipboard.'))}
});
window.syncChat=syncChat;
