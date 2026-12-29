import {dist,diff} from './sim.js';
// Render only actors visible in the newer frame. Never interpolate a casualty,
// a concealed contact, a respawn or a major discontinuity between snapshots.
export function sampleView(previous,state,t){
    if(!previous||t>=1||state.time<=previous.time)return state;
    const u=state.u.map((b,i)=>{
     const a=previous.u[i];
     if(!a||a.dead||b.dead||a.hidden||b.hidden||dist(a,b)>3.2)return b;
     return {...b,priorFoot:a.foot,footTime:t,x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw:a.yaw+diff(b.yaw,a.yaw)*t,gun:a.gun+diff(b.gun,a.gun)*t}
    });
    const air=state.air?.map((b,i)=>{
     const a=previous.air?.[i];
     if(!a||a.i!==b.i||dist(a,b)>38)return b;
     return {...b,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t,yaw:a.yaw+diff(b.yaw,a.yaw)*t,bank:a.bank+(b.bank-a.bank)*t}
    });
    const sky=state.sky?.map(b=>{
     const a=previous.sky?.find(a=>a.i===b.i);
     return !a||dist(a,b)>38?b:{...b,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t,yaw:a.yaw+diff(b.yaw,a.yaw)*t,bank:a.bank+(b.bank-a.bank)*t}
    });
    return {...state,u,air,sky,time:previous.time+(state.time-previous.time)*t}
}
