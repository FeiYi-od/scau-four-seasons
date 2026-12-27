// SPDX-License-Identifier: MIT
// Uses the original campus avatar rig, skin, hand IK and seated solver.
// Aircraft coordinates are +X forward, +Y up, +Z starboard.
// The avatar's own frame is +X right, +Y up, -Z forward.
import * as T from 'three'
import {createAvatar,playerMesh} from './crew_assets/campus.js'

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const X=V(1),Y=V(0,1),Z=V(0,0,1)
const PI=Math.PI
const clamp=T.MathUtils.clamp

function placements(kind,airframe){
  const z=kind==='z', fighter=kind==='f'
  const seats=[]
  function add(id,label,x,floor,side,cushion,scale,yaw,pitch,eye,pilot=false){
    const offset=new T.Vector3(x,floor,side)
    const s={id,label,scale,offset,cushion,pilot,yaw,pitch,
       get eye(){return [eye[0],eye[1]+(fighter?airframe.position.y:0),eye[2]]}}
    seats.push(s)
  }
  if(fighter){
    add('pilot','驾驶位',2.704,1.818,0,2.197,.923,0,-.285,[2.53,3.026,0],true)
    return seats
  }
  const floor=z?1.033:.798
  for(const k of [1,-1]){
    const side=k*(z?.565:.545)
    add(k===1?'pilot':'copilot',k===1?'主驾驶 · 右':'副驾驶 · 左',
      z?2.823:1.926,floor,side,z?1.379:1.144,.918,0,z?-.25:-.206,
      z?[2.817,2.071,side]:[1.92,1.86,side],true)
  }
  for(const rear of [true,false]){
    const yaw=rear?0:PI
    const x=rear?(z?-1.112:-1.122):(z?1.130:.876)
    for(let i=0;i<4;i++){
      const side=(i-1.5)*(z?.49:.489)
      const eye=[rear?(z?-1.091:-1.065):x-.052,z?2.012:1.752,side]
      add((rear?'aft':'front')+(i+1),(rear?'后排':'前排')+' · '+(i+1)+(i===0?' 左窗':i===3?' 右窗':''),
        x,floor,side,z?1.436:1.119,z?.844:.867,yaw,-.14,eye)
    }
  }
  return seats
}

function addMesh(parent,geo,m,x=0,y=0,z=0){
  const o=new T.Mesh(geo,m)
  o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;parent.add(o)
  return o
}
const cloth=color=>new T.MeshStandardMaterial({color,roughness:.84})
function headset(head){
  // The headset and boom mic are seated on the moving head joint.
  const group=new T.Group()
  group.name='Flight headset'
  const shell=cloth(0x494f43),pad=cloth(0x191e20)
  const metal=new T.MeshStandardMaterial({color:0x81887e,metalness:.6,roughness:.31})
  function ell(x,y,z,a,b,c,m){
    const o=addMesh(group,new T.SphereGeometry(1,18,12),m,x,y,z)
    o.scale.set(a,b,c);return o
  }
  function cable(pts,r,m){
    const arc=new T.CatmullRomCurve3(pts.map(p=>V(...p)))
    addMesh(group,new T.TubeGeometry(arc,18,r,7,false),m)
  }
  const dome=addMesh(group,new T.SphereGeometry(1,32,16,0,2*PI,0,1.44),shell,0,.088,-.007)
  dome.scale.set(.123,.163,.144)
  ell(0,.176,-.104,.111,.032,.060,pad)
  for(const i of [-1,1]){
    ell(.097*i,.058,.002,.025,.066,.056,pad)
    ell(.118*i,.058,.002,.020,.054,.046,shell)
    ell(.135*i,.062,.003,.005,.020,.018,metal)
    cable([[.129*i,.057,.003],[.122*i,.111,.016],[.087*i,.160,.036]],.006,pad)
  }
  cable([[.129,.047,.008],[.119,-.017,-.076],[.078,-.029,-.132],[.022,-.029,-.151]],.004,metal)
  ell(.018,-.029,-.15,.023,.013,.014,pad)
  head.add(group)
  return group
}

