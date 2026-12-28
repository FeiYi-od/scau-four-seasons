// Distances are measured along the same surveyed lanes that the campus
// shuttle uses. Lateral error and vehicle heading are independent of the
// camera. Looking out a side window must not change the driving instruction.
type XZ=[number,number]
type Station={name:string;at:number[];via:XZ[]}
type Turn={at:number;angle:number}
const clamp=(n:number,l:number,h:number)=>Math.max(l,Math.min(n,h))
const dist=(p:XZ,q:XZ)=>Math.hypot(p[0]-q[0],p[1]-q[1])
const lerp=(p:XZ,q:XZ,t:number):XZ=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]
const point=(q:number[]):XZ=>[q[0],q[2]]
const deg=180/Math.PI
function between(a:XZ,b:XZ):XZ{return [b[0]-a[0],b[1]-a[1]]}
function angleOf([x,z]:XZ,[u,v]:XZ){return Math.atan2(x*v-z*u,x*u+z*v)*deg}
function turn(a:XZ,b:XZ,c:XZ){return angleOf(between(a,b),between(b,c))}

export function lane(stops:Station[],index:number){
 const station=stops[index],end=point(stops[index+1].at)
 const raw=[point(station.at),...station.via,end],path:XZ[]=[],metres:number[]=[],turns:Turn[]=[]
 // The stop interaction can finish before the centre of a platform.
 // Continue that approach into the next leg without declaring a detour.
 if(index){
   const prior=laneTail(stops[index-1],raw[0])
   raw.unshift(...prior)
 }
 let length=0
 function add(p:XZ){
   if(path.length){
     const step=dist(p,path[path.length-1])
     if(step<.001)return
     length+=step
   }
   path.push(p);metres.push(length)
 }
 add(raw[0])
 for(let i=1;i<raw.length-1;i++){
   const a=raw[i-1],b=raw[i],c=raw[i+1],angle=turn(a,b,c)
   const u=dist(a,b),v=dist(b,c),curve=Math.min(3.15,u*.43,v*.43)
   if(Math.abs(angle)<6||curve<.12){add(b);continue}
   const left=lerp(b,a,curve/u),right=lerp(b,c,curve/v)
   add(left)
   for(let k=1;k<=6;k++){
     const t=k/6
     add(lerp(lerp(left,b,t),lerp(b,right,t),t))
     if(k===3){
       const prev=turns.at(-1)
       // A junction is often surveyed with two short transitions.
       // Announce it once, at its entrance, not once on every bend.
       if(prev&&length-prev.at<19&&prev.angle*angle>0)prev.angle+=angle
       else turns.push({at:length,angle})
     }
   }
 }
 add(end)
 const bends=turns.filter(t=>Math.abs(t.angle)>=26)
 function at(d:number):XZ{
   if(d<=0)return path[0]
   if(d>=length)return end
   let low=0,high=path.length-1
   while(high>low+1){
     const i=(high+low)>>1
     if(metres[i]<d)low=i;else high=i
   }
   return lerp(path[low],path[high],(d-metres[low])/(metres[high]-metres[low]))
 }
 function locate(pos:number[],yaw:number,speed:number){
   const p=point(pos),forward:XZ=[-Math.sin(yaw),-Math.cos(yaw)]
   let along=0,gap=Infinity,near=path[0]
   for(let i=1;i<path.length;i++){
     const a=path[i-1],b=path[i],len=metres[i]-metres[i-1]
     const t=clamp(((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/(len*len),0,1)
     const q=lerp(a,b,t),off=dist(p,q)
     if(off<gap){gap=off;near=q;along=metres[i-1]+len*t}
   }
   const remain=length-along,radial=dist(p,end),inside=radial<17
   const heading=angleOf(between(at(along-2.6),at(along+2.6)),forward)
   const wrongWay=!inside&&Math.abs(heading)>116
   const offRoute=!inside&&gap>7.5
   const target=at(along+Math.max(11,Math.abs(speed)*1.5))
   const error=angleOf(forward,between(p,target))
   const next=bends.find(b=>b.at>=along-2.3)
   const until=next?Math.max(0,next.at-along):Infinity
   const direction=next?(next.angle<0?'左':'右')+(Math.abs(next.angle)<53?'弯':'转'):''
   const approach=inside||!offRoute&&!wrongWay&&remain<Math.max(36,17+speed*speed/6)
   const mark=Math.max(1,Math.round(until))
   const now=until<Math.max(6.8,Math.abs(speed)*.91)
   let cue='沿线直行',icon='↑',kind='straight'
   if(inside){cue='站内停稳';icon='P';kind='stop'}
   else if(offRoute){cue='偏离线路';icon='!';kind='off'}
   else if(wrongWay){cue='方向相反';icon='↶';kind='reverse'}
   else if(approach){cue='减速靠站';icon='P';kind='slow'}
   else if(until<=105){
     cue=(now?'现在':mark+' 米后')+direction
     icon=next.angle<0?'↰':'↱';kind=now?'turn':'soon'
   }else if(Math.abs(error)>22&&gap>=2.1){
     cue=error<0?'向左靠回车道':'向右靠回车道';icon=error<0?'↖':'↗';kind='align'
   }
   return {near,along,gap,remain,radial,inside,approach,offRoute,wrongWay,next,until,direction,cue,icon,kind,error,heading}
 }
 return {length,path,metres,bends,at,locate,end}
}
function laneTail(prev:Station,dst:XZ){
 const tail:XZ[]=[]
 let rest=19,end=dst
 for(const p of [...prev.via].reverse()){
   const len=dist(end,p)
   if(len>=rest){tail.unshift(lerp(end,p,rest/len));break}
   tail.unshift(p);rest-=len;end=p
 }
 return tail
}
