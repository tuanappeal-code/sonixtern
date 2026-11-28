'use strict';
// Sonix Terminal 3.0 — Electron main process.
// Chỉ quản lý PTY + phiên + IPC; không có API proxy, không đọc credential.
const {app,BrowserWindow,ipcMain,dialog,Tray,Menu,clipboard,shell}=require('electron');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),os=require('node:os');
const pty=require('node-pty');
const cli=require('./cli');

const AGENTS=['claude','devin','powershell'];
const MODES=['manual','edit','auto','full'];
// manual = để CLI dùng mặc định của chính nó (không truyền cờ).
const PERMISSION_ARGS={
  claude:{manual:[],edit:['--permission-mode','acceptEdits'],auto:['--permission-mode','auto'],full:['--permission-mode','bypassPermissions']},
  devin:{manual:[],edit:['--permission-mode','accept-edits'],auto:['--permission-mode','smart'],full:['--permission-mode','dangerous']},
  powershell:{manual:[],edit:[],auto:[],full:[]}
};

let win,store,remote,tray,cliInfo;
const live=new Map();
let state={root:'H:\\CODE',sessions:[]};

// ---------- state: atomic write + corrupt-file quarantine ----------
function save(){
  try{
    const tmp=store+'.tmp';
    fs.writeFileSync(tmp,JSON.stringify(state,null,2));
    fs.renameSync(tmp,store);
  }catch(e){console.error('Không lưu được workspace:',e.message)}
}
function load(){
  let ok=false;
  try{state=JSON.parse(fs.readFileSync(store,'utf8'));ok=true}catch{}
  if(!ok){
    try{if(fs.existsSync(store))fs.renameSync(store,store+'.corrupt-'+Date.now())}catch{}
    state={root:'H:\\CODE',sessions:[]};
  }
  if(typeof state.root!=='string'||!state.root)state.root='H:\\CODE';
  state.sessions=(Array.isArray(state.sessions)?state.sessions:[]).filter(s=>s&&AGENTS.includes(s.agent));
}
function get(id){const s=state.sessions.find(x=>x.id===id);if(!s)throw Error('Không tìm thấy phiên');return s}
function snapshot(){return {...state,sessions:state.sessions.map(s=>({...s,running:live.has(s.id),remote:!!live.get(s.id)?.remote,seconds:s.seconds+(live.has(s.id)?Math.floor((Date.now()-live.get(s.id).start)/1000):0)}))}}

// ---------- CLI launch spec ----------
function argsFor(s,resume){
  const a=[...(PERMISSION_ARGS[s.agent]?.[s.mode]||[])];
  if(s.agent==='claude'){
    if(resume){
      if(s.cliSessionId&&/^[0-9a-f-]{8,}$/i.test(s.cliSessionId))a.push('--resume',s.cliSessionId);
      else a.push('--continue');
    }else{
      if(!s.cliSessionId)s.cliSessionId=crypto.randomUUID();
      a.push('--session-id',s.cliSessionId);
    }
  }else if(s.agent==='devin'&&resume){
    if(s.cliSessionId&&/^[a-zA-Z0-9_-]+$/.test(s.cliSessionId))a.push('--resume',s.cliSessionId);
    else a.push('--resume'); // picker tương tác chính thức của Devin CLI
  }
  return a;
}
function spawnSpec(s,resume){
  const args=argsFor(s,resume);
  if(s.agent==='powershell')return{file:'powershell.exe',args:['-NoLogo','-NoProfile']};
  // claude/devin là npm shim trên PATH → để cmd tự resolve (claude.cmd), tránh triệt để
  // lỗi định dạng ngoặc của cmd /c + node-pty. cmd /s giữ nguyên dòng lệnh.
  return{file:'cmd.exe',args:['/d','/s','/c',`${s.agent} ${args.join(' ')}`]};
}

