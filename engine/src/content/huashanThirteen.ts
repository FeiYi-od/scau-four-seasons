// SPDX-License-Identifier: MIT
import type {Vec} from './schema'

// HS17 building 13, in metres east and north from the survey origin.
// The imported B1 floor covers the stairs and rear cycle gallery only.
// The court's buried foundation is not the floor of the adjoining rooms.
const c=Math.cos(.003),s=Math.sin(.003)
const point=(u:number,v:number,y:number):Vec=>[-1106+c*u-s*v,y,-377.1-s*u-c*v]
const bay=3.536,stair=78/19,west=5.062474,first=west+6*bay,second=first+stair,east=second+7*bay

export function basement13Contacts(place:(kind:string,p:number[],support?:boolean)=>void){
  const deck:number[]=[],walls:number[]=[]
  function quad(p:number[],a:Vec,b:Vec,c:Vec,d:Vec){
    p.push(...a,...b,...c,...a,...c,...d)
  }
  function face(u:number,v:number,x:number,z:number){
    quad(walls,point(u,v,.41),point(x,z,.41),point(x,z,4.105),point(u,v,4.105))
  }
  function floor(a:number,b:number,v:number,z:number,y:number){
    // The original plates are rounded to centimetres. Overlap the
    // adjoining edges so a point foot can never rest in a rounding gap.
    const l=a-.01,r=b+.01,front=v-.01,back=z+.01
    quad(deck,point(l,front,y),point(r,front,y),point(r,back,y),point(l,back,y))
  }
  function pier(left:number,right:number,front:number){
    face(left,15.18,left,front)
    face(left,front,right,front)
    face(right,front,right,15.18)
    face(right,15.18,left,15.18)
  }
  // The flights climb in opposite directions. The visible ground slab
  // continues underneath each one, alongside the 2.06 m passage.
  floor(first,first+stair-2.06,17.16,25.052,.945)
  floor(east+2.06,east+stair,17.16,26.052,.945)
  // Locked doors and brickwork stop at the existing short wall before
  // the first stair. Leave both lobbies and the open west passage clear.
  face(west-.2,14.96,first-.52,14.96)
  face(west-.1,14.96,west-.1,25.26)
  face(east-bay,24.06,east,25.06)
  pier(east+stair-.22,east+stair,14.74)
  for(const [a,count] of [[west,6],[second,7]]){
    const b=a+count*bay
    floor(a,b,14.96,24.15,.93)
    for(let i=0;i<=count;i++){
      const u=a+i*bay
      if(i>0&&i<count)face(u,16.46,u,23.952)
      // Projecting brick piers. The end posts define the clear widths
      // of the two entries (the first opening is 3.665 m wide).
      const left=i===0?u-.22:u-.18,right=i===count?u+.22:u+.18
      const front=i>0&&i<count&&(count-i)%2?14.68:14.74
      pier(left,right,front)
    }
  }
  place('huashan-13-slab',deck,true)
  place('huashan-13-wall',walls)
}

export function basement13Fit(key:string,p:Float32Array){
  // Independently rounded court and east threshold edges leave a
  // 6 mm crack under stationary feet. Overlap them by moving the edge 1 cm.
  if(key==='surface.hs17-floor.-33.-13'){
    for(let i=0;i<p.length;i+=3){
      if(p[i]>=-1050.92&&p[i]<=-1046.79&&Math.abs(p[i+1]-.95)<.001&&
         Math.abs(p[i+2]+392.235)<.006)p[i+2]+=.01
    }
  }
  // The rear wall steps out by a metre over just the last bay. End the
  // imported straight run at the bend. The original end cap stays put.
  if(key!=='surface.hs17-wall.-34.-13')return
  for(let i=0;i<p.length;i+=3){
    if(Math.abs(p[i]+1050.94)>.01||Math.abs(p[i+2]+402.325)>.06||p[i+1]<.88||p[i+1]>2.9)continue
    p[i]+=s-c*bay
    p[i+2]+=c+s*bay
  }
}
