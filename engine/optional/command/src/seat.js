// Only a same-tab reload gets a chance to reclaim a seat. A room code is
// public to invitees. The private resume credential never goes into a URL.
const name='wushan.command.v4.reload';
export function forgetSeat(){
 try{sessionStorage.removeItem(name)}catch{}
}
export function suspendSeat(room){
 if(!room?.token)return;
 try{
  const {code,team,token}=room;
  sessionStorage.setItem(name,JSON.stringify({code,team,token,until:Date.now()+60000}))
 }catch{}
}
export function savedSeat(){
 try{
  const raw=sessionStorage.getItem(name);if(!raw)return;
  const q=JSON.parse(raw);
  if(q&&/^[1-9]\d{5}$/.test(q.code)&&typeof q.code==='string'&&[0,1].includes(q.team)&&
    typeof q.token==='string'&&/^[\w-]{32}$/.test(q.token)&&q.until>Date.now()&&q.until<=Date.now()+60000)return q
 }catch{}
 forgetSeat()
}