// ---------- phiên cũ của CLI (lịch sử hội thoại chính thức) ----------
// Claude Code lưu hội thoại ở ~/.claude/projects/<slug>/<uuid>.jsonl
// slug: mọi ký tự không phải [A-Za-z0-9] → '-'   (H:\CODE → H--CODE)
function claudeProjectDir(cwd){
  const slug=cwd.replace(/[^a-zA-Z0-9]/g,'-');
  return path.join(process.env.CLAUDE_CONFIG_DIR||path.join(require('node:os').homedir(),'.claude'),'projects',slug);
}
async function claudeSessions(cwd){
  const dir=claudeProjectDir(cwd),out=[];
  let files;
  try{files=await fs.promises.readdir(dir)}catch{return out}
  for(const f of files){
    if(!f.endsWith('.jsonl'))continue;
    const p=path.join(dir,f);
    try{
      const st=await fs.promises.stat(p);
      if(!st.isFile())continue;
      // đọc ~24KB đầu để lấy message user đầu tiên làm tiêu đề
      const fd=await fs.promises.open(p,'r');
      const buf=Buffer.alloc(24576);const {bytesRead}=await fd.read(buf,0,24576,0);await fd.close();
      let title='';
      for(const line of buf.toString('utf8',0,bytesRead).split('\n')){
        let r;try{r=JSON.parse(line)}catch{continue}
        if(r.type==='summary'&&r.summary){title=r.summary;break}
        if(r.type==='user'&&r.message){
          const c=r.message.content;
          const txt=typeof c==='string'?c:(Array.isArray(c)?c.map(x=>x?.text||'').join(' '):'');
          if(txt&&txt.trim()&&!txt.startsWith('<')){title=txt.trim().replace(/\s+/g,' ').slice(0,80);break}
        }
      }
      const cx=await claudeCtx(p,65536);
      out.push({id:f.replace(/\.jsonl$/,''),title:title||'(không tiêu đề)',mtime:st.mtimeMs,size:st.size,ctx:cx?.ctx||0,max:cx?.max||200000});
    }catch{}
  }
  return out.sort((a,b)=>b.mtime-a.mtime).slice(0,60);
}
// Dung lượng ngữ cảnh của một hội thoại Claude = usage của lượt trả lời cuối
// (input + cache đọc + cache ghi) — cùng cách CLI tính /context. Chỉ đọc đuôi file.
async function claudeCtx(file,tail=262144){
  let fd;
  try{
    fd=await fs.promises.open(file,'r');
    const st=await fd.stat(),len=Math.min(tail,st.size),buf=Buffer.alloc(len);
    await fd.read(buf,0,len,st.size-len);
    const lines=buf.toString('utf8').split('\n');
    let turns=0;
    for(const ln of lines)if(ln.includes('"type":"user"'))turns++;
    for(let i=lines.length-1;i>=0;i--){
      const ln=lines[i];if(!ln.includes('"usage"'))continue;
      let r;try{r=JSON.parse(ln)}catch{continue}
      const u=r?.message?.usage;if(!u)continue;
      const ctx=(u.input_tokens||0)+(u.cache_read_input_tokens||0)+(u.cache_creation_input_tokens||0);
      const model=String(r.message.model||'');
      const max=/\[1m\]|1m/i.test(model)||ctx>200000?1000000:200000;
      return{ctx,max,model,size:st.size,mtime:st.mtimeMs,turns};
    }
    return{ctx:0,max:200000,model:'',size:st.size,mtime:st.mtimeMs,turns};
  }catch{return null}
  finally{try{await fd?.close()}catch{}}
}
ipcMain.handle('session-stats',async()=>{
  const out={};
  for(const s of state.sessions){
    if(s.agent==='claude'&&s.cliSessionId){
      out[s.id]=await claudeCtx(path.join(claudeProjectDir(s.cwd),s.cliSessionId+'.jsonl'));
    }else if(s.agent==='devin'&&s.cliSessionId){
      try{const st=await fs.promises.stat(path.join(process.env.APPDATA||'', 'devin','cli','transcripts',s.cliSessionId+'.json'));out[s.id]={size:st.size,mtime:st.mtimeMs}}catch{}
    }
  }
  return out;
});
// Ảnh đính kèm: thumbnail nhỏ dạng data URL để xem trước trong composer.
function thumbOf(p){
  try{const {nativeImage}=require('electron');const im=nativeImage.createFromPath(p);if(im.isEmpty())return null;return im.resize({height:96}).toDataURL()}catch{return null}
}
const IMG_EXT=/\.(png|jpe?g|gif|webp|bmp)$/i;
ipcMain.handle('pick-images',async()=>{
  const r=await dialog.showOpenDialog(win,{title:'Đính kèm ảnh',properties:['openFile','multiSelections'],filters:[{name:'Ảnh',extensions:['png','jpg','jpeg','gif','webp','bmp']}]});
  if(r.canceled)return[];
  return r.filePaths.filter(p=>IMG_EXT.test(p)).slice(0,10).map(p=>({path:p,thumb:thumbOf(p)}));
});
ipcMain.handle('image-thumb',(_,p)=>{
  if(typeof p!=='string'||!IMG_EXT.test(p)||!fs.existsSync(p))return null;
  return{path:p,thumb:thumbOf(p)};
});
// Devin: liệt kê bằng TUI `devin list` (nguồn chính thức của CLI), quét màn hình rồi đóng.
function parseDevinList(buf){
  const plain=buf.replace(/\x1b\[[0-9;?]*[a-zA-Z]|\x1b\][^\x07]*\x07|\x1b[()][0-9A-B]|\x1b[=>]/g,'').replace(/\r/g,'\n');
  const out=[],seen=new Set();
  for(const line of plain.split('\n')){
    const m=line.match(/^\s*[❭·•*›\s]?\s*(.{4,100}?)\s{2,}([a-z]+(?:-[a-z]+)+)\s{2,}\S*\s+.{0,24}?(just now|\d+\s*[smhdwy]\s*ago)/);
    if(m&&!seen.has(m[2])){seen.add(m[2]);out.push({id:m[2],title:m[1].replace(/[•❭·⣀]/g,'').trim(),when:m[3],mtime:0,size:0})}
  }
  return out.slice(0,40);
}
function devinSessions(cwd){
  return new Promise(resolve=>{
    const found=(cliInfo&&cliInfo.devin?.found)?cliInfo.devin:cli.findExecutable('devin');
    if(!found?.found)return resolve([]);
    let buf='',done=false;
    const finish=v=>{if(done)return;done=true;resolve(v)};
    let t;
    try{t=pty.spawn(found.path,['list'],{name:'xterm-256color',cols:130,rows:44,cwd:cwd||state.root,env:{...process.env}})}
    catch{return resolve([])}
    t.onData(d=>{buf+=d});
    setTimeout(()=>{try{t.write('q')}catch{}},3000);
    setTimeout(()=>{try{t.write('\x1b')}catch{}},3600);
    setTimeout(()=>{try{t.kill()}catch{};finish(parseDevinList(buf))},5200);
    setTimeout(()=>finish(parseDevinList(buf)),9000);
  });
}
ipcMain.handle('cli-sessions',async(_,id)=>{
  const s=get(id);
  if(s.agent==='claude')return {agent:'claude',sessions:await claudeSessions(s.cwd)};
  if(s.agent==='devin')return {agent:'devin',sessions:await devinSessions(s.cwd)};
  return {agent:s.agent,sessions:[]};
});
ipcMain.handle('cli-session-remove',async(_,id,sid)=>{
  const s=get(id);
  if(!/^[a-zA-Z0-9_-]+$/.test(String(sid)))throw Error('ID phiên không hợp lệ');
  if(s.agent==='claude'){
    const dir=claudeProjectDir(s.cwd),file=path.join(dir,sid+'.jsonl');
    if(path.dirname(file)!==dir)throw Error('Đường dẫn không hợp lệ');
    await fs.promises.unlink(file);
    try{const sub=path.join(dir,sid);const st=await fs.promises.stat(sub);if(st.isDirectory())await fs.promises.rm(sub,{recursive:true,force:true})}catch{}
    return true;
  }
  if(s.agent==='devin'){
    const found=(cliInfo&&cliInfo.devin?.found)?cliInfo.devin:cli.findExecutable('devin');
    if(!found?.found)throw Error('Không tìm thấy devin CLI');
    return await new Promise((resolve,reject)=>{
      let out='',done=false;
      const stripAnsi=x=>x.replace(/\x1b\[[0-9;?]*[a-zA-Z]|\x1b\][^\x07]*\x07|\x1b[()][0-9A-B]|\x1b[=>]/g,'');
      // --force bỏ qua prompt xác nhận; cwd=s.cwd vì devin session là per-directory
      const t=pty.spawn(found.path,['rm','--force',sid],{name:'xterm-256color',cols:100,rows:30,cwd:s.cwd||state.root,env:{...process.env}});
      t.onData(d=>{out+=d});
      t.onExit(({exitCode})=>{if(done)return;done=true;
        const plain=stripAnsi(out);
        if(exitCode===0&&!/not found|no session|error/i.test(plain))resolve(true);
        else reject(Error(plain.trim().split('\n').filter(Boolean).slice(-2).join(' ').slice(0,160)||`devin rm thoát mã ${exitCode}`));
      });
      setTimeout(()=>{if(!done){done=true;try{t.kill()}catch{};reject(Error('devin rm quá thời gian — thử lại.'))}},12000);
    });
  }
  throw Error('Agent không hỗ trợ xóa phiên');
});
// start với resume vào một phiên CLI cụ thể
ipcMain.handle('cli-session-bind',(_,id,sid)=>{
  const s=get(id);
  if(!['claude','devin'].includes(s.agent))throw Error('Agent không hỗ trợ');
  if(!/^[a-zA-Z0-9_-]+$/.test(String(sid)))throw Error('ID phiên không hợp lệ');
  s.cliSessionId=sid;save();return true;
});

