// SPDX-License-Identifier: MIT
// The dry lip of a road may end centimetres before a stone quay. The
// survey grid cannot represent both. Keep clipped source triangles keyed
// to the WSP, in contact-page order, without altering the bank underneath.
import type {ContactRow,Page} from './surface'

export type RoadEdge=[way:string,page:string,chunk:number,fragment:number,face:number]
export const edgeKind='roadbed-edge'

export class RoadEdges{
  private readonly index=new Map<string,number>()
  constructor(readonly refs:RoadEdge[][],private rows:ContactRow[],pages:Page[]|undefined,
    supports:string[],private bytes:Uint8Array){
    if(!pages||!rows.length||!Array.isArray(refs)||refs.length!==rows.length||
      supports.length!==1||supports[0]!==edgeKind)throw Error('Invalid road edge index')
    // WSP bands partition the source by triangle size. A narrow sidewalk
    // and its adjacent wider asphalt face commonly live in different bands.
    const sources=new Map(pages.filter(p=>p[0]===0||p[0]===1).map(p=>[p[11],p[3]]))
    for(const [i,[x,z,kind,count]] of rows.entries()){
      if(kind!==edgeKind||!Array.isArray(refs[i])||refs[i].length!==count)throw Error('Invalid road edge page')
      this.index.set('surface.'+kind+'.'+x+'.'+z,i)
      for(const stamp of refs[i]){
        if(!Array.isArray(stamp)||stamp.length!==5)throw Error('Invalid road edge provenance')
        const [way,page,chunk,first,face]=stamp,n=sources.get(page)
        if(!n||typeof way!=='string'||!/^\d{1,16}\.\d{1,6}$/.test(way)||
          ![chunk,first,face].every(v=>Number.isSafeInteger(v)&&v>=0)||
          chunk>first||first+face>=n)throw Error('Invalid road edge source')
      }
    }
  }
  source(id:string){
    const i=this.index.get(id)
    if(i===undefined)return
    return {bounds:this.rows[i].slice(4),faces:this.refs[i].map(t=>t.slice() as RoadEdge)}
  }
  // Decode in centimetres, before exposing any pages to the physics stream.
  // A wrong origin, vertical skirt or downward winding must be rejected.
  validate(tile:number){
    let offset=0
    for(const [tx,tz,,n,x0,z0,x1,z1] of this.rows){
      let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity
      for(let j=0;j<n;j++){
        const p=(k:number)=>{
          const i=offset+j+2*k*n
          return (this.bytes[i]|this.bytes[i+n]<<8)<<16>>16
        }
        for(let k=0;k<9;k+=3){
          const x=tx*tile*100+p(k),z=tz*tile*100+p(k+2)
          left=Math.min(left,x);right=Math.max(right,x)
          back=Math.min(back,z);front=Math.max(front,z)
        }
        const u=p(3)-p(0),v=p(4)-p(1),w=p(5)-p(2),a=p(6)-p(0),b=p(7)-p(1),c=p(8)-p(2)
        const area=w*a-u*c
        if(area<1||Math.hypot(v*c-w*b,u*b-v*a)>.5*area)throw Error('Invalid road edge grade')
      }
      if(x0!==Math.floor(left/100)||x1!==Math.ceil(right/100)||
        z0!==Math.floor(back/100)||z1!==Math.ceil(front/100))throw Error('Invalid road edge bounds')
      offset+=18*n
    }
  }
}
