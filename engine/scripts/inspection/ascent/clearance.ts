// SPDX-License-Identifier: MIT
// Offline source geometry QA. The collision system can report a clean walk
// through ornamental glass. Cross-check visible source faces independently.
import {readFileSync,realpathSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {Ray,Triangle,Vector3} from 'three'
import {SpatialPages} from '../../../src/adapters/mapGeometryPages'
import {compileAtlas} from '../../../src/content/compileAtlas'
import {r78Addresses,r78Routes} from './r78'
import {auditAccess} from './access'

type Note={parcel:string;source:string;problem:string;observed:string;acceptance:string;sourceLines:number[]
  probes:[x:number,y:number,z:number][]}
const notes:Note[]=[
  {parcel:'205381524',source:'WSP / architecture-entry-3-205381524',sourceLines:[],
    problem:'一组门阶投影位置与更高的踏面重合。需要判断是否同时保留了旧接台和新外阶。',
    probes:[[878.652,-6.436,538.689],[878.032,-6.122,538.689],[877.412,-5.808,538.689]],
    observed:'下层为登记的五级接台，上层沿同一方向递升。两层之间不可当作室内楼梯净高。',
    acceptance:'核对相邻三条剖面和门口落点。只保留与实际门槛连续的可见踏面和匹配的脚底接触。'},
  {parcel:'317102401',source:'WSP / 181bf4c80ada1e4e',sourceLines:[],
    problem:'西园东侧室外五级台阶与原平面支撑分离，需与旁边已走通的主入口分开核查。',
    probes:[[-1108.268,2.284,-453.857],[-1107.799,2.596,-454.359],[-1107.331,2.908,-454.86]],
    observed:'源面同时含石材饰面和下方芯体，不能把两者当成两层楼梯。地块为临近参照，未认定归属。',
    acceptance:'核实第五级后的平台、门洞和真实去向。保留台阶高度和前缘，入口与平台都要双向实走。'},
  {parcel:'205495146',source:'WSP / 2dec518cd1dfb8f4',sourceLines:[],
    problem:'教学楼西侧折返梯的逐级模型与地面接触层缺少对应关系。',
    probes:[[656.801,2.197,590.803],[656.87,3.025,592.314],[656.952,3.983,594.136]],
    observed:'同一跑有 12 处踏面候选。沿坡斜板与踏面各自有面号。上层楼梯的最低命中另列。',
    acceptance:'定位起点、转台和整组折返梯，按朝上踏面恢复接触，确认楼板洞口和前院路线后再登记可达楼层。'},
  {parcel:'8503651',source:'R60 / college/versions/K/meta.json',sourceLines:[],
    problem:'刚性楼体保留原门槛后，东阶原首级比铺地高约 82 厘米。',
    probes:[[-680.91,4.565,-388.814],[-681.14,5.388,-388.814]],
    observed:'游戏中已补可见石坡 ascent.sx.apron。下列 WSP 剖面保留原接缝，不含该实体。',
    acceptance:'源稿将东阶前坪坡面延至新铺地，再撤下游戏补件并复跑 sx5。'},
  {parcel:'1159609641',source:'scau-four-seasons@5aaecd1/src/districts/qilin_south/model.py',sourceLines:[468,488,507,511,512,710,772],
    problem:'横廊折返梯的支撑需要随源踏面一起导出。',
    probes:[[912.861,-7.981,-143.54],[914.154,-6.447,-140.689],[912.86,16.196,-144.59]],
    observed:'16 跑共 144 级，不跨至 32 栋。已通过 ascent-qilin 恢复，测点包括首跑、回程和九层梯厅。',
    acceptance:'重出楼梯时明确附带踏面、错层平台、外廊与栏杆的宿主和净空。复跑 qn33，不把上端平台当作屋面。'},
  {parcel:'957193796',source:'R63 / A702C.json#/routes/front/foot',sourceLines:[],
    problem:'前院起点高程已变，室内平台的收边及 A702 两处门口不能按面面积直接过滤。',
    probes:[[733.042741,-9.248,-291.749217],[729.117365,-9.495,-295.733319],
      [700.293945,3.1215,-316.161346],[700.294373,6.8115,-316.161346],
      [697.397,14.201,-315.853],[693.102,14.182,-314.151]],
    observed:'R63 按梯厅对齐后的起点为 -11.669 米，已低于当前前院。游戏按现地面接扇形入口。收边和门槛已恢复。',
    acceptance:'重新投影旧路线的前段。保留 6.2 厘米宽转角石、教室门槛、过道接缝，复跑 a702 全程逐帧核验。'}
]
const round=(v:number)=>+v.toFixed(5)
type Hit={id:string;name:string;triangle:number;packet:number;y:number;level:number;count:number;fragment:number}
type Probe={x:number;y:number;z:number;hits:Hit[];cross:Hit[];prev?:Probe;tick?:number}
const key=(x:number,z:number)=>Math.floor(x)*1e5+Math.floor(z)
const height=1.76
const routeIds=new Set(['xy','hs','hs12-4f','hs13-4f','hs12-5f','hs13-5f','js','jsrf','sx5','lib1','qn33','a702',...r78Routes.map(t=>t.id)])

export function clearance(root:string){
  const index=auditAccess(root)
  const {meta,surface}=compileAtlas('content/campus/atlas.json',root)
  const pages=new SpatialPages(meta,root)
  const bins=new Map<number,Probe[]>(),occupied=new Set<string>()
  const add=(x:number,y:number,z:number,prev?:Probe,tick?:number):Probe=>{
    // Store just one previous point. Do not serialize a linked walk.
    const p={x,y,z,prev,tick,hits:[],cross:[]}
    const cell=key(x,z),list=bins.get(cell)??[]
    list.push(p);bins.set(cell,list)
    return p
  }
  const checks=notes.map(t=>t.probes.map(([x,y,z])=>add(x,y,z)))
  const routes=index.routes.filter(t=>routeIds.has(t.id)).map(r=>{
    const {trace}=JSON.parse(readFileSync(join(root,r.file),'utf8'))
    const points:Probe[]=[]
    for(const [tick,x,y,z]of trace){
      const last=points.at(-1)
      if(last&&Math.hypot(last.x-x,last.z-z)<.09)continue
      points.push(add(x,y,z,last,tick))
    }
    return {id:r.id,file:r.file,sha256:r.sha256,points}
  })
  const treads=r78Addresses()
  const ray=new Ray(),tri=new Triangle(),tmp=new Vector3()
  for(const cell of bins.keys()){
    const x=Math.round(cell/1e5),z=cell-x*1e5
    for(const ref of pages.near(x+.5,z+.5,1.1))if(ref.level<=1)occupied.add(ref.page)
  }
  for(const ref of pages.near(0,0,9999)){
    if(!occupied.has(ref.page)||ref.level>1)continue
    for(const {part:[n,u,v,w,step],position,chunk,fragment}of pages.blocks(ref)){
      const p=position.slice()
      surface.layers?.elevation?.adjust(ref.page,fragment,p)
      surface.layers?.cuts?.render(ref.page,chunk,fragment,p)
      surface.layers?.roadbed?.render(ref.page,chunk,fragment,p)
      const id=ref.page+'/'+chunk,steps=treads.get(id)
      for(let i=0;i<n;i++){
        const o=i*9
        const ax=u+p[o]*step,ay=v+p[o+1]*step,az=w+p[o+2]*step
        const bx=u+p[o+3]*step,by=v+p[o+4]*step,bz=w+p[o+5]*step
        const cx=u+p[o+6]*step,cy=v+p[o+7]*step,cz=w+p[o+8]*step
        const x1=Math.min(ax,bx,cx),x2=Math.max(ax,bx,cx),z1=Math.min(az,bz,cz),z2=Math.max(az,bz,cz)
        const y1=Math.min(ay,by,cy),y2=Math.max(ay,by,cy)
        const dx=bx-ax,dz=bz-az,ex=cx-ax,ez=cz-az,a=dx*ez-dz*ex
        if(x2-x1>300||z2-z1>300)continue
        const base=steps?.has(i)?1.5:.25
        for(let j=Math.floor(x1-.2);j<=x2+.2;j++)for(let k=Math.floor(z1-.2);k<=z2+.2;k++){
          const probes=bins.get(key(j,k))
          if(!probes)continue
          for(const pt of probes){
            const {x,y,z,prev}=pt
            if(x<x1-.2||x>x2+.2||z<z1-.2||z>z2+.2||y>y2+base+.03||y<y1-4)continue
            const hit=(h:number)=>({id,name:'WSP '+id,triangle:i,packet:fragment+i,y:round(h),level:ref.level,count:n,fragment})
            if(Math.abs(a)>1e-8){
              const A=((x-ax)*ez-(z-az)*ex)/a,B=(dx*(z-az)-dz*(x-ax))/a
              if(A>=-1e-6&&B>=-1e-6&&A+B<=1+1e-6){
                const h=ay+A*(by-ay)+B*(cy-ay)
                if(h>y-base&&h<y+4)pt.hits.push(hit(h))
              }
            }
            if(!prev||y2<y+.25||y1>y+1.95)continue
            tri.a.set(ax,ay,az);tri.b.set(bx,by,bz);tri.c.set(cx,cy,cz)
            for(const dh of [.47,1,1.68]){
              ray.origin.set(x,y+dh,z)
              const d=ray.direction.set(prev.x-x,prev.y-y,prev.z-z).length()
              ray.direction.normalize()
              if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,tmp)&&ray.origin.distanceTo(tmp)<=d){
                pt.cross.push(hit(tmp.y));break
              }
            }
          }
        }
      }
    }
  }
  const strip=({count,fragment,...hit}:Hit)=>hit
  const probe=(p:Probe)=>{
    const levels=surface.levels(p.x,p.z,0).map(l=>({id:l.id,y:round(l.y)}))
    const nearest=levels.slice().sort((a,b)=>Math.abs(a.y-p.y)-Math.abs(b.y-p.y))[0]
    return {x:round(p.x),z:round(p.z),foot:round(p.y),tick:p.tick,
      hits:p.hits.sort((a,b)=>a.y-b.y).map(strip),cross:p.cross.map(strip),levels,
      supportDelta:nearest?round(nearest.y-p.y):null}
  }
  const sites=notes.map(({parcel,source,problem,observed,acceptance,sourceLines},i)=>{
    const plot=index.plots.find(t=>t.parcel===parcel)!
    const objects=new Map<string,{id:string;name:string;objectTriangles:number[];packetTriangles:number[]}>()
    for(const p of checks[i]){
      if(!p.hits.length)throw Error('unresolved-ascent-probe '+[parcel,p.x,p.z])
      for(const {id,name,count,fragment} of p.hits)objects.set(id,{id,name,objectTriangles:[0,count],packetTriangles:[fragment,fragment+count]})
    }
    return {id:plot.id,name:plot.name,codes:plot.inventory,collection:'WSP / '+plot.name,parcel,binarySha256:index.geometry,source,
      issues:[{id:plot.inventory[0]+'-ascent',sourceLines,objects:[...objects.values()],problem,
        probes:checks[i].map(probe),observed,acceptance}]}
  })
  const walks=routes.map(({points,...route})=>{
    let min=Infinity,closest:Probe|undefined,low=0,crossings=0
    for(const p of points){
      const next=p.hits.filter(h=>h.y-p.y>=.37).sort((a,b)=>a.y-b.y)[0]
      if(next&&next.y-p.y<min){min=next.y-p.y;closest=p}
      if(next&&next.y-p.y<height)low++
      if(p.cross.length)crossings++
    }
    const match=r78Routes.find(c=>c.id===route.id),expected=new Set<string>(match?.groups)
    const touched=new Set<string>()
    let hits=0,over30cm=0,worst:{tick:number|undefined;x:number;z:number;y:number;delta:number;face:ReturnType<typeof strip>}|undefined
    if(match)for(const p of points){
      const selected=p.hits.filter(h=>expected.has(treads.get(h.id)?.get(h.triangle)??''))
      const face=selected.sort((a,b)=>Math.abs(a.y-p.y)-Math.abs(b.y-p.y))[0]
      if(!face)continue
      touched.add(treads.get(face.id)!.get(face.triangle)!)
      hits++
      const delta=round(p.y-face.y)
      if(Math.abs(delta)>.30)over30cm++
      if(!worst||Math.abs(delta)>Math.abs(worst.delta))
        worst={tick:p.tick,x:round(p.x),z:round(p.z),y:round(p.y),delta,face:strip(face)}
    }
    const stairCheck=match?{hits,over30cm,missing:match.groups.filter(g=>!touched.has(g)),worst}:undefined
    return {...route,stairCheck,samples:points.length,minimum:closest?round(min):null,probe:closest&&probe(closest),low,crossings,
      firstCrossing:crossings?probe(points.find(p=>p.cross.length)!):undefined}
  })
  return {schema:1,edition:'WSP',sourceRepo:'scau-four-seasons@'+index.revision,geometry:index.geometry,
    version:index.version,layers:index.layers,coordinateFrame:'Three XYZ metres, projected WSP Y. No further Blender datum adjustment.',
    evidence:'冻结校园 WSP 的 level 0 和 1 原始页，按当前刚性层、退役和路面重算。id 为页哈希/块，triangle 是块内零基序号，packet 是解压页内序号。区间左闭右开。独立游戏模型、实体家具和跨度超过 300 米的背景不在 WSP 检查内。',
    reproduction:'运行 scripts/inspection/ascent/clearance.ts STAGE NEW.json。测点 Y 向下 0.25 米至上方 4 米双面求交。登记的 R78 踏面向下查至 1.5 米，stairCheck 对比实脚与本路线签名面，偏差超过 30 厘米时单列。实走每约 9 厘米采一点，按脚高以上 0.37 米至 4 米测最近遮挡，低于 1.76 米单列，沿行进方向另测 0.47、1.0、1.68 米三条线。结果是中心线检查，无法证明整体净宽。levels 为引擎静态表面，独立刚体需以逐帧轨迹复核。',
    sites,walks}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href){
  const [root,out]=process.argv.slice(2)
  if(!root||!out)throw Error('clearance.ts STAGE NEW.json')
  const report=clearance(root)
  writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'})
  console.log(JSON.stringify({sites:report.sites.length,walks:report.walks.map(r=>[r.id,r.samples,r.minimum,r.low,r.crossings])}))
}
