'use strict';
// Panel "TOKEN LOCAL (JSONL)" — thống kê token ghi trong ~/.claude/projects.
// Nhãn rõ ràng: KHÔNG phải hạn mức thuê bao. Band hạn mức nằm trong quota.js.
(()=>{
let data,busy=false;
const panel=$('tokenPanel'),period=$('tokenPeriod');
const fmt=n=>n.toLocaleString('vi-VN');

function paint(){
  if(!data)return;
  const v=data.periods[period.value];
  panel.replaceChildren();
  const add=(tag,t)=>{const e=document.createElement(tag);e.textContent=t;panel.append(e)};
  add('span','Claude Code · dữ liệu JSONL local');
  if(!data.files||!v.requests){
    add('p','Không có bản ghi usage trong kỳ.');
  }else{
    add('strong',fmt(v.total)+' token ghi nhận');
    for(const [label,key] of [['Input mới','input_tokens'],['Output','output_tokens'],['Cache ghi','cache_creation_input_tokens'],['Cache đọc','cache_read_input_tokens'],['Lượt API ghi nhận','requests']]){
      add('small',label+': '+fmt(v[key]));
    }
  }
  add('small','Tất cả dự án local · '+data.files+' file · '+new Date(data.updated).toLocaleTimeString('vi-VN'));
  if(data.errors)add('small','Có '+data.errors+' lỗi đọc file; số liệu có thể thiếu.');
  if(data.badLines)add('small',data.badLines+' dòng JSONL hỏng đã bỏ qua.');
  add('p','Không phải hạn mức thuê bao — xem 5h/Week/Context qua nút "Đọc từ CLI" ở thanh dưới.');
}

async function refresh(force=false){
  if(busy)return;busy=true;
  try{data=await api.call('token-usage',force);paint()}
  catch(e){panel.textContent='Không đọc được usage local: '+e.message}
  finally{busy=false}
}
period.onchange=paint;
$('tokenRefresh').onclick=()=>refresh(true);
refresh();
setInterval(()=>refresh(),60000);
})();
