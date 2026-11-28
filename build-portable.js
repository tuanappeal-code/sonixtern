'use strict';
// Sonix Terminal — clean staging build, no Python / no native compile.
// Realtime console output AND full BUILD-LOG.txt; only reports SUCCESS when
// the EXE exists, version matches, and the native PTY smoke test passes.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const root=__dirname,version='3.0';
const files=['package.json','main.js','preload.js','cli.js','renderer.js','chat.js','quota.js','usage-ui.js','usage.js','remote.js','remote-client.js','index.html','style.css','assets'];
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
// Tên file theo version đầy đủ (vd 3.0.3) → bản đang chạy không bị đè; dữ liệu SonixTerminal-data dùng chung cùng thư mục.
const artifact=`SonixTerminal-${pkg.version}-Portable.exe`;
const out=path.join(root,`dist-${version}`),log=path.join(root,'BUILD-LOG.txt');

function say(s){const line=String(s);console.log(line);fs.appendFileSync(log,line+'\n')}
function run(exe,args,cwd,env=process.env){
  say('> '+exe+' '+args.join(' '));
  const r=cp.spawnSync(exe,args,{cwd,env,encoding:'utf8',maxBuffer:64*1024*1024,windowsHide:true,timeout:25*60*1000});
  for(const x of [r.stdout,r.stderr])if(x){process.stdout.write(x);fs.appendFileSync(log,x)}
  if(r.error||r.status!==0)throw Error(r.error?.message||`Exit code ${r.status}`);
}
function npm(args,cwd){run(process.env.ComSpec||'cmd.exe',['/d','/s','/c','npm.cmd '+args],cwd,{...process.env,npm_config_build_from_source:'false'})}

fs.writeFileSync(log,'Sonix clean build '+pkg.version+' '+new Date().toISOString()+'\n');
let stage;
try{
  if(process.platform!=='win32'||process.arch!=='x64')throw Error('Cần Node.js x64 trên Windows x64.');
  say('Node '+process.version+' / '+process.arch);
  for(const f of files)if(!fs.existsSync(path.join(root,f)))throw Error('Source missing: '+f);

  stage=fs.mkdtempSync(path.join(os.tmpdir(),'sonix30-'));
  say('Clean staging: '+stage);
  for(const f of files)fs.cpSync(path.join(root,f),path.join(stage,f),{recursive:true});
  for(const f of files.filter(x=>x.endsWith('.js')))run(process.execPath,['--check',f],stage);

  say('Installing clean dependencies (no Python / native compilation)...');
  npm('install --ignore-scripts --no-audit --no-fund --prefer-online --cache .npm-cache',stage);
  run(process.execPath,['-e',"require('bluebird');require('electron-builder');console.log('Builder dependencies OK')"],stage);
  // electron-builder tự tải Electron binary từ cache — node_modules/electron/dist không bắt buộc.
  for(const f of ['node_modules/@xterm/xterm/lib/xterm.js','node_modules/@xterm/addon-fit/lib/addon-fit.js','node_modules/@xterm/xterm/css/xterm.css','node_modules/node-pty/package.json','node_modules/electron/package.json']){
    if(!fs.existsSync(path.join(stage,f)))throw Error('Missing dependency: '+f);
  }
  // Kiểm tra nhanh lỗ hổng dependency (chỉ báo cáo, không tự sửa)
  try{npm('audit --omit=dev --audit-level=high',stage)}catch(e){say('npm audit: '+e.message)}

  say('Packaging Windows Portable...');
  npm('run dist',stage);

  const dist=path.join(stage,`dist-${version}`),exe=path.join(dist,artifact),unpacked=path.join(dist,'win-unpacked','Sonix Terminal.exe');
  if(!fs.existsSync(exe)||!fs.existsSync(unpacked))throw Error('Expected EXE missing from builder output.');

  // Smoke test: nạp node-pty đúng runtime Electron + spawn PTY vô hại.
  const check=path.join(stage,'check-native.cjs');
  fs.writeFileSync(check,`const p=require(${JSON.stringify(path.join(dist,'win-unpacked','resources','app.asar.unpacked','node_modules','node-pty'))});let seen=false;const t=p.spawn(process.env.ComSpec||'cmd.exe',['/d','/c','echo SONIX_NATIVE_OK'],{cols:80,rows:24,cwd:process.cwd(),env:process.env});t.onData(d=>{if(d.includes('SONIX_NATIVE_OK'))seen=true});t.onExit(()=>{console.log('PTY check: '+seen);process.exit(seen?0:1)});setTimeout(()=>{try{t.kill()}catch{}process.exit(1)},15000);`);
  run(unpacked,[check],stage,{...process.env,ELECTRON_RUN_AS_NODE:'1'});

  fs.mkdirSync(out,{recursive:true});
  const target=path.join(out,artifact);
  fs.copyFileSync(exe,target); // ghi đè thẳng — không tạo file .backup nữa
  // Dọn bản cũ: các SonixTerminal-*-Portable.exe khác + file .backup-* (bản đang chạy bị khoá thì để lại, báo ra)
  for(const f of fs.readdirSync(out)){
    if(f===artifact||!(/^SonixTerminal-.*-Portable\.exe$/i.test(f)||/\.backup-\d+$/.test(f)))continue;
    try{fs.rmSync(path.join(out,f));say('Đã xoá bản cũ: '+f)}catch{say('Bản cũ đang chạy, chưa xoá được: '+f)}
  }
  const hash=require('node:crypto').createHash('sha256').update(fs.readFileSync(target)).digest('hex');
  say('SHA-256: '+hash);
  say('SUCCESS: '+target);
  fs.rmSync(stage,{recursive:true,force:true});
}catch(e){
  say('BUILD FAILED: '+e.message);
  if(stage)say('Diagnostic staging retained: '+stage);
  say('See '+log);
  process.exitCode=1;
}
