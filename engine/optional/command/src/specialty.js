// Fictional game specialties. The same slot has the same role on both seats.
export const specialties=['步枪','侦察','工兵','救护','支援'];
export const benefits=['占领权重 +20%','观察范围 +20%','现场施工速度 +50%','脱战停留时救护附近伤员','压制恢复速度 +50%'];
export function spec(slot,r){
 if(r?.operation!=='siege')return -1;
 const j=slot%(4*r.brigades);
 return r.pace==='realism'?[0,1,2,0,3,4,0,1,4,0,2,3][j%12]:[0,1,2,3,0,4,1,2][j%8]
}
export const hasRole=(u,r,k)=>u.k===2&&spec(u.slot,r)===k;
export const unitRole=(u,r)=>u.k===2?specialties[spec(u.slot,r)]||'步兵':'车组';

// Non-combat duties fall back to the next living squad member on a casualty.
export const jobs=['步枪手','侦察员','工程兵','卫生员','支援手','通信员','班长'];
export function duty(u,j,r){
 if(!j)return 6;
 if(j===1)return 5;
 const k=spec(u.slot,r);
 if(j===2||j===3||j===4)return Math.max(0,k);
 return [1,2,3,4][j-5]||0
}
export function specialists(u,r,k,n){
 if(!u.men)return [];
 const a=u.men.filter(m=>m.hp>0);
 return a.filter(m=>duty(u,m.j,r)===k).concat(a.filter(m=>duty(u,m.j,r)!==k)).slice(0,n)
}
