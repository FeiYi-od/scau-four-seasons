import * as T from 'three'

// A few small mechanisms used on the campus. Each owns its materials, including
// the canvas texture. Staging releases them when the player leaves the district.
export function cable(S,from,to,colour=0xd3b87b,width=.011,n=14){
 const rod=S.group(0)
 const path=new T.CatmullRomCurve3([new T.Vector3(),new T.Vector3(0,0,-1)])
 const geom=new T.BufferGeometry()
 const points=new Float32Array((n+1)*5*3),index=[]
 for(let i=0;i<n;i++)for(let j=0;j<5;j++){
   const a=i*5+j,b=i*5+(j+1)%5
   index.push(a,b,a+5,a+5,b,b+5)
 }
 geom.setIndex(index)
 const pos=new T.BufferAttribute(points,3);pos.setUsage(T.DynamicDrawUsage);geom.setAttribute('position',pos)
 const obj=S.part(rod,geom,0,0,0,colour,true);obj.material.side=T.DoubleSide;obj.frustumCulled=false
 const vec=new T.Vector3(),across=new T.Vector3(),up=new T.Vector3(),top=new T.Vector3(0,1,0)
 const knots=Array.from({length:4},()=>new T.Vector3())
 path.points=knots
 const origin=S.at(0),p0=new T.Vector3()
 function local(p,v){
   let [d,x,h]=p
   v.set(x,h,-d)
 }
 function draw(a=from,b=to,sag=.12,pulse=0){
   local(a,knots[0]);local(b,knots[3])
   knots[1].lerpVectors(knots[0],knots[3],.33);knots[2].lerpVectors(knots[0],knots[3],.67)
   knots[1].y-=sag+pulse*.53;knots[2].y-=sag-pulse
   for(let i=0;i<=n;i++){
     path.getPoint(i/n,vec);path.getTangent(i/n,up)
     across.crossVectors(up,Math.abs(up.y)>.97?p0.set(1,0,0):top).normalize()
     up.cross(across).normalize()
     for(let j=0;j<5;j++){
       let angle=j*1.25663706144,l=Math.cos(angle)*width,r=Math.sin(angle)*width
       pos.setXYZ(i*5+j,vec.x+across.x*l+up.x*r,vec.y+across.y*l+up.y*r,vec.z+across.z*l+up.z*r)
     }
   }
   pos.needsUpdate=true
 }
 draw()
 return {draw,rod,obj}
}
export function notice(S,o,x,y,z,width,height,columns=720){
 const screen=S.plaque(o,'',x,y,z,width)
 screen.scale.y=height/width*512/144
 const map=screen.material.map
 const canvas=map.image
 canvas.width=columns;canvas.height=Math.round(height/width*columns)
 const g=canvas.getContext('2d')!
 let key
 const paint=(id,render)=>{
   if(key===id)return
   g.save();render(g,canvas.width,canvas.height);g.restore()
   map.needsUpdate=true;key=id
 }
 return {screen,paint}
}
export function noteText(g,s,x,y,sz=27,ink='#193132',align='left',max=999){
 g.font='600 '+sz+'px "Microsoft YaHei",sans-serif';g.fillStyle=ink;g.textAlign=align;g.textBaseline='middle'
 g.fillText(s,x,y,max)
}
export function board(S,p,angle=0,width=1.15,h=.78,base=1.35){
 const root=S.group(p[0],0,p[1]);root.rotation.y+=angle
 S.limit(p[0],p[1],Math.abs(Math.sin(angle))*width*.5+.09,Math.abs(Math.cos(angle))*width*.5+.05)
 for(let off of [-1,1])S.box(root,off*(width*.45),base*.5,0,.034,base,.054,S.metal)
 S.box(root,0,base,0,width+.053,h+.051,.053,S.metal)
 return {o:root,...notice(S,root,0,base,.03,width,h)}
}
export function lightButton(m,on,good=0xa6e9b8,bad=0x423938){m.material.color.setHex(on?good:bad)}
export const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v))