// ---------- transcript thật của CLI: Devin transcripts/*.json · Claude projects/*.jsonl ----------
// TUI chỉ vẽ phần vừa màn hình — lịch sử nằm trong file, không cuộn được trong terminal.
ipcMain.handle('transcript-read',async(_,id)=>{
  const s=get(id);const MAX=160;
  if(s.agent==='devin'){
    const dir=path.join(process.env.APPDATA||path.join(require('node:os').homedir(),'AppData','Roaming'),'devin','cli','transcripts');
    let sid=s.cliSessionId,note=null;
    if(!sid){ // phiên chưa bind — đoán transcript mới nhất (thường là phiên đang chạy)
      try{
        let bm=0;for(const f of await fs.promises.readdir(dir)){if(!f.endsWith('.json'))continue;const st=await fs.promises.stat(path.join(dir,f));if(st.mtimeMs>bm){bm=st.mtimeMs;sid=f.replace(/\.json$/,'')}}
        if(sid)note='Phiên chưa có ID — hiển thị transcript mới nhất: '+sid;
      }catch{}
    }
    if(!sid)return{entries:[],note:'Không tìm thấy transcript Devin nào.'};
    try{
      const j=JSON.parse(await fs.promises.readFile(path.join(dir,sid+'.json'),'utf8'));
      const steps=Array.isArray(j.steps)?j.steps:[];
      const entries=steps.filter(x=>['user','agent','assistant'].includes(x?.source))
        .map(x=>({who:x.source==='user'?'user':'agent',time:x.timestamp,text:String(x.message||'').slice(0,4000)}));
      return{entries:entries.slice(-MAX),note};
    }catch(e){return{entries:[],note:'Không đọc được transcript Devin: '+e.message}}
  }
  if(s.agent==='claude'){
    if(!s.cliSessionId)return{entries:[],note:'Phiên Claude chưa có ID hội thoại.'};
    let lines;
    try{lines=(await fs.promises.readFile(path.join(claudeProjectDir(s.cwd),s.cliSessionId+'.jsonl'),'utf8')).split('\n')}
    catch{return{entries:[],note:'Chưa có file lịch sử Claude cho phiên này.'}}
    const out=[];
    for(const ln of lines){
      let r;try{r=JSON.parse(ln)}catch{continue}
      const c=r?.message?.content;
      const t=typeof c==='string'?c:(Array.isArray(c)?c.map(x=>x?.text||'').filter(Boolean).join('\n'):'');
      if((r.type==='user'||r.type==='assistant')&&t.trim()&&!t.trim().startsWith('<'))
        out.push({who:r.type==='user'?'user':'agent',time:r.timestamp,text:t.slice(0,4000)});
    }
    return{entries:out.slice(-MAX)};
  }
  return{entries:[],note:'PowerShell không có transcript.'};
});

