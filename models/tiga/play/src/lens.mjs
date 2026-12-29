// SPDX-License-Identifier: MIT
// Original procedural representation of the handheld prop. Reference dimensions:
// https://toy.bandai.co.jp/ja/series/ultraman/item/01_2342/
// Coordinates in millimetres inside the assembly, public coordinates in metres.
// Front +Z, pommel at Y=0. No images, external files or custom shader required.
export function makeLens(T) {
  const root = new T.Group()
  root.name = 'SparkLens'
  const V = (x,y,z)=>new T.Vector3(x,y,z)
  const {sin,cos,PI,abs,pow,exp} = Math
  const group=(parent,name,x=0,y=0,z=0)=>{
    const g=new T.Group()
    parent.add(g);g.name=name;g.position.set(x,y,z)
    return g
  }
  const body=group(root,'Assembly')
  const chassis=group(body,'MarbleGrip')
  const material=(name,color,metalness,roughness,extra={})=>{
    const m=new T.MeshStandardMaterial({color,metalness,roughness,...extra})
    m.name=name
    return m
  }
  const gold=material('Hammered gold',0xedaf46,.54,.28)
  const edge=material('Bright bevel',0xffda78,.46,.215)
  const deep=material('Recessed brass',0x91501c,.47,.38)
  const ivory=material('Ceramic white',0xeee7d7,.16,.21)
  const seam=material('Dark seam',0x605753,.35,.39)
  const agate=material('Veined lilac alabaster',0xffffff,.11,.24,{vertexColors:true})
  const glass=material('Quartz',0xe9f4ff,.25,.145,{transparent:true,opacity:.21,depthWrite:false})
  const border=material('Cut crystal edge',0xd7e1fa,.35,.15,{transparent:true,opacity:.64,depthWrite:false})
  const leaf=material('Gilded vanes',0xf8c13e,.38,.28,{emissive:0xffb530})
  const mirror=material('Reflector',0xb1b7c5,.67,.19)
  const pearl=material('Prismatic emitter',0xe3e4e4,.42,.18,{emissive:0xfff3c6})
  const pupil=material('LED array',0xa4a9b8,.32,.22,{emissive:0xfff7dc})
  const unit=V(0,1,0)
  // Join static geometry sharing the same finish. Keep each moving assembly
  // separate, with its local origin at the physical hinge or switch.
  const parts=new Map()
  function add(g,geo,m,x=0,y=0,z=0){
    geo.translate(x,y,z)
    if(!parts.has(g))parts.set(g,new Map())
    const list=parts.get(g)
    if(!list.has(m))list.set(m,[])
    list.get(m).push(geo)
  }
  function finish(){
    for(const [g,sets] of parts)for(const [m,items] of sets){
      let vn=0,tn=0
      for(const q of items){vn+=q.attributes.position.count;tn+=q.index?q.index.count:q.attributes.position.count}
      const a=new T.BufferGeometry(),ix=new (vn<65536?Uint16Array:Uint32Array)(tn)
      for(const name of m.vertexColors?['position','normal','color']:['position','normal'])
        a.setAttribute(name,new T.BufferAttribute(new Float32Array(vn*3),3))
      let i=0,j=0
      for(const q of items){
        for(const k of Object.keys(a.attributes))a.attributes[k].array.set(q.attributes[k].array,i*3)
        const count=q.attributes.position.count
        if(q.index){for(const n of q.index.array)ix[j++]=i+n}
        else for(let n=0;n<count;n++)ix[j++]=i+n
        i+=count
        q.dispose()
      }
      a.setIndex(new T.BufferAttribute(ix,1))
      a.computeBoundingBox();a.computeBoundingSphere()
      const part=new T.Mesh(a,m)
      part.name=g.name+' '+m.name;part.castShadow=!m.transparent;part.receiveShadow=true
      g.add(part)
    }
    parts.clear()
  }
  function ball(g,m,x,y,z,rx,ry=rx,rz=rx,n=24){
    add(g,new T.SphereGeometry(1,n,Math.ceil(n*.66)).scale(rx,ry,rz),m,x,y,z)
  }
  function ring(g,m,x,y,z,r,t,horizontal=false,n=64){
    const q=new T.TorusGeometry(r,t,8,n)
    if(horizontal)q.rotateX(PI/2)
    add(g,q,m,x,y,z)
  }
  function rod(g,m,start,end,r,r2=r,n=12){
    const delta=V(...end).sub(V(...start))
    const q=new T.CylinderGeometry(r2,r,delta.length(),n)
    const center=V(...start).lerp(V(...end),.5)
    q.applyQuaternion(new T.Quaternion().setFromUnitVectors(unit,delta.normalize()))
    add(g,q,m,center.x,center.y,center.z)
  }
  function cord(g,m,path,r,segments=20){
    const spline=new T.CatmullRomCurve3(path.map(p=>V(...p)))
    add(g,new T.TubeGeometry(spline,segments,r,7,false),m)
  }
  function lathe(m,rows,n=72){
    const q=new T.LatheGeometry(rows.map(([y,r])=>new T.Vector2(r,y)),n)
    add(chassis,q,m)
    return q
  }

  // Brass ferrules turned on the vertical axis, with engraved bands.
  lathe(gold,[[0,0],[0,9],[.45,11.6],[1.3,14.8],[3.2,18.7],[6.6,22.27],
    [7.1,22.4],[8.4,22],[9,21.3],[10,20.92],[15.1,19.27],[17,19.25],[17.5,18.72],[17.5,0]])
  for(const [h,r,w,m] of [[.57,11,.5,deep],[5.8,21.85,.44,deep],[6.9,22.31,.65,edge],
    [8.25,22.04,.49,deep],[9.07,21.45,.51,edge],[15.6,19.48,.4,deep],[16.47,19.51,.63,edge],
    [17.25,18.96,.34,deep]])ring(chassis,m,0,h,0,r,w,true)
  const curve=h=>14.76+.00028*(h-53)**2+3.55*exp(-(h-16)*.32)+3.8*exp((h-94)*.37)
  const shaft=lathe(agate,Array.from({length:204},(_,i)=>{const y=16.9+i*77.14/203;return [y,curve(y)]}),112)
  const p=shaft.attributes.position,colors=new Float32Array(p.count*3)
  const white=new T.Color(0xfff9ee),purple=new T.Color(0x965d95),cloud=new T.Color(0xdcc6dd),col=new T.Color()
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const f=x*.22+z*.195+.079*y+.65*sin(.125*y+.27*z)+.46*sin(.225*x-.124*y)+.073*sin(.52*x+.21*z+.5*y)
    const mark=abs(sin(f*.77+.58*sin(.11*y+.24*x)+.12*sin(.27*y+.35*z)))
    const band=.55+.38*sin(.119*y+.32*z+.08*x)
    col.copy(white).lerp(cloud,.14+.32*pow(sin(.18*x+.053*y+.136*z),2))
      .lerp(purple,band*(.49*exp(-mark*mark*11)+.29*exp(-mark*mark*2.58)))
      .multiplyScalar(1-.18*exp(-(y-17)/3)-.19*exp((y-94)/3))
    col.toArray(colors,3*i)
  }
  shaft.setAttribute('color',new T.BufferAttribute(colors,3))
  for(const h of [23,88.7])ring(chassis,ivory,0,h,0,curve(h)-.037,.17,true)
  lathe(gold,[[93,0],[93,20.7],[94,20.3],[95.1,22.83],[96.18,23.1],[98.1,22.7],[100.5,19.08],
    [101.1,18.5],[117.6,18.5],[118.5,20.87],[120.55,21.42],[121.8,20.8],[121.8,0]],8).rotateY(PI/8)
  for(const [h,r,w,m] of [[94.5,20,.46,deep],[95.3,22.68,.75,edge],[96.6,23.06,.7,deep],
    [97.3,23.1,.66,edge],[100.38,18.97,.5,deep],[117.65,18.53,.42,deep],[119.1,21.04,.8,edge],
    [120.3,21.45,.44,deep],[121,21.22,.69,edge]])
    lathe(m,[[h-w,r-.9],[h-w*.55,r+.3],[h+.15,r+.48],[h+w,r],[h+w,r-1]],8).rotateY(PI/8)
  // Raised maze relief on the eight individual planar faces of the collar.
  for(let n=0;n<8;n++){
    const angle=n*PI/4
    const xy=(u,v,d)=>[sin(angle)*d+cos(angle)*u,109.34+v,cos(angle)*d-sin(angle)*u]
    const motif=[[[-6,-7],[-6,-2],[-2,-2],[-2,-5],[-4,-5]],[[6,7],[6,1],[2,1],[2,5],[4,5]],
      [[-6,7],[-1,7],[-1,2],[-3,2],[-3,4],[-6,4],[-6,0],[0,0],[0,-7]],
      [[2,-1],[6,-1],[6,-6],[2,-6],[2,-4],[4,-4]]]
    for(const track of motif){
      const points=track.map(([u,v])=>[u*(n%2?-1:1),v])
      for(let i=1;i<points.length;i++){
        const [a,b]=points.slice(i-1,i+1)
        rod(chassis,deep,xy(...a,17.08),xy(...b,17.08),.78,.78,6)
        rod(chassis,edge,xy(...a,17.44),xy(...b,17.44),.54,.54,7)
      }
    }
    for(let j=0;j<4;j++){
      const a=n*PI/4+j*PI/16
      const mm=(u,v)=>[sin(a+u)*(21.2-v*.30),9.85+v,cos(a+u)*(21.2-v*.30)]
      const path=[[0,0],[0,3.9],[.127,3.9],[.127,1.64],[.065,1.64]]
      for(let i=1;i<path.length;i++)rod(chassis,edge,mm(...path[i-1]),mm(...path[i]),.38,.38,6)
    }
  }
  // Porcelain throat and the prismatic lens. The lens is a convex field of
  // individually cut reflectors rather than a printed disc.
  lathe(ivory,[[120,0],[120,8.2],[125,9],[137,12],[148,14.4],[163,14.92],[166.8,14.85],[168,12],[168,0]])
  for(const s of [-1,1]){
    const line=[[0,140,13.51],[s*5,144.6,13.11],[s*10,152.8,11.65],[s*12.35,160,10.44]]
    cord(chassis,mirror,line,.52)
    cord(chassis,ivory,line.map(([x,y,z])=>[x,y-.51,z-.1]),.52)
    cord(chassis,mirror,[[0,133,11.33],[s*3,132.8,10.98],[s*7.7,131.1,7.58]],.235)
  }
  ball(chassis,ivory,0,164,0,14.18,15.50,15,40)
  ring(chassis,seam,0,164,12.9,12.72,.41)
  ring(chassis,ivory,0,164,13,13.06,1.17)
  ring(chassis,mirror,0,164,13.65,11.97,.53)
  ball(chassis,mirror,0,164,13,11.94,11.94,4.48,36)
  for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++){
    const x=i*2.08,y=j*2.08,r=x*x+y*y
    if(r>121)continue
    const z=13.05+4.62*Math.sqrt(1-r/146)
    const prism=new T.CylinderGeometry(.58,1.18,1.21,4).rotateY(PI/4).rotateX(PI/2)
    prism.rotateX(-y*.034).rotateY(x*.034)
    add(chassis,prism,pearl,x,164+y,z)
    ball(chassis,pupil,x,164+y,z+.52,.54,.54,.32,7)
  }
  ball(chassis,glass,0,164,13.4,12.5,12.5,6.12,40)
  ball(chassis,ivory,0,164,-6.3,12.2,14.33,9.41,30)
  ring(chassis,mirror,0,164,-14.5,5.2,.4)
  ball(chassis,seam,0,164,-15,4.93,4.93,.97)
  const button=group(body,'TriggerButton',0,164,-15.88)
  ball(button,ivory,0,0,0,4.5,4.5,2.7)
  for(const y of [-1,0,1])rod(button,mirror,[-2,y,-2.33],[2,y,-2.33],.16)
  for(const y of [128,146]){
    const z=y===128?-9.8:-14.1
    ball(chassis,mirror,0,y,z,1.35,1.35,.53,14)
    for(const a of [0,PI/2])rod(chassis,seam,[-cos(a)*.74,y-sin(a)*.74,z-.52],[cos(a)*.74,y+sin(a)*.74,z-.52],.12)
  }
  const wings=[]
  for(const side of [-1,1]){
    const wing=group(body,side<0?'WingLeft':'WingRight',side*3.5,124,0)
    wings.push(wing)
    const local=(x,y,z=0)=>[side*(x-3.5),y-124,z]
    const S=(path,depth,round,z,m)=>{
      const sh=new T.Shape()
      for(const [j,row] of path.entries()){
        const args=[]
        for(let i=0;i<row.length;i+=2)args.push(...local(row[i],row[i+1]).slice(0,2))
        sh[!j?'moveTo':row.length===2?'lineTo':row.length===4?'quadraticCurveTo':'bezierCurveTo'](...args)
      }
      sh.closePath()
      const q=new T.ExtrudeGeometry(sh,{depth,bevelThickness:round,bevelSize:round,
        bevelSegments:3,curveSegments:14,steps:1})
      add(wing,q,m,0,0,z-depth*.5)
    }
    const shell=[[9.8,124.3],[18.7,124.3],[34,124.2,44.6,132.5,50.2,145.8],
      [66.2,187.7],[65.6,189.1,63.2,189.2],[33.1,184.84],[30.5,183.9,29.8,181.8],
      [20.6,158.5],[18.1,152.1,16.9,151.7],[10.1,131.4]]
    const band1=[[14,129.6],[18.1,129.6],[32.9,129.6,42.12,139.6,46.1,149.5],[58.91,183.91],
      [52.08,182.99],[40.45,151.3],[35.87,140.1,27.1,135.64,16.19,135.9]]
    const band2=[[17.1,138.05],[28.11,138.05,35.27,143.1,38.18,152.2],[49.29,182.56],
      [42.33,181.55],[32.53,155.3],[29.36,147.65,25.4,144.07,19.3,143.9]]
    for(const f of [-1,1]){
      S(shell,2.98,1.14,f*17.09,glass)
      S(band1,.67,.29,f*15.33,leaf)
      S(band2,.67,.29,f*15.33,leaf)
      cord(wing,border,[[10.7,124.4],[25.2,125.4],[39.1,131.2],[49.85,145.9],[65.86,187.74]].map(p=>local(...p,f*18.25)),.75,38)
      cord(wing,border,[[11.08,130],[17.4,150.9],[20.58,158.52],[30.96,182.77],[38.38,185.5],[65.18,189.05]].map(p=>local(...p,f*18.25)),.66,38)
      cord(wing,border,[[16.52,127.06],[29.74,129.49],[40.3,136.27],[47.77,147.28],[61.72,184.9]].map(p=>local(...p,f*17.95)),.34)
      rod(wing,border,local(32.7,182.13,f*17.9),local(62.22,186.74,f*17.9),.42)
    }
    S([[10,124.7],[20,124.7],[35,124.53,45.5,136.17,49.86,146.26],[65.94,188.27],
      [63.8,188.27],[48.05,147.8],[42.36,133.3,31.3,126.5,19.5,126.57],[10.65,126.68]],
      31,.54,0,glass)
    S([[33,184.71],[64.5,189.06],[64.2,187.37],[33.45,183.02]],30,.54,0,glass)
    rod(wing,mirror,local(4.2,123,-11.4),local(4.2,123,11.4),2.17)
    for(const f of [-1,1])rod(wing,border,local(4.2,123,f*11.4),local(14.2,127.8,f*16.95),2.2)
  }
  // Prismatic wing sections taper towards the tip, leaving room for
  // the lens between the two clear skins even when folded.
  for(const g of wings)for(const list of parts.get(g).values())for(const geo of list){
    const v=geo.attributes.position
    for(let i=0;i<v.count;i++){
      const k=Math.min(1,Math.max(0,(abs(v.getX(i))-9)/50))
      v.setZ(i,v.getZ(i)*(1-.71*k*k*(3-2*k)))
    }
    geo.computeVertexNormals()
  }
  finish()
  function pose(open=0,light=0){
    const u=Math.min(1,Math.max(0,open)),l=Math.min(1,Math.max(0,light))
    const a=(1-u)*.451
    wings[0].rotation.z=-a;wings[1].rotation.z=a
    button.position.z=-15.88+Math.min(1,3*u)*1.46
    pearl.emissiveIntensity=.04+l*3.86
    pupil.emissiveIntensity=.04+l*6.5
    leaf.emissiveIntensity=.062+l*.92
    glass.emissive.setHex(0xcbdcff)
    glass.emissiveIntensity=l*.715
  }
  pose(0,0)
  const bounds=new T.Box3().setFromObject(body,true)
  const size=bounds.getSize(new T.Vector3())
  body.scale.set(.068/size.x,.210/size.y,.050/size.z)
  body.position.y=-bounds.min.y*body.scale.y
  return {root,pose}
}
