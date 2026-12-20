// SPDX-License-Identifier: MIT
import type {Entity,Vec} from '../../../src/content/schema'

type Face={page:string;chunk:number;sourceFace:number;kind:string;triangle:Vec[]}
type Reader=(page:string,chunk:number,i:number,kind:string)=>{face:Face;red:number}
type Range=[page:string,chunk:number,lo:number,hi:number,red:number,minArea:number,count:number]
const college='18c2a5a523ee624a',steps='28f906fc60d93461',library='6b6637b1fcaed0d9'
const south:Range[]=[
  // R60 main library, 32 broad treads (one spans two pages), stone
  // landing, threshold and the continuous structural floor of the foyer.
  ['d7276bd282ea2425',0,1322,1589,216,7,63],
  [library,4,1894,1894,216,7,1],
  [library,4,1423,1450,203,31,2],
  [library,4,2392,2396,217,24,2],
  [library,4,304,308,129,352,2]
]
const east:Range[]=[
  // The 8 exterior treads are individually graded in older exports.
  // Enable only when the rigid datum has restored the reviewed surfaces.
  [college,9,1016,1073,149,.95,16],
  [college,9,1356,1357,182,15,2],
  [college,9,3491,3492,36,1.5,2],
  [college,9,3535,3536,148,125,2],
  // Original finish faces of eight switchbacks + four turning landings.
  [steps,18,958,1107,199,.28,70],
  [steps,19,995,1152,199,.28,80],
  [steps,20,836,917,199,.28,42],
  [college,9,3475,3488,199,6.7,8],
  // Curved gallery and return slabs. The well is open at each floor.
  [college,9,3319,3472,199,.001,78],
  [college,9,3495,3534,148,.001,20],
  [college,10,2481,2530,199,.001,26],
  ['fcf5ce569cfe27bf',6,4129,4150,199,.001,12],
  ['fcf5ce569cfe27bf',6,4153,4154,148,.001,2],
  ['fcf5ce569cfe27bf',7,3030,3035,199,.001,4]
]
const evidence={
  library:{plot:'614119184',asset:'r60-library',metadata:'0a602de7e31844efeac2e0896a1e0ae6c7a850bd692b2eed88ca8994be6b8c7c',ranges:south},
  college:{plot:'8503651',asset:'r60-college',metadata:'c9cf487f61d46b65def3c6425910b67b0a794691fb8ef186d342f8d789de0dbe',ranges:east}
}

// The old approach starts above the graded road. Retain the source's
// roughly 1:4 inclination and extend its visible stone skirt into the bank.
function approach():Entity{
  const angle=Math.atan2(.87,3.37),yaw=.0059,dx=19.075-.47*Math.sin(angle)
  return {id:'ascent.sx.apron',name:'数信楼 · 东阶前坪缓坡（游戏补建）',
    p:[-698.47+Math.cos(yaw)*dx+Math.sin(yaw)*3.23,4.785-.47*Math.cos(angle),-391.935-Math.sin(yaw)*dx+Math.cos(yaw)*3.23],
    body:{mode:'fixed',shape:'box',size:[Math.hypot(.87,3.37),.94,5.54],rotation:[0,yaw,-angle],surface:'stone'},
    view:{kind:'box',color:'#aaa69a'}}
}

export function flights(read:Reader){
  const base=read(college,9,1016,'college').face.triangle
  const matches=(x:number,y:number)=>Math.abs(x-y)<.004
  if(base.every((p,i)=>matches(p[1],[5.078,5.33,4.972][i])))return
  if(!base.every(p=>matches(p[1],5.388)))throw Error('ascent-college-datum')
  const faces:Face[]=[]
  for(const [kind,{ranges}]of Object.entries(evidence)){
    for(const [page,chunk,lo,hi,color,min,count]of ranges){
      const first=faces.length
      for(let i=lo;i<=hi;i++){
        const {face,red}=read(page,chunk,i,kind)
        if(red!==color)continue
        const [a,b,c]=face.triangle
        const area=((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]))*.5
        if(area<min||page===steps&&area>.45||Math.max(a[1],b[1],c[1])-Math.min(a[1],b[1],c[1])>.045)continue
        faces.push(face)
      }
      if(faces.length-first!==count)throw Error('ascent-flight-count '+[page,chunk,lo,count,faces.length-first])
    }
  }
  // The signed library shares the R74.3 pad, 12 cm below the legacy
  // Blender shell. Do not reapply the old grade to the decoded triangles.
  const first=faces.filter(f=>f.kind==='library').flatMap(f=>f.triangle.map(v=>v[1]))
  if(!matches(Math.min(...first),4.196)||!matches(Math.max(...first),8.752))throw Error('ascent-library-datum')
  return {faces,entity:approach(),evidence}
}

export function flightCourses(){
  const sx=(u:number,v:number,h:number):Vec=>[-698.47+.999994*u-.00338*v,h,-391.935-.00338*u-.999994*v]
  const points=[sx(21.3,-3.18,4.52),sx(17.95,-3.18,5.08),sx(14,-3.18,6.6),sx(9,-3.18,6.61),
    sx(-.9,-3.2,6.6),sx(-1,0,6.6)]
  for(let j=0;j<4;j++){
    const h=6.606+j*3.64
    points.push(sx(4.6,0,h+1.82),sx(4.6,2.78,h+1.82),sx(-1.12,2.78,h+3.64),sx(-1.12,0,h+3.64))
  }
  const library=[[-5.3,4.07],[-.7,4.14],[16,8.75],[17,8.75],[19,8.75],[25,8.75],[31.5,8.75]]
    .map(([v,h]):Vec=>[-498.841+.9791165*.05-.2033*v,h,16.111-.2033*.05-.9791165*v])
  return [{id:'sx5',zone:'数信楼 · 东门至五层楼梯厅',points},{id:'lib1',zone:'图书馆 · 南门至首层门厅',points:library}]
}
