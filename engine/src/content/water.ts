// SPDX-License-Identifier: MIT
import type {Entity,Vec,WorldDef} from './schema'
import type {SurfaceData} from './surface'

type Face=[Vec,Vec,Vec]
export type Basin={id:string;name:string;faces:Face[];depth:number;density:number;flow:[number,number];carve:boolean}
export type WaterSample={body:Basin;level:number}
type Triangle={body:Basin;ax:number;az:number;ay:number;bx:number;bz:number;by:number;cx:number;cz:number;cy:number;inv:number}
const key=(i:number,j:number)=>i*65536+j
const tile=32
const indices=new WeakMap<WorldDef,WaterField>()

function build(e:Entity):Basin{
  const spec=e.water!,{depth,density=1000,flow=[0,0]}=spec
  const [x,y,z]=e.p,cos=Math.cos(e.yaw??0),sin=Math.sin(e.yaw??0)
  const apply=([u,h,v]:Vec):Vec=>[x+u*cos+v*sin,y+h,z+v*cos-u*sin]
  let local=spec.faces
  if(!local){
    const [w,l]=spec.size!,s=w/2,t=l/2
    local=[[[s,0,t],[s,0,-t],[-s,0,t]],[[-s,0,t],[s,0,-t],[-s,0,-t]]]
  }
  const faces=local.map(([a,b,c]):Face=>[apply(a),apply(b),apply(c)])
  return {id:e.id,name:e.name,faces,depth,density,flow,carve:!!spec.basin}
}

function top(faces:Triangle[]|undefined,x:number,z:number,y:number|undefined,previous?:WaterSample){
  let value=previous
  if(!faces)return value
  for(const t of faces){
    const dx=x-t.ax,dz=z-t.az
    const u=(dx*t.cz-dz*t.cx)*t.inv
    if(u< -1e-7||u>1.0000001)continue
    const v=(dz*t.bx-dx*t.bz)*t.inv
    if(v< -1e-7||u+v>1.0000001)continue
    const level=t.ay+u*t.by+v*t.cy
    if(y!==undefined&&(y>level||y<level-t.body.depth-.015))continue
    if(!value||value.level<level)value={body:t.body,level}
  }
  return value
}

/** Same triangle vertices in rendering, headless physics, author inspection
 * and replay. No Rapier sensor for every patch and no dependency on page LOD. */
export class WaterField{
  readonly bodies:Basin[]=[]
  private cells=new Map<number,Triangle[]>()
  private large:Triangle[]=[]
  readonly floor?:Int16Array
  static for(def:WorldDef,land?:SurfaceData){
    const field=indices.get(def)
    if(field)return field
    const result=new WaterField(def.entities,land)
    indices.set(def,result)
    return result
  }
  constructor(entities:Entity[],land?:SurfaceData){
    for(const e of entities){
      if(!e.water)continue
      const body=build(e)
      this.bodies.push(body)
      for(const [[ax,ay,az],[x,y,z],[u,v,w]] of body.faces){
        const bx=x-ax,bz=z-az,cx=u-ax,cz=w-az
        const tri={ax,ay,az,bx,bz,by:y-ay,cx,cz,cy:v-ay,body,inv:1/(bx*cz-bz*cx)}
        const l=Math.floor(Math.min(ax,x,u)/tile),r=Math.floor(Math.max(ax,x,u)/tile)
        const b=Math.floor(Math.min(az,z,w)/tile),t=Math.floor(Math.max(az,z,w)/tile)
        if((r-l+1)*(t-b+1)>256){this.large.push(tri);continue}
        for(let i=l;i<=r;i++)for(let j=b;j<=t;j++){
          const id=key(i,j),faces=this.cells.get(id)
          if(faces)faces.push(tri)
          else this.cells.set(id,[tri])
        }
      }
    }
    if(land&&this.bodies.some(x=>x.carve))this.floor=this.channel(land)
  }
  at(x:number,z:number,y?:number){
    const triangles=this.cells.get(key(Math.floor(x/tile),Math.floor(z/tile)))
    const value=top(triangles,x,z,y)
    return this.large.length?top(this.large,x,z,y,value):value
  }
  /** Only cut samples inside the surveyed shore. Leave the original map
   * grid (including road and deck heights) untouched for path planning.
   * Source data records surface level, not lake depth. Construct a sloping
   * shelf at the rim and relax against higher neighbours, so this is also
   * a physically reachable, continuous path back out of the water. */
  private channel(s:SurfaceData){
    const grid=s.grid.slice(),c=s.cols,h=s.shape,wet:number[]=[]
    for(let byte=0;byte<s.wet.length;byte++){
      const bits=s.wet[byte]
      if(!bits)continue
      for(let j=0;j<8;j++)if(bits&(1<<j)){
        const i=byte*8+j
        if(i<c||i>=grid.length-c||i%c===0||i%c===c-1)continue
        const x=h.x+(i%c)*h.step,z=h.z+Math.floor(i/c)*h.step
        const q=this.at(x,z)
        if(!q?.body.carve||s.roads?.bridge(x,z)||grid[i]>100*(q.level+.17))continue
        grid[i]=Math.min(grid[i],Math.max(-32768,Math.round((q.level-q.body.depth)*100)))
        wet.push(i)
      }
    }
    const slope=Math.round(100*h.step*.37)
    for(let pass=0;pass<12;pass++){
      let changed=false
      for(let j=0;j<wet.length;j++){
        const i=wet[pass%2?wet.length-1-j:j]
        const limit=Math.min(s.grid[i],Math.max(grid[i-1],grid[i+1],grid[i-c],grid[i+c])-slope)
        if(grid[i]<limit){grid[i]=limit;changed=true}
      }
      if(!changed)break
    }
    return grid
  }
}
