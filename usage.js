'use strict';
// Đọc token usage LOCAL từ ~/.claude/projects/**/*.jsonl (dữ liệu Claude Code ghi trên máy).
// Đây KHÔNG phải hạn mức thuê bao — chỉ là thống kê token ghi nhận trong file local.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),readline=require('node:readline');
const fields=['input_tokens','output_tokens','cache_creation_input_tokens','cache_read_input_tokens'];
const DAY=86400000;

async function scan(root=path.join(process.env.CLAUDE_CONFIG_DIR||path.join(os.homedir(),'.claude'),'projects')){
  const rows=new Map();
  let files=0,errors=0,badLines=0;
  const now=Date.now(),cutoff=now-31*DAY;
  async function walk(dir){
    let entries;
    try{entries=await fs.promises.readdir(dir,{withFileTypes:true})}catch{errors++;return}
    for(const e of entries){
      const p=path.join(dir,e.name);
      if(e.isSymbolicLink())continue;
      if(e.isDirectory()){await walk(p);continue}
      if(!e.isFile()||!e.name.endsWith('.jsonl'))continue;
      try{
        const st=await fs.promises.stat(p);
        if(st.mtimeMs<cutoff)continue;
        files++;
        const stream=readline.createInterface({input:fs.createReadStream(p,{encoding:'utf8'}),crlfDelay:Infinity});
        for await(const line of stream){
          let r;try{r=JSON.parse(line)}catch{badLines++;continue}
          const m=r?.message,u=m?.usage,t=Date.parse(r?.timestamp);
          // Chống đếm trùng: cùng message.id xuất hiện nhiều lần khi streaming/subagent → lấy max mỗi field.
          if(r.type!=='assistant'||!u||!m.id||!Number.isFinite(t)||t<cutoff||!fields.some(k=>Number.isFinite(u[k])))continue;
          const id=m.id,old=rows.get(id);
          const vals=Object.fromEntries(fields.map(k=>[k,Number.isFinite(u[k])&&u[k]>=0?u[k]:0]));
          if(old)for(const k of fields)vals[k]=Math.max(vals[k],old.vals[k]);
          rows.set(id,{t:old?Math.min(old.t,t):t,vals});
        }
      }catch{errors++}
    }
  }
  await walk(root);
  const today=new Date();today.setHours(0,0,0,0);
  const periods={};
  for(const [key,start] of [['today',+today],['week',now-7*DAY],['month',now-30*DAY]]){
    const sum=Object.fromEntries(fields.map(k=>[k,0]));
    let requests=0;
    for(const r of rows.values()){
      if(r.t>=start&&r.t<=now){requests++;for(const k of fields)sum[k]+=r.vals[k]}
    }
    periods[key]={...sum,requests,total:fields.reduce((n,k)=>n+sum[k],0)};
  }
  return {periods,files,errors,badLines,updated:Date.now()};
}
module.exports={scan};
