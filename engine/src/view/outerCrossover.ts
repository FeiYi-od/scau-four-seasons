// SPDX-License-Identifier: MIT
import * as T from 'three'

// Stationary cars by Three and Six. In the approach and
// reverse pass (0986–90 and 1211–15) the top glass corners round over,
// leaving a low, dark roof above the gate rail. Keep the original wheel
// centres, sill, mirror sockets and bumper contact envelope.
export function outerCrossover(model:T.Object3D,estate=false){
  model.traverse(o=>{
    if(!(o instanceof T.Mesh)||o.name.startsWith('wheel'))return
    const g=o.geometry as T.BufferGeometry
    const pos=g.getAttribute('position').clone(),normal=g.getAttribute('normal').clone()
    const front=o.name==='glassFront'
    const paint=o.name.startsWith('glass')?g.getAttribute('color').clone():undefined
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i)+o.position.x,y=pos.getY(i)+o.position.y,z=pos.getZ(i)+o.position.z
      const a=Math.max(0,y-.884),b=Math.max(0,Math.abs(x)-.435)
      const taper=.195+.65*b*b
      const dx=1-.094*a,dy=1-(a>0?taper:0)
      // The pale estate at Three has a raked rear screen (f1338–42).
      const rake=estate?.245*Math.min(1,Math.max(0,(z-1.2)/.75)):0
      const dz=estate&&z>1.2&&z<1.95?1-.245*a/.75:1
      pos.setXYZ(i,x*dx-o.position.x,y-taper*a-o.position.y,z-rake*a-o.position.z)
      // Inverse transpose of the tapered glasshouse. The GLB is also
      // used by the motor pool, so both buffers are private to this car.
      const nx=normal.getX(i),nz=normal.getZ(i)/dz,ny=normal.getY(i)+(a>0?rake*nz:0)
      const xy=a>0?-.094*x:0,yx=-1.30*b*Math.sign(x)*a,det=dx*dy-xy*yx
      const u=(dy*nx-yx*ny)/det,v=(dx*ny-xy*nx)/det,l=Math.hypot(u,v,nz)||1
      normal.setXYZ(i,u/l,v/l,nz/l)
      if(paint){
        const sky=front?.10+.21*a:.032+.042*a
        paint.setXYZ(i,sky*.58,sky*.80,sky)
      }
    }
    g.setAttribute('position',pos)
    g.setAttribute('normal',normal)
    g.computeBoundingBox()
    g.computeBoundingSphere()
    if(paint){
      g.setAttribute('color',paint)
      const m=o.material as T.MeshStandardMaterial // private copy from parkedAtLake
      m.color.setHex(0xffffff)
      m.roughness=.19
      m.opacity=front?.88:.92
    }
    if(o.name===(estate?'brake':'headlamp'))o.visible=false
  })

  // A single draw for the inset grille, swept reflector bowls and
  // registration plates. The metal surrounds follow the bonnet.
  type Point=[number,number,number]
  const pos:number[]=[],rgb:number[]=[],ix:number[]=[]
  const quad=(a:Point,b:Point,c:Point,d:Point,ink:number)=>{
    const i=pos.length/3,t=new T.Color(ink)
    for(const p of [a,b,c,d]){
      pos.push(...p)
      rgb.push(t.r,t.g,t.b)
    }
    ix.push(i,i+1,i+2,i,i+2,i+3)
  }
  const black=0x191d21,steel=0xced0cd,blue=0x134284
  if(estate){
    // Curved lamp strip across the hatch. Keep the plate blank.
    const at=(x:number,y:number,d:number):Point=>[x,y,2.405-.068*x*x-.48*Math.max(0,y-.88)+d]
    for(const side of [-1,1]){
      const strip=(x:number,u:number,y:number,h:number,d:number,c:number)=>{
        const pt=(n:number,v:number)=>at(n*side,v+.029*n*n,d)
        quad(pt(x,y),pt(u,y),pt(u,y+h),pt(x,y+h),c)
      }
      for(let k=0;k<6;k++){
        const x=k*.15,u=x+.15
        strip(x,u,.88,.077,.014,0x39151b)
        strip(x,u,.922,.019,.019,0xb62c38)
        if(k>=3)strip(x,u,.848,.032,.021,0x711a24)
        strip(x,u,.37,.035,.060,steel)
      }
      quad([side*.895,.878,2.38],[side*.94,.887,2.14],[side*.934,.96,2.10],[side*.895,.956,2.34],0x741721)
    }
    const rear=(w:number,h:number,z:number,c:number)=>quad([-w,.737-h,z],[w,.737-h,z],[w,.737+h,z],[-w,.737+h,z],c)
    rear(.239,.084,2.463,black)
    rear(.221,.07,2.469,blue)
    quad([-.286,.827,2.447],[.286,.827,2.447],[.286,.846,2.447],[-.286,.846,2.447],steel)
  }else{
    const face=(x:number,y:number,d=0):Point=>[x,y,-2.396+.143*x*x+.57*Math.max(0,Math.abs(x)-.65)**2-d]
    const segment=(x:number,y:number,w:number,h:number,d:number,c:number)=>{
      quad(face(x-w,y-h,d),face(x-w,y+h,d),face(x+w,y+h,d),face(x+w,y-h,d),c)
    }
    for(const side of [-1,1]){
      const p=(x:number,y:number,d=0)=>face(x*side,y,d)
      quad(p(0,.576),p(0,.781),p(.492,.794),p(.413,.598),steel)
      quad(p(0,.594,.01),p(0,.76,.01),p(.46,.773,.01),p(.392,.612,.01),black)
      for(let i=1;i<5;i++){
        const y=.595+i*.032,w=.37+i*.017
        quad(p(0,y,.014),p(0,y+.009,.014),p(w,y+.018,.014),p(w,y+.01,.014),0x525958)
      }
      quad(p(.108,.582,.022),p(.199,.768,.022),p(.237,.768,.022),p(.148,.582,.022),steel)
      quad(p(.477,.587),p(.535,.787),p(.816,.901),p(.872,.655),0x2f3d43)
      quad(p(.502,.617,.008),p(.562,.767,.008),p(.802,.875,.008),p(.844,.678,.008),0xb5c3c9)
      quad(p(.519,.628,.012),p(.59,.742,.012),p(.793,.83,.012),p(.82,.69,.012),0x6d808c)
      quad(p(.516,.609,.016),p(.514,.637,.016),p(.84,.699,.016),p(.841,.675,.016),steel)
      for(const [x,y,r] of [[.626,.687,.047],[.737,.745,.071],[.304,.397,.036]]){
        for(let i=0;i<16;i++){
          const pt=(n:number,k:number)=>p(x+k*r*Math.cos(n*Math.PI/8),y+k*r*Math.sin(n*Math.PI/8),.022)
          quad(pt(i,.38),pt(i,1),pt(i+1,1),pt(i+1,.38),i<8?0x96a5aa:0xe5e9e2)
        }
      }
    }
    for(let i=0;i<28;i++){
      const pt=(n:number,k:number)=>face(k*Math.cos(n*Math.PI/14),.683+k*Math.sin(n*Math.PI/14),.028)
      quad(pt(i,.044),pt(i,.063),pt(i+1,.063),pt(i+1,.044),steel)
    }
    segment(0,.68,.076,.012,.032,steel)
    segment(0,.458,.226,.076,.012,black)
    segment(0,.458,.213,.067,.016,blue)
    const rear=(w:number,h:number,z:number,c:number)=>quad([-w,.852-h,z],[w,.852-h,z],[w,.852+h,z],[-w,.852+h,z],c)
    rear(.231,.084,2.446,black)
    rear(.22,.073,2.451,blue)
  }
  const trim=new T.BufferGeometry()
  trim.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  trim.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  trim.setIndex(ix)
  trim.computeVertexNormals()
  const parts=new T.Mesh(trim,new T.MeshStandardMaterial({vertexColors:true,metalness:.17,roughness:.32,side:T.DoubleSide}))
  parts.name=estate?'三栋路侧 · 尾灯和饰条':'六栋路侧 · 车灯和格栅'
  model.add(parts)
}
