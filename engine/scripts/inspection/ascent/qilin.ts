// SPDX-License-Identifier: MIT
// In d699161 several level-1 blocks carry the actual steps. The broad
// sloping soffit in level 0 is never a substitute for the top tread.
import {createHash} from 'node:crypto'
import type {Vec} from '../../../src/content/schema'
import type {flights} from './flights'

type Read=Parameters<typeof flights>[0]
type Range=[page:string,chunk:number,first:number,last:number,red:number,area:number,count:number]
const dorm='2a26618713d59328',stair='622238366286fc02'
const fifth='b605f66b80d689f3',granite='ea33fa1ba04080a2',fan='cba7c291c41d6f08'
const q33:Range[]=[
  [dorm,7,96,97,206,7,2],[dorm,7,104,105,206,1.8,2],
  [dorm,14,670,671,113,579,2], // plinth, cropped to the open corridor
  [dorm,14,690,699,150,102,4],[dorm,15,378,419,150,102,12],
  [dorm,14,800,805,206,3.9,4],[dorm,15,572,593,206,3.9,12],
  [dorm,17,497,498,113,26,2],[dorm,17,515,524,206,2.1,6],[dorm,18,383,400,206,2.1,10],
  [stair,31,60,171,193,.21,24],[stair,32,136,481,193,.21,72],[stair,33,125,464,193,.21,70],
  [stair,34,128,473,193,.21,72],[stair,35,28,267,193,.21,50]
]
const j5:Range[]=[
  // Front fan, turning apron, hall and internal corridor.
  [fan,30,2380,3504,153,.09,528],
  [fifth,6,1661,1739,153,1.5,20],[fifth,13,1163,1167,153,1.5,2],[fifth,13,4280,4466,153,1.5,48],
  [fifth,13,7792,7806,209,2.4,8],[fifth,6,2043,2063,209,3,10],[fifth,6,863,867,209,14,3],
  // Change-of-direction slabs, seven floor platforms and 120 nosings.
  [fifth,6,1379,1384,196,4,4],[fifth,7,1269,1282,196,4,8],
  [fifth,6,1403,1412,132,5.9,6],[fifth,7,1323,1334,132,5.9,7],[fifth,7,415,415,132,16,1],
  [granite,22,8,55,196,.28,20],[granite,23,79,237,196,.28,66],[granite,24,48,191,196,.28,66],
  [granite,25,76,230,196,.28,64],[granite,26,13,71,196,.28,24],
  // The narrow stone nosing on every change of level spans a 6 cm
  // transition. Omitting it can leave an occasional unsupported foot ray.
  [granite,22,262,262,173,.06,1],[granite,22,493,493,173,.06,1],
  [granite,23,590,590,173,.06,1],[granite,23,1156,1163,173,.06,5],
  [granite,24,533,535,173,.06,2],[granite,24,964,970,173,.06,4],
  [granite,25,723,723,173,.06,1],[granite,25,1619,1626,173,.06,5],
  [granite,26,675,675,173,.06,1],[granite,26,4604,4608,173,.06,3],
  // A702 threshold, aisle, door strip and study room floor.
  [granite,26,4597,4598,190,.20,2],[fifth,7,1515,1516,57,24,2],
  [fifth,7,2473,2474,57,.82,2],[fifth,7,686,687,57,94,2]
]
export const qilinSource={
  qilin:{plot:'1159609641',course:'qn33',ref:'scau-four-seasons@5aaecd1/src/districts/qilin_south/model.py',
    sha256:'16c47541c7dda7a61e477117a8a76738c5dc5bb18b33ec1ab51fb65c1c831bd0',ranges:q33},
  fifth:{plot:'957193796',course:'a702',ref:'R63/A702C.json#/routes/front/foot',
    sha256:'6fdbae88046c63c69b70b5bfd9c4ec84a2677f45ae3e23e078fe4b2debdb3c01',ranges:j5}
}

