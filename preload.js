'use strict';
const {contextBridge,ipcRenderer,webUtils}=require('electron');
const CALLS=['state','folder','projects','create','start','stop','rename','remove','mode','remote','token-usage','submit-prompt','cli-status','clipboard-read','clipboard-read-image','clipboard-write','cli-sessions','cli-session-remove','cli-session-bind','transcript-read','session-stats','pick-images','image-thumb'];
contextBridge.exposeInMainWorld('sonix',{
  call:(key,...args)=>{
    if(!CALLS.includes(key))throw Error('Invalid action');
    return ipcRenderer.invoke(key,...args);
  },
  // Kéo-thả file vào composer: lấy đường dẫn thật (sandbox không có File.path)
  pathForFile:f=>{try{return webUtils.getPathForFile(f)||''}catch{return ''}},
  input:(id,data)=>ipcRenderer.send('input',id,data),
  resize:(id,c,r)=>ipcRenderer.send('resize',id,c,r),
  remoteChange:fn=>ipcRenderer.on('remote-change',()=>fn()),
  cliStatus:fn=>ipcRenderer.on('cli-status',(_,v)=>fn(v)),
  output:fn=>ipcRenderer.on('output',(_,id,data)=>fn(id,data)),
  exit:fn=>ipcRenderer.on('exit',(_,id)=>fn(id))
});