// ---------- submit: chờ output lắng (adaptive) rồi mới gửi Enter MỘT lần ----------
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function waitForQuiet(rec,{quiet=220,min=300,max=6000}={}){
  return new Promise(resolve=>{
    const t0=Date.now();
    (function poll(){
      const elapsed=Date.now()-t0,silence=Date.now()-rec.lastOutputAt;
      if((elapsed>=min&&silence>=quiet)||elapsed>=max)return resolve(elapsed<max);
      setTimeout(poll,40);
    })();
  });
}

// ---------- app ----------
const gotLock=app.requestSingleInstanceLock();
if(!gotLock)app.exit(0);
app.on('second-instance',()=>{if(win){win.show();win.focus()}});

app.whenReady().then(async()=>{
  const portableDir=process.env.PORTABLE_EXECUTABLE_DIR;
  const dataDir=portableDir?path.join(portableDir,'SonixTerminal-data'):app.getPath('userData');
  fs.mkdirSync(dataDir,{recursive:true});
  store=path.join(dataDir,'workspace.json');
  load();
  const APPID='com.sonix.terminal';
  app.setAppUserModelId(APPID);

  win=new BrowserWindow({
    icon:path.join(__dirname,'assets/icon.png'),
    title:`Sonix Terminal ${app.getVersion()}`,
    width:1360,height:860,minWidth:900,minHeight:560,
    backgroundColor:'#0d1117',show:false,
    webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false}
  });
  win.once('ready-to-show',()=>win.show());
  // Ghim taskbar: bản portable chạy từ thư mục Temp ngẫu nhiên → ghim trỏ vào exe tạm (mất khi thoát).
  // Chỉ cho Windows biết lệnh mở lại = file portable thật + icon nằm cố định cạnh dữ liệu.
  const exeFile=process.env.PORTABLE_EXECUTABLE_FILE;
  if(process.platform==='win32'&&exeFile){
    try{
      const ico=path.join(dataDir,'icon.ico');
      fs.copyFileSync(path.join(__dirname,'assets/icon.ico'),ico);
      win.setAppDetails({appId:APPID,appIconPath:ico,appIconIndex:0,relaunchCommand:`"${exeFile}"`,relaunchDisplayName:'Sonix Terminal'});
      const lnk=path.join(app.getPath('appData'),'Microsoft','Windows','Start Menu','Programs','Sonix Terminal.lnk');
      shell.writeShortcutLink(lnk,fs.existsSync(lnk)?'replace':'create',{target:exeFile,cwd:path.dirname(exeFile),icon:ico,iconIndex:0,appUserModelId:APPID,description:'Sonix Terminal'});
    }catch(e){console.error('pin setup',e)}
  }
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',e=>e.preventDefault());
  Menu.setApplicationMenu(null);
  win.loadFile('index.html');

  remote=require('./remote')({snapshot,live,notify:()=>{if(!win.isDestroyed())win.webContents.send('remote-change')}});
  cli.detect().then(v=>{cliInfo=v;if(!win.isDestroyed())win.webContents.send('cli-status',v)});

  tray=new Tray(path.join(__dirname,'assets/icon.png'));
  tray.setToolTip('Sonix Terminal '+app.getVersion());
  tray.setContextMenu(Menu.buildFromTemplate([
    {label:'Mở Sonix',click:()=>win.show()},
    {label:'Thoát và dừng mọi phiên',click:()=>{
      if(dialog.showMessageBoxSync(win,{type:'warning',buttons:['Hủy','Thoát'],defaultId:0,cancelId:0,message:'Dừng tất cả phiên đang chạy?'})===1){app.closing=true;app.quit()}
    }}
  ]));
  tray.on('double-click',()=>win.show());
  win.on('close',e=>{if(!app.closing){e.preventDefault();win.hide()}});
});

