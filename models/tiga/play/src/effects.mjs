// Contact effects in world metres. Reuse a few independent bursts so a new
// footfall can overlap the previous plume without leaving any decals behind.
export function effects(T,scene){
 const rand=Math.random, tau=Math.PI*2
 const pool=[], temp=new T.Object3D(), tint=new T.Color()
 const blade=new T.TetrahedronGeometry(1), plane=new T.PlaneGeometry(2,2)
 function mask(ring){
   const n=128, pixels=new Uint8Array(n*n*4).fill(255)
   for(let j=0;j<n;j++)for(let i=0;i<n;i++){
     const x=(2*i+1)/n-1,y=(2*j+1)/n-1,r=Math.hypot(x,y),a=Math.atan2(y,x)
     const edge=r+.013*Math.sin(9*a)+.008*Math.cos(17*a)
     const grain=.82+.1*Math.sin(12*x+5*y)*Math.cos(11*y)+.08*rand()
     const f=ring?Math.exp(-(((edge-.875)/.045)**2)):Math.max(0,1-r*r)**2
     pixels[4*(j*n+i)+3]=255*f*grain
   }
   const map=new T.DataTexture(pixels,n,n)
   map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true
   return map
 }
 const haze=mask(false),wave=mask(true)
 const transparent={transparent:true,depthWrite:false,toneMapped:false}
 function burst(){
   const root=new T.Group()
   const ring=new T.Mesh(plane,new T.MeshBasicMaterial({...transparent,map:wave,color:0xffedbd,
     polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}))
   ring.rotation.x=-Math.PI/2;ring.position.y=.085
   const chips=new T.InstancedMesh(blade,new T.MeshBasicMaterial(),56)
   chips.frustumCulled=false
   chips.instanceMatrix.setUsage(T.DynamicDrawUsage)
   root.add(ring,chips)
   const puffs=Array.from({length:22},()=>{
     const sprite=new T.Sprite(new T.SpriteMaterial({...transparent,map:haze}))
     root.add(sprite)
     return {sprite}
   })
   const b={root,ring,chips,puffs,bits:Array.from({length:56},()=>({}))}
   pool.push(b)
   return b
 }
 function hit([x,y,z],strength){
   const s=Math.min(1,Math.max(.14,strength))
   const b=pool.find(b=>!b.root.parent)??(pool.length<5?burst():pool.reduce((a,b)=>a.age>b.age?a:b))
   const {root,puffs,bits,chips}=b
   b.s=s;b.age=0;b.life=.88+.93*s
   root.position.set(x,y,z);root.rotation.y=rand()*tau
   if(!root.parent)scene.add(root)
   const n=Math.round(8+14*s)
   puffs.forEach((p,i)=>{
     p.sprite.visible=i<n
     if(i>=n)return
     const a=(i+rand()*.7)*tau/n
     p.sprite.material.color.set(i%3?0xe1c283:0xc3b777)
     Object.assign(p,{x:Math.cos(a),z:Math.sin(a),r:2.6+rand()*1.6+s,
       size:(2.6+3.5*s)*(.7+rand()*.6),rise:(.6+2*s)*rand(),speed:(3+6*s)*(.65+rand()*.55)})
   })
   chips.count=Math.round(12+44*s)
   for(let i=0;i<chips.count;i++){
     const a=rand()*tau
     Object.assign(bits[i],{x:Math.cos(a),z:Math.sin(a),r:2.7+rand()*1.6+s,
       speed:(4+7*s)*(.45+rand()*.7),vy:(3.4+5*s)*(.45+rand()*.55),size:.085+rand()*.17})
     chips.setColorAt(i,tint.set([0x61813e,0x999e48,0xe9cf78,0x755b34][i%4]))
   }
   chips.instanceColor.needsUpdate=true
   animate(b)
 }
 function animate({s,age:t,life,ring,puffs,chips,bits}){
   const u=t/life, spread=1-Math.exp(-3*u)
   ring.scale.setScalar(4.3+(8+14*s)*spread)
   ring.material.opacity=(.26+.27*s)*Math.max(0,1-u*2.2)**2
   ring.visible=ring.material.opacity>.006
   for(const p of puffs){
     if(!p.sprite.visible)continue
     const r=p.r+p.speed*spread,d=p.size*(.45+spread)
     p.sprite.position.set(p.x*r,.23+p.rise*u,p.z*r)
     p.sprite.scale.set(d*1.33,d,1)
     p.sprite.material.opacity=(.28+.2*s)*(1-u)**1.6
   }
   let live=false
   for(let i=0;i<chips.count;i++){
     const p=bits[i],r=p.r+p.speed*t,h=.1+t*(p.vy-4.905*t)
     const d=p.size*Math.min(1,Math.max(0,h*5))
     if(d>0)live=true
     temp.position.set(p.x*r,h,p.z*r)
     temp.rotation.set(i+t*10,p.x+t*7,i*2.3)
     temp.scale.set(d*.46,d*1.7,d*.28)
     temp.updateMatrix();chips.setMatrixAt(i,temp.matrix)
   }
   chips.visible=live;chips.instanceMatrix.needsUpdate=true
 }
 function update(dt){
   for(const b of pool)if(b.root.parent){
     b.age+=dt
     if(b.age>=b.life)b.root.removeFromParent()
     else animate(b)
   }
 }

 function reset(){
   for(const b of pool)b.root.removeFromParent()
 }
 return {hit,update,reset}
}
