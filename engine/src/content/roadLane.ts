// SPDX-License-Identifier: MIT
import type {SurfaceData} from './surface'
import {updateCosts,type Sample} from './roadCrossing'

const terrace='relief-steps-205381523'
const way='205493508.0'

// surface.wall-urban.25.17, source faces 129/130 and 159..162. An earlier
// entrance cut renumbers the live triangles, so match the actual three
// vertical rectangles in cm. An extra face across the lane is not covered.
function kerb(s:SurfaceData){
  const row=s.pages.get(s.cell(818,550))?.find(r=>r.key==='surface.wall-urban.25.17')
  if(!row||row.layer||row.length!==237)return false
  const faces=new Set<string>(),v=s.triangles(row)
  for(const [a,b,z,lo,hi] of [[82298,80658,55016,-124,-85],
    [80658,82298,55018,-131,-84],[82298,80658,55014,-131,-84]]){
    faces.add([a,lo,z,b,hi,z,b,lo,z].join())
    faces.add([a,lo,z,a,hi,z,b,hi,z].join())
  }
  for(let i=0;i<v.length;i+=9){
    if(Math.max(v[i],v[i+3],v[i+6])<816.5||Math.min(v[i],v[i+3],v[i+6])>819.5||
       Math.max(v[i+2],v[i+5],v[i+8])<549.5||Math.min(v[i+2],v[i+5],v[i+8])>550.5)continue
    if(!faces.delete(Array.from(v.subarray(i,i+9),n=>Math.round(n*100)).join()))return false
  }
  return !faces.size
}

/** Taishan 1st Road meets the north lip of the east laboratory terrace.
 * navigation.py rasterised the kerb above the old -1.06 m bed. roadProfile
 * and the signed terrace meet around -0.84 m. Check the assembled grade and
 * the entire three-cell opening before changing the original barrier row. */
export function surveyedLane(s:SurfaceData,project:Sample){
  const g=s.roads,site=s.layers?.relief?.entries?.sites.get(terrace)
  if(!g||!site)return
  const axis=g.meta.roads.find(w=>w[0]===way)
  if(s.layers?.roadbed?.spec.navigation!=='7d68f7bccc605239c4c990b42240f300e2a6eee16757534102873a6aa8c32ef0'||
     !s.alignRoad||site.host!=='campus.plot.205381523'||site.count!==424||
     site.source!=='src/campus/terrain743/terrace743.py#bed_under'||
     site.anchor.join('/')!=='595642edea0d8482/3/1862/234'||!axis||axis[2]!==5||axis[3]!=='service'||
     axis[4].join('/')!=='817.43,483.87/818.12,559.49/818.95,652.36'||!kerb(s))
    throw Error('Stale Taishan lane')
  // Two signed profiles: the initial support rounded to centimetres and
  // teaching_court.street_bed's upward rounding of the -0.836 m lip.
  const lip=Math.round(s.height(818,550)*100)/100
  if(lip!==-.84&&lip!==-.83)throw Error('Stale Taishan lip')
  for(let x=816.5;x<=819.5;x+=.5){
    for(const [z,y] of [[549.5,(3*lip-.91)/4],[550,lip],[550.5,(3*lip-.85)/4],[552,-.84]]){
      const hits=s.levels(x,z),id=z===552?'surface.'+terrace+'.25.17':'surface.ground.25.17'
      if(s.isWet(x,z)||hits.length!==1||hits[0].id!==id||Math.abs(hits[0].y-y)>.0001)
        throw Error('Detached Taishan lane')
    }
  }
  // Only the three proven cells. Preserve both shoulders, adjacent caution
  // margins and the independent wall and obstacle checks in RoadPlanner.
  const changes=new Map<number,number>(),w=g.meta.cols,near=64+17
  for(let x=817;x<=819;x++){
    const k=g.cell(x,550),price=x===818?10:12
    if(g.cost[k]!==64||g.cost[k-2*w]!==price||g.cost[k+2*w]!==price||
       g.cost[k-w]!==price+near||g.cost[k+w]!==price+near)
      throw Error('Conflicting Taishan road cost')
    changes.set(k,price)
  }
  // The same flat stone carries the road for 72.68 m. Query it only
  // inside the original five-metre survey, never on the neighbouring stairs
  // or garden. There is no deck here. A higher road approach stays in use.
  const rows=new Map<number,NonNullable<ReturnType<typeof s.pages.get>>>()
  for(const z of [551,576,608]){
    const key=s.cell(818,z)
    rows.set(key,(s.pages.get(key)??[]).filter(r=>r.layer==='relief'&&r.support&&r.kind===terrace))
  }
  // Earlier contact pages stop at z=622.84. In the revised page the
  // south-east tyre continues on the same signed paving to the bank.
  // No inferred apron on an older map: require its real centre triangle.
  let apron=false
  for(const row of rows.get(s.cell(820.75,624))??[])project(row,820.75,624,y=>{
    if(row.key!=='surface.'+terrace+'.25.19'||row.length!==90||Math.abs(y+.89)>.0001)
      throw Error('Stale Taishan apron')
    apron=true
  })
  if(apron){
    for(const [z,west,east] of [[622,-83,-112],[624,-84,-110],[626,-91,-112]]){
      if(s.isWet(820,z)||s.isWet(822,z)||Math.abs(100*s.height(820,z)-west)>.001||
         Math.abs(100*s.height(822,z)-east)>.001)throw Error('Detached Taishan apron')
    }
  }
  const segments=axis[4].slice(1).map(([u,v],i)=>{
    const [x,z]=axis[4][i],slope=(u-x)/(v-z)
    return {x,z,slope,half:axis[2]*.5*Math.hypot(1,slope)}
  })
  const slab=(x:number,z:number)=>{
    if(x<815||x>822||z<550.16||z>626)return
    const shoulder=z>622.84
    if(shoulder&&(!apron||x<820||x>821.15))return
    const segment=z>segments[1].z?segments[1]:segments[0]
    if(Math.abs(x-segment.x-(z-segment.z)*segment.slope)>segment.half)return
    let hit:{id:string;y:number;way:string;isBridge:false}|undefined
    for(const row of rows.get(s.cell(x,z))??[])project(row,x,z,y=>{
      if((shoulder?y>=-1.011&&y<=-.839:Math.abs(y+.84)<.0001)&&(!hit||hit.y<y))
        hit={id:row.key,y,way,isBridge:false}
    })
    return hit
  }
  for(const z of [550.5,551.5,576,592,608,622.5])for(const x of [817,818,819]){
    if(!slab(x,z)||s.isWet(x,z))throw Error('Missing Taishan paving')
  }
  const original=g.survey
  updateCosts(g,changes)
  g.survey=(x,z)=>{
    const hit=slab(x,z)
    return hit&&hit.y>s.height(x,z)&&!s.isWet(x,z)?hit:original?.(x,z)
  }
}
