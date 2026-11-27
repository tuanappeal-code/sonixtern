// E2E verify4 (bug that): devin DANG BAN -> gui prompt qua sendPrompt -> text vao composer
// nhung \r bi nuot -> confirmSubmitted phai phat hien pending -> cho tinh -> tu bam Enter.
const out={timeline:[],marks:[]};
function sleep(ms){return new Promise(r=>setTimeout(r,ms))}
function lines(t,n=14){const b=t.buffer.active,L=[];for(let j=Math.max(0,b.length-n);j<b.length;j++){const l=b.getLine(j);L.push(l?l.translateToString(true):'')}return L}
try{
  let s=state.sessions.find(x=>x.agent==='devin'&&x.running);
  if(!s){s=await sonix.call('create',{name:'E2E V4',agent:'devin',cwd:'H:\\CODE',mode:'manual'});await sonix.call('start',s.id,false)}
  selected=s.id;agent='devin';render();const t=ensure(s.id).term;
  for(let i=0;i<60;i++){await sleep(400);if(/Ask Devin|Guide Devin|Thinking/i.test(lines(t,25).join('\n')))break}
  await sleep(1000);
  out.marks.push('ready; pendingFrag truoc gui: '+composerPending(t,'PONG77'));
  // PROMPT 1: khien devin ban mot luc
  $('draft').value='Hay dem tu 1 den 15, moi so mot dong, roi tra loi DONE1';
  sendPrompt();
  out.marks.push('prompt1 sent');
  // cho toi khi thay Thinking
  let busy=false;
  for(let i=0;i<40&&!busy;i++){await sleep(500);if(/Thinking|Working|interrupt/i.test(lines(t,25).join('\n')))busy=true}
  out.marks.push('busy='+busy);
  if(!busy)return out;
  // PROMPT 2 trong luc ban — day la bug cua user
  const p2='PROBEMARK3 say READY2';
  $('draft').value=p2;
  const p=sendPrompt(); // async — theo doi trong khi cho
  const frag=p2.slice(-24);
  let submitted=false,firstPending=-1,fires=0;
  for(let i=0;i<70;i++){
    await sleep(1500);
    const pend=composerPending(t,frag);
    if(pend&&firstPending<0){firstPending=i;out.timeline.push('T+'+(i*1.5)+'s pending detected')}
    if(!pend&&firstPending>=0){submitted=true;out.timeline.push('T+'+(i*1.5)+'s SUBMITTED');break}
    if(!pend&&firstPending<0){out.timeline.push('T+'+(i*1.5)+'s not pending ngay tu dau?');submitted=true;break}
  }
  await p;
  out.timeline.push('sendPrompt resolved; notice='+$('notice').textContent);
  out.autoSubmitted=submitted;
  out.finalTail=lines(t,16).join('\n');
  out.sid=s.id;
}catch(e){out.error=String(e&&e.message||e)}
return out;
