// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Vec} from '../content/schema'
import {bump,circuits,delivery,driverAt,sideOf,stops,onTrack,raceMarks,markSide,roadHalf,type Circuit,type Mark} from './circuit'
import {gate,signalLight} from './trailArt'
import {cooler,dairy,Model,pennant} from './festivalProps'
import {RATE} from './types'

const milk='#fff5d9',coal='#172f45',teal='#00736f',red='#ed4b29',gold='#ffc044'
export function releaseKit(root:T.Object3D){
  root.removeFromParent()
  const items=new Set<T.BufferGeometry|T.Material>()
  root.traverse(o=>{
    if(o instanceof T.InstancedMesh)o.dispose()
    if(o instanceof T.Mesh){
      items.add(o.geometry)
      if(Array.isArray(o.material))o.material.forEach(m=>items.add(m))
      else items.add(o.material)
    }
  })
  items.forEach(m=>m.dispose())
}
function place(o:T.Object3D,k:Circuit,d:number,side=0){
  const {p,yaw}=onTrack(k,d,side)
  o.position.fromArray(p);o.rotation.y=yaw
  return o
}

/** One ribbon for the surface, kerbs, turn markings, grid and finish.
 * All strips share the exact curve used by the server. */
function ribbon(k:Circuit){
  const {loop}=circuits[k],w=roadHalf
  const verts:number[]=[],colors:number[]=[],indices:number[]=[]
  const palette=new Map<string,T.Color>()
  function panel(a:Vec,b:Vec,c:Vec,d:Vec,h:number,ink:string){
    const i=verts.length/3
    let color=palette.get(ink)
    if(!color){color=new T.Color(ink);palette.set(ink,color)}
    for(const v of [a,b,c,d]){
      verts.push(v[0],v[1]+h,v[2]);colors.push(color.r,color.g,color.b)
    }
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  function strip(a:number,b:number,l:number,r:number,h:number,ink:string){
    panel(onTrack(k,a,l).p,onTrack(k,a,r).p,onTrack(k,b,r).p,onTrack(k,b,l).p,h,ink)
  }
  const stadium=k==='vault',n=4*Math.round(loop*.65)
  for(let i=0;i<n;i++){
    const a=i*loop/n,b=(i+1)*loop/n
    strip(a,b,-w,w,0,stadium?'#bc5340':'#334655')
    for(const j of [-1,1]){
      const line=stadium?'#e18963':'#526573'
      const side=(l:number,r:number,h:number,ink:string)=>strip(a,b,j>0?l:-r,j>0?r:-l,h,ink)
      side(w-.45,w-.25,.009,milk)
      side(w,w+.62,0,Math.floor(i/4)%2?(stadium?teal:red):milk)
      side(w+.62,w+.82,0,coal)
      if(i%10<6||stadium)side(w/3-.045,w/3+.045,.008,line)
    }
  }
  for(let j=-2;j<=2;j++)strip(-3.45,-3.32,j*2-.73,j*2+.73,.018,milk)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices);g.computeVertexNormals()
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.94}))
  mesh.receiveShadow=true
  return mesh
}
// The same chequered finish and lamps used at all three red-light races.
function finish(k:Circuit,root:T.Group){
  const start=new T.Group()
  gate(start,0,0)
  place(start,k,0)
  start.rotation.y+=Math.PI/2
  start.position.y-=.427
  root.add(start)
  const pair=new T.Group()
  const lamps=[-1,1].map(t=>{
    const pole=new T.Mesh(new T.CylinderGeometry(.064,.11,2.06,8),new T.MeshStandardMaterial({color:coal}))
    pole.position.set(t*(roadHalf+.21),1.02,-.07)
    pair.add(pole)
    return signalLight(pair,pole.position.x,2.67,0,0)
  })
  root.add(place(pair,k,9))
  return lamps
}
function borders(k:Circuit,seed:number){
  // Geometry is merged once in world space, including repeating beacons.
  const a=new Model(),{loop}=circuits[k]
  for(let d=5;d<loop-3;d+=4.4){
    const sign=onTrack(k,d).bend?-1:1
    if(k==='tandem'&&stops.some((at,i)=>Math.abs(at-d)<3&&sign===sideOf(i,seed)))continue
    const {p,yaw,bend}=onTrack(k,d,sign*(roadHalf+.5))
    const part=(g:T.BufferGeometry,ink:string,h:number)=>a.part(g.rotateY(yaw),ink,p[0],p[1]+h,p[2])
    part(new T.CylinderGeometry(.075,.24,.68,8),red,.34)
    part(new T.CylinderGeometry(.13,.167,.14,8),milk,.405)
    part(new T.BoxGeometry(.5,.07,.5),coal,.025)
    if(!bend||Math.floor(d/4.4)%2===0)continue
    const {p:q,yaw:y}=onTrack(k,d,-roadHalf-.95)
    const board=(g:T.BufferGeometry,ink:string,h:number)=>a.part(g.rotateY(y-.42),ink,q[0],q[1]+h,q[2])
    board(new T.BoxGeometry(.11,1.27,.11),coal,.65)
    board(new T.BoxGeometry(1.86,.86,.12),teal,1.23)
    for(const step of [-1,0,1])for(const b of [-1,1]){
      board(new T.BoxGeometry(.18,.43,.04).rotateZ(.76*b).translate(step*.46,0,.089),milk,1.23+b*.15)
    }
  }
  const out=a.mesh()
  out.castShadow=false
  return out
}
function obstacle(m:Mark){
  const a=new Model(),width=m.half*2
  switch(m.type){
    case 'pad':
      a.box(0,.022,0,width,.025,2.85,'#e28a13')
      for(const sign of [-1,1]){
        a.box(sign*(m.half-.07),.043,0,.105,.024,2.84,gold)
        for(let j=-1;j<=1;j++)a.part(new T.BoxGeometry(1.35,.022,.32).rotateY(sign*-.45),milk,
          sign*.555,.05,j*.8)
      }
      break
    case 'bar':
      for(const t of [-1,1]){
        const x=t*(m.half-.23)
        a.box(x,.36,0,.105,.72,.13,teal)
        a.box(x,.1,0,.27,.17,.76,coal)
      }
      a.box(0,.674,0,width,.18,.14,milk)
      for(let x=-m.half+.41;x<m.half-.2;x+=.94)a.box(x,.675,0,.48,.189,.155,red)
      break
    default:{
      a.box(0,.47,0,width,.86,.55,m.type==='slider'?teal:red)
      a.box(0,.09,0,width+.08,.16,.75,coal)
      a.box(0,.9,0,width,.12,.56,gold)
      const n=Math.floor(width/.62)
      for(let j=0;j<n;j++)a.part(new T.BoxGeometry(.29,.58,.046).rotateZ(-.4),milk,(j-(n-1)*.5)*.62,.51,.3)
      if(m.type==='slider'){
        for(const t of [-1,1])a.round(t*(m.half-.27),1.04,0,.135,.135,.2,gold,8)
      }
    }
  }
  const mesh=a.mesh()
  mesh.castShadow=m.type!=='pad'
  return mesh
}
type Passage={d:number;side:number;flags:number;drops:number}
// The campus relay owns the cooler, flags and bottle. Re-use its meshes
// here. Only the roadside placement and short pass to the cooler differ.
function milkLane(d:number,side:number){
  const strip=new Model()
  for(const before of [2.8,6.6,10.4,14]){
    const {p,yaw}=onTrack('tandem',d-before,4.5*side)
    for(const sign of [-1,1]){
      const arrow=new T.BoxGeometry(1.58,.018,.32).rotateY(sign*side*.7)
      strip.part(arrow.translate(0,0,sign*.47).rotateY(yaw),'#ffffff',p[0],p[1]+.028,p[2])
    }
  }
  const guide=strip.mesh()
  guide.castShadow=false
  return guide
}
function milkRun(root:T.Group,seed:number){
  const box=cooler([0,0,0]),flags=pennant([0,0,0],[0,0,1],.85)
  const booths=stops.map((at,i)=>{
    const stand=new T.Group(),side=sideOf(i,seed)
    const crate=i?box.clone():box,bunting=i?flags.clone():flags
    crate.position.set(0,0,0);crate.scale.setScalar(1.56)
    bunting.position.set(0,0,-.44);bunting.scale.setScalar(1.85)
    stand.add(crate,bunting)
    const lamp=signalLight(stand,0,2.57,0,0)
    const pole=new T.Mesh(new T.CylinderGeometry(.062,.078,1.2,8),new T.MeshStandardMaterial({color:coal}))
    pole.position.set(0,1.59,-.095)
    stand.add(pole)
    place(stand,'tandem',at,side*(roadHalf+1))
    stand.rotation.y-=side*.43
    const guide=milkLane(at,side)
    root.add(stand,guide)
    return {stand,lamp,guide}
  })
  const bottle=dairy(),from=new T.Vector3(),to=new T.Vector3()
  bottle.visible=false;bottle.scale.setScalar(2.45);root.add(bottle)
  let mask:number|undefined,toss=-Infinity
  return (t:number,{d,side,drops}:Passage)=>{
    const lap=driverAt(d),next=delivery(d,side,seed,drops)
    for(const [i,{stand,lamp,guide}] of booths.entries()){
      const bit=1<<(i+lap*stops.length)
      const done=!!(drops&bit),lit=i===next?.j
      guide.visible=lit
      if(lit)guide.material.color.set(next?.ready?'#65ffb6':'#ffcf5c')
      lamp.material.color.set(done?'#29414d':lit&&next.ready?'#58ff9e':lit?'#ffd15e':'#486679')
      if(mask!==undefined&&done&&!(mask&bit)){
        from.fromArray(onTrack('tandem',d,side+1.08).p);from.y+=1.18
        to.copy(stand.position);to.y+=1.72
        toss=t
      }
    }
    mask=drops
    const u=(t-toss)/(RATE*.57)
    bottle.visible=u>=0&&u<1
    if(bottle.visible){
      bottle.position.lerpVectors(from,to,u)
      bottle.position.y+=6.1*u*(1-u)
      bottle.rotation.z=Math.sin(u*Math.PI)*-.55
    }
  }
}
export function road(k:Circuit,seed:number){
  const root=new T.Group()
  root.name='room-circuit'
  root.add(ribbon(k),borders(k,seed))
  const milkRoute=k==='tandem'?milkRun(root,seed):undefined
  const lights=finish(k,root)
  const hurdles:{mesh:T.Mesh;mark:Mark;hit?:number;hold:number}[]=[]
  const lap=circuits[k].loop,ground=circuits[k].field.y
  let mode:boolean|undefined
  const kit=new T.Group()
  root.add(kit)
  return {root,change(car:boolean){
    if(mode===car)return
    mode=car;hurdles.length=0
    while(kit.children.length)releaseKit(kit.children[0])
    for(const m of raceMarks(k,car,seed)){
      const mesh=obstacle(m)
      kit.add(place(mesh,k,m.at,m.side))
      if(m.type==='pad')continue
      mesh.rotation.order='YXZ'
      if(m.type==='bar'){
        // Paint stays on the track when the hurdle folds.
        const a=new Model()
        a.box(0,.027,2.4,m.half*2,.028,.17,milk)
        a.box(0,.027,2.7,m.half*2,.028,.09,milk)
        const paint=a.mesh()
        paint.castShadow=false;kit.add(place(paint,k,m.at,m.side))
      }
      hurdles.push({mesh,mark:m,hold:-Infinity})
    }
  },draw(t:number,pass:Passage){
    milkRoute?.(t,pass)
    for(const lamp of lights)lamp.material.color.set(t< -RATE?'#ff5a45':t<0?'#ffda79':milkRoute&&pass.d>2?'#29414d':'#57ecaa')
    // Soft barriers fold only for the player whose contact was confirmed.
    // Never hide another runner's next obstacle after a rival clips it.
    for(const item of hurdles){
      const {mesh,mark:m}=item,x=markSide(m,t,seed)
      if(m.type==='slider')place(mesh,k,m.at,x)
      const delta=pass.d%lap-m.at
      if(item.hit===undefined&&(pass.flags&bump)&&Math.abs(pass.side-x)<=m.half+(mode?1.4:.65)&&
        delta>=(mode?-2.4:-.04)&&delta<=(mode?.25:1.2))item.hit=t
      if(item.hit===undefined)continue
      if(delta>=-2.5&&delta<(mode?2.75:.7))item.hold=t
      const enter=Math.min(1,Math.max(0,(t-item.hit)/(.115*RATE)))
      const leave=Math.min(1,Math.max(0,(t-item.hold-.09*RATE)/(.34*RATE)))
      const fold=Math.sin(enter*Math.PI/2)*(.5+.5*Math.cos(leave*Math.PI))
      mesh.rotation.x=-fold*1.535
      mesh.scale.z=1-fold*.9
      mesh.position.y=ground+.02*fold
      if(leave===1)item.hit=undefined
    }
  }}
}
