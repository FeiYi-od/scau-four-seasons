import * as T from 'three';
const key=(x,z)=>Math.round(x*10)*65536+Math.round(z*10);
// The campus engine streams a different set of instance indices on each
// camera move. Match world roots instead, including reflections and LODs.
export function fallingTrees(view,P){
 const woods=view.landscape?.woods;
 if(!woods?.populate||!P.armour)return Object.assign(()=>{},{dispose(){}});
 const original=woods.populate,falls=new Map(),matrix=new T.Matrix4(),pivot=new T.Matrix4();
 const axis=new T.Vector3(),origin=new T.Vector3(),size=new T.Vector3(),q=new T.Quaternion();
 let now=0,last=-1,rows=[],changed=false;
 const log=new T.InstancedMesh(new T.CylinderGeometry(.09,.15,1,7),
  new T.MeshLambertMaterial({color:0x624831}),256);
 log.name='WS · fallen trunks';log.frustumCulled=false;log.count=0;log.visible=false;
 view.scene.add(log);
 function apply(list){
  for(const {p,wood,i,base} of list){
   const age=Math.max(0,now-p.at),t=Math.min(1,age/.92),fade=Math.max(.00001,1-Math.max(0,age-.88)*1.6);
   axis.set(Math.cos(p.angle),0,-Math.sin(p.angle));
   // Rotate about the foot of the trunk, keeping the shared leaf and
   // trunk matrices in sync. Settle into a short broken stem afterwards.
   pivot.makeRotationAxis(axis,1.46*t*t);
   matrix.copy(base);origin.setFromMatrixPosition(base);
   matrix.premultiply(pivot).setPosition(origin);
   size.set(fade,fade,fade);matrix.scale(size);
   wood.setMatrixAt(i,matrix);wood.instanceMatrix.needsUpdate=true
  }
 }
 woods.populate=function(groups,...args){
  const n=original.call(this,groups,...args),list=[];
  if(falls.size)for(const {wood} of groups){
   const a=wood.instanceMatrix.array;
   for(let i=0;i<wood.count;i++){
    const j=i*16,p=falls.get(key(a[j+12],a[j+14]));
    if(!p||Math.abs(p.x-a[j+12])>.08||Math.abs(p.z-a[j+14])>.08)continue;
    list.push({wood,i,p,base:new T.Matrix4().fromArray(a,j)})
   }
  }
  if(groups===woods.model)rows=list;
  if(list.length)apply(list);
  return n
 };
 function update(rig,game,reset){
  const s=game.s,events=s.felled||[];
  now=s.time;
  const rebuild=reset||last>now||falls.size!==events.length||
    (events.length&&events.at(-1).at!==lastEvent);
  last=now;
  if(rebuild){
   lastEvent=events.at(-1)?.at;
   falls.clear();rows=[];
   for(const e of events)falls.set(key(e.x,e.z),e);
   woods.last.x=Infinity;changed=true
  }else if(rows.length&&changed){
   apply(rows);changed=rows.some(v=>now<v.p.at+1.7)
  }
  log.count=0;
  if(rig.d<215)for(const p of falls.values()){
   if(now-p.at<.79||(rig.x-p.x)**2+(rig.z-p.z)**2>220**2)continue;
   const sn=Math.sin(p.angle),cs=Math.cos(p.angle),x=p.x+sn*1.45,z=p.z+cs*1.45;
   q.setFromUnitVectors(axis.set(0,1,0),size.set(sn,.02,cs).normalize());
   matrix.compose(origin.set(x,P.height(x,z)+.11,z),q,size.set(1,2.9,1));
   log.setMatrixAt(log.count++,matrix);if(log.count===256)break
  }
  log.visible=log.count>0;
  if(log.visible)log.instanceMatrix.needsUpdate=true
 }
 let lastEvent;
 update.dispose=()=>{woods.populate=original;woods.last.x=Infinity;log.removeFromParent();log.geometry.dispose();log.material.dispose();log.dispose()};
 return update
}
