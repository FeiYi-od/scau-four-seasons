// SPDX-License-Identifier: MIT
import type {SurfaceData} from './surface'
import type {Point as P} from './xiyuanWest'
import type {Place} from './huashanGate'
import {onRoad} from './huashanAvenue'
import {courtY} from './huashanLakeside'
import {shedParked14} from './huashanFront14'
import {stadiumSection} from './huashanStadium'
import {galleryBikes19,middlePad19} from './huashanNineteen'

// The bus stop is on the building apron, measured back from its road kerb.
// Keep the artwork vertical even though the pavement climbs along the road.
export function stopFrame(s:SurfaceData,survey=s.west?.court){
  // In the return view at 07:29.5 only the right edge is visible.
  const road=onRoad(s,'613986272.0'),a=survey?15.45:14.694,b=3.535
  const y=road.at(a,0)[1]+.181+.011*(b-2.68)
  const [x,,z]=road.at(a,b)
  const [u,,v]=road.at(a-1,b),d=Math.hypot(u-x,v-z)
  // Back at 07:16.5, edge-on at 07:18, then the front at 07:19.5.
  // The long edges of the plate run parallel to the pavement here.
  const dx=(u-x)/d,dz=(v-z)/d
  return (right:number,height:number,out=0):P=>[x+right*dx-out*dz,y+height,z+right*dz+out*dx]
}

// Footage A079–081, A087–090, A100–102. Only stationary bikes are
// placed. Heights at both wheel contacts determine the chassis rotation.
export function stopMopeds(s:SurfaceData){
  const lane=onRoad(s,'613986272.0'),upper=onRoad(s,'613986274.0')
  const bike=(color:number,at:(distance:number)=>P,trim=color)=>{
    const front=at(.55),rear=at(-.55)
    const dx=front[0]-rear[0],dz=front[2]-rear[2],d=Math.hypot(dx,dz)
    const tilt=Math.atan2(front[1]-rear[1],d),yaw=Math.atan2(-dx,-dz)
    const x=(front[0]+rear[0])*.5,y=(front[1]+rear[1])*.5-.003,z=(front[2]+rear[2])*.5
    const point=(u:number,v:number,h:number):P=>[x+(u*dx-v*dz)/d,y+h+Math.tan(tilt)*u,z+(u*dz+v*dx)/d]
    return {color,x,y,z,yaw,tilt,point,trim}
  }
  // B088 to B090. The three parked mopeds face the existing trunk
  // along the west edge of the middle path to Hall 19.
  const left19=(a:number,b:number,angle:number)=>(d:number):P=>{
    const x=a-d*Math.cos(angle),z=b-d*Math.sin(angle)
    return [x,middlePad19(s,x,z),z]
  }
  const curb=(d:number):P=>{
    const [x,,z]=upper.at(68.52-d,-1.965)
    // This contact sits on the sloped part of walkway19's road gutter.
    const axis=-362.02-.451*(x+1256.8)
    return [x,s.height(x,axis-1.74/.91155)+.136,z]
  }
  const side=(d:number):P=>{
    const x=-1326.154-.93937*d,z=-352.64+.3429*d
    const p=stadiumSection(s,z),k=(p.x-x)/(p.x-p.back)
    return [x,p.edge(k)[1],z]
  }
  const porch=(a:number,d:number):P=>{
    const k=a+.13*d,t=4.45-.9915*d
    const [x,,z]=lane.at(k,t)
    return [x,lane.at(k,0)[1]+.181+.011*(t-2.68),z]
  }
  return [
    bike(0x272731,left19(-1295.53,-368.99,.048)),
    bike(0x303036,left19(-1295.46,-368.19,.096),0xe0dfdb),
    bike(0xe1e9e9,left19(-1295.31,-367.36,.12),0x93b6ce),
    ...shedParked14(s).map(({color,at})=>bike(color,at)),
    bike(0x24252a,curb),
    bike(0x3672a8,side),
    bike(0xe8e6de,d=>lane.at(19.93+d,2.15,.096)),
    bike(0x464776,d=>porch(23.9,d)),
    bike(0xe4e3dd,d=>porch(24.74,d)),
    bike(0x76abcf,d=>lane.at(34.05+d,-1.56,.096)),
    // The yellow bike at the white lamp in A123–125 faces the camera.
    bike(0xe6ba29,d=>{
      const [x,,z]=lane.at(177.812-.958*d,3.631-.287*d)
      return [x,courtY([x,0,z])-.016,z]
    },0x303332),
    ...galleryBikes19(s).map(({color,at})=>bike(color,at))
  ]
}

export function stopContacts(s:SurfaceData,place:Place,survey=s.west?.court){
  const shell=(name:string,p:P[],h:number)=>{
    const lift=(a:P):P=>[a[0],a[1]+h,a[2]]
    const sides:number[]=[]
    for(let i=0;i<p.length;i++){
      const a=p[i],b=p[(i+1)%p.length]
      sides.push(...a,...b,...lift(b),...a,...lift(b),...lift(a))
    }
    place(name,sides)
  }
  stopMopeds(s).forEach(({point:q},i)=>{
    shell('huashan-still-ride-'+i,[q(-.73,-.202,-.05),q(.73,-.202,-.05),q(.73,.202,-.05),q(-.73,.202,-.05)],1.07)
  })
  const p=stopFrame(s,survey)
  shell('huashan-bookshop-stop',[p(-.07,-.05,-.07),p(.07,-.05,-.07),p(.07,-.05,.07),p(-.07,-.05,.07)],2.03)
}
