'use strict';
// Sonix remote client — chạy trong cửa sổ SSH (Termius / OpenSSH) cùng tài khoản Windows.
//   node "%USERPROFILE%\.sonix-remote\remote-client.js"           → liệt kê phiên
//   node "%USERPROFILE%\.sonix-remote\remote-client.js" <id|stt>  → kết nối phiên
// Ctrl+] để rời phiên (detach, phiên tiếp tục chạy trên máy chính).
const net=require('node:net'),fs=require('node:fs'),path=require('node:path');
let cfg;
try{cfg=JSON.parse(fs.readFileSync(path.join(__dirname,'connection.json'),'utf8'))}
catch{console.error('Sonix Host chưa chạy. Mở Sonix Terminal trên máy chính trước.');process.exit(1)}
const arg=process.argv[2];
const byIndex=arg&&/^\d+$/.test(arg);
const socket=net.connect(cfg.port,'127.0.0.1');
let buf='',attached=false;
socket.setEncoding('utf8');
function send(o){socket.write(JSON.stringify(o)+'\n')}
function restore(){if(attached&&process.stdin.isTTY){try{process.stdin.setRawMode(false)}catch{}}process.stdin.pause()}
socket.on('connect',()=>send({token:cfg.token}));
socket.on('error',e=>{restore();console.error('Kết nối lỗi: '+e.message);process.exitCode=1});
socket.on('close',()=>{restore();if(attached)console.log('\r\n[Đã ngắt kết nối — phiên vẫn chạy trên máy chính]')});
socket.on('data',chunk=>{
  buf+=chunk.toString();
  let i;
  while((i=buf.indexOf('\n'))>=0){
    let m;try{m=JSON.parse(buf.slice(0,i))}catch{buf=buf.slice(i+1);continue}
    buf=buf.slice(i+1);
    if(m.type==='ready'){
      if(!arg||byIndex)send({type:'list'});
      else send({type:'attach',id:arg});
    }
    else if(m.type==='list'){
      if(byIndex){
        const s=m.sessions[+arg-1];
        if(s){send({type:'attach',id:s.id});continue}
        console.error('STT không hợp lệ.');
      }
      if(!m.sessions.length)console.log('Không có phiên đang chạy. Mở một phiên trên Sonix trước.');
      m.sessions.forEach((s,idx)=>console.log(`[${idx+1}] ${s.id}\n    ${s.agent} · ${s.name}\n    ${s.cwd}`));
      if(m.sessions.length)console.log('Kết nối: node remote-client.js <số thứ tự hoặc id>');
      socket.end();
    }
    else if(m.type==='attached'){
      attached=true;
      process.stdout.write('\x1b[2J\x1b[H'+m.history+'\r\n\x1b[90m— Sonix remote · Ctrl+] để rời phiên —\x1b[0m\r\n');
      if(process.stdin.isTTY)process.stdin.setRawMode(true);
      process.stdin.resume();
      resize();
    }
    else if(m.type==='output')process.stdout.write(m.data);
    else if(m.type==='error'){console.error(m.message);socket.end()}
    else if(m.type==='detached'){attached=false;socket.end()}
    else if(m.type==='exit'){console.log('\r\n[Phiên đã kết thúc trên máy chính]');socket.end()}
  }
});
function resize(){if(attached)send({type:'resize',cols:process.stdout.columns||80,rows:process.stdout.rows||24})}
process.stdout.on('resize',resize);
process.stdin.on('data',d=>{
  if(!attached)return;
  if(d.includes(29)){send({type:'detach'});restore();return}  // Ctrl+]
  send({type:'input',data:d.toString()});
});
process.stdin.on('end',()=>socket.end());
process.on('exit',restore);