function makeHarness(body){
  // Fit the restraint to the posed torso; empty seats keep their loose buckles.
  const straps=new T.Group()
  body.add(straps)
  const material=cloth(0x343e3d)
  material.side=T.DoubleSide
  const silver=cloth(0x858f89),black=cloth(0x1c2322)
  for(const side of [-1,1]){
    const path=[[-.091,.492,.139],[-.056,.561,.139],[.022,.564,.151],[.079,.509,.15],[.115,.437,.142],[.13,.382,.136],
      [.151,.286,.116],[.156,.189,.093],[.166,.095,.067],[.189,.028,.012]]
    const lap=[[.045,-.03,.192],[.113,.030,.161],[.167,.035,.093],[.192,.028,.002]]
    for(const points of [path,lap]){
      const g=new T.BufferGeometry(),v=[],ix=[]
      for(let i=0;i<points.length;i++){
        const [forward,up,across]=points[i]
        for(const k of [-1,1]){
          const lapBelt=points===lap
          v.push(side*across+(lapBelt?0:.022*k),up+(lapBelt?.023*k:0),-forward)
        }
        const a=i*2
        if(i)ix.push(a-2,a,a-1,a,a+1,a-1)
      }
      g.setAttribute('position',new T.Float32BufferAttribute(v,3))
      g.setIndex(ix);g.computeVertexNormals()
      addMesh(straps,g,material)
    }
    addMesh(straps,new T.BoxGeometry(.058,.049,.012),silver,side*.131,.356,-.145)
    addMesh(straps,new T.BoxGeometry(.041,.028,.014),material,side*.131,.356,-.149)
  }
  addMesh(straps,new T.BoxGeometry(.091,.069,.028),black,0,.031,-.19)
  addMesh(straps,new T.BoxGeometry(.064,.044,.018),silver,0,.031,-.213)
  addMesh(straps,new T.BoxGeometry(.051,.026,.014),cloth(0xa63025),0,.031,-.226)
  return straps
}

