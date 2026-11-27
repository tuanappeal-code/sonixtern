'use strict';
// Loopback-only remote broker. SSH user must be the same Windows account.
// Hardened: Windows ACL lockdown, client cap, exclusive attach, size/time limits.
const net=require('node:net'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),os=require('node:os'),cp=require('node:child_process');

const MAX_CLIENTS=8, LINE_LIMIT=1024*1024, INPUT_LIMIT=65536;

// POSIX modes are advisory on Windows; set a real user-only ACL via icacls.
function aclLockdown(target){
  try{
    cp.execFile('icacls.exe',[target,'/inheritance:r','/grant:r',`${os.userInfo().username}:(OI)(CI)F`],
      {windowsHide:true,timeout:10000},()=>{});
  }catch{}
}

module.exports=function broker({snapshot,live,notify}){
  const dir=path.join(os.homedir(),'.sonix-remote');
  try{fs.mkdirSync(dir,{recursive:true});aclLockdown(dir)}catch(e){console.error('Remote dir:',e.message)}
  const token=crypto.randomBytes(32).toString('hex');
  const clients=new Set();
  let ready=false,server;
  const send=(c,o)=>{if(!c.destroyed)c.write(JSON.stringify(o)+'\n')};

  server=net.createServer(c=>{
    if(clients.size>=MAX_CLIENTS){c.destroy();return}
    let buf='',auth=false;
    c.session=null;
    c.setEncoding('utf8');
    c.setTimeout(10000);
    c.on('timeout',()=>c.destroy());
    c.on('error',()=>{});
    c.on('close',()=>{
      clients.delete(c);
      if(c.session&&live.get(c.session)?.remote===c){live.get(c.session).remote=null;notify()}
    });
    c.on('data',chunk=>{
      buf+=chunk.toString();
      if(buf.length>LINE_LIMIT)return c.destroy();
      let i;
      while((i=buf.indexOf('\n'))>=0){
        let msg;
        try{msg=JSON.parse(buf.slice(0,i))}catch{return c.destroy()}
        buf=buf.slice(i+1);
        if(!auth){
          const tokBuf=msg&&typeof msg==='object'&&typeof msg.token==='string'?Buffer.from(msg.token):Buffer.alloc(0);
          if(tokBuf.length!==64||!crypto.timingSafeEqual(tokBuf,Buffer.from(token)))return c.destroy();
          auth=true;c.setTimeout(0);clients.add(c);send(c,{type:'ready'});continue;
        }
        if(msg.type==='list'){
          send(c,{type:'list',sessions:snapshot().sessions.filter(s=>s.running)});
        }else if(msg.type==='attach'&&!c.session){
          const rec=live.get(msg.id);
          if(!rec||rec.remote){send(c,{type:'error',message:'Phiên không chạy hoặc đã có thiết bị điều khiển.'});continue}
          c.session=msg.id;rec.remote=c;
          send(c,{type:'attached',history:rec.history||''});notify();
        }else if(c.session){
          const rec=live.get(c.session);
          if(!rec||rec.remote!==c)continue;
          if(msg.type==='input'&&typeof msg.data==='string'&&msg.data.length<INPUT_LIMIT){try{rec.term.write(msg.data)}catch{}}
          if(msg.type==='resize'&&Number.isInteger(msg.cols)&&Number.isInteger(msg.rows)&&msg.cols>0&&msg.cols<500&&msg.rows>0&&msg.rows<500){try{rec.term.resize(msg.cols,msg.rows)}catch{}}
          if(msg.type==='detach'){const p=live.get(c.session);if(p&&p.remote===c){p.remote=null;c.session=null;send(c,{type:'detached'});notify()}}
        }
      }
    });
  });
  server.on('error',e=>console.error('Remote broker:',e.message));
  const conn=path.join(dir,'connection.json');
  const writeConn=()=>{
    try{
      fs.writeFileSync(conn,JSON.stringify({port:server.address().port,token}));
      aclLockdown(conn);
      ready=true;
    }catch(e){console.error('Remote conn write:',e.message)}
  };
  server.listen(0,'127.0.0.1',()=>{
    try{fs.copyFileSync(path.join(__dirname,'remote-client.js'),path.join(dir,'remote-client.js'))}catch{}
    writeConn();
  });
  return {
    dir,
    retry:writeConn,
    get ready(){return ready},
    output(id,data){for(const c of clients)if(c.session===id)send(c,{type:'output',data})},
    exit(id){for(const c of clients)if(c.session===id){send(c,{type:'exit'});c.end()}},
    close(){for(const c of clients)c.destroy();server.close();try{fs.unlinkSync(path.join(dir,'connection.json'))}catch{}}
  };
};
