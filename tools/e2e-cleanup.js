// Cleanup: stop tat ca phien dang chay trong dev instance
const out={stopped:[]};
for(const s of state.sessions.filter(x=>x.running)){
  try{await sonix.call('stop',s.id);out.stopped.push(s.name)}catch(e){out.stopped.push(s.name+':ERR '+e.message)}
}
return out;