app.on('before-quit',()=>{
  app.closing=true;
  for(const [id,p] of live){
    try{get(id).seconds+=Math.floor((Date.now()-p.start)/1000)}catch{}
    live.delete(id);try{p.term.kill()}catch{}
  }
  if(store)save();
  remote?.close();
});
app.on('window-all-closed',()=>app.quit());

// ---------- IPC ----------
ipcMain.handle('state',()=>snapshot());
ipcMain.handle('remote',()=>{if(remote&&!remote.ready)remote.retry?.();return{ready:remote?.ready,dir:remote?.dir}});
ipcMain.handle('cli-status',(_,force)=>force?cli.detect(true).then(v=>(cliInfo=v,v)):cliInfo?cliInfo:cli.detect().then(v=>(cliInfo=v,v)));
ipcMain.handle('clipboard-read',()=>clipboard.readText());
// Ảnh trong clipboard → lưu PNG vào %TEMP%\sonix-clips → trả đường dẫn để chèn vào composer (CLI đọc file path)
ipcMain.handle('clipboard-read-image',async()=>{
  const img=clipboard.readImage();
  if(img.isEmpty())return null;
  const dir=path.join(os.tmpdir(),'sonix-clips');
  await fs.promises.mkdir(dir,{recursive:true});
  const p=path.join(dir,`img-${Date.now()}.png`);
  await fs.promises.writeFile(p,img.toPNG());
  return {path:p,bytes:img.toPNG().length,thumb:img.resize({height:96}).toDataURL()};
});
ipcMain.handle('clipboard-write',(_,text)=>{if(typeof text==='string'&&text.length<=100000)clipboard.writeText(text)});
ipcMain.handle('folder',async()=>{
  const r=await dialog.showOpenDialog(win,{properties:['openDirectory']});
  if(!r.canceled){state.root=r.filePaths[0];save()}
  return snapshot();
});
ipcMain.handle('projects',()=>{
  try{return fs.readdirSync(state.root,{withFileTypes:true}).filter(x=>x.isDirectory()&&!x.isSymbolicLink()).map(x=>x.name)}
  catch{return[]}
});
ipcMain.handle('create',(_,d)=>{
  if(!d||!AGENTS.includes(d.agent)||!MODES.includes(d.mode))throw Error('Cấu hình không hợp lệ');
  const cwd=fs.realpathSync(String(d.cwd));
  if(!fs.statSync(cwd).isDirectory())throw Error('Thư mục không hợp lệ');
  const root=fs.realpathSync(state.root);
  const rel=path.relative(root,cwd);
  if((rel==='..'||rel.startsWith('..'+path.sep))||path.isAbsolute(rel))throw Error('Ngoài workspace');
  const s={id:crypto.randomUUID(),name:String(d.name||'').slice(0,100)||d.agent,agent:d.agent,cwd,mode:d.mode,created:Date.now(),seconds:0,starts:0,cliSessionId:null};
  state.sessions.push(s);save();return s;
});
ipcMain.handle('start',(_,id,resume)=>{
  const s=get(id);
  if(live.has(id))return{started:false,reason:'running'};
  if(s.mode==='full'&&dialog.showMessageBoxSync(win,{type:'warning',buttons:['Hủy','Cho phép toàn quyền'],defaultId:0,cancelId:0,message:'AI có thể sửa hoặc xóa file ngoài dự án. Chỉ tiếp tục nếu bạn tin tưởng source.'})!==1)return{started:false,reason:'declined'};
  const spec=spawnSpec(s,!!resume);
  const term=pty.spawn(spec.file,spec.args,{name:'xterm-256color',cols:100,rows:30,cwd:s.cwd,env:{...process.env}});
  const rec={term,start:Date.now(),history:'',remote:null,lastOutputAt:Date.now(),submitting:false};
  live.set(id,rec);
  s.starts++;save();
  term.onData(data=>{
    rec.lastOutputAt=Date.now();
    rec.history=(rec.history+data).slice(-250000);
    remote?.output(id,data);
    if(!win.isDestroyed())win.webContents.send('output',id,data);
  });
  term.onExit(()=>{
    if(live.get(id)!==rec)return;
    remote?.exit(id);live.delete(id);
    s.seconds+=Math.floor((Date.now()-rec.start)/1000);save();
    if(!win.isDestroyed())win.webContents.send('exit',id);
  });
  return{started:true};
});
ipcMain.handle('stop',(_,id)=>{const p=live.get(id);if(p)p.term.kill()});
ipcMain.handle('rename',(_,id,name)=>{get(id).name=String(name).slice(0,100);save()});
ipcMain.handle('remove',(_,id)=>{if(live.has(id))throw Error('Dừng phiên trước');state.sessions=state.sessions.filter(x=>x.id!==id);save()});
ipcMain.handle('mode',(_,id,mode)=>{
  if(live.has(id))throw Error('Dừng phiên trước');
  if(!MODES.includes(mode))throw Error('Mode không hợp lệ');
  get(id).mode=mode;save();
});
ipcMain.on('input',(_,id,data)=>{if(typeof data==='string'&&!live.get(id)?.remote){try{live.get(id)?.term.write(data)}catch{}}});
ipcMain.on('resize',(_,id,c,r)=>{const p=live.get(id);if(p&&!p.remote&&Number.isInteger(c)&&Number.isInteger(r)&&c>0&&r>0&&c<500&&r<500){try{p.term.resize(c,r)}catch{}}});

