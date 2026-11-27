'use strict';
// Composer riêng phía dưới — cùng PTY gốc, không API, không phiên AI riêng.
// Enter gửi MỘT lần · Shift+Enter xuống dòng · Ctrl+V dán · IME an toàn.
const chatViews=new Map();
function chatState(id){if(!chatViews.has(id))chatViews.set(id,{draft:'',waiting:false});return chatViews.get(id)}

function syncChat(){
  if(!state)return;
  const s=current(),isAI=agent!=='powershell';
  $('composer').hidden=!isAI;
  const old=$('draft').dataset.session||'';
  if(old!==(s?.id||'')){$('draft').dataset.session=s?.id||'';$('draft').value=s?chatState(s.id).draft:''}
  const st=chatState(s?.id||'');
  const enabled=!!s?.running&&!s.remote&&!st.waiting;
  $('draft').disabled=!s||!!s.remote;
  $('sendPrompt').disabled=!enabled;
  $('pasteBtn').disabled=!s||!!s.remote;
  $('composerHint').textContent=
    s?.remote?'Termius đang điều khiển phiên — ngắt điện thoại để gửi từ máy tính.'
    :!s?.running?'Mở phiên trước khi gửi.'
    :'Enter gửi · Shift+Enter xuống dòng · Ctrl+V dán. Chỉ gửi khi CLI chờ yêu cầu; menu quyền thao tác trong Terminal.';
  if(window.paintUsageBand)window.paintUsageBand();
}

$('draft').oninput=()=>{
  if(selected)chatState(selected).draft=$('draft').value;
  const ta=$('draft');ta.style.height='auto';ta.style.height=Math.min(ta.scrollHeight,180)+'px';
};

// Chèn text vào vị trí con trỏ của composer
function insertText(t){
  const ta=$('draft'),a=ta.selectionStart??ta.value.length,b=ta.selectionEnd??ta.value.length;
  ta.value=ta.value.slice(0,a)+t+ta.value.slice(b);
  ta.selectionStart=ta.selectionEnd=a+t.length;
  ta.dispatchEvent(new Event('input'));ta.focus();
}
// Ảnh trong clipboard → main lưu PNG ra %TEMP% → chèn đường dẫn file (CLI đọc được path).
async function pasteImage(){
  const r=await api.call('clipboard-read-image');
  if(!r||!r.path)return false;
  insertText(r.path);
  notice('Đã đính kèm ảnh: '+r.path+' — gửi kèm yêu cầu.');
  return true;
}
// Ctrl+V hoạt động sẵn trong textarea; bổ sung nút Dán qua clipboard của main (đáng tin hơn navigator.clipboard trong file://).
$('pasteBtn').onclick=async()=>{
  try{
    const t=await api.call('clipboard-read');
    if(t){insertText(t);return}
    if(await pasteImage())return;
    notice('Clipboard trống hoặc không có văn bản/ảnh.');
  }catch(e){notice('Không đọc được clipboard: '+e.message)}
};

// --- Xác minh submit bằng màn hình (buffer xterm thật) ---
// Khi text còn nằm trong composer của CLI, con trỏ TUI nằm ngay trên dòng chứa đuôi text.
// Sau khi submit composer rỗng → con trỏ về đầu composer/placeholder → không còn fragment.
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function tailLines(term,n){
  const b=term.buffer.active,L=[];
  for(let j=Math.max(0,b.length-n);j<b.length;j++){const l=b.getLine(j);L.push(l?l.translateToString(true):'')}
  return L;
}
function composerPending(term,frag){
  const b=term.buffer.active;
  for(const y of [b.viewportY+b.cursorY,b.cursorY]){ // cursorY tùy phiên bản là viewport- hoặc buffer-relative
    const l=b.getLine(y);
    if(l&&l.translateToString(true).includes(frag))return true;
  }
  return false;
}
// Khi CLI bận, Enter bị bỏ qua — chờ màn hình TĨNH (~3s không đổi) rồi bấm Enter hộ → prompt tự chạy khi CLI rảnh.
async function confirmSubmitted(id,term,prompt){
  const frag=prompt.replace(/\s+/g,' ').trim().slice(-24);
  if(frag.length<4)return true;
  const t0=Date.now();let snap='',stable=0;
  while(Date.now()-t0<90000){
    if(!terms.has(id)||!composerPending(term,frag))return true;
    const s2=tailLines(term,12).join('\n');
    stable=s2===snap?stable+1:0;snap=s2;
    if(stable>=2){api.input(id,'\r');stable=0}
    await sleep(1500);
  }
  return !composerPending(term,frag);
}

async function sendPrompt(){
  const s=current();
  if(!s?.running||s.remote)return;
  const c=chatState(s.id),t=terms.get(s.id)?.term,value=$('draft').value;
  if(!t||!value.trim()||c.waiting)return;
  const prompt=value.replace(/\r\n/g,'\n');
  if(/[\x00-\x08\x0b-\x1f\x7f]/.test(prompt)){notice('Nội dung có ký tự điều khiển không hợp lệ.');return}
  const bracketed=!!t.modes.bracketedPasteMode;
  if(prompt.includes('\n')&&!bracketed){notice('CLI chưa hỗ trợ paste nhiều dòng. Gửi một dòng hoặc gõ trực tiếp trong Terminal.');return}
  c.waiting=true;syncChat();
  try{
    await api.call('submit-prompt',s.id,prompt,bracketed);
    if(c.draft===value||c.draft===prompt){c.draft='';if(selected===s.id)$('draft').value=''}
    notice('Đang xác nhận CLI nhận lệnh…');
    const ok=await confirmSubmitted(s.id,t,prompt);
    notice(ok?'Đã chuyển yêu cầu vào phiên (text + Enter một lần).'
      :'CLI đang bận lâu — yêu cầu nằm sẵn trong composer của CLI, bấm Enter trong Terminal khi nó rảnh.');
  }catch(e){
    notice(e.message); // giữ nguyên draft khi thất bại
  }finally{
    c.waiting=false;syncChat();
    if(selected===s.id)$('draft').focus();
  }
}
$('sendPrompt').onclick=sendPrompt;
$('draft').onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();sendPrompt()}
};
// Dán vào ô chat: text → mặc định textarea; ảnh/file → lưu temp rồi chèn đường dẫn (CLI đọc được).
$('draft').addEventListener('paste',e=>{
  const hasFile=(e.clipboardData?.files?.length||0)>0;
  const t=e.clipboardData?.getData('text');
  if(hasFile&&!t){
    e.preventDefault();
    pasteImage().catch(()=>notice('Không đọc được ảnh trong clipboard.'));
  }
  // có text → để textarea xử lý mặc định
});
window.syncChat=syncChat;
