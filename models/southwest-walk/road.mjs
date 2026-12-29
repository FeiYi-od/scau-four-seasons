// SPDX-License-Identifier: MIT
import {gateX, gateZ} from './gate.mjs'
export const axis=x=>351.221-(x-gateX)*.012

// Follow the baked asphalt, including the crossfall, instead of floating
// one long rectangle above the slope. Edge lines turn into the dorm court.
export function fireLane({T,root,ground,box,block}){
  const lines=[], kerb=0xb4aca0
  function stripe(a,b,width=.085){
    const [x,z]=a,dx=b[0]-x,dz=b[1]-z,len=Math.hypot(dx,dz)
    if(len<.01)return
    const n=Math.ceil(len/.49)
    function corner(t,k){
      const u=x+t*dx-k*dz/len*width*.5,v=z+t*dz+k*dx/len*width*.5
      return [u,ground(u,v)+.008,v]
    }
    for(let i=0;i<n;i++){
      const p=corner(i/n,-1),q=corner(i/n,1),r=corner((i+1)/n,1),s=corner((i+1)/n,-1)
      lines.push(...p,...q,...r,...p,...r,...s)
    }
  }
  const side=2.21
  const lane=(x,k)=>[x,axis(x)+k]
  stripe(lane(-628,-side),lane(-549,-side))
  for(const [a,b] of [[-629,gateX-4.2],[gateX+4.2,-549]])stripe(lane(a,side),lane(b,side))
  for(const s of [-1,1]){
    const point=t=>{
      const u=gateX+s*(4.2-1.94*Math.sin(t))
      return [u,axis(u)+side+1.94*(1-Math.cos(t))]
    }
    for(let i=0;i<12;i++)stripe(point(Math.PI*i/24),point(Math.PI*(i+1)/24))
    const [x,z]=point(Math.PI/2)
    stripe([x,z],[x,gateZ+2.2])
  }
  // Leave a clear break for the gates. The yellow diamonds are fire-lane
  // hatching, with no parking stalls on this side of the dormitories.
  for(const [a,b] of [[-596.3,-577.6],[-574.7,-550.3]]){
    for(const x of [a,b])stripe(lane(x,-side),lane(x,side))
    const span=side*2
    for(const s of [1,-1])for(let x=a-span;x<b-.01;x+=span){
      const l=Math.max(a,x),r=Math.min(x+span,b)
      stripe(lane(l,s*(l-x-side)),lane(r,s*(r-x-side)),.09)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(lines,3))
  g.computeVertexNormals()
  root.add(new T.Mesh(g,new T.MeshStandardMaterial({color:0xe7b43c,roughness:.87,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})))
  // The kerb follows the tangent of each segment. The road stripe is
  // inset by about 30 cm through both quarter circles.
  const verts=[]
  const face=(a,b,c,d)=>verts.push(...a,...b,...c,...a,...c,...d)
  for(const s of [-1,1]){
    const start=s<0?-632.6:-553.1,stop=gateX+4.2*s
    const nodes=[],n=Math.ceil(Math.abs(stop-start)/.81)
    for(let i=0;i<=n;i++){
      const x=start+(stop-start)*i/n
      nodes.push([x,axis(x)+2.52])
    }
    for(let i=1;i<=12;i++){
      const t=Math.PI*i/24,x=gateX+s*(4.2-1.63*Math.sin(t))
      nodes.push([x,axis(x)+2.52+1.63*(1-Math.cos(t))])
    }
    for(let j=1;j<nodes.length;j++){
      const [a,u]=nodes[j-1],[b,v]=nodes[j]
      const x=(a+b)/2,z=(u+v)/2,len=Math.hypot(a-b,u-v)
      const yaw=Math.atan2(u-v,b-a),y=ground(x,gateZ)+.132
      const back=gateZ+.22
      const h=ground(a,gateZ)+.132,k=ground(b,gateZ)+.132
      face([a,h,u],[a,h,back],[b,k,back],[b,k,v])
      face([a,h,u],[b,k,v],[b,k-.24,v],[a,h-.24,u])
      const joint=box(x,y-.115,z,len+.009,.227,.107,kerb,yaw)
      joint.rotateZ(Math.atan2(k-h,len))
      const cap=box(x,y-.017,z,len-.003,.037,.122,j<n?0xc8c1b3:0xbdb5a5,yaw)
      cap.rotateZ(Math.atan2(k-h,len))
      if(j<=n)box(a,h+.0005,(u+back)*.5,.004,.001,back-u,0x817c72)
      const depth=back-z
      block(x,y-.103,z+depth/2,Math.abs(b-a),.206,depth)
    }
  }
  const sidewalk=new T.BufferGeometry()
  sidewalk.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  sidewalk.computeVertexNormals()
  root.add(new T.Mesh(sidewalk,new T.MeshStandardMaterial({side:T.DoubleSide,color:0xb8b3a8,roughness:.93})))
}
