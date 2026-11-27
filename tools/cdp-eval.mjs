// CDP eval client: node tools/cdp-eval.mjs <port> "<js expr>"   or   node tools/cdp-eval.mjs <port> @file.js
// Node 26+ built-in WebSocket + fetch. Prints JSON result. Expression is wrapped in async IIFE.
import fs from 'node:fs';
const port=process.argv[2]||'9223';
let expr=process.argv[3];
if(expr?.startsWith('@'))expr=fs.readFileSync(expr.slice(1),'utf8');
const timeout=+(process.argv[4]||30000);
const targets=await fetch(`http://localhost:${port}/json/list`).then(r=>r.json());
const page=targets.find(t=>t.type==='page')||targets[0];
if(!page){console.error('no page');process.exit(1)}
const ws=new WebSocket(page.webSocketDebuggerUrl);
let id=0;const pend=new Map();
const send=(method,params={})=>new Promise((res,rej)=>{const i=++id;pend.set(i,{res,rej});ws.send(JSON.stringify({id:i,method,params}))});
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id).res(m.result??m.error);pend.delete(m.id)}};
await new Promise(r=>ws.onopen=r);
const wrapped=`(async()=>{${expr}})()`;
const r=await Promise.race([
  send('Runtime.evaluate',{expression:wrapped,returnByValue:true,awaitPromise:true}),
  new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),timeout))
]);
if(r?.exceptionDetails)console.log(JSON.stringify(r.exceptionDetails,null,1)?.slice(0,4000));
else console.log(JSON.stringify(r?.result?.value??r,null,1)?.slice(0,30000));
ws.close();process.exit(0);
