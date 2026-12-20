// SPDX-License-Identifier: MIT
// Screen the whole network on the navigation raster. No world-space rays
// through buildings are taken as instructions to move the ground.
import {resolve} from 'node:path'
import {writeFileSync} from 'node:fs'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {surfaceFor} from '../../../src/content/surface'
import {WaterField} from '../../../src/content/water'
import {SpatialPages} from '../../../src/adapters/mapGeometryPages'
import {tags,single} from './source'

const [raw,file,stage]=process.argv.slice(2).map(t=>resolve(t))
const info=tags(raw)
if(stage)process.chdir(stage)
const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!,a=def.atlas!
const p=new SpatialPages(a,'.'),r=s.roads!,w=r.meta.roads,water=WaterField.for(def,s)
const {cols:C,rows:R}=r.meta,N=C*R
const ind=new Int32Array(N).fill(-1),dist=new Float32Array(N).fill(Infinity)
let length=0
for(const [ix,[,,width,,poly]] of w.entries()){
 const side=width/2+1.2
 for(let j=1;j<poly.length;j++){
  const [x,z]=poly[j-1],[u,v]=poly[j],dx=u-x,dz=v-z,l=dx*dx+dz*dz
  length+=Math.sqrt(l)
  for(let a=Math.max(0,Math.ceil((Math.min(x,u)-side-r.meta.x)));a<C&&a<=(Math.max(x,u)+side-r.meta.x);a++)
  for(let b=Math.max(0,Math.ceil((Math.min(z,v)-side-r.meta.z)));b<R&&b<=(Math.max(z,v)+side-r.meta.z);b++){
   const k=a+b*C,rx=a+r.meta.x-x,rz=b+r.meta.z-z
   const t=l?Math.min(1,Math.max(0,(rx*dx+rz*dz)/l)):0
   const d=Math.hypot(rx-t*dx,rz-t*dz)
   if(d<=side&&d<dist[k]){ind[k]=ix;dist[k]=d}
  }
 }
}
const vis=new Float32Array(N).fill(NaN),floor=new Float32Array(N).fill(Infinity),kind=new Uint32Array(N),page=new Uint16Array(N),chunk=new Uint16Array(N),face=new Int32Array(N)
let tri=0
const refs=p.near(0,0,20000)
for(const [index,ref] of refs.entries()){
 for(const b of p.blocks(ref)){
  const {part:[n,x,y,z,h,m],position:q,ink}=b
  if(m!==0)continue
  s.layers?.roadbed?.render(ref.page,b.chunk,b.fragment,q)
  for(let i=0;i<n;i++){
   const j=i*9,c=i*12,K=ink[c+3],rgb=65536*ink[c]+256*ink[c+1]+ink[c+2]
   if(K!==5&&!(K===0&&(rgb===0xaeaa99||rgb===0xb5ad99||rgb===0xaa947a)))continue
   const ax=x+h*q[j],ay=y+h*q[j+1],az=z+h*q[j+2]
   const dx=(q[j+3]-q[j])*h,dz=(q[j+5]-q[j+2])*h,dy=(q[j+4]-q[j+1])*h
   const ux=(q[j+6]-q[j])*h,uz=(q[j+8]-q[j+2])*h,uy=(q[j+7]-q[j+1])*h
   const det=dx*uz-dz*ux
   if(Math.abs(det)<.00002||Math.hypot(dy*uz-uy*dz,uy*dx-dy*ux)>Math.abs(det)*.40)continue
   tri++
   const x0=Math.ceil((ax+Math.min(0,dx,ux)-r.meta.x)-1e-5),x1=(ax+Math.max(0,dx,ux)-r.meta.x)+1e-5
   const z0=Math.ceil((az+Math.min(0,dz,uz)-r.meta.z)-1e-5),z1=(az+Math.max(0,dz,uz)-r.meta.z)+1e-5
   for(let a=Math.max(0,x0);a<C&&a<=x1;a++)for(let l=Math.max(0,z0);l<R&&l<=z1;l++){
    const k=a+l*C
    if(ind[k]<0)continue
    const rx=a+r.meta.x-ax,rz=l+r.meta.z-az
    const t=(rx*uz-rz*ux)/det,u=(rz*dx-rx*dz)/det
    if(t< -1e-6||u< -1e-6||t+u>1.000001)continue
    const height=ay+dy*t+uy*u
    floor[k]=Math.min(floor[k],height)
    if(!(height<vis[k])){
     vis[k]=height;kind[k]=K*256*65536+rgb;page[k]=index;chunk[k]=b.chunk;face[k]=i
    }
   }
  }
 }
}

const stats={ways:w.length,metres:length,pages:refs.length,triangles:tri,cells:0,projected:0,unknown:0,
  structure:0,shore:0,offWay:0,multilevel:0,otherSupport:0,screened:0,sinks:0,raised:0}
const hits=[],edgeChecks=[]
const edgeTiles=new Set([...s.pages].filter(([,pages])=>pages.some(p=>p.kind==='roadbed-edge')).map(([k])=>k))
for(let i=0;i<N;i++)if(ind[i]>=0){
 stats.cells++
 if(!Number.isFinite(vis[i]))continue
 stats.projected++
 const x=r.x(i),z=r.z(i),road=w[ind[i]],t=info.get(road[0])
 if(!t){stats.unknown++;continue}
 if(!single(t)||r.bridge(x,z)||r.nearDeck(x,z)){stats.structure++;continue}
 if(!s.inBounds(x,z,s.shape.step)||s.isWet(x,z)||water.at(x,z)){stats.shore++;continue}
 if(dist[i]>road[2]/2+.5){stats.offWay++;continue}
 if(vis[i]-floor[i]>.36){stats.multilevel++;continue}
 const cell=Math.floor((z-s.shape.z)/s.shape.step)*(s.cols-1)+Math.floor((x-s.shape.x)/s.shape.step)
 const grade=s.height(x,z)
 const levels=Math.abs(vis[i]-grade)>=.18||edgeTiles.has(s.cell(x,z))?s.levels(x,z):[]
 const edge=levels.filter(t=>t.id.startsWith('surface.roadbed-edge.')).at(-1)
 const elevation=Math.max(grade,edge?.y??-Infinity),gap=vis[i]-elevation
 if(edge)edgeChecks.push({x,z,id:road[0],support:edge.id,grade,elevation,visible:vis[i],gap})
 if(s.omitted(cell)||Math.abs(vis[i]-grade)>=.18&&levels.some(t=>!t.id.startsWith('surface.ground.')&&!t.id.startsWith('surface.roadbed-edge.'))){
   stats.otherSupport++;continue
 }
 stats.screened++
 if(Math.abs(gap)<.18)continue
 if(gap>0)stats.sinks++
 else stats.raised++
 hits.push({x,z,id:road[0],name:road[1],class:road[3],distance:dist[i],width:road[2],elevation,
   visible:vis[i],gap,cost:r.at(x,z),colour:kind[i].toString(16),page:refs[page[i]].page,chunk:chunk[i],face:face[i]})
}
const report={version:def.version,source:a.source,contact:a.contact.sha256,geometry:a.geometry.sha256,
  layers:a.layers?.map(f=>f.sha256),stats,hits,edgeChecks}
console.log(stats)
writeFileSync(file,JSON.stringify(report)+'\n')