let usageCache,usagePending;
ipcMain.handle('token-usage',(_,force)=>{
  if(usagePending)return usagePending;
  if(!force&&usageCache&&Date.now()-usageCache.updated<60000)return usageCache;
  usagePending=require('./usage').scan().then(v=>usageCache=v).finally(()=>usagePending=null);
  return usagePending;
});

// Gửi một yêu cầu tới PTY rồi Enter ĐÚNG MỘT LẦN.
// - bracketed (CLI bật bracketed paste): đóng gói paste → composer nhận text → chờ lắng → '\r'.
// - không bracketed: "gõ" theo cụm 16 ký tự để tránh bộ lọc paste-burst → chờ lắng → '\r'.
// Chờ lắng = không có output PTY ≥220ms (min 300ms, tối đa 6s) — thay cho delay cố định 750/1500ms của V2.8
// vốn khiến '\r' tới quá sớm, bị CLI nuốt vào composer → phải Enter lần hai.
ipcMain.handle('submit-prompt',async(_,id,text,bracketed)=>{
  const rec=live.get(id);
  if(!rec||rec.remote||rec.submitting)throw Error('Phiên không sẵn sàng hoặc Termius đang điều khiển.');
  if(typeof text!=='string'||!text.trim()||text.length>100000||/[\x00-\x08\x0b-\x1f\x7f]/.test(text))throw Error('Nội dung không hợp lệ hoặc quá dài.');
  const multi=text.includes('\n');
  if(multi&&!bracketed)throw Error('CLI chưa hỗ trợ paste nhiều dòng. Gửi một dòng hoặc dùng Terminal.');
  rec.submitting=true;
  try{
    if(bracketed){
      const body=text.replace(/\n/g,'\r');
      rec.term.write('\x1b[200~');
      for(let i=0;i<body.length;i+=4096){rec.term.write(body.slice(i,i+4096));if(i+4096<body.length)await sleep(5)}
      rec.term.write('\x1b[201~');
    }else{
      for(let i=0;i<text.length;i+=16){rec.term.write(text.slice(i,i+16));if(i+16<text.length)await sleep(14)}
    }
    // ≥500ms sau paste: Enter tới quá sát bị TUI coi là một phần của paste (xuống dòng) → tin "không sang"
    await waitForQuiet(rec,{min:500,max:2500}); // CLI bận → không chờ lâu; \r có thể bị nuốt, renderer sẽ retry theo màn hình
    if(live.get(id)!==rec||rec.remote)throw Error('Phiên đã thay đổi; kiểm tra Terminal trước khi gửi lại.');
    rec.term.write('\r');
    await waitForQuiet(rec,{quiet:120,min:0,max:1200});
    return{delivered:true};
  }finally{rec.submitting=false}
});
