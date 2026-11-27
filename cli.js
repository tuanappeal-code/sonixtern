'use strict';
// CLI detection: locates official claude/devin executables and versions.
// Prefers .exe over .cmd to avoid PowerShell script-policy issues.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');

const home=os.homedir();
const NATIVE_PATHS={
  claude:[
    path.join(home,'.claude','local','claude.exe'),
    path.join(home,'.claude','local','claude'),
    path.join(process.env.LOCALAPPDATA||'','Programs','claude','claude.exe'),
    path.join(process.env.LOCALAPPDATA||'','claude','claude.exe'),
    path.join(process.env.APPDATA||'','npm','claude.cmd'),
    path.join(process.env.APPDATA||'','npm','claude.exe'),
    'C:\\Program Files\\claude\\claude.exe'
  ],
  devin:[
    path.join(process.env.LOCALAPPDATA||'','devin','cli','bin','devin.exe'),
    path.join(process.env.APPDATA||'','npm','devin.cmd'),
    path.join(process.env.APPDATA||'','npm','devin.exe'),
    'C:\\Program Files\\devin\\devin.exe'
  ]
};

function* candidates(agent){
  // PATH scan first: .exe then .cmd (skip .ps1 — blocked by policy on many machines)
  for(const dir of String(process.env.PATH||'').split(path.delimiter)){
    if(!dir)continue;
    for(const ext of ['.exe','.cmd','.bat'])yield path.join(dir,agent+ext);
  }
  for(const p of NATIVE_PATHS[agent]||[])yield p;
}

function findExecutable(agent){
  if(agent==='powershell')return {found:true,path:'powershell.exe',kind:'system'};
  for(const p of candidates(agent)){
    try{if(p&&fs.statSync(p).isFile())return {found:true,path:p,kind:path.extname(p).slice(1)||'exe'}}catch{}
  }
  return {found:false};
}

function versionOf(file){
  return new Promise(resolve=>{
    let out='',done=false;
    const finish=v=>{if(!done){done=true;resolve(v)}};
    let child;
    try{
      const isCmd=/\.(cmd|bat)$/i.test(file);
      child=isCmd?cp.spawn('cmd.exe',['/d','/s','/c',`"${file}" --version`],{windowsHide:true})
                 :cp.spawn(file,['--version'],{windowsHide:true});
    }catch{return finish(null)}
    const killer=setTimeout(()=>{try{child.kill()}catch{};finish(null)},8000);
    child.stdout.on('data',d=>{out+=d;if(out.length>4096)finish(out)});
    child.stderr.on('data',d=>{out+=d;if(out.length>4096)finish(out)});
    child.on('error',()=>finish(null));
    child.on('close',()=>{clearTimeout(killer);finish(out)});
  }).then(raw=>{
    if(!raw)return null;
    const line=raw.split(/\r?\n/).map(l=>l.trim()).find(l=>l&&/\d/.test(l));
    return line?line.slice(0,120):null;
  });
}

let cache=null,cacheAt=0,pending=null;
async function detect(force){
  if(!force&&cache&&Date.now()-cacheAt<30000)return cache;
  if(pending)return pending;
  pending=(async()=>{
    const result={};
    for(const agent of ['claude','devin','powershell']){
      const f=findExecutable(agent);
      result[agent]={...f,version:f.found?await versionOf(f.path):null};
    }
    result.checked=Date.now();
    cache=result;cacheAt=Date.now();
    return result;
  })().finally(()=>pending=null);
  return pending;
}

module.exports={detect,findExecutable};