function actor(airframe,kind,refs,primary){
  const avatar=createAvatar(playerMesh)
  const {root,rig}=avatar
  root.name=primary?'FlightCrew':'SeatedVisitor'
  airframe.add(root)
  // Trim near geometry from the rest pose before skinning. The camera can
  // pitch down or turn around without seeing into the neck or shoulder caps.
  const skin=root.getObjectByName('player-skin'), geo=skin.geometry
  const full=geo.index, first=[], p=geo.attributes.position
  const keep=i=>p.getY(i)<1.415
  for(let j=0;j<full.count;j+=3){
    const a=full.getX(j),b=full.getX(j+1),c=full.getX(j+2)
    if(keep(a)&&keep(b)&&keep(c))first.push(a,b,c)
  }
  const lower=new T.Uint16BufferAttribute(first,1)
  const headGear=headset(rig.head)
  const straps=makeHarness(root)
  const fighter=kind==='f'
  const frame={action:'ride',dt:1/60,time:0,speed:0,strafe:0,grounded:true,vertical:0,
    charge:0,release:0,steer:0,pitch:0,contact:1,still:0,carry:null,held:null,ride:null}
  const ride={seat:[0,0,0],cabin:{steps:[],yoke:true},leftRest:[],rightRest:[],leftGrip:[],rightGrip:[]}
  const sitting={height:0,depth:.42,yaw:0}
  const q=new T.Quaternion(),point=V(),wind=new T.Quaternion(),lean=new T.Quaternion()
  let previous=null,near=false,last=0,section
  const upper=[rig.neck,rig.head,rig.thorax,rig.spine]
  const nearJoints=[...upper.slice(0,3),rig.shoulderL,rig.shoulderR,rig.armL,rig.armR]
  function place(seat){
    previous=seat
    const {scale,pilot,offset,cushion,id}=seat
    root.scale.setScalar(scale)
    root.rotation.y=seat.yaw-PI/2
    root.position.copy(offset)
    avatar.setOutfit(pilot?'pine':'mist')
    const bag=root.getObjectByName('canvas-sling')
    if(bag)bag.visible=false
    const h=(cushion-offset.y)/scale
    if(pilot){
      section=id==='pilot'?'R':'L'
      frame.action='ride';frame.ride=ride;frame.sitting=undefined;frame.passengerHands=undefined
      ride.seat[1]=h
      for(const side of [-1,1]){
        const foot=side<0?ride.leftRest:ride.rightRest
        foot[0]=side*(fighter?.133:.138)/scale
        foot[1]=.009
        foot[2]=-(fighter?.384:.601)/scale
      }
    }else{
      frame.action='sit';frame.ride=null;frame.passengerHands='lap'
      sitting.height=h;frame.sitting=sitting
    }
  }
  function pose(seat,firstPerson,time,roll,pitch){
    root.visible=!!seat
    if(!seat)return
    const moved=previous!==seat
    if(moved)place(seat)
    if(moved||near!==firstPerson){
      avatar.firstPerson(near=firstPerson)
      geo.setIndex(near?lower:full)
      geo.setDrawRange(0,geo.index.count)
      skin.castShadow=!near
    }
    headGear.visible=seat.pilot&&!near
    frame.dt=clamp(time-last,0,.05);last=time
    frame.time=time+(primary?0:2.9)
    if(seat.pilot){
      const prefix=fighter?'F16_':'UH_'
      const l=refs[prefix+(fighter?'Throttle':'Collective_'+section)]
      const r=refs[prefix+(fighter?'Stick':'Stick_'+section)]
      function grip(node,x,y,z,out){
        point.set(x,y,z).applyQuaternion(node.quaternion).add(node.position)
          .sub(root.position).applyAxisAngle(Y,-root.rotation.y).divideScalar(seat.scale)
        point.toArray(out)
      }
      if(fighter){
        grip(l,-.022,.10,0,ride.leftGrip)
        grip(r,-.016,.115,0,ride.rightGrip)
      }else{
        grip(l,.331,.056,0,ride.leftGrip)
        grip(r,-.142,.443,0,ride.rightGrip)
      }
    }
    avatar.update(frame)
    if(!fighter&&seat.pilot){
      // Leave a channel between the knees as the cyclic banks.
      for(const side of ['L','R']){
        const gap=side==='L'?-.026:.026
        rig['shin'+side].position.x+=gap
        rig['knee'+side].position.x+=gap
      }
    }
    if(fighter){
      // Tuck both knees inboard of the side consoles and below the lower
      // instrument lip. The heel stays over its pedal on the low cockpit floor.
      for(const s of ['L','R']){
        const knee=rig['knee'+s],shin=rig['shin'+s],thigh=rig['thigh'+s]
        const foot=rig['foot'+s]
        const placed=V(s==='L'?-.127:.127,.470,-.338)
        const orient=(b,old,newDir)=>b.quaternion.premultiply(q.setFromUnitVectors(old.normalize(),newDir.normalize()))
        orient(thigh,V().subVectors(knee.position,thigh.position),V().subVectors(placed,thigh.position))
        orient(shin,V().subVectors(foot.position,knee.position),V().subVectors(foot.position,placed))
        shin.position.copy(placed);knee.position.copy(placed)
        knee.quaternion.slerpQuaternions(thigh.quaternion,shin.quaternion,.5)
      }
      // Recline the fighter pilot to follow the angled headrest.
      const pivot=rig.hip.position
      lean.setFromAxisAngle(X,.198)
      for(const bone of upper){
        bone.position.sub(pivot).applyQuaternion(lean).add(pivot)
        bone.quaternion.premultiply(lean)
      }
    }
    if(near){
      // Move only the top of the shirt behind the near plane. Elbows,
      // wrists, fingers and the entire lower body remain at their contacts.
      for(const joint of nearJoints)joint.position.z+=fighter?.390:.31
      rig.spine.position.z+=fighter?.210:.160
    }
    const phase=time*.7+(primary?.2:2.1)
    const glance=seat.pilot?.078*Math.sin(phase):Math.sin(phase*.65)*.17+Math.sign(-seat.offset.z)*Math.cos(seat.yaw)*.20
    wind.setFromAxisAngle(Y,glance)
    wind.multiply(q.setFromAxisAngle(Z,.10*roll+.015*Math.sin(phase*1.22)))
    wind.multiply(q.setFromAxisAngle(X,-.10*pitch+.025*Math.cos(phase*1.41)))
    rig.head.quaternion.premultiply(wind)
    straps.position.copy(rig.hip.position)
    straps.rotation.x=fighter?.322:seat.pilot?.108:-.112
    straps.visible=!near
  }
  return {pose,ready:avatar.ready}
}

export function installCrew(aircraft,kind){
  const airframe=aircraft.rig.children[0]
  const seats=placements(kind,airframe)
  const pilot=actor(airframe,kind,aircraft.refs,true)
  const visitor=kind==='f'?null:actor(airframe,kind,aircraft.refs,false)
  function update({seat='pilot',inside=false,time=0,roll=0,pitch=0}={}){
    const current=seats.find(s=>s.id===(seat?.id??seat))??seats[0]
    pilot.pose(seats[0],inside&&current===seats[0],time,roll,pitch)
    visitor?.pose(current===seats[0]?null:current,inside,time,roll,pitch)
  }
  update()
  return {seats,update,ready:Promise.all([pilot.ready,visitor?.ready])}
}