function clip(triangle:Vec[],limit:number){
  const points:Vec[]=[]
  for(const [i,a]of triangle.entries()){
    const b=triangle[(i+1)%3]
    if(a[2]>=limit)points.push(a)
    if((a[2]>=limit)!==(b[2]>=limit)){
      const k=(limit-a[2])/(b[2]-a[2])
      points.push([a[0]+k*(b[0]-a[0]),a[1]+k*(b[1]-a[1]),limit])
    }
  }
  return points.slice(2).map((p,j)=>[points[0],points[j+1],p])
}

export function qilinFlights(read:Read){
  const faces:ReturnType<Read>['face'][]=[]
  const hash=createHash('sha256')
  for(const [kind,source]of Object.entries(qilinSource)){
    for(const [page,chunk,lo,hi,red,min,count]of source.ranges){
      let n=0
      for(let i=lo;i<=hi;i++){
        const item=read(page,chunk,i,kind)
        if(item.red!==red)continue
        const {face}=item,[a,b,c]=face.triangle
        const area=((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]))*.5
        if(area<min||Math.max(a[1],b[1],c[1])-Math.min(a[1],b[1],c[1])>.005)continue
        if(page===granite&&area>.345||page===fan&&area>.15||page===stair&&area>.22)continue
        n++
        hash.update(JSON.stringify([page,chunk,i,face.triangle.flat().map(v=>Math.round(v*1000))]))
        if(page===dorm&&chunk===14&&lo===670){
          // The ground-floor base spans the closed rear volume. Stop at
          // the visible edge of the common porch, below the upper slabs.
          for(const triangle of clip(face.triangle,-148.158))faces.push({...face,triangle})
        }else faces.push(face)
      }
      if(n!==count)throw Error('ascent-qilin-count '+[page,chunk,lo,n,count])
    }
  }
  const projection=hash.digest('hex')
  if(projection!=='2dc486f297f586775344395a8ea90c79d451c4f829e6cd11044cddab78fa25a6')throw Error('ascent-qilin-projection '+projection)
  return {faces,evidence:{projection,...qilinSource}}
}

export function qilinCourses(){
  const q=(u:number,v:number,h:number):Vec=>[912.86+u,h,-143.54-v]
  const dorm=[q(-6,1.05,-8.48),q(-4,1.05,-8.46),q(-4,3.55,-8.34),q(0,3.55,-8.34),q(0,1.05,-8.15)]
  for(let i=0;i<8;i++){
    const h=-5.084+3.04*i,half=h-(i?1.52:1.534)
    dorm.push(q(0,-3.77,half),q(1.29,-3.77,half),q(1.29,1.05,h),q(0,1.05,h))
  }
  dorm.push(q(0,3.5,16.196),q(-5,3.5,16.196))
  // R63's first approach is below the frozen terrain. Use the current
  // grade at the same XY and follow only the visible exterior fan.
  const fifth:Vec[]=[[733.042741,-9.248,-291.749217],
    ...[[726.6469,298.2407],[723.2149,301.7241],[721.0062,303.9658],[719.7284,303.9856],
      [716.9843,302.1348],[714.9459,301.4825],[700.227,301.307],[699.2619,301.9736],
      [698.9356,313.0345],[699.8628,314.1521]].map(([x,z]):Vec=>[x,-7.956,-z])]
  for(let i=0;i<6;i++){
    const h=-7.95+i*3.69
    fifth.push([704.466,h+1.845,-314.209],[704.466,h+1.845,-316.209],[699.116,h+3.69,-316.159])
    if(i<5)fifth.push([699.116,h+3.69,-314.159])
  }
  for(const [x,z]of [[697.7475,315.8505],[696.7575,315.8387],[693.3538,315.6301],
    [693.0656,314.8037],[693.1959,303.8714],[693.2829,296.5719]])fifth.push([x,14.184,-z])
  return [{id:'qn33',zone:'启林南 33 栋 · 西侧棚下经折返楼梯至九层外廊',points:dorm},
    {id:'a702',zone:'教五 A 栋 · 前院经正门至七层 A702 自修室',points:fifth}]
}
