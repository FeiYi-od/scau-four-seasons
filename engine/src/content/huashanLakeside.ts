// SPDX-License-Identifier: MIT
// West Lake, Huashan. The three chains on each block are the original
// 694564807 / 694564808 / 694564809 ground-floor wall vertices, in east-to-west
// order. The slabs and their corresponding contact pages share one relocation.
import type * as T from 'three'
import type {Lot} from '../view/xiyuanWest'
import type {SurfaceData,ContactPage} from './surface'
import type {Point as P, WestGrade} from './xiyuanWest'
import type {Place} from './huashanGate'
type Paint=(lot:Lot,text:string,at:(u:number,v:number)=>P,ink:number,vertical?:boolean)=>void
type XZ=[number,number]
type Block=2|3
type Hall=1|Block
type Strip={w:number,q:(s:number,d:number,y:number)=>P}
const cream=0xf0eee7,white=0xf6f5ef,pea=0xcfa891,peach=0xd6ae96,
      joint=0xae8977,soffit=0xb7b8b1,rail=0x312c29
const lift=(p:P,h:number):P=>[p[0],p[1]+h,p[2]]
const lerp=(a:P,b:P,f:number):P=>[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f]
const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v))
const wall:Record<Block,XZ[][]>={
  3:[
    [[-1086.392,-306.667],[-1094.758,-312.968],[-1102.049,-317.487]],
    [[-1103.718,-314.752],[-1110.303,-319.159],[-1118.310,-321.884],[-1127.393,-323.789],[-1136.835,-324.509]],
    [[-1137.080,-326.879],[-1145.211,-327.598],[-1152.020,-327.122],[-1157.642,-325.572]]
  ],
  2:[
    [[-1184.123,-323.722],[-1202.975,-324.719]],
    [[-1203.702,-322.282],[-1213.123,-321.197],[-1222.093,-319.757],[-1231.329,-315.981],[-1236.132,-313.456]],
    [[-1237.402,-315.073],[-1245.737,-310.388],[-1252.076,-306.246],[-1254.523,-303.455]]
  ]
}
// Coordinates of the active south-bank centreline. These distances only
// grade the dry forecourt, never the existing traffic surface.
const centre:[number,number,number,number][]=[
  [-1339.84,-230,-40.884,-3.53],[-1330,-254,-14.948,-4.17],[-1328,-259,-9.56,-4.33],
  [-1323.38,-267.37,0,-4.49],[-1306.75,-279.60,20.643,-4.41],
  [-1281.610,-298.070,51.84,-3.91],[-1263.8062,-308.6744,72.56,-3.925],
  [-1244.120,-320.400,95.47,-4.24],[-1217.60,-330.62,123.9,-4.839],
  [-1170.24,-337.28,171.72,-4.923],[-1135.80,-336.21,206.18,-4.78],
  [-1117.01,-332.70,225.29,-4.39],[-1102.54,-326.04,241.22,-3.78],
  [-1095.4539,-321.6521,249.56,-3.35],[-1089.54,-317.99,256.51,-2.95],
  [-1076.86,-307.38,273.05,-1.98],[-1064.83,-291.52,292.95,-1.43]
]
const ease=(x:number)=>{const a=clamp(x,0,1);return a*a*(3-2*a)}
function roadFrame(x:number,z:number){
  let min=Infinity,s=0,t=0,y=0
  for(let i=1;i<centre.length;i++){
    const [a,b,l,h]=centre[i-1],[c,d,k,j]=centre[i],u=c-a,v=d-b
    const w=clamp(((x-a)*u+(z-b)*v)/(u*u+v*v),0,1)
    const dx=x-a-w*u,dz=z-b-w*v,e=dx*dx+dz*dz
    if(e>=min)continue
    min=e;s=l+w*(k-l);y=h+w*(j-h);t=(u*dz-v*dx)/Math.hypot(u,v)
  }
  return {s,t,y}
}
// Both alleys open onto a level lower court before they begin to rise.
// Distances follow hs.path.d01-02 and hs.path.d02-03, including the
// change of direction at the head. Their original road top stays intact.
const sideLanes:XZ[][]=[
  [[-1263.8062,-308.6744],[-1261,-294],[-1248,-280],[-1242.8332,-271.6284]],
  [[-1170.24,-337.28],[-1169.25,-318.3],[-1170,-312],[-1170,-292]]
]
function laneCut(x:number,z:number){
  const second=x> -1179.88&&x< -1162.77&&z> -335.4&&z< -303.7
  if(!second&&!(x> -1269.96&&x< -1243.06&&z> -308.12&&z< -281.31))return
  const line=sideLanes[second?1:0]
  let width=Infinity,dist=0,base=0
  for(let i=1;i<line.length;i++){
    const [a,b]=line[i-1],[c,d]=line[i],u=c-a,v=d-b,len=Math.hypot(u,v)
    const along=clamp(((x-a)*u+(z-b)*v)/len,0,len)
    const gap=Math.hypot(x-a-u*along/len,z-b-v*along/len)
    if(gap<width){dist=base+along;width=gap}
    base+=len
  }
  if(width>6.55||dist<1.76||dist>32.02||roadFrame(x,z).t<1.9)return
  const weight=ease((dist-1.76)/.91)*ease((32.02-dist)/5.99)*ease((6.55-width)/3.91)
  const y=second?-4.918+.015*dist+.166*Math.max(0,dist-9.68):-3.909+.014*dist+.139*Math.max(0,dist-8.902)
  return {y,weight}
}
const firstArea=(x:number,z:number)=>x> -1337.84&&x< -1260.18&&z> -306.2&&z< -237.81&&
  x> -1326.98+(z+267.37)*-.46
export const lakesideArea=(x:number,z:number)=>firstArea(x,z)||laneCut(x,z)!==undefined||
  z> -336.3&&z< -281.1&&((x> -1259.3&&x< -1172.1)||(x> -1164.7&&x< -1079.2))
// Rear entrances. Each centre belongs to the first tread of the
// relocated entry page. Its outward unit vector follows the landing.
// Keep the 2 m bed flat at the foot and restore the old uphill grade
// before the path meets the cycleway. The last column is the clearance
// for the longer grass triangles, measured at their existing vertices.
const rearDoors=[
  [-1208.738,-300.62,.123,.9924,-2.19,.32,1.14,.644],
  [-1148.95,-306.89,-.051,.9987,-2.688,.45,2.99,.414],
  [-1102.935,-294.17,-.5055,.8628,-2.688,.39,1.6,.512]
] as const
function rearBed(x:number,z:number,old:number){
  if(z< -311||z> -284||x< -1216||x> -1095)return old
  for(const [a,b,dx,dz,first,slope,foot] of rearDoors){
    const side=Math.abs((x-a)*dz-(z-b)*dx),out=(x-a)*dx+(z-b)*dz
    if(side>=6.3||out<=-3.97||out>=11)continue
    const w=ease((6.3-side)/3.57)*ease((out+3.97)/1.81)*ease((11-out)/2)
    const h=first-.175+slope*Math.max(0,out-foot)
    return old+w*Math.min(0,h-old)
  }
  return old
}
export function lakesideLevel(x:number,z:number,old:number){
  const y=rearBed(x,z,levelCourt(x,z,old)),r=laneCut(x,z)
  if(!r)return y
  return y+r.weight*(Math.min(y,r.y)-y)
}
// A101–102. The bookshop is recessed beneath the gallery. Anchor the
// local frame on the old fascia, with +d towards the lake. The porch
// fall is estimated from the amount of doorway visible behind the kerb.
const bookX=-1301.34148,bookZ=-272.16729,bookCos=.82328624,bookSin=.56762643
const bookWidth=13.72,bookTop=-4.156,bookFloor=-4.732,bookStart=2.84,bookEnd=-1.91
const bookPoint=(s:number,d:number,y:number):P=>[bookX-bookCos*s-bookSin*d,y,bookZ+bookSin*s-bookCos*d]
const bookBay:Strip={w:11.12,q:bookPoint}
function bookCut(x:number,z:number){
  if(Math.abs(x-bookX)>18||Math.abs(z-bookZ)>16)return 0
  const a=x-bookX,b=z-bookZ
  const s=bookSin*b-bookCos*a,d=-bookSin*a-bookCos*b
  return ease((16.48-Math.abs(s))/1.58)*ease((5.23-d)/1.19)*ease((d+4.97)/1.42)
}
function bookSoil(x:number,z:number,y:number){
  return y+bookCut(x,z)*Math.min(0,bookFloor-.297-y)
}
// hsporch.daf3ac20abf6. Keep the two original upper landings and
// the raised Chinese characters. Retire the duplicate row of columns,
// old glazing, lintel and apron in this opening only.
function bookOpening(g:T.BufferGeometry){
  const p=g.getAttribute('position'),idx=g.index
  if(!idx||p.count!==33192||Math.abs(p.getX(15719)+1299.629)>.1)return false
  const faces:number[]=[]
  for(let j=0;j<idx.count;j+=3){
    const a=idx.getX(j)
    if(a>=13359&&a<14103||a>=14127&&a<14511||a>=17971&&a<18763||a>=18787&&a<19171)continue
    if(a>=15519&&a<15735||a>=16815&&a<17283)continue
    faces.push(a,idx.getX(j+1),idx.getX(j+2))
  }
  g.setIndex(faces)
  return true
}
function levelCourt(x:number,z:number,old:number){
  const {s,t,y}=roadFrame(x,z)
  if(t<2.84||t>24)return old
  if(firstArea(x,z)){
    const cut=ease((s+30.2)/6.65)*ease((64.77-s)/6.11)*ease((t-2.84)/1.42)
    const back=13.74+3.28*ease((s-40)/13)
    const w=cut*ease((back+4.84-t)/4.84)
    return bookSoil(x,z,old+w*(y-.032+.008*(t-3.2)-old))
  }
  const second=x< -1170
  const distance=second?16.74:17.73-7.2*ease((s-230)/26)
  const length=second?ease((s-74)/8)*ease((168.9-s)/7.5):ease((s-180)/9)*ease((273.86-s)/7.16)
  const f=length*ease((t-2.84)/1.16)*ease((distance+4.49-t)/4.49)
  const level=y-.048+.009*Math.max(0,t-3.2)
  let out=old+f*(level-old)
  if(!second&&x> -1168&&x< -1151&&z> -334&&z< -319){
    // A122–125: the palm court is level with the lane mouth. The slope
    // resumes behind the tree bed instead of crossing the cycle bays.
    const a=ease((x+1168)/3.53)*ease((-1151-x)/5.09)*ease((z+334)/1.88)*ease((-319-z)/4.07)
    out+=a*(Math.min(out,y+.049+.012*clamp(t-3,0,12))-out)
  }
  if(second&&x> -1186&&z> -335){
    // Leave the old ramp at the foot of the alley. The broad stairs
    // occupy only the lower court to the west of its two retaining edges.
    const a=ease((x+1186)/4)*ease((-1171.06-x)/1.18)*ease((-312-z)/2.68)*ease((z+335)/2.2)
    const h=-4.922+.012*clamp(z+334,0,13)+2.736*clamp((z+321.34)/5.61,0,1)
    out+=a*(Math.min(out,h)-out)
  }
  return out
}
// The utility room seen from 38–40 s is only one storey high. Pull
// the original full-height east projection back from that footprint.
// Use exactly the same mapping on gallery vertices and contact pages.
function relocate(b:Hall,x:number,z:number):XZ{
  if(b===1){
    // A102–104: the curved eastern wing sweeps back to the main piers.
    // Retain its depth, correcting the outer corner and its ground walls.
    const f=ease((x+1289.37)/16.15)*ease((-281.37-z)/5.92)
    return [x+2.865-.367*f,z+4.061-2.492*f]
  }
  if(b===2)return [x+1.312,z+4.942]
  const tip=Math.max(0,.775*(x+1086.392)+.632*(z+306.667))
  const pull=.856*tip
  return [x-1.54-.775*pull,z+2.014+3.536*ease((-x-1089.2)/31.16)-.632*pull]
}
// Keep the gallery levels continuous between the two flanking flights.
// The bookshop threshold and header have their own lower datums.
function firstHeight(y:number){
  return y+.79*clamp((y+4.145)/2.305,0,1)
}
function insetBase(x:number,z:number):XZ{
  const a=ease((x+1289.53)/4.17)*ease((-282-z)/3.58)
  return [x+1.23*a,z+2.14*a]
}
const taller=(b:Hall,y:number)=>
  b===1?y:y+(b===2 ? .32 : .756)*ease((y+4.488)/1.687)
function shift(b:Hall,chain:XZ[]):XZ[]{return chain.map(([x,z])=>relocate(b,x,z))}
const bounds:Record<Hall,XZ[]>={
  1:[[-1329.459,-247.416],[-1318.584,-264.537],[-1315.860,-263.906],
    [-1315.367,-268.61],[-1310.406,-273.376],[-1308.784,-273.072],[-1299.629,-279.384],
    [-1299.605,-280.884],[-1295.5,-283.309],[-1289.953,-282.999],[-1290.22,-285.259],
    [-1284.516,-288.77],[-1271.562,-292.192],[-1269.75,-292.103],[-1267.02,-288.14],
    [-1268.931,-279.4],[-1275.003,-278.68],[-1282.519,-275.79],[-1282.226,-273.49],
    [-1284.424,-271.924],[-1292.493,-267.771],[-1298.924,-262.909],[-1305.897,-255.976],
    [-1310.884,-253.905],[-1318.308,-242.099],[-1323.93,-245.433],[-1326.828,-244.082],[-1328.824,-245.167]],
  2:[...wall[2].flat(),[-1254.523,-303.455],[-1255.25,-302.104],[-1254.973,-300.664],
    [-1253.079,-300.121],[-1251.174,-300.121],[-1246.372,-295.260],[-1241.293,-299.313],
    [-1233.51,-303.278],[-1232.415,-301.384],[-1225.984,-304.263],[-1219.738,-306.512],
    [-1216.02,-306.966],[-1204.787,-308.494],[-1200.886,-308.86],[-1200.62,-311.927],
    [-1185.761,-310.931],[-1185.126,-319.215],[-1182.945,-319.492],[-1182.403,-321.474],[-1182.853,-322.914]],
  3:[...wall[3].flat(),[-1158.595,-325.339],[-1159.311,-324.143],[-1158.953,-322.604],
    [-1157.396,-321.773],[-1155.492,-314.995],[-1139.108,-314.165],[-1127.987,-312.381],
    [-1116.754,-308.693],[-1110.18,-305.482],[-1102.766,-300.731],[-1093.079,-294.661],
    [-1086.863,-289.788],[-1082.204,-297.519],[-1089.372,-302.27]]
}
function onBlock(b:Hall,x:number,z:number){
  const ring=bounds[b]
  let inside=false
  for(let i=0;i<ring.length;i++){
    const [a,h]=ring[i],[u,v]=ring[(i+1)%ring.length],dx=u-a,dz=v-h
    const t=clamp(((x-a)*dx+(z-h)*dz)/(dx*dx+dz*dz),0,1)
    if((x-a-t*dx)**2+(z-h-t*dz)**2<=1.69**2)return true
    if((h>z)!==(v>z)&&x<a+dx*(z-h)/dz)inside=!inside
  }
  return inside
}
// The white post beside the stationary yellow moped is the existing
// station-169 lamp. A123–125 observes its foot at the east kerb return.
function lampBase():P{
  const p=curbAt(179.825,3.211)
  p[1]=courtY(p)-.268
  return p
}
// A132–134: the near lamp is on the shore. The archived east copy on
// the shop side is absent. Drop its triangles and the same support faces.
const oldPost=(x:number,z:number)=>Math.abs(x+1113.15)<1.13&&Math.abs(z+327.45)<2.03
// The narrow strips on the original gallery terminate at its old ground.
// B067–069 and B049 see their cut ends hanging below the new soffits.
// Only shorten full-height trim on these three rebuilt wings. The larger
// tiled piers and their existing street-level contacts stay in place.
function galleryTrim(b:Hall,x:number,y:number,z:number,red:number){
  if(y>=-2.19||red!==208&&red!==233)return false
  if(b===1)return x> -1285.5&&x< -1269.6&&z< -289.49
  if(b===2)return x< -1236.24&&z< -303.76
  return x< -1136.3&&z< -325.5
}
const moved=new WeakSet<T.BufferGeometry>()
export function lakesideMeshes(root:T.Group,grade?:WestGrade){
  root.traverse(node=>{
    // The original brick paths are separate from the moved building.
    // Carry their paving and skirts down with the newly graded stair foot.
    if(grade&&(node.name==='hsporch-entries-mesh'||node.name==='hslane-entries-mesh')){
      const g=(node as T.Mesh).geometry
      if(!g||moved.has(g))return
      const p=g.getAttribute('position')
      if(!p)return
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i)
        if(x< -1216||x> -1095||z< -311||z> -284)continue
        const dy=grade.delta(x,z)
        if(dy<0){
          const foot=rearDoors.some(([a,b,dx,dz])=>Math.abs((x-a)*dz-(z-b)*dx)<1.75&&
            Math.abs((x-a)*dx+(z-b)*dz)<3.27)
          p.setY(i,Math.min(p.getY(i)+dy,grade.surface.height(x,z)+(foot?-.067:.019)))
        }
      }
      p.needsUpdate=true
      g.computeBoundingBox();g.computeBoundingSphere();moved.add(g)
      return
    }
    if(node.name==='hsporch-road_mesh-0'||node.name==='hsporch-verge-0'){
      const g=(node as T.Mesh).geometry as T.BufferGeometry
      if(!g||moved.has(g))return
      const p=g.getAttribute('position')
      if(!p)return
      for(let i=0;i<p.count;i++){
        const h=p.getY(i)
        if(h< -3.94)p.setY(i,bookSoil(p.getX(i),p.getZ(i),h))
      }
      p.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();moved.add(g)
      return
    }
    if(node.name==='hslane-lamp-0'){
      const g=(node as T.Mesh).geometry as T.BufferGeometry
      if(!g||moved.has(g))return
      const p=g.getAttribute('position'),index=g.index
      if(!p)return
      const keep:number[]=[]
      for(let j=0;j<(index?.count??p.count);j+=3){
        const a=index?index.getX(j):j
        if(oldPost(p.getX(a),p.getZ(a)))continue
        keep.push(a,index?index.getX(j+1):j+1,index?index.getX(j+2):j+2)
      }
      if(keep.length!==(index?.count??p.count))g.setIndex(keep)
      moved.add(g)
      return
    }
    if(node.name==='hslake-lamp-0'){
      const g=(node as T.Mesh).geometry as T.BufferGeometry
      if(!g||moved.has(g))return
      const p=g.getAttribute('position'),c=g.getAttribute('color')
      if(!p)return
      const [u,y,v]=lampBase()
      let changed=false
      for(let i=0;i<p.count;i++){
        const a=p.getX(i)+1172.5,b=p.getZ(i)+333.78
        if(Math.abs(a)>.57||Math.abs(b)>2.136)continue
        const h=p.getY(i)+4.891
        const scale=Math.hypot(a,b)<.108?1.091:h<.48?.479:h<5.11?.713:.617
        p.setXYZ(i,u-scale*(.981*a+.186*b),y+h*.733,v-scale*(-.186*a+.981*b))
        const n=g.getAttribute('normal')
        if(n){const nx=n.getX(i),nz=n.getZ(i);n.setXYZ(i,-.981*nx-.186*nz,n.getY(i),.186*nx-.981*nz);n.needsUpdate=true}
        if(c&&Math.round(255*c.getX(i))!==237)c.setXYZ(i,.78,.775,.743)
        changed=true
      }
      if(changed){
        p.needsUpdate=true;if(c)c.needsUpdate=true
        g.computeBoundingBox();g.computeBoundingSphere();moved.add(g)
      }
      return
    }
    if(grade&&(node.name==='hslake-road_mesh-0'||node.name==='hslake-verge-0'||node.name==='hslane-road_mesh-0')){
      const g=(node as T.Mesh).geometry as T.BufferGeometry
      if(!g||moved.has(g))return
      const p=g.getAttribute('position'),c=g.getAttribute('color')
      if(!p||!p.count)return
      let changed=false
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i)
        const cycles=node.name==='hslake-road_mesh-0'&&x> -1269.5&&x< -1257&&z> -313.1&&z< -299
        const cafe=node.name==='hslake-road_mesh-0'&&x> -1245&&x< -1185&&z> -339&&z< -315
        const west=x> -1174.78&&x< -1164.11&&z> -337.67&&z< -324.31
        const east=x> -1101.68&&x< -1089.68&&z> -323.51&&z< -309.38
        const shoulder=x> -1189&&x< -1080.97&&z> -337.34&&z< -304.44&&node.name.endsWith('road_mesh-0')
        const cut=laneCut(x,z)
        if(!cut&&!cycles&&!cafe&&!west&&!east&&!shoulder)continue
        const seen=p.getY(i)
        let y=seen+(cut?grade.delta(x,z):0)
        if(cafe&&c){
          // A113–120 / B059–063: one poured lane meets the shop kerb.
          // Extend the native outer concrete row to just under the lip.
          // Its old raised edging and the relief of the unpainted
          // crossing should not survive as a second set of shoulders.
          const {s,t}=roadFrame(x,z),code=Math.round(255*c.getX(i))
          const a=ease((s-96.15)/3.45)*ease((156.57-s)/4.74)
          if(a&&Math.abs(t)<2.245){
            if(code===177||t>0&&(code===172||code===106))
              y-=a*.26
            if(t>1.9&&(code===32||code===48)){
              const near=curbAt(s,t),far=curbAt(s,2.853)
              p.setXYZ(i,x+a*(far[0]-near[0]),y,z+a*(far[2]-near[2]))
              changed=true
              continue
            }
            if(t>1.19&&(code===7||code===27)){
              const near=curbAt(s,t),far=curbAt(s,t+.943)
              p.setXYZ(i,x+a*(far[0]-near[0]),y+.009*a,z+a*(far[2]-near[2]))
              const tone=code===7 ? .048 : .188
              c.setXYZ(i,tone,tone,tone*.961)
              c.needsUpdate=true
              changed=true
              continue
            }
          }
        }
        if(cycles&&c){
          // A109: the tip of the former 1/2 alley runs across the new
          // cycle apron and into the road. Bury the old footpath and its
          // edging, then ease it back to grade behind the last bay.
          const {s,t}=roadFrame(x,z),code=Math.round(255*c.getX(i))
          const a=ease((7.263-t)/1.035)*ease((6.82-Math.abs(s-71.36))/1.91)
          if(a&&t>.78){
            const h=grade.surface.height(x,z)
            if(code===114||code===123||code===72||code===106&&Math.abs(t-2.03)>.103)
              y+=a*(Math.min(y,h-.098)-y)
            else if(code===32||code===172||code===106)
              y+=a*(Math.min(y,h+(code===32?.042:.054))-y)
          }
        }
        if(shoulder&&c){
          const code=Math.round(255*c.getX(i))
          if(code===106||code===48||code===172){
            const f=roadFrame(x,z)
            const edge=Math.abs(f.t-2.125)<.0048,inside=Math.abs(f.t-1.935)<.0048
            const a=ease((f.s-155)/2.02)*ease((266.37-f.s)/2.54)
            if(a&&(code===106&&(edge||inside)||code===48&&edge)){
              // The original 19 cm edge and its skirt end at 2.125 m.
              // Extend this same strip beneath the new sidewalk, keeping
              // the inclines from the two side paths below the surface.
              const base=curbAt(f.s,f.t),far=curbAt(f.s,edge?2.861:2.016)
              const u=x+a*(far[0]-base[0]),v=z+a*(far[2]-base[2])
              const sy=shoulderY((a,b)=>grade.surface.height(a,b),u,v)
              p.setXYZ(i,u,y+a*(sy-(code===48?.75:0)-y),v)
              if(code===106)c.setXYZ(i,.414,.395,.355)
              changed=true
              continue
            }
            if(a&&code===172&&f.t>1.731&&f.t<1.849)
              y+=a*(Math.min(y,grade.surface.height(x,z)-.056)-y)
            if((east||west)&&code===106&&f.t>.91&&f.t<8.06)
              y=Math.min(y,grade.surface.height(x,z)-.132)
          }
        }
        if((west||east)&&c&&node.name.endsWith('road_mesh-0')){
          const r=Math.round(255*c.getX(i)),f=roadFrame(x,z)
          if((r===114||r===123||r===72)&&f.t>-.86&&f.t<(west?11.19:10.13)){
            // The ochre footpath and its narrow stripe used to terminate
            // halfway into the traffic lane, above both poured surfaces.
            const a=ease(((west?11.19:10.13)-f.t)/1.28)
            y+=a*(Math.min(y,grade.surface.height(x,z)-.087)-y)
          }else if(west&&f.t>1.27&&f.t<8.62&&r!==48){
            const cap=f.t<2.76?f.y+(r===32?.078:.088):courtY([x,0,z])-.108
            y=Math.min(y,cap)
          }
        }
        if(y===seen)continue
        p.setY(i,y)
        changed=true
      }
      if(changed){
        p.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();moved.add(g)
      }
      return
    }
    const b=node.name==='hsporch-694564807-0'?1:node.name==='hslake-694564808-0'?2:node.name==='hslane-694564809-0'?3:undefined
    if(!b)return
    const obj=node as T.Mesh,geo=obj.geometry as T.BufferGeometry
    if(!geo||moved.has(geo))return
    const p=geo.getAttribute('position'),c=geo.getAttribute('color')
    if(!p||!p.count||p.getX(0)>-1000)return
    const recessed=b===1&&bookOpening(geo)
    for(let i=0;i<p.count;i++){
      const oldX=p.getX(i),oldZ=p.getZ(i),oldY=p.getY(i)
      let [x,z]=relocate(b,oldX,oldZ)
      let y=taller(b,oldY)
      if(b===1){
        if(recessed&&i>=15735&&i<16815){
          // Raise the letters a few millimetres off the recessed panel.
          x+=bookSin*1.057;z+=bookCos*1.057;y-=.408
        }else if(recessed&&oldY< -4&&(i>=14631&&i<14703||i>=19291&&i<19363||
          i>=15191&&i<15237||i>=19927&&i<19973))y=bookFloor-.15
        else y=firstHeight(y)
        if(c&&Math.round(c.getX(i)*255)===100&&oldY< -1.825){
          const a=insetBase(x,z)
          x=a[0];z=a[1]
          c.setXYZ(i,.062,.055,.047)
        }
      }
      if(c&&galleryTrim(b,oldX,oldY,oldZ,Math.round(255*c.getX(i))))
        y=(b===1?firstHeight(-1.84):deck(b))-.18
      p.setXYZ(i,x,y,z)
      if(c){
        const red=Math.round(255*c.getX(i)),g=Math.round(255*c.getY(i))
        // Original ochre brick and ivory plaster are in linear colour.
        // Keep glazing, structural shadows and dark gallery iron unchanged.
        if(red===177&&g===85)c.setXYZ(i,.645,.388,.292)
        if(red===208&&g===194)c.setXYZ(i,.846,.814,.742)
      }
    }
    p.needsUpdate=true
    if(c)c.needsUpdate=true
    geo.computeBoundingBox();geo.computeBoundingSphere();moved.add(geo)
  })
}
// Copy only changed support pages. Ground walls can share a page with
// the curb, so require all three vertices to lie on the recorded block.
export function lakesideShells(data:SurfaceData,edges:Map<ContactPage,Float32Array>){
  const pages=new Set<ContactPage>()
  for(let i=-42;i<=-34;i++)for(let j=-11;j<=-8;j++)
    for(const r of data.pages.get(i*65536+j)??[])pages.add(r)
  for(const row of pages){
    if(row.kind==='hsreal-steps'){
      // The streamed treads still lie on the former building line.
      const p=edges.get(row)??data.triangles(row),kept:number[]=[]
      for(let j=0;j<p.length;j+=9){
        const x=p[j]-bookX,z=p[j+2]-bookZ
        const s=Math.abs(bookSin*z-bookCos*x),d=-bookSin*x-bookCos*z
        if(s>6&&s<14&&d>1.92&&d<6.4&&p[j+1]<-1.8&&p[j+1]>-4.4)continue
        kept.push(...p.subarray(j,j+9))
      }
      if(kept.length!==p.length)edges.set(row,Float32Array.from(kept))
      continue
    }
    if(row.kind==='hsreal-lamp'){
      const buffer=edges.get(row)??data.triangles(row)
      const [u,y,v]=lampBase()
      let changed=false
      for(let i=0;i<buffer.length;i+=3){
        const a=buffer[i]+1172.5,b=buffer[i+2]+333.78
        if(Math.abs(a)>.233||Math.abs(b)>.233)continue
        buffer[i]=u-.75*a-.14*b
        buffer[i+1]=y+(buffer[i+1]+4.891)*.733
        buffer[i+2]=v+.14*a-.75*b
        changed=true
      }
      let n=0
      for(let i=0;i<buffer.length;i+=9){
        if(oldPost(buffer[i],buffer[i+2]))continue
        if(n<i)buffer.copyWithin(n,i,i+9)
        n+=9
      }
      if(n!==buffer.length)edges.set(row,buffer.slice(0,n))
      else if(changed)edges.set(row,buffer)
      continue
    }
    const b=row.kind.endsWith('-694564807')?1:row.kind.endsWith('-694564808')?2:row.kind.endsWith('-694564809')?3:undefined
    if(!b&&!['wall-ground','wall-walls','floor','building','footing','wall-site'].includes(row.kind))continue
    const p=data.triangles(row)
    let moved=false
    const cells=new Set<number>()
    for(let j=0;j<p.length;j+=9){
      const x=p[j],z=p[j+2]
      if(!b&&(x< -1333||x> -1079||z< -330.45||z>(x< -1261?-238.85:-287.45)))continue
      const f=b??(x< -1261?1:x< -1170?2:3)
      if(!b&&(!onBlock(f,x,z)||!onBlock(f,p[j+3],p[j+5])||!onBlock(f,p[j+6],p[j+8])))continue
      let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
      for(let i=j;i<j+9;i+=3){
        const original=relocate(f,p[i],p[i+2])
        const low=f===1&&p[i+1]< -1.825&&p[i]> -1286&&p[i+2]< -288&&row.kind.includes('wall')
        const [u,v]=low?insetBase(original[0],original[1]):original
        p[i+1]=f===1?firstHeight(p[i+1]):taller(f,p[i+1]);p[i]=u;p[i+2]=v
        x0=Math.min(x0,u);z0=Math.min(z0,v);x1=Math.max(x1,u);z1=Math.max(z1,v)
      }
      for(let i=Math.floor(x0/32);i<=Math.floor(x1/32);i++)
        for(let k=Math.floor(z0/32);k<=Math.floor(z1/32);k++)cells.add(i*65536+k)
      moved=true
    }
    if(!moved)continue
    edges.set(row,p)
    for(const key of cells){
      const a=data.pages.get(key)??[]
      if(!a.includes(row))data.pages.set(key,[...a,row])
    }
  }
}
// Transplant the original stems only. The two roots at the east end of
// 3 and the cluster behind 2 were traced in 39.5–41 s and 64–65.5 s.
export function lakesideTree(x:number,z:number):[number,number,number,number,number]|undefined{
  // A117–123: return the stem caught in the rear wall of 1 to the
  // photographed green island. No new forest entry is allocated.
  if(Math.hypot(x+1273.26,z+270.86)<.084)return [-1161.61,-329.02,2.568,5.38,0]
  if(Math.hypot(x+1079.6,z+303.2)<.117)return [-1084.97,-305.017,1.74,7.84,5]
  if(Math.hypot(x+1140.35,z+333.24)<.117)return [-1146.34,-328.84,2.592,12.863,5]
  if(Math.hypot(x+1186.3,z+330.1)<.117)return [-1180.93,-324.31,2.28,4.89,0]
  if(Math.hypot(x+1196.01,z+329.02)<.117)return [-1275.4,-291.9,2.537,11.212,5]
  if(Math.hypot(x+1092.4,z+315.5)<.117)return [-1086.473,-306.324,1.94,7.65,5]
}

// Short eased turns connect the central arcade to each projecting wing.
// The thin drip and the rail base both follow the same continuous curve.
// The 0.61 m fascia, 0.875 m parapet and 0.19 m cap follow the stacked
// white bands measured in hsreturns-hs1113-gallery-0 (4.11 / 4.985 / 5.175).
const trim=1.46
function connect(m:Lot,b:Block,k:number,a:Strip,c:Strip){
  const d=arcade(b),g=deck(b),w=trim*2+.74
  const r:Strip={w,q:(u,e,h)=>{
    const t=u/w
    const y=h
    return lerp(a.q(a.w-trim+t*trim*2,e+(b===2&&k===0?2.653*ease((e+.083)/1.991):0),y),c.q((2*t-1)*trim,e,y),ease(t))
  }}
  const levels=b===2?[g,1.47,4.62,7.77,10.92,14.07,17.89]:
    [g,1.126,4.276,7.426,10.576,14.396]
  for(let j=1;j<levels.length;j++){
    const y=levels[j]
    for(let i=0;i<10;i++){
      const x=w*i/10,v=w*(i+1)/10
      fascia(m,r,x,v,d,y)
      if(j===levels.length-1)continue
      if(j<3)tile(m,r,x,v,d-.062,y)
      else{
        panel(m,r,x,v,d-.062,y+.044,y+.875,peach,106)
        panel(m,r,x,v,d-.043,y+.048,y+.181,cream)
        panel(m,r,x,v,d-.04,y+.68,y+.875,white)
      }
    }
  }
  if(k===1){
    for(const v of [0,.455,.894]){
      const ss=w*.61
      const h=deck(b)+v
      for(let i=0;i<7;i++)beam(m,r.q(ss*i/7,d-.045,h),r.q(ss*(i+1)/7,d-.045,h),.039,rail)
    }
  }
}
function wing(b:Block,k:number){
  const r=strip(shift(b,wall[b][k])),start=k?trim:0,end=k===2?0:trim
  const straight:Strip={w:r.w-start-end,q:(s,d,h)=>{
    // The five western returns have a projecting semicircular end.
    // Their rear edge, not their centre, meets the observed A120–123 pier.
    const extra=b===3&&k===2?3.46*ease((s-.286)/12.624):0
    return r.q(s+start,d+extra,h)
  }}
  return {r,straight}
}

function strip(chain:XZ[]):Strip{
  const n=chain.length-1,s=[0],u:XZ[]=[]
  for(let i=0;i<n;i++){
    const dx=chain[i+1][0]-chain[i][0],dz=chain[i+1][1]-chain[i][1],d=Math.hypot(dx,dz)
    u.push([dx/d,dz/d])
    s.push(s[i]+d)
  }
  const tang=chain.map((_,i)=>{
    const a=u[Math.max(0,i-1)],b=u[Math.min(n-1,i)]
    const dx=a[0]+b[0],dz=a[1]+b[1],r=Math.hypot(dx,dz)
    return [dx/r,dz/r]
  })
  // Cubic Hermite plan with a tangent shared between adjacent bays.
  const q=(a:number,d:number,h:number):P=>{
    let i=0
    while(i<n-1&&s[i+1]<a)i++
    const len=s[i+1]-s[i],t=(a-s[i])/len,f=t*t*(3-2*t),g=t*(t-1)*(t-1),l=t*t*(t-1)
    const v=(k:number)=>chain[i][k]*(1-f)+chain[i+1][k]*f+len*(g*tang[i][k]+l*tang[i+1][k])
    const dv=(k:number)=>6*t*(1-t)*u[i][k]+(3*t*t-4*t+1)*tang[i][k]+(3*t*t-2*t)*tang[i+1][k]
    const x=dv(0),z=dv(1),r=Math.hypot(x,z)
    return [v(0)-z*d/r,h,v(1)+x*d/r]
  }
  return {w:s[n],q}
}
const deck=(b:Block)=>b===2?-1.68:-2.024
const apron=(b:Block)=>b===2?3.79:2.23
const arcade=(b:Block)=>b===2?2.28:2.03
const topShop=(b:Block)=>b===2?-1.52:.37
type Ground=(x:number,z:number)=>number
const at=(get:Ground,p:P)=>get(p[0],p[2])
function beam(m:Lot,a:P,b:P,r:number,c:number){
  m.beam(a,b,r,r,c)
}
function block(m:Lot,r:Strip,a:number,b:number,d:number,e:number,y:number,h:number,c:number){
  const {q}=r
  m.solid([q(a,d,y),q(b,d,y),q(b,e,y),q(a,e,y)],h,c)
}
function panel(m:Lot,r:Strip,a:number,b:number,d:number,y:number,h:number,c:number,k=105){
  const {q}=r
  m.quad(q(a,d,y),q(b,d,y),q(b,d,h),q(a,d,h),c,k)
}
function fascia(m:Lot,r:Strip,a:number,b:number,d:number,y:number){
  const {q}=r
  // Counter-flashing, pale ceramic edge, recessed drip and lower bead.
  for(const [lo,hi,e,c]of [[-.571,-.497,-.049,0x88897f],[-.497,-.296,0,cream],[-.296,-.208,.024,0xc5c5ba],[-.208,-.171,.009,white],
    [-.171,-.125,.04,0xc9c6bc],[-.125,-.092,.012,0x908e87],[-.092,.044,.025,white]]){
    panel(m,r,a,b,d+e,y+lo,y+hi,c)
    m.quad(q(a,d+e,y+lo),q(b,d+e,y+lo),q(b,d-.07,y+lo),q(a,d-.07,y+lo),soffit)
  }
  m.quad(q(a,d-.042,y-.571),q(b,d-.042,y-.571),q(b,-.08,y-.571),q(a,-.08,y-.571),soffit)
  m.quad(q(a,d+.025,y+.044),q(b,d+.025,y+.044),q(b,-.08,y+.044),q(a,-.08,y+.044),0xc6c1b5)
}
function tile(m:Lot,r:Strip,a:number,b:number,d:number,y:number){
  const {q}=r
  panel(m,r,a,b,d,y+.035,y+.855,peach,106)
  panel(m,r,a,b,d+.014,y+.035,y+.16,cream)
  panel(m,r,a,b,d+.014,y+.698,y+.89,white)
  for(const h of [.252,.343,.434,.525,.616])panel(m,r,a,b,d+.012,y+h,y+h+.009,joint)
  const n=Math.ceil((b-a)/.193)
  for(let i=0;i<n;i++){
    const u=a+i*(b-a)/n
    panel(m,r,u,u+.008,d+.016,y+.161,y+.698,0xb7907f)
  }
  m.quad(q(a,d+.014,y+.89),q(b,d+.014,y+.89),q(b,d-.153,y+.89),q(a,d-.153,y+.89),0xe2ded2)
}
function lace(m:Lot,r:Strip,a:number,b:number,d:number,base:(s:number)=>number,light=false){
  const {q}=r
  const p=(s:number,v:number)=>q(s,d,base(s)+v)
  const n=Math.max(1,Math.round((b-a)/.54))
  // A welded square and diagonal in each dark iron panel. The same
  // pattern continues up both stair strings and around the glass end.
  const line=(x:number,y:number,u:number,v:number,w:number)=>{
    const dx=u-x,dy=v-y,l=Math.hypot(dx,dy),a=w*.5*dy/l,b=w*.5*dx/l
    m.quad(p(x-a,y+b),p(u-a,v+b),p(u+a,v-b),p(x+a,y-b),rail)
  }
  const step=(b-a)/n
  for(let i=0;i<n;i++){
    const x=a+step*i,h=x+step
    line(x,.07,x,.88,.033)
    line(x,.13,h,.13,.03)
    line(x,.76,h,.76,.034)
    if(!light){
      const l=x+step*.21,u=h-step*.21
      line(l,.28,u,.28,.025);line(u,.28,u,.604,.025)
      line(u,.604,l,.604,.025);line(l,.604,l,.28,.025)
      line(x,.74,h,.14,.021)
    }else line(x,.44,h,.44,.028)
    if(i%3===0)m.pipe(p(x,.05),p(x,.914),.021,rail,4)
  }
  line(b,.06,b,.91,.036)
  const seg=Math.max(1,Math.ceil((b-a)/1.18))
  for(let i=0;i<seg;i++){
    const x=a+(b-a)*i/seg,h=a+(b-a)*(i+1)/seg
    m.pipe(p(x,.9),p(h,.9),.038,rail,5)
  }
}
function pier(m:Lot,r:Strip,s:number,d:number,lo:number,hi:number,w:number,tiled:boolean){
  if(hi<=lo)return
  const h=w*.5
  block(m,r,s-h,s+h,d-h,d+h,lo,hi-lo,tiled?0xe1bba4:0xf7f6ef)
  panel(m,r,s-h,s+h,d+h+.008,lo,hi,tiled?pea:0xe2e2de,tiled?106:105)
  if(tiled){
    for(let a=lo+.116;a<Math.min(hi,lo+8.58);a+=.116)
      panel(m,r,s-h,s+h,d+h+.013,a,a+.008,0xbb9681)
    for(const u of [s-h*.5,s,s+h*.5])panel(m,r,u,u+.008,d+h+.015,lo,Math.min(hi,lo+8.58),joint)
  }else{
    panel(m,r,s-h,s+h,d+h+.017,lo,Math.min(lo+.54,hi),0xababab)
    m.pipe(r.q(s-h+.064,d+h+.039,lo),r.q(s-h+.064,d+h+.039,hi),.033,0xd8d9d5,5)
  }
}
// The first and last bays return as rounded ends. Their inner chord
// terminates above the original end wall rather than piling into the road.
function turn(m:Lot,r:Strip,start:boolean,d:number,y:number,rails:boolean,open=false){
  const rad=1.83,dir=start?-1:1,div=22
  const cx=start?0:r.w
  const point=(f:number,e:number,h:number)=>r.q(cx+dir*Math.sin(Math.PI*f)*e,d-rad+Math.cos(Math.PI*f)*e,h)
  const cap:Strip={w:Math.PI*rad,q:(s,u,h)=>point(s/(Math.PI*rad),rad+u-d,h)}
  for(let i=0;i<div;i++){
    const a=i/div,b=(i+1)/div
    const wall=(lo:number,hi:number,o:number,c:number)=>{
      m.quad(point(a,rad+o,y+lo),point(b,rad+o,y+lo),point(b,rad+o,y+hi),point(a,rad+o,y+hi),c)
    }
    wall(-.571,-.296,-.016,cream);wall(-.296,-.208,.019,0xbab9ac);wall(-.208,-.18,.014,cream)
    wall(-.18,-.115,.014,0xbcbdb6)
    wall(-.115,.048,.021,white)
    m.tri(point(0,0,y-.571),point(a,rad-.016,y-.571),point(b,rad-.016,y-.571),soffit)
    m.tri(point(0,0,y+.048),point(b,rad+.02,y+.048),point(a,rad+.02,y+.048),0xb5ada1)
    if(!rails)continue
    if(y>7&&!open){
      wall(.04,.22,-.044,white);wall(.22,.67,-.047,peach);wall(.67,.88,-.044,white)
    }
  }
  if(rails&&(open||y<=7))lace(m,cap,0,cap.w,d-.065,()=>y)
}
function badge(m:Lot,r:Strip,b:Block,s:number,d:number,y:number,paint:Paint){
  const {q}=r
  for(let i=0;i<24;i++){
    const p=(t:number,x:number,h:number)=>q(s+x*Math.cos(Math.PI*t/12),h,y+x*Math.sin(Math.PI*t/12))
    m.tri(q(s,d,y),p(i,.399,d),p(i+1,.399,d),0xf0f0e9)
    m.tri(q(s,d+.013,y),p(i,.355,d+.013),p(i+1,.355,d+.013),0x548cbb)
  }
  paint(m,String(b),(x,v)=>q(s+x*.58,d+.024,y+(.5-v)*.56),0xf4f7f9)
}
function gallery(m:Lot,b:Block,k:number,r:Strip,get:Ground,paint:Paint){
  const {q,w}=r,d=arcade(b),g=deck(b),sectors=k===1?8:5,gap=w/sectors
  const levels=b===2?[g,1.47,4.62,7.77,10.92,14.07,17.89]:
    [g,1.126,4.276,7.426,10.576,14.396]
  const first=k===0&&b===3?1:0
  // At grade the middle section is white plaster with deep square
  // window reveals. The upper balconies are interrupted by ironwork.
  // The upper cafe gallery projects over the lower shop sign. Keep its
  // original wall line and all of the ground-level glass intact.
  const base=r
  for(let i=first;i<levels.length;i++){
    const r:Strip=b===2&&k===0&&i>0?{w,q:(u,e,h)=>
      base.q(u,e+2.653*ease((u-6.06)/7.28)*ease((e+.083)/1.991),h)}:base
    const q=r.q
    const west=b===3&&k===2
    const y=levels[i],last=i===levels.length-1
    if(!i&&k===1)continue
    for(let j=0;j<sectors;j++){
      const a=gap*j,h=gap*(j+1)
      if(west&&last&&j>=3)continue
      for(let f=0;f<3;f++)fascia(m,r,a+gap*f/3,a+gap*(f+1)/3,d,y)
      if(b===3&&k===2){
        const raw=wing(3,2).r
        for(let h=0;h<3;h++){
          const u=a+h*gap/3,v=u+gap/3
          for(const z of [y-.571,y+.044])m.quad(q(u,-.08,z),q(v,-.08,z),raw.q(v+trim,-.142,z),raw.q(u+trim,-.142,z),soffit)
        }
        if(!last&&j>=3){
          if(i===levels.length-2){
            panel(m,r,a,h,d-.014,y+.042,y+.348,white)
            panel(m,r,a,h,d+.008,y+.132,y+.214,0xbabbb3)
          }else lace(m,r,a+.014,h-.014,d-.041,()=>y)
          continue
        }
      }
      if(last)continue
      const start=a+.039,end=h-.033,cut=Math.min(gap*.373,1.68)
      if(k===2&&i===0&&j<2){
        lace(m,r,a,h,d-.042,()=>y)
        continue
      }
      if(k===0&&j===0){
        lace(m,r,start,end,d-.061,()=>y,i>2)
      }else{
        const lo=start+cut
        const mid=(lo+end)*.5
        tile(m,r,lo,mid,d-.062,y);tile(m,r,mid,end,d-.062,y)
        if(i<=2)lace(m,r,start,lo,d-.071,()=>y,i===2)
        else for(const h of [.115,.44,.77,.903])beam(m,q(start,d-.066,y+h),q(lo,d-.066,y+h),.045,rail)
        block(m,r,lo-.105,lo+.065,d-.18,d-.024,y+.021,.91,cream)
      }
      if(i>2)continue
      const under=levels[i+1]-.661
      // Cable trays run just under each soffit, behind the piers.
      m.beam(q(a,d-.64,under),q(h,d-.64,under),.27,.084,0x888479)
      m.beam(q(a,d-.48,under-.01),q(h,d-.48,under-.01),.058,.112,0x5d5b55)
      m.beam(q(a,d-1.76,under-.163),q(a,d-.034,under-.163),.164,.226,0xc2c3bf)
      for(const u of [a+.3,h-.48])m.pipe(q(u,d-.489,under+.097),q(u,d-.489,under-.125),.025,rail,4)
      m.beam(q(a+.42,d-.945,under),q(h-.42,d-.945,under),.109,.039,white)
    }
    if(west&&last)continue
    if(k===0||k===2)turn(m,r,k===0,d,y,!last&&!(west&&i===levels.length-2),west)
    if(west&&i===levels.length-2)turn(m,r,false,d-.022,y+.316,false)
  }
  for(let j=0;j<=sectors;j++){
    const a=Math.min(w-.182,Math.max(.182,gap*j))
    if(k===1&&j>0&&j<sectors)continue
    {
      const bottom=k===0&&j!==sectors?levels[first]-.032:at(get,q(a,d-.27,0))-.18
      const stepped=b===3&&k===2&&j>=3
      pier(m,r,a,d-.27,bottom,levels[levels.length-(stepped?2:1)]-.072,j===0||j===sectors ? .49 : .316,true)
    }
  }
  if(b===3&&k===2){
    const u=gap*3,z=levels[4],wide=9.38
    const end:Strip={w:wide,q:(a,e,h)=>q(u+1.99+e,d+.244-a,h)}
    panel(m,end,.026,wide,.026,z,14.026,peach,106)
    panel(m,end,.026,wide,.046,z+.244,z+.784,white)
    block(m,end,-.146,wide+.108,-.42,.369,13.636,.39,white)
    for(let i=0;i<8;i++)fascia(m,end,i*wide/8,(i+1)*wide/8,.426,14.396)
    for(let i=0;i<5;i++){
      const t=.236+i*1.843,h=14.464
      const a=end.q(t,.162,h),b=end.q(t+.31,.162,h+.656),c=end.q(t+1.483,.162,h)
      m.tri(a,b,c,0x585c5c)
      m.quad(b,c,end.q(t+1.483,-1.36,h),end.q(t+.31,-1.36,h+.656),0x797d7f)
    }
    block(m,r,u,u+1.99,-.19,d+.239,z,3.61,peach)
    block(m,r,u-.058,u+2.024,-.4,d+.439,13.786,.61,white)
    for(let i=0;i<4;i++)fascia(m,r,u+i*.4925,u+(i+1)*.4925,d+.374,14.396)
  }
  if(k===1)badge(m,r,b,4.57,d+.096,levels[1]+.39,paint)
  if(k===0){
    // White string courses and tiled eastern gable, visible from the
    // approach before either row of shopfronts comes into view.
    const returnFace:Strip={w:b===2?8.15:5.04,q:(s,u,h)=>q(-.73-u,-s+.12,h)}
    if(b===2){
      const side=strip(shift(b,[[-1185.761,-310.931],[-1185.126,-319.215]]))
      for(let i=0;i<levels.length-1;i++){
        const y=levels[i]
        panel(m,side,0,side.w,.49,y,levels[i+1],pea,106)
        panel(m,side,0,side.w,.51,y-.44,y+.272,white)
        if(i<3)for(let j=0;j<20;j++)panel(m,side,0,side.w,.503,y+.36+.115*j,y+.37+.115*j,joint)
      }
      badge(m,side,b,4.57,.529,4.976,paint)
    }else{
      for(const y of levels.slice(1,4))panel(m,returnFace,0,returnFace.w,.016,y-.305,y+.115,cream)
    }
  }
}
function window(m:Lot,r:Strip,a:number,b:number,d:number,lo:number,hi:number,n:number){
  const {q}=r
  if(hi-lo<.15)return
  panel(m,r,a,b,d,lo,hi,0x2b3335)
  for(let i=0;i<n;i++){
    const l=a+(b-a)*i/n,h=a+(b-a)*(i+1)/n
    panel(m,r,l+.026,h-.026,d+.019,lo+.037,hi-.058,[0x4b5350,0x414a4c,0x35403e,0x535952][i%4])
    panel(m,r,l+.028,h-.025,d+.029,lo+.05,lo+(hi-lo)*.28,0x29302e)
    panel(m,r,l+.026,h-.023,d+.033,hi-(hi-lo)*.239,hi-.048,0x60655f)
    m.beam(q(l,d+.061,(lo+hi)/2),q(l+.038,d+.061,(lo+hi)/2),.075,hi-lo,0xa4aaa7)
  }
  for(const y of [lo+.02,hi-.026,hi-(hi-lo)*.244])m.beam(q(a,d+.057,y),q(b,d+.057,y),.057,.046,0x9b9e9b)
}
function ac(m:Lot,r:Strip,s:number,d:number,h:number){
  const {q}=r
  block(m,r,s-.448,s+.448,d,d+.34,h-.323,.646,0xe0ded6)
  panel(m,r,s-.414,s+.18,d+.354,h-.276,h+.276,0x464945)
  const pt=(j:number,t:number)=>q(s-.118+t*Math.cos(j*Math.PI/10),d+.38,h+t*Math.sin(j*Math.PI/10))
  for(let j=0;j<20;j++)m.tri(q(s-.118,d+.38,h),pt(j,.248),pt(j+1,.248),0x222523)
  for(let j=0;j<10;j++)panel(m,r,s-.404,s+.179,d+.402,h-.245+j*.054,h-.233+j*.054,0x898c88)
  for(const x of [s-.322,s+.313])beam(m,q(x,d-.061,h-.358),q(x,d+.412,h-.358),.052,0x6b6e6b)
  m.pipe(q(s+.38,d+.043,h+.21),q(s+.492,d-.166,h+.632),.047,cream,5)
}
// Shared plan for the lower platform, stairs and the solid shop windows.
// The low toe follows the live survey. The landing is level with the
// gallery, so the rise is computed once rather than applied to every slab.
function rise(b:Block,r:Strip,get:Ground){
  const end=r.w-1.08,d=arcade(b),lo=d-.142,hi=d+1.54
  const top=deck(b)+.04,foot=end-5.93
  const bottom=courtY(r.q(foot,hi,0))+.021
  const n=clamp(Math.round((top-bottom)/.151),5,18)
  const dx=.287,dz=(top-bottom)/n,n1=Math.round(n/2)
  const level=foot+n1*dx,rest=.89,endFlight=foot+dx*n+rest
  const steps:{a:number,h:number,y:number,prev:number}[]=[]
  let p=foot
  for(let i=0;i<n;i++){
    if(i===n1){
      steps.push({a:p,h:p+rest,y:bottom+i*dz,prev:bottom+i*dz})
      p+=rest
    }
    steps.push({a:p,h:p+dx,y:bottom+(i+1)*dz,prev:bottom+i*dz})
    p+=dx
  }
  steps.push({a:p,h:r.w+.79,y:top,prev:top})
  const base=(s:number)=>bottom+dz*clamp((s-foot-clamp(s-level,0,rest))/dx,0,n)
  return {steps,d,lo,hi,foot,level,rest,endFlight,bottom,base,top}
}
function middle(m:Lot,b:Block,r:Strip,get:Ground,paint:Paint){
  const {q,w}=r,{steps,d,lo,hi,foot,level,rest,endFlight,bottom,base,top}=rise(b,r,get)
  const gap=w/8
  for(let j=1;j<8;j++){
    const a=w*j/8
    pier(m,r,a,d-.32,at(get,q(a,d-.32,0))-.33,top+2.692,.489,false)
    if(j!==5)for(let k=0;k<5;k++){
      const s=a+.056*k
      panel(m,r,s-.23,s-.219,d-.043,top-.797,top+2.667,0xe3e4dc)
    }
  }
  if(b===3){
    // The red fascia is visible over the clipped hedge at 46–47 s.
    const a=gap*2.107,h=gap*3.36
    block(m,r,a,h,.392,.468,top-.392,.731,0x922f2b)
    paint(m,'快印中心',(u,v)=>q((a+h)*.5+(u-1.5)*.77,.492,top+.239-.544*v),cream)
  }
  for(let i=0;i<8;i++){
    const a=gap*i,h=gap*(i+1)
    const gy=Math.min(at(get,q(a,.58,0)),at(get,q(h,.58,0)))
    panel(m,r,a,h,.26,gy-.46,top+2.768,0xdedfdc)
    window(m,r,a+.4,h-.4,.328,top+.53,top+2.285,4)
    if(top-gy>.45){
      panel(m,r,a+.205,h-.205,.333,gy-.33,top-.294,0x4a4943)
      window(m,r,a+.245,h-.245,.35,gy-.028,top-.376,4)
    }
    if(a<foot){
      const z=Math.min(foot,h)
      for(let j=0;j<3;j++)fascia(m,r,a+(z-a)*j/3,a+(z-a)*(j+1)/3,d-.15,top-.02)
      if(z-a>.41&&i>=4)lace(m,r,a,z,d-.196,()=>top)
    }
  }
  for(const {a,h,y,prev}of steps){
    m.quad(q(a,lo,y),q(h,lo,y),q(h,hi,y),q(a,hi,y),0xc0b5a8)
    if(y>prev+.005){
      m.quad(q(a,lo,prev),q(a,hi,prev),q(a,hi,y),q(a,lo,y),0xaa8a78)
      m.quad(q(a-.016,lo,y+.006),q(a+.021,lo,y+.006),q(a+.021,hi,y+.006),q(a-.016,hi,y+.006),0xe0dad1)
    }
    for(const side of [lo,hi]){
      const a0=base(a)-.401,a1=base(h)-.401
      m.quad(q(a,side,a0),q(h,side,a1),q(h,side,y),q(a,side,y),cream)
      const sign=side===lo?-1:1
      m.quad(q(a,side,y),q(h,side,y),q(h,side+sign*.1,y),q(a,side+sign*.1,y),white)
      m.quad(q(a,side+sign*.1,a0),q(h,side+sign*.1,a1),q(h,side+sign*.1,y),q(a,side+sign*.1,y),cream)
    }
    m.quad(q(a,lo,base(a)-.401),q(a,hi,base(a)-.401),q(h,hi,base(h)-.401),q(h,lo,base(h)-.401),soffit)
  }
  for(const e of [lo,hi]){
    lace(m,r,foot,level,e,s=>base(s)+.063)
    lace(m,r,level,level+rest,e,s=>base(s)+.063)
    lace(m,r,level+rest,endFlight,e,s=>base(s)+.063)
    if(e===hi)lace(m,r,endFlight,w+.79,e,()=>top+.063)
  }
  m.beam(q(w+.79,lo,top+.96),q(w+.79,hi,top+.96),.07,.072,rail)
  for(let j=0;j<=5;j++)m.pipe(q(w+.79,lo+j*(hi-lo)/5,top),q(w+.79,lo+j*(hi-lo)/5,top+.957),.023,rail,5)
  m.pipe(q(foot,hi,bottom-.18),q(foot,hi,bottom+.99),.035,rail,5)
  // The squared glass vestibule sits behind the intermediate landing.
  const till=w+.69
  window(m,r,w-2.454,till,lo-.155,top+.051,top+2.671,4)
  block(m,r,w-2.454,till,lo-.23,hi+.047,top+2.639,.257,white)
  pier(m,r,till-.066,hi-.087,at(get,q(till,hi,0))-.144,top+2.712,.37,true)
  ac(m,r,foot-2.53,.492,top+1.7)
  for(let j=0;j<8;j++){
    const a=j*gap,h=a+gap
    m.pipe(q(a,.782,top+2.394),q(h,.782,top+2.394),.055,0x8c4539,5)
  }
  // A radial grille is fixed to the return wall on the shop end.
  const p=(v:number,t:number)=>q(.065+Math.cos(v)*t,d+.039+Math.cos(v)*t*.27,top+1.748+Math.sin(v)*t)
  for(let j=0;j<=24;j++){
    const a=(j/24-.5)*Math.PI,h=((j+1)/24-.5)*Math.PI
    m.pipe(p(a,.224),p(a,1.361),.018,0xb8b7ad,4)
    if(j<24)for(const t of [.667,1.451])m.pipe(p(a,t),p(h,t),.021,0xb9b9b0,4)
  }
}
function fridge(m:Lot,r:Strip,s:number,d:number,h:number,c:number){
  const {q}=r
  block(m,r,s-.47,s+.47,d,d+.5,h,1.891,c)
  panel(m,r,s-.423,s+.423,d+.516,h+.104,h+1.69,0x252e2d)
  for(let j=0;j<5;j++){
    const y=h+.143+.302*j
    for(let i=0;i<5;i++){
      const a=s-.38+i*.155,c=[0xb28e41,0xb75348,0xd1cbc0,0x61806b][(i+j)%4]
      panel(m,r,a,a+.115,d+.539,y,y+.187,c)
      panel(m,r,a+.016,a+.092,d+.539,y+.187,y+.232,c)
    }
    m.beam(q(s-.416,d+.549,y),q(s+.416,d+.549,y),.038,.037,0xc0c3bf)
  }
  m.pipe(q(s+.369,d+.58,h+.84),q(s+.369,d+.58,h+1.34),.022,cream,5)
  panel(m,r,s-.438,s+.438,d+.521,h+1.746,h+1.857,0xf2ecdb)
}
function shop(m:Lot,b:Block,r:Strip,get:Ground,paint:Paint){
  const {q,w}=r,d=apron(b),head=topShop(b)
  const y=(s:number)=>Math.max(courtY(q(s,d+.196,0)),at(get,q(s,d+.196,0))+.044)+.029
  for(let j=0;j<10;j++){
    const a=w*j/10,h=w*(j+1)/10
    const floor=Math.min(y(a),y(h))
    panel(m,r,a,h,d-.135,floor-.74,head,0x5e5c54)
    window(m,r,a+.028,h-.026,d-.058,floor+.038,head-.424,2)
    m.quad(q(a,.095,head-.337),q(h,.095,head-.337),q(h,d+.34,head-.337),q(a,d+.34,head-.337),0xbdbdb5)
    m.quad(q(a,.095,head+.067),q(h,.095,head+.067),q(h,d+.34,head+.067),q(a,d+.34,head+.067),0xc1b9ac)
    panel(m,r,a,h,d+.335,head-.338,head+.067,cream)
    if(j%2===0||j===9)pier(m,r,a,d-.05,floor-.35,head+.204,.22,false)
  }
  for(const s of [0,w]){
    const t=y(s)-.98
    m.quad(q(s,.06,t),q(s,d,t),q(s,d,head),q(s,.06,head),0xb9b2a4)
    m.beam(q(s,d-.081,head),q(s,.035,head),.24,.36,cream)
    const end:Strip={w:d,q:(a,e,h)=>q(s+(s===0?-e:e),a,h)}
    window(m,end,.13,d-.133,.051,t+.88,head-.336,4)
    block(m,end,.05,d+.214,.004,.115,head-.34,.399,cream)
    block(m,end,.082,d-.056,.01,.12,t+.812,.119,0x77766e)
  }
  const sign=(a:number,h:number,text:string,ink:number,fg:number,hood:number)=>{
    const mid=(a+h)/2,dh=.78
    block(m,r,a,h,d+.196,d+.45,head-.416,dh,ink)
    panel(m,r,a,h,d+.469,head-.39,head+.332,ink)
    for(const dy of [-.4,.351])beam(m,q(a,d+.485,head+dy),q(h,d+.485,head+dy),.031,0xd1c2a9)
    const sc=Math.min(.56,(h-a)*.923/Math.max(1,text.length))
    paint(m,text,(u,v)=>q(mid+(u-(text.length-1)/2)*sc,d+.542,head+.206-v*.498),fg)
    if(!hood)return
    const off=b===2?1.293:.802
    m.quad(q(a,d+.246,head-.445),q(h,d+.246,head-.445),q(h,d+off,head-.671),q(a,d+off,head-.671),hood)
    panel(m,r,a,h,d+off,head-.804,head-.671,hood)
    panel(m,r,a,h,d+off+.015,head-.802,head-.766,0xe4dcc5)
    for(const v of [a+.055,h-.055]){
      m.pipe(q(v,d-.054,head-.891),q(v,d+off,head-.665),.021,0x6e685f,5)
      m.pipe(q(v,d+.262,head-.45),q(v,d+off,head-.672),.025,cream,5)
    }
  }
  if(b===2){
    sign(.06,2.71,'',0xf1eee2,white,0)
    panel(m,r,.102,1.274,d+.499,head-.51,head+.504,0x688565)
    for(const [j,text]of ['西园','超市'].entries()){
      paint(m,text,(x,v)=>q(.696+(x-.5)*.493,d+.538,head+.42-v*.386-j*.448),white)
    }
    sign(2.74,6.27,'校园关东煮',0xae3a29,white,0x997763)
    sign(6.29,10.93,'校园水果西园店',0xeee5d4,0x995a35,0x2f6056)
    sign(10.96,16.35,'校园超市西园店',0xbd542f,0xfff7e7,0xc17a61)
    sign(16.38,w-.063,'luckin coffee',0x363f53,white,0)
    for(const [s,c]of [[6.82,0x9c2724],[7.8,0x7e2926],[12.74,0x214331],[13.76,0x1b392f],[14.76,0x365349]])fridge(m,r,s,d+.056,y(s)-.092,c)
    const a=9.3
    for(const [pos,h,width]of [[.891,.731,.53],[1.28,.41,.27],[.462,.41,.27]]){
      m.beam(q(a-.686,d+pos,y(a)+h),q(a+.69,d+pos,y(a)+h),width,.067,0xad4541)
      for(const f of [-.527,.527])m.pipe(q(a+f,d+pos,y(a)-.35),q(a+f,d+pos,y(a)+h),.03,rail,4)
    }
    const t=w-.54,p=q(t,d+.99,y(t))
    m.pipe(lift(p,-.45),lift(p,2.5),.042,rail,6)
    const ring=(j:number):P=>[p[0]+1.126*Math.sin(j*Math.PI/5),p[1]+2.058,p[2]+1.126*Math.cos(j*Math.PI/5)]
    for(let j=0;j<10;j++)m.tri(lift(p,2.493),ring(j),ring(j+1),j%2?0x3f5291:0x415caa)
    // Reverse view A111–118 sees a double-sided projecting blue sign
    // and two small canopies at the open end of the cafe.
    const blade:Strip={w:1.312,q:(u,e,h)=>[-1201.24-e+.053*(u-.626),h+.164,-323.71-(u-.626)-.053*e]}
    block(m,blade,-.066,1.292,-.062,.063,head-1.12,1.276,0x3538ad)
    for(const side of [-.102,.102]){
      for(let i=0;i<22;i++){
        const p=(j:number)=>blade.q(.626+.454*Math.cos(Math.PI*j/11),side,head-.47+.454*Math.sin(Math.PI*j/11))
        m.tri(blade.q(.626,side,head-.47),p(i),p(i+1),0xf3f0e8)
      }
      const tip=(u:number,h:number)=>blade.q(u,side*1.239,head+h)
      m.tri(tip(.314,-.764),tip(.721,-.74),tip(.403,-.359),0x303d8e)
      m.tri(tip(.404,-.381),tip(.668,-.12),tip(.747,-.445),0x303d8e)
      m.tri(tip(.403,-.377),tip(.252,-.16),tip(.647,-.332),0x303d8e)
    }
    const u:P=[-1199.42,-4.427,-326.427]
    m.pipe(lift(u,-.16),lift(u,2.467),.042,rail,6)
    const shade=(j:number):P=>[u[0]+1.26*Math.sin(j*Math.PI/5),u[1]+2.038,u[2]+1.26*Math.cos(j*Math.PI/5)]
    for(let j=0;j<10;j++)m.tri(lift(u,2.467),shade(j),shade(j+1),j%2?0x3d5291:0x415caa)
    for(const [a,y]of [[.16,.73],[-.97,.64],[-.97,1.441]])ac(m,r,a,.481,head+y-1.84)
  }else{
    // A135–136 and B40–42: red divider, narrow menu, two glass drink
    // cases, stack of trays and a small barber light at the west end.
    sign(.659,5.749,'饮品店',0xe2dfce,0x4e5352,0)
    sign(5.777,9.677,'',0xa52e27,white,0)
    sign(9.708,12.722,'',0xe4deca,0x3c3834,0)
    for(const [i,k] of [[5.198,0x6c8398],[5.446,white],[12.306,0x464b4a]]){
      panel(m,r,i,i+.154,d+.562,head-.207,head+.212,k)
      for(let j=0;j<5;j++)panel(m,r,i+.035,i+.124,d+.576,head+.138-.066*j,head+.168-.066*j,white)
    }
    for(const [left,c] of [[6.879,white],[10.235,0x514e48]]){
      for(let i=0;i<3;i++){
        const a=left+i*.542
        for(let j=0;j<3;j++){
          const f=a+j*.115
          panel(m,r,f,f+.069,d+.537,head-.163,head+.18,c)
          const h=head+.109-j*.121
          panel(m,r,a-.034,a+.377,d+.539,h,h+.047,c)
        }
      }
    }
    for(const [u,c]of [[9.271,0xb8292c],[10.327,0xf4cb32]])fridge(m,r,u,d+.129,y(u)-.04,c)
    for(const [u,c]of [[3.59,0xf0ebd5],[11.767,0xdddfd7]]){
      const base=y(u)
      block(m,r,u-.226,u+.226,d+.065,d+.126,base+.37,1.748,c)
      panel(m,r,u-.196,u+.196,d+.134,base+1.78,base+2.082,0x6695a8)
      for(let i=0;i<14;i++)panel(m,r,u-.155,u+.132,d+.136,base+.46+i*.09,base+.477+i*.09,0x515a5c)
    }
    for(let j=0;j<6;j++){
      const h=y(11.166)+.129*j
      block(m,r,10.857,11.387,d+.175,d+.709,h,.12,0xe0ded9)
      panel(m,r,10.852,11.391,d+.715,h+.084,h+.116,white)
    }
    block(m,r,10.839,11.408,d+.156,d+.728,y(11.166)+.75,.096,0x414784)
    block(m,r,6.84,7.454,d+1.135,d+1.522,y(7.14)-.083,.312,0x7dac46)
    for(const s of [13.47,14.376])ac(m,r,s,d+.121,y(s)+.542)
    const pivot=q(15.89,d+.152,head+.306)
    for(let j=0;j<29;j++){
      const t=-1.57+j*.112
      const tip=q(15.89+1.397*Math.cos(t),d+.241,head+.306+1.397*Math.sin(t))
      m.pipe(pivot,tip,.012,0x828583,4)
    }
    for(let j=0;j<7;j++){
      const y= head-.71-j*.115
      m.pipe(q(12.89,d+.326,y),q(12.89,d+.326,y+.107),.099,j%2?0xb34c77:0x342db7,9)
    }
  }
}
// A common curb across the recesses. Station pairs come from projecting
// the original control vertices on 613986272.0, in westbound order.
const stops:Record<Block,number[]>={2:[156.68,137.66,99.6,76.44],3:[266.37,246.65,203.9,183.28]}
function curbAt(s:number,t:number):P{
  let i=1
  while(i<centre.length-1&&centre[i][2]<s)i++
  const [x,z,a]=centre[i-1],[u,v,b]=centre[i],f=(s-a)/(b-a)
  const normal=(j:number):XZ=>{
    const [x,z]=centre[j-1],[u,v]=centre[j]
    const length=Math.hypot(u-x,v-z)
    return [(z-v)/length,(u-x)/length]
  }
  const side=(j:number):XZ=>{
    const p=normal(Math.max(1,j)),q=normal(Math.min(j+1,centre.length-1))
    const k=t/(1+p[0]*q[0]+p[1]*q[1])
    return [(p[0]+q[0])*k,(p[1]+q[1])*k]
  }
  const l=side(i-1),r=side(i)
  return [x+l[0]+f*(u-x+r[0]-l[0]),0,z+l[1]+f*(v-z+r[1]-l[1])]
}
export function courtY(p:P){
  const {s,t,y}=roadFrame(p[0],p[2])
  const rise=ease((s-95)/5)*ease((138-s)/6)*ease((t-4.43)/1.48)
  return y+.181+.011*clamp(t-2.68,0,14)+.245*rise
}
// Old broad soil faces can straddle a lifted entry. Clamp the soil only
// below the tiled footprint, after the signed fan has been reconstructed.
export function lakesideDrape(x:number,z:number,old:number,kind:number,rgb:number){
  if(!lakesideArea(x,z))return
  if(kind!==4&&kind!==5&&kind!==7&&kind!==8&&rgb!==0x99b761&&rgb!==0xaeaa99&&rgb!==0xb3ab92&&rgb!==0xb5ad99)return
  // The broad turf triangles cross the landing between their samples.
  // Set their corners below the paving before the 2 m terrain is drawn.
  if(kind===4&&rgb===0x99b761&&z> -310&&z< -288){
    for(const [a,b,dx,dz,first,slope,foot,clearance] of rearDoors){
      const out=(x-a)*dx+(z-b)*dz
      if(out> -2.2&&out<5.4&&Math.abs((x-a)*dz-(z-b)*dx)<3.38)
        return Math.min(old,first-clearance+slope*Math.max(0,out-foot))
    }
  }
  const {s,t,y}=roadFrame(x,z)
  // The old tile fan has two rows at offsets 1.86 and 3.04. Lower
  // both rows, including the shared tips under the cafe kerb.
  if(rgb===0xb5ad99&&s>95.38&&s<156.74&&t>1.66&&t<3.24)
    return Math.min(old,y-.213)
  // The old lawn has a 21.8 m fan spanning the two sides of the
  // entrance at z=-326. Pin both tips under the reconstructed plaza.
  if(kind===4&&x> -1184.38&&x< -1155.6&&z> -333.72&&z< -323.04){
    const rise=.233*ease((z+325.13)/2.09)
    return Math.min(old,-4.901+.008*clamp(z+333.72,0,11)+rise)
  }
  const lane=laneCut(x,z)
  if(lane&&lane.weight>.948)return Math.min(old,lane.y-.11)
  if(t<2.78||t>18.78)return
  if(firstArea(x,z)&&s> -23.6&&s<60.57&&t<12.4+3*ease((s-42)/12)&&old<1.22)
    return bookSoil(x,z,Math.min(old,courtY([x,0,z])-.147))
  const block2=s>98.4&&s<156.75,block3=s>202.39&&s<266.45
  if(!block2&&!block3){
    if(x> -1183&&x< -1173.24&&z> -333.7&&z< -315.62){
      const y=-4.832+.011*clamp(z+334,0,13)+2.598*clamp((z+321.34)/5.61,0,1)
      return Math.min(old,y)
    }
    return
  }
  const depth=block2?16.58-3.55*ease((s-134)/12):17.4-8.45*ease((s-237)/11)
  if(t>depth||old>1.08)return
  return Math.min(old,courtY([x,0,z])-.148)
}
const layby=(s:number)=>.462*ease((s-208.92)/6.01)*ease((222.48-s)/4.43)
export function shoulderY(get:Ground,x:number,z:number){
  const f=roadFrame(x,z)
  const drop=.034*ease((f.s-167.59)/.78)*ease((175.79-f.s)/1.84)
  return Math.min(get(x,z)+.077+.019*ease((f.t-2.014)/.38),f.y+.115-drop)
}
function shoulderGround(get:Ground){
  const out:number[]=[]
  // The old tile lip in front of block 2 now carries concrete. Match
  // its drivable strip to the outside edge of the native poured lane.
  for(let i=0;i<115;i++){
    const side=(j:number,t:number)=>{
      const s=99.6+j*(156.68-99.6)/115,p=curbAt(s,t)
      const h=roadFrame(p[0],p[2]).y
      p[1]=Math.min(h+.094,at(get,p)+.094)
      return p
    }
    const a=side(i,2.112),b=side(i,2.735),c=side(i+1,2.735),d=side(i+1,2.112)
    out.push(...a,...b,...c,...a,...c,...d)
  }
  const p=(s:number,t:number)=>{
    const q=curbAt(s,t)
    q[1]=shoulderY(get,q[0],q[2])
    return q
  }
  for(let i=0;i<222;i++){
    const a=156.75+i*.49,b=a+.49
    const u=p(a,2.116),v=p(b,2.116),r=p(a,2.735-layby(a)),q=p(b,2.735-layby(b))
    out.push(...u,...r,...q,...u,...q,...v)
  }
  return out
}
// B64–69. The two rows of blue cycles sit behind a continuous footway,
// with the mouth of the 1/2 alley and the turning space between them.
function cycleFloor(get:Ground,p:P){
  return Math.max(courtY(p)+.016,at(get,p)+.144)
}
function cycleBays(get:Ground){
  return [66.855,67.588,68.321,69.054,75.512,76.245,76.978].map((s,i)=>{
    const p=curbAt(s,i<4?5.706:5.815),q=curbAt(s+.18,i<4?5.706:5.815)
    const theta=Math.atan2(q[2]-p[2],q[0]-p[0])+(i<4?.058:-.082)
    const a=Math.cos(theta),b=Math.sin(theta)
    const wheel=(v:number)=>cycleFloor(get,[p[0]-b*v,0,p[2]+a*v])
    const l=wheel(-.5),r=wheel(.5)
    const point=(u:number,v:number,h:number):P=>[p[0]+u*a-v*b,(l+r)*.5+(r-l)*v+h,p[2]+u*b+v*a]
    return {point}
  })
}
export function lakeCycleBays(data:SurfaceData){
  return cycleBays((x,z)=>data.height(x,z))
}
function cycleWalk(get:Ground,m?:Lot){
  const ground:number[]=[],solid:number[]=[]
  const start=58.17,end=99.6
  const pave=(s:number,h:number,parking:boolean)=>{
    const drive=ease((s-69.05)/1.374)*ease((75.244-s)/1.586)
    const toe=2.265+.568*ease((61.72-s)/3.55)+.47*ease((s-95.4)/4.2)
    const t=parking?4.128+(h-1)*3.154:toe+(4.128-toe)*h
    const p=curbAt(s,t)
    p[1]=cycleFloor(get,p)
    if(!parking){
      const dip=Math.max(drive,ease((s-91.1)/1.11)*ease((95.7-s)/1.07))
      const low=Math.max(at(get,p)+.089,courtY(p)-.087)
      p[1]+=(low-p[1])*dip*ease(1-h)
      p[1]+=(courtY(p)-p[1])*Math.max(ease((s-97.6)/2),ease((60.07-s)/1.9))
    }
    return p
  }
  for(const [a,b,apron] of [[start,65.716,0],[65.716,78.205,1],[78.205,end,0]]){
    const rows=Math.ceil((b-a)/.417)
    for(let i=0;i<rows;i++){
      const l=a+(b-a)*i/rows,r=a+(b-a)*(i+1)/rows
      for(let j=0;j<(apron?11:4);j++){
        const parking=j>=4,t=parking?1+(j-4)/7:j/4,h=t+(parking?1/7:1/4)
        const u=pave(l,t,parking),v=pave(r,t,parking),q=pave(r,h,parking),p=pave(l,h,parking)
        ground.push(...u,...p,...q,...u,...q,...v)
        if(!m)continue
        const colour=parking?0xbab8a9:(j+i)%4===0?0xccc7b9:0xcac6b5
        m.quad(u,p,q,v,colour,105)
        m.quad(lift(u,.005),lift(p,.005),lift(lerp(p,q,.023),.005),lift(lerp(u,v,.023),.005),0x8e8876)
        m.quad(lift(u,.005),lift(v,.005),lift(lerp(v,q,.019),.005),lift(lerp(u,p,.019),.005),0x938f81)
        if(j===0){
          m.quad(u,v,lift(v,-.53),lift(u,-.53),0x969181)
          m.beam(u,v,.142,.033,0xc5c0ad)
        }
        if(j===(apron?10:3)){
          m.quad(p,q,lift(q,-.57),lift(p,-.57),0x8e897a)
          if(!apron)m.beam(p,q,.107,.061,0xaba78e)
        }
        if(parking&&i===0)m.quad(u,p,lift(p,-.47),lift(u,-.47),0x908c81)
        if(parking&&i===rows-1)m.quad(q,v,lift(v,-.47),lift(q,-.47),0x908c81)
      }
    }
  }
  for(const {point}of cycleBays(get)){
    const ring=[[.23,.695],[-.23,.695],[-.23,-.695],[.23,-.695]]
    for(let i=0;i<4;i++){
      const a=ring[i],b=ring[(i+1)%4],p=point(a[0],a[1],0),q=point(b[0],b[1],0)
      solid.push(...p,...q,...lift(q,1.04),...p,...lift(q,1.04),...lift(p,1.04))
    }
  }
  return {ground,solid}
}
function yard(b:Block,k:number,r:Strip,get:Ground,m?:Lot){
  const {q,w}=r
  const z=stops[b],a=z[k],h=z[k+1]
  const rows=Math.ceil((a-h)/.674),cols=k===1?19:k===0?13:12
  const edge=(i:number)=>{
    const x=i/rows,s=a+(h-a)*x
    // The low shoulder rounds into the parking apron in A130–131,
    // then rejoins the straight kerb before B46's nearest drain.
    const lip=b===3&&k===1?layby(s):0
    const reach=k<2?2.735-lip:b===3?9.555:4.128+5.427*ease((w*x-1.17)/5.73)
    const u=q(x*w,k===0?apron(b)-.16:.096,0)
    const v=curbAt(s,reach)
    if(k===0&&i===rows||k===2&&i===0){
      const y=wing(b,1).r
      const p=y.q(k===0?0:y.w,.096,0)
      u[0]=p[0];u[2]=p[2]
    }
    return [u,v]
  }
  const point=(row:P[],j:number)=>{
    const stop=b===3&&k===1
    const f=stop?(j<=cols-3?j/(cols-3):1):j/cols
    const p=lerp(row[0],row[1],f)
    if(stop){
      const {s}=roadFrame(row[1][0],row[1][2])
      const inner=curbAt(s,4.436)
      const u=j<=cols-3?lerp(row[0],inner,f):lerp(inner,row[1],(j-cols+3)/3)
      p[0]=u[0];p[2]=u[2]
    }
    p[1]=courtY(p)
    if(stop&&j>cols-3){
      // B46–49 and A128–131. Keep the silver wagon and the cycle stalls
      // on the original pad. Lower the two crossings on the footway only.
      const {s,t}=roadFrame(p[0],p[2])
      const crossing=Math.max(ease((s-206.54)/1.23)*ease((212.1-s)/1.35),ease((s-220.51)/1.31)*ease((225.8-s)/1.42))
      p[1]+=(shoulderY(get,p[0],p[2])+.009-p[1])*ease((4.436-t)/1.726)*crossing
    }
    if(k===2){
      const f=ease((a-roadFrame(p[0],p[2]).s-2.7)/5.44)
      p[1]+=f*(at(get,p)+.13-p[1])
    }
    return p
  }
  const faces:number[]=[]
  let left=edge(0)
  for(let i=0;i<rows;i++){
    const right=edge(i+1)
    for(let j=0;j<cols;j++){
      const l=point(left,j),s=point(right,j),t=point(right,j+1),p=point(left,j+1)
      faces.push(...l,...p,...t,...l,...t,...s)
      if(!m)continue
      const atStop=b===3&&k===1
      const bay=atStop&&j<cols-3&&a+(h-a)*(i+.5)/rows<224.95&&a+(h-a)*(i+.5)/rows>204.13
      const foot=atStop&&j>=cols-3
      const ink=bay?((i+j)%3?0xb9b7a4:0xbebdab):foot?0xd0cbbb:(i+3*j)%4===1?0xdad7c1:0xd5d2bd
      m.quad(l,p,t,s,ink,105)
      if(bay||foot)m.quad(lift(lerp(l,p,.49),.006),lift(lerp(s,t,.49),.006),lift(lerp(s,t,.51),.006),lift(lerp(l,p,.51),.006),0x989284)
      if(foot&&j===cols-3)m.beam(lift(l,.004),lift(s,.004),.072,.013,0xc2b59f)
      m.quad(lift(l,.008),lift(p,.008),lift(lerp(p,t,.018),.008),lift(lerp(l,s,.018),.008),0x928e85)
      m.quad(lift(p,.008),lift(t,.008),lift(lerp(t,s,.018),.008),lift(lerp(p,l,.018),.008),0x928e85)
      if(!j)m.quad(l,s,lift(s,-.84),lift(l,-.84),0x958e83)
      if(j===cols-1){
        m.quad(p,t,lift(t,-.59),lift(p,-.59),0xa49e8b)
        m.beam(lift(p,.008),lift(t,.008),.168,.036,(i%4)?0xc4bfae:0xd1cbb7)
      }
      if(!i&&k===0)m.quad(p,l,lift(l,-.73),lift(p,-.73),0xa39e8a)
      if(i===rows-1&&k===2)m.quad(t,s,lift(s,-.77),lift(t,-.77),0x9d9787)
    }
    left=right
  }
  return faces
}
// The two grilled doors and short rubble retaining wall belong to the
// single-storey utility room. They sit in front of the recessed gable.
function utilityRoom(get:Ground,m?:Lot){
  const east=-7.414,left=-6.054,face=-.575,roof=3.218,base=-.854
  const q=(a:number,b:number,h:number):P=>[-1087.932-.775*a+.632*b,h,-304.653-.632*a-.775*b]
  const r:Strip={w:6.2,q}
  const side:Strip={w:face-left,q:(a,d,h)=>q(east-d,left+a,h)}
  const solid:number[]=[],ground:number[]=[]
  const panelEdge=(a:P,b:P,h:number)=>{
    const u=lift(a,h),v=lift(b,h)
    solid.push(...a,...b,...v,...a,...v,...u)
  }
  const lo=-3.83,depth=roof-lo
  panelEdge(q(east,left,lo),q(east,face,lo),depth)
  panelEdge(q(east,face,lo),q(-1.087,face,lo),depth)
  panelEdge(q(east,left,lo),q(-1.087,left,lo),depth)
  const foot=(a:number,b:number):P=>{
    const p=q(a,b,0);p[1]=courtY(p)
    return p
  }
  for(let j=0;j<13;j++)for(let i=0;i<7;i++){
    const a=east+7.42*j/13,b=a+7.42/13
    const width=(o:number,t:number)=>face+1.436+t*(3.55-.068*(o-east))
    const l=foot(a,width(a,i/7)),s=foot(b,width(b,i/7)),t=foot(b,width(b,(i+1)/7)),u=foot(a,width(a,(i+1)/7))
    ground.push(...l,...s,...t,...l,...t,...u)
    if(!m)continue
    m.quad(l,s,t,u,0xd7d3c2)
    m.quad(lift(l,.007),lift(u,.007),lift(lerp(u,t,.022),.007),lift(lerp(l,s,.022),.007),0x9a998b)
    if(i===6)m.quad(u,t,lift(t,-.59),lift(u,-.59),0xb5b0a1)
  }
  const pavement=(i:number,j:number):P=>{
    const u=east-3.836+3.836*i/6
    const rear=foot(u,left-1.334),rim=curbAt(280.06-3.086*i/6,2.735)
    const p=lerp(rear,rim,j/15)
    p[1]=Math.max(courtY(p)+.018,at(get,p)+.092)
    return p
  }
  for(let i=0;i<6;i++)for(let j=0;j<15;j++){
    const a=pavement(i,j),b=pavement(i+1,j),c=pavement(i+1,j+1),d=pavement(i,j+1)
    ground.push(...a,...b,...c,...a,...c,...d)
    if(!m)continue
    m.quad(a,b,c,d,0xd8d5c5)
    m.quad(lift(a,.007),lift(b,.007),lift(lerp(b,c,.026),.007),lift(lerp(a,d,.026),.007),0xa8a69a)
    if(j===14)m.quad(c,d,lift(d,-.592),lift(c,-.592),0xa29b88)
    if(i===0)m.quad(a,d,lift(d,-.671),lift(a,-.671),0xacaa99)
  }
  const outside=(j:number,k:number)=>{
    const u=east+(0-east)*j/13
    const rear=foot(u,face+1.436+3.55-.068*(u-east))
    const rim=curbAt(276.974-(276.974-266.37)*j/13,2.735)
    const p=lerp(rear,rim,k/4)
    p[1]=Math.max(courtY(p)+.011,at(get,p)+.092)
    return p
  }
  for(let i=0;i<13;i++)for(let j=0;j<4;j++){
    const a=outside(i,j),b=outside(i+1,j),c=outside(i+1,j+1),d=outside(i,j+1)
    ground.push(...a,...b,...c,...a,...c,...d)
    if(!m)continue
    m.quad(a,b,c,d,0xd6d1c2)
    m.quad(lift(a,.006),lift(d,.006),lift(lerp(d,c,.019),.006),lift(lerp(a,b,.019),.006),0x9f998c)
    if(j===3){
      m.quad(c,d,lift(d,-.519),lift(c,-.519),0x9d978c)
      m.beam(c,d,.133,.052,0xc7c2af)
    }
  }
  // Fan out from the door apron to the two shared curb end points.
  // Sampling the actual terrain suppresses the old triangular soil gap.
  const boundary:P[]=[]
  for(let j=0;j<=15;j++)boundary.push(pavement(6,j))
  for(let j=3;j>=0;j--)boundary.push(outside(0,j))
  for(let j=6;j>=0;j--)boundary.push(foot(east,face+1.436+3.55*j/7))
  const centre=lerp(pavement(6,11),outside(0,0),.42)
  centre[1]=Math.max(courtY(centre)+.022,at(get,centre)+.09)
  for(let j=0;j<boundary.length;j++){
    const a=boundary[j],b=boundary[(j+1)%boundary.length]
    ground.push(...a,...b,...centre)
    if(m)m.tri(a,b,centre,0xd6d2c2)
  }
  // Taper the tiled path into the old entrance grade beside the lawn.
  const apronEdge=(j:number)=>{
    const a=pavement(0,j),f=1-.93*ease((j-10)/5)
    const x=a[0]+1.566*f,z=a[2]+1.933*f
    const p:P=[x,0,z]
    p[1]=Math.max(at(get,p)+.051,courtY(p)-.162*f+.022)
    return p
  }
  for(let j=0;j<15;j++){
    const a=pavement(0,j),b=pavement(0,j+1),c=apronEdge(j+1),d=apronEdge(j)
    ground.push(...a,...b,...c,...a,...c,...d)
    if(m){
      m.quad(a,b,c,d,0xd4d1be)
      m.quad(c,d,lift(d,-.599),lift(c,-.599),0xa8a48e)
      m.beam(c,d,.093,.045,0xbbb8a9)
    }
  }
  const a=east-.078,b=-1.986
  const wall=(a:number,h:number,d=0)=>q(a,face+1.076-(h+.84)*.203+d,h)
  panelEdge(wall(a,-2.41),wall(b,-2.41),1.68)
  panelEdge(side.q(-.314,1.704,base-1.954),side.q(side.w+.23,1.704,base-1.954),1.347)
  if(!m)return {solid,ground}
  block(m,r,east,-1.082,left,face,lo,depth,peach)
  block(m,r,east-.095,-1.022,left-.095,face+.096,roof-.239,.257,white)
  block(m,r,east-.038,-1.096,left-.055,face+.04,roof+.019,.271,0xd5d5cd)
  for(let j=0;j<34;j++){
    const h=base+.122*j
    if(h<roof-.256){
      panel(m,r,east,-1.618,face+.016,h,h+.012,joint)
      panel(m,side,.016,side.w-.013,.022,h,h+.012,joint)
    }
  }
  for(let j=0;j<30;j++){
    panel(m,r,east+.183*j,east+.183*j+.009,face+.019,base,roof-.252,0xbc9583)
    if(j<29)panel(m,side,.129+.183*j,.139+.183*j,.023,base,roof-.252,0xbc9583)
  }
  for(const a of [0,side.w]){
    block(m,side,a-.102,a+.111,-.144,.115,base-.532,roof-base+.778,white)
    block(m,side,a-.105,a+.113,-.147,.118,roof+.195,.141,0xf7f6ed)
  }
  block(m,side,.19,side.w-.19,-.079,.708,roof-.492,.135,0xd2d3cb)
  for(const a of [.76,side.w-.77]){
    m.pipe(side.q(a,.1,roof-.564),side.q(a,.638,roof-.554),.058,0xe3dfcc,6)
    m.pipe(side.q(a,.119,roof-1.05),side.q(a,.54,roof-.587),.032,rail,6)
  }
  for(const a of [1.055,2.818]){
    block(m,side,a,a+1.603,.026,.104,base+.363,2.72,0xe2ded3)
    for(let j=0;j<2;j++){
      const x=a+.076+.75*j
      panel(m,side,x,x+.682,.116,base+.413,base+2.985,0xbebbb0)
      for(let k=0;k<4;k++){
        panel(m,side,x+.033+.162*k,x+.142+.162*k,.127,base+2.362,base+2.93,0x464a43)
        panel(m,side,x+.033+.162*k,x+.142+.162*k,.127,base+1.541,base+1.967,0x64645b)
      }
      panel(m,side,x+.153,x+.532,.137,base+1.963,base+2.16,0x455b71)
      panel(m,side,x+.246,x+.448,.139,base+1.068,base+1.263,0xe4c449)
      const t=x+(j ? .065 : .614)
      m.pipe(side.q(t,.191,base+1.314),side.q(t,.191,base+1.559),.012,rail,5)
    }
  }
  for(const s of [.476,side.w-.485]){
    m.pipe(side.q(s,.042,roof-1.036),side.q(s,.175,roof-1.036),.193,0x37413f,14,true)
    for(let k=0;k<4;k++)panel(m,side,s-.147,s+.147,.179,roof-.956-k*.054,roof-.944-k*.054,0x808786)
  }
  block(m,r,a,b,face,face+1.079,base-.238,.188,0x87887c)
  m.quad(wall(a,-2.68),wall(b,-2.68),wall(b,base),wall(a,base),0x67675c)
  for(let i=0;i<6;i++){
    const low=-2.637+.293*i
    for(let j=0;j<13;j++){
      const l=a+(b-a)*j/13,t=a+(b-a)*(j+1)/13
      const f=.028+.034*m.rand()
      const c=[0x969589,0x797b72,0x83877c,0xaca99a][(i+j*3)%4]
      m.quad(wall(l+.021,low+.019,f),wall(t-.012,low+.052,f),wall(t-.041,low+.274,f),wall(l+.063,low+.289,f),c)
    }
  }
  for(const x of [-4.856,-3.884,-2.903])ac(m,r,x,face+.187,base+.35)
  ac(m,r,-2.903,face+.113,base+1.126)
  block(m,side,-.314,side.w+.23,.044,1.704,base-1.954,1.347,0xa29d89)
  block(m,side,-.346,side.w+.26,.024,1.743,base-.697,.093,0xd7d0bd)
  block(m,side,-.282,side.w+.217,.073,1.647,base-.605,.037,0x758442)
  for(let j=0;j<21;j++){
    const p=side.q(.154+.269*j,1.348,base-.597)
    m.plant(p,.298,j%2?2:3)
    if(j%7===1)for(let k=0;k<5;k++){
      const q=side.q(.285+.269*j+.197*Math.sin(k*1.257),.928+.198*Math.cos(k*1.257),base-.561)
      m.plant(q,.816+.118*m.rand(),k%2?3:2)
    }
  }
  return {solid,ground}
}
// Video 2, 52–53 s. The open flight and the signed ramp beside it
// enter the same court. Keep the walkable stair contact inside its curbs.
// Back-projected from A123–127. The paving widens by the lamp and
// returns along the grass, with the two tall palms behind the hydrant.
const palmCourt:[number,number,number,number,number,number][]=[
  [-1146.34,-328.84,12.55,.338,.082,3.121],
  [-1153.59,-329.71,10.08,-.437,-.394,2.623],
  [-1151.05,-327.68,13.91,-.83,.799,3.29],
  [-1155.81,-329.72,6.986,-1.398,-.661,2.206]
]
// The two west-facing stems past the drink cases are distinguishable
// in A127–133. Only the shorter pair at the east door reuse native roots.
const eastPalms:typeof palmCourt=[
  [-1086.06,-306.31,6.83,-.55,.198,2.237],
  [-1086.473,-306.324,6.321,.158,-.212,2.15],
  [-1098.56,-315.74,10.20,-.57,-1.65,2.288],
  [-1110.35,-320.13,14.30,.48,-.20,2.902]
]
function returnWalk(get:Ground,m?:Lot){
  const ground:number[]=[],solid:number[]=[]
  const a=[167.947,174.441,177.734,187.147,202.852,203.90]
  const rear=9.555,kerb=2.735
  const point=(s:number,t:number,grass:boolean)=>{
    const p=curbAt(s,t),q=courtY(p)
    const low=.072*ease((s-167.947)/1.05)*ease((175.83-s)/1.71)
    const side=grass?.05:-.016
    const y=q+side-low*ease((6.12-t)/1.24)
    p[1]=y+ease((t-8.31)/1.245)*(at(get,p)+.13-y)
    return p
  }
  const strip=(s:number,h:number,u:number,v:number,n:number,grass:boolean)=>{
    const rows=Math.ceil((h-s)/.561)
    for(let i=0;i<rows;i++){
      const x=s+(h-s)*i/rows,b=s+(h-s)*(i+1)/rows
      for(let j=0;j<n;j++){
        const t=u+(v-u)*j/n,w=u+(v-u)*(j+1)/n
        const l=point(x,t,grass),r=point(b,t,grass),p=point(x,w,grass),q=point(b,w,grass)
        ground.push(...l,...p,...q,...l,...q,...r)
        if(!m)continue
        const tone=grass?0x829953:(i+j)%6===1?0xc7c4b2:0xcccbba
        m.quad(l,p,q,r,tone,grass?4:105)
        if(!grass){
          m.quad(lift(l,.006),lift(r,.006),lift(lerp(r,q,.019),.006),lift(lerp(l,p,.019),.006),0x979384)
          m.quad(lift(l,.006),lift(p,.006),lift(lerp(p,q,.019),.006),lift(lerp(l,r,.019),.006),0xa29d90)
        }
        if(!j&&u===kerb){
          m.quad(l,r,lift(r,-.38),lift(l,-.38),0x8b877c)
          m.beam(lift(l,.004),lift(r,.004),.163,.021,0xbab8ab)
        }
        if(!j&&grass){
          m.quad(l,r,lift(r,-.22),lift(l,-.22),0x979183)
          m.beam(l,r,.113,.028,0xc3c1ad)
        }
        if(grass&&i===0||s===a[0]&&i===0)m.quad(l,p,lift(p,-.275),lift(l,-.275),0x918d7e)
        if(grass&&i===rows-1)m.quad(r,q,lift(q,-.275),lift(r,-.275),0x918d7e)
      }
    }
  }
  for(let i=0;i<a.length-1;i++){
    strip(a[i],a[i+1],kerb,4.485,3,false)
    strip(a[i],a[i+1],4.485,rear,9,i===1||i===3)
  }
  for(const [x,z,rise,dx,dz]of [...palmCourt.slice(1),...eastPalms.slice(2)]){
    const p:P=[x,courtY([x,0,z])-.204,z]
    const edge=(j:number):P=>[x+.166*Math.cos(j*Math.PI/3),p[1],z+.166*Math.sin(j*Math.PI/3)]
    const end=(p:P):P=>[p[0]+dx*2.373/rise,p[1]+2.373,p[2]+dz*2.373/rise]
    for(let i=0;i<6;i++){
      const a=edge(i),b=edge(i+1)
      solid.push(...a,...b,...end(b),...a,...end(b),...end(a))
    }
  }
  if(m){
    const p=lampBase(),q=lift(p,3.168)
    m.pipe(lift(p,4.412),lift(p,5.019),.014,0xbdbcb1,6)
    m.beam([q[0]-.035,q[1],q[2]-.072],[q[0]-.035,q[1],q[2]-.371],.204,.528,0xe3e0d9)
  }
  return {ground,solid}
}
function eastCourt(get:Ground,m?:Lot){
  const ground:number[]=[],solid:number[]=[]
  const width=7.371,start=-321.34,run=.33,count=17,top=-1.982
  const p=(u:number,z:number,y:number):P=>[-1180.944+u,y,z]
  const toe=courtY(p(3.8,start,0))
  const shape=(a:P,b:P,c:P,d:P,ink:number,touch=ground)=>{
    touch.push(...a,...b,...c,...a,...c,...d)
    if(m)m.quad(a,b,c,d,ink)
  }
  const lower=(u:number,f:number):P=>{
    const x=-1180.944+u
    const z=-333.11-.143*u+(start+333.11+.143*u)*f
    const a:P=[x,0,z]
    a[1]=courtY(a)*(1-f)+toe*f
    return a
  }
  for(let i=0;i<15;i++)for(let j=0;j<18;j++){
    const a=-2.18+(width+2.18)*i/15,b=a+(width+2.18)/15
    const l=lower(a,j/18),r=lower(b,j/18),s=lower(b,(j+1)/18),t=lower(a,(j+1)/18)
    shape(l,r,s,t,0xd4d0bd)
    if(!m)continue
    m.quad(lift(l,.007),lift(r,.007),lift(lerp(r,s,.02),.007),lift(lerp(l,t,.02),.007),0x9e998c)
    m.quad(lift(l,.006),lift(t,.006),lift(lerp(t,s,.02),.006),lift(lerp(l,r,.02),.006),0x9c968a)
    if(j===0)m.quad(l,r,lift(r,-.582),lift(l,-.582),0x96958e)
    if(i===14)m.quad(r,s,lift(s,-.648),lift(r,-.648),0x9a9485)
  }
  const point=(u:number,i:number)=>p(u,start+run*i,toe+(top-toe)*i/count)
  for(let i=0;i<count;i++){
    const l=point(0,i),r=point(width,i),t=point(0,i+1),s=point(width,i+1)
    const h=(top-toe)/count
    ground.push(...l,...r,...s,...l,...s,...t)
    if(!m)continue
    m.quad(l,r,lift(r,h),lift(l,h),0xa8a392)
    m.quad(lift(l,h),lift(r,h),s,t,0xd1cdbd)
    m.beam(lift(l,h-.017),lift(r,h-.017),.066,.037,0xe6dfc9)
    for(const u of [0,width]){
      const a=point(u,i),b=point(u,i+1)
      m.quad(lift(a,-.626),lift(b,-.626),b,lift(a,h),0xb3ab99)
    }
  }
  for(const u of [0,width]){
    const d=u?1:-1
    const a=point(u,0),b=point(u,count)
    const l=point(u+d*.536,0),r=point(u+d*.536,count)
    const h=.112
    shape(a,b,lift(b,h),lift(a,h),0xb9b5a7,solid)
    shape(lift(a,h),lift(b,h),lift(r,h),lift(l,h),0xf0ecdf)
    if(m)m.quad(lift(l,-.992),lift(r,-.992),lift(r,h),lift(l,h),0xc7bfaf)
  }
  const back=(u:number):P=>{
    const a=p(u,-311.03,0)
    a[1]=at(get,a)+.063
    return a
  }
  shape(point(0,count),point(width,count),back(width),back(0),0xd0cebf)
  if(m){
    for(const u of [0,width]){
      const s=point(u,count),t=back(u)
      m.quad(s,t,lift(t,-.62),lift(s,-1.15),0xcec5ac)
    }
    const root:P=[-1180.93,0,-324.31]
    root[1]=courtY(root)+.067
    const ring=(j:number):P=>[root[0]+1.433*Math.sin(Math.PI*j/11),root[1],root[2]+1.731*Math.cos(Math.PI*j/11)]
    for(let j=0;j<22;j++){
      const a=ring(j),b=ring(j+1)
      m.tri(root,a,b,0x94aa58,4)
      m.beam(a,b,.147,.136,0xded9c4)
      if(j%2)m.plant(lerp(root,a,.79),.216,3)
    }
  }
  return {ground,solid}
}
function boxHedge(m:Lot,s0:number,s1:number,d:number,height:number){
  const n=Math.ceil(Math.abs(s1-s0)/.353)
  const p=(u:number,t:number,h:number):P=>{
    const a=curbAt(s0+(s1-s0)*u/n,d+t)
    a[1]=courtY(a)+h
    return a
  }
  for(let i=0;i<n;i++){
    const a=p(i,-.562,.313),b=p(i+1,-.562,.313),c=p(i+1,.576,.313),br=p(i,.576,.313)
    m.quad(a,b,c,br,0x706245)
    const edges=[[a,b],[c,br],...(i===0?[[br,a]]:[]),...(i===n-1?[[b,c]]:[])]
    for(const [x,y]of edges){
      m.quad(x,y,lift(y,-.515),lift(x,-.515),0xc8c6b9,105)
      m.beam(x,y,.116,.062,0xe6d4ae)
      m.beam(lift(x,-.126),lift(y,-.126),.039,.024,0x9ca3ac)
      for(let j=0;j<3;j++)m.pipe(lerp(x,y,j/3),lift(lerp(x,y,j/3),-.319),.006,0xa9a695,4)
    }
    for(let j=0;j<3;j++)m.plant(p(i+.277*j,-.314+j*.27,.262),.313,j%2?3:2)
    if(i%4===1){
      const t=p(i+.43,0,.723)
      m.pipe(lift(t,-.455),t,.046,0x533e2f,5)
      for(let j=0;j<7;j++){
        const a=j*Math.PI/3
        m.plant(p(i+.49+1.059*Math.cos(a),.331*Math.sin(a),.443+.124*m.rand()),height+.063*m.rand(),j%2?3:2)
      }
    }
  }
}
function shopFurniture(m:Lot,r:Strip){
  for(const [a,b] of [[151.32,148.44],[145.26,142.69],[139.21,137.74]])boxHedge(m,a,b,5.387,.619)
  for(const s of [12.98,15.162,18.22]){
    const p=(x:number,z:number,h:number)=>{
      const a=r.q(s+x,5.986+z,h)
      a[1]+=courtY(a)
      return a
    }
    for(const z of [-.494,.513]){
      m.beam(p(-.261,z,.426),p(.261,z,.426),.338,.045,0x64483a)
      for(const x of [-.204,.204]){
        m.pipe(p(x,z-.142,0),p(x,z+.128,.512),.022,rail,5)
        m.pipe(p(x,z+.156,0),p(x,z-.106,.503),.022,rail,5)
      }
    }
    m.beam(p(-.387,0,.764),p(.387,0,.764),.532,.071,0x704934)
    for(const x of [-.282,.282])for(const z of [-.209,.209])m.pipe(p(x,z,0),p(x,z,.736),.026,rail,5)
  }
}
// The pair in front of the air conditioners and the single leaning
// stem beside the drinks shop are distinct in both B40 and B42.
function doorPalms(m:Lot,west=false){
  for(const [x,z,rise,dx,dz,reach]of west?palmCourt:eastPalms){
    const root:P=[x,0,z]
    const y=courtY(root)+(west?.028:0)
    const at=(u:number):P=>[x+dx*u,y+rise*u,z+dz*u]
    const foot=1.021/rise
    m.pipe(at(-.044),at(foot),rise>8?.219:.182,0xe6e5db,8)
    m.pipe(at(foot),at(.965),rise>8?.193:.151,0x706450,8)
    for(let i=1;i<19;i++){
      const t=.105+i*.045
      m.pipe(at(t),at(t+.004),rise>8?.205:.164,i%2?0x857356:0x4f4c39,8)
    }
    const tip=at(1)
    m.pipe(at(1-1.379/rise),tip,.244,0x494536,8)
    for(let j=0;j<13;j++){
      const a=j*2.4,u=Math.cos(a),v=Math.sin(a),lo=at(1-(.861+.625*m.rand())/rise),hi=at(1-.264/rise)
      const d=.369+.194*m.rand(),r=.106
      m.tri([hi[0]+u*.168,hi[1],hi[2]+v*.168],[lo[0]+u*d-v*r,lo[1],lo[2]+v*d+u*r],[lo[0]+u*d+v*r,lo[1],lo[2]+v*d-u*r],j%2?0x675137:0x53452f)
    }
    for(let j=0;j<23;j++){
      const a=j*2.392+.241*m.rand()
      const r=reach*(.776+.224*m.rand()),h=.115+j*.089
      const v=Math.cos(a),w=Math.sin(a)
      const p=(t:number,o:number):P=>[
        tip[0]+r*t*v-w*o,tip[1]+h*(1-(1-t)**2)-2.131*t**3-.447*Math.abs(o),tip[2]+r*t*w+v*o]
      const c=[0x455428,0x58632e,0x555d30,0x6e7839,0x71854b][j%5]
      for(let k=0;k<8;k++){
        const t=.994*k/8,u=.994*(k+1)/8
        const f=(rise>8?.418:.334)*Math.sin(Math.PI*(t+.05)*.963)
        const a=p(t,0),b=p(u,0)
        for(const side of [-1,1]){
          const l=p(t+.117,side*f),r=p(u+.105,side*f*.87)
          m.quad(a,b,r,l,c)
          if(k>1)m.tri(a,l,p(u+.132,side*f*1.613),k%2?0x676d40:0x8a955d)
        }
      }
    }
  }
}
function hedge(m:Lot,b:Block){
  if(b===3){
    boxHedge(m,240.74,223.725,8.616,.922)
    boxHedge(m,214.24,204.46,10.494,.917)
    const p:P=[-1143.41,0,-331.31]
    p[1]=courtY(p)+.037
    const red=0xb2382e
    m.pipe(lift(p,-.28),lift(p,.68),.087,red,8)
    for(const y of [.033,.139,.656])m.pipe(lift(p,y),lift(p,y+.055),.121,red,10,true)
    m.pipe([p[0]-.194,p[1]+.476,p[2]],[p[0]+.194,p[1]+.476,p[2]],.077,red,8,true)
    m.pipe(lift(p,.683),lift(p,.756),.042,0x826657,6,true)
  }else{
    boxHedge(m,133.7,129.94,4.626,.765)
    boxHedge(m,125.8,118.36,6.109,.777)
    boxHedge(m,108.38,100.21,5.389,.761)
  }
}
// Hall 1 keeps the original two flights, shop lettering and plant rooms.
// The west tip steps back at 10.76 and 13.91, visible in portrait 94–100.
const firstFront:XZ[]=[
  [-1269.688,-293.371],[-1271.886,-293.420],[-1278.31,-291.767],
  [-1284.84,-289.998],[-1285.894,-289.422],[-1289.923,-286.941],
  [-1290.875,-286.18],[-1291.26,-285.164],[-1292.17,-284.427],
  [-1299.284,-279.059],[-1308.682,-272.564],[-1316.996,-266.65],
  [-1318.297,-265.774],[-1319.656,-265.218],[-1320.866,-263.311],[-1330.531,-248.097]
]
const firstPiers:XZ[]=[
  [-1289.953,-282.999],[-1298.647,-277.960],[-1307.802,-271.648],[-1315.86,-263.906]
]
function firstGallery(m:Lot,paint:Paint){
  const r=strip(shift(1,firstFront)),{q,w}=r
  const levels=[1.31,4.46,7.61,10.76,13.91,17.73]
  const d=.348
  for(let i=0;i<levels.length;i++){
    const y=levels[i],start=i<4?0:i===4?6.931:13.836,end=w-(i<4?0:i===4?6.074:12.997)
    const count=Math.round((end-start)/3.733)
    const gap=(end-start)/count
    for(let j=0;j<count;j++){
      const a=start+gap*j,b=a+gap
      for(let f=0;f<4;f++)fascia(m,r,a+gap*f/4,a+gap*(f+1)/4,d,y)
      if(i===5)continue
      const cut=a+.282*gap
      if(i<2)lace(m,r,a+.032,cut,d-.042,()=>y,true)
      else for(const h of [.136,.476,.883])beam(m,q(a+.013,d-.034,y+h),q(cut,d-.034,y+h),.044,rail)
      for(let k=0;k<3;k++){
        const u=cut+(b-cut)*k/3,v=cut+(b-cut)*(k+1)/3
        if(i<=1)tile(m,r,u,v,d-.041,y)
        else{
          panel(m,r,u,v,d-.041,y+.04,y+.892,peach,106)
          panel(m,r,u,v,d-.026,y+.04,y+.21,white)
          panel(m,r,u,v,d-.026,y+.704,y+.898,white)
        }
      }
      if(i<2){
        const h=y-.703
        m.beam(q(a,-.458,h),q(b,-.458,h),.218,.086,0x89877c)
        m.pipe(q(a,-.706,h),q(b,-.706,h),.042,0x746e63,5)
        m.beam(q(a,-1.06,h),q(a,.235,h),.111,.18,soffit)
      }
    }
    for(const s of [start,end]){
      const o=s===start?1:-1
      const p=(u:number,v:number,h:number)=>q(s+o*u,d-v,h)
      const point=(j:number,v:number,h:number)=>p(-.917*Math.sin(Math.PI*j/16)*v,(1-Math.cos(Math.PI*j/16))*v,h)
      for(let j=0;j<16;j++){
        const l=point(j,1.108,y-.526),b=point(j+1,1.108,y-.526)
        m.quad(l,b,lift(b,.565),lift(l,.565),cream)
        m.tri(p(0,1.108,y-.526),l,b,soffit)
        m.tri(p(0,1.108,y+.039),lift(l,.565),lift(b,.565),0xc4bbae)
        if(i<5){
          m.quad(lift(l,.565),lift(b,.565),lift(b,1.406),lift(l,1.406),peach,106)
          m.beam(lift(l,1.35),lift(b,1.35),.137,.164,white)
        }
      }
    }
  }
  const c=strip(shift(1,firstPiers))
  for(let j=0;j<=9;j++){
    if(j>=3&&j<=6)continue
    const s=c.w*j/9,p=c.q(s,1.04,0)
    pier(m,c,s,1.073,courtY(p)-.496,.813,.522,false)
  }
  for(const [x,z]of [[-1319.417,-265.10],[-1290.617,-286.061],[-1285.175,-289.422]]){
    const [a,b]=relocate(1,x,z)
    const ground=courtY([a,0,b])
    m.box([a,(17.74+ground)*.5,b],.464,17.74-ground,.46,0xdcb19c)
    m.pipe([a-.156,ground-.152,b-.256],[a-.156,17.653,b-.256],.061,0xf1f1e8,6)
  }
  // Open stair head over the west elbow, measured in A94–99. The
  // transverse return is flush with the two full-height tiled piers.
  const stairHead=strip([[-1317.22,-261.72],[-1319.74,-257.53]])
  const g=stairHead.w
  for(const j of [0,g]){
    pier(m,stairHead,j,-.149,-3.78,20.284,.384,true)
    pier(m,stairHead,j,-2.256,17.428,20.284,.364,true)
    block(m,stairHead,j-.19,j+.19,-2.31,.08,19.847,.422,cream)
  }
  block(m,stairHead,-.228,g+.22,-2.694,.208,19.967,.482,cream)
  panel(m,stairHead,-.208,g+.206,.225,20.054,20.288,peach,106)
  panel(m,stairHead,.015,g-.015,-2.372,17.36,20.088,0x776a62)
  for(let i=0;i<6;i++)fascia(m,stairHead,i*g/6,(i+1)*g/6,.204,20.479)
  for(const j of [.682,2.201,3.717]){
    const p=stairHead.q(j,-.736,20.516),b=stairHead.q(j,-1.637,21.098)
    const a=stairHead.q(j+.813,-.736,20.516),c=stairHead.q(j+.813,-1.637,21.098)
    m.quad(p,a,c,b,0x59605c)
    m.tri(p,b,stairHead.q(j,-1.637,20.516),0x88837d)
  }
  // The number disk sits on the fascia facing the westbound road.
  for(let j=0;j<22;j++){
    const p=(a:number,t:number,h:number)=>q(28.672+.437*t*Math.cos(a*Math.PI/11),d+h,1.774+.437*t*Math.sin(a*Math.PI/11))
    m.tri(p(j,0,.061),p(j,1,.061),p(j+1,1,.061),white)
    m.tri(p(j,0,.074),p(j,.91,.074),p(j+1,.91,.074),0x5a94bf)
  }
  paint(m,'1',(u,v)=>q(28.672+.43*u,d+.093,2.039-.57*v),white)
}
// The two low, tufted crowns are the same trees seen from each
// direction at 52–55 / 118–123. Branches share their original trunk.
function crownTips(m:Lot,x:number,z:number,y:number){
  for(let j=0;j<5;j++){
    const t=Math.PI*j*.4
    const v:P=[x+Math.sin(t)*1.053,y+3.48+.357*Math.sin(t*2),z+Math.cos(t)*1.075]
    m.pipe([x,y+1.18,z],v,.072,0x6c5943,6)
    for(let k=0;k<45;k++){
      const a=k*2.394,dist=.584+.879*m.rand(),ht=.85+1.38*m.rand()
      const p=(u:number,h:number,s:number):P=>[
        v[0]+Math.cos(a)*u*dist-Math.sin(a)*s,v[1]+ht*h,v[2]+Math.sin(a)*u*dist+Math.cos(a)*s]
      const c=[0x435733,0x65793a,0x5e7738,0x7c8a49,0x98a450][(j+k)%5]
      m.tri(v,p(.47,.47,.064),p(.47,.47,-.064),c)
      m.tri(p(.47,.47,.064),p(1,.43+.38*m.rand(),0),p(.47,.47,-.064),c)
    }
  }
}
function firstLanding(m:Lot){
  const east=strip(shift(1,[[-1269.75,-292.103],[-1271.562,-292.192],[-1278.23,-290.594],[-1284.516,-288.770],[-1290.22,-285.259]]))
  const west=strip(shift(1,[[-1318.584,-264.537],[-1329.459,-247.416]]))
  for(const r of [east,west]){
    const {q,w}=r,bays=Math.round(w/3.88),gap=w/bays,d=1.458
    for(let j=0;j<bays;j++){
      const a=gap*j,b=a+gap
      const y=courtY(q(a,1,0))
      for(let k=0;k<3;k++)fascia(m,r,a+gap*k/3,a+gap*(k+1)/3,d,-1.84)
      if(r===east){
        // Retain the real slab depth, recess the rear shutters, and
        // continue the exposed beams to the row of white-footed piers.
        panel(m,r,a,b,-1.654,y-.43,-2.353,0x373632)
        m.quad(q(a,d-.049,-2.414),q(b,d-.049,-2.414),q(b,-1.677,-2.414),q(a,-1.677,-2.414),0x807d73)
        m.beam(q(a+.13,d-.163,-2.492),q(a+.13,-1.624,-2.492),.244,.159,0xafa99a)
        m.pipe(q(a,-.87,-2.544),q(b,-.87,-2.544),.051,0x823a33,6)
        if(j===0||j===2)for(let k=0;k<16;k++)
          panel(m,r,a+.128,b-.15,-1.615,y+.087*k,y+.087*k+.073,0x504f49)
      }
      if(r===west||j<bays-1){
        lace(m,r,a,b,d-.076,()=>-1.84)
        window(m,r,a+.03,b-.027,.041,-1.755,.812,5)
      }
      pier(m,r,a+.12,d-.503,y-.683,.856,r===east?.441:j%2===0 ? .316 : .281,true)
      for(const h of [-.859,.31])m.beam(q(a,.236,h),q(b,.236,h),.115,.062,0xe0decf)
      if(j%2===0)ac(m,r,a+.554,.259,-.21)
    }
    turn(m,r,r===east,d,-1.84,true)
  }
  const corner=strip(shift(1,firstFront))
  // The rail and the canopy above the east flight terminate on the
  // same white pier. The open bay below the landing stays hollow.
  const edge=.438,start=22.109,end=26.981,level=-1.84
  for(let j=0;j<9;j++)fascia(m,corner,start+(end-start)*j/9,start+(end-start)*(j+1)/9,edge,level)
  for(let j=0;j<3;j++){
    const a=start+(end-start)*j/3,b=start+(end-start)*(j+1)/3
    lace(m,corner,a,b,edge-.091,()=>level)
    window(m,corner,a+.041,b-.045,-.581,level+.071,.653,2)
    m.quad(corner.q(a,-.736,level),corner.q(b,-.736,level),corner.q(b,.067,level),corner.q(a,.067,level),0xb1b2a8)
  }
  pier(m,corner,start,edge-.276,-4.373,13.38,.366,true)
  m.pipe(corner.q(start,.503,-4.27),corner.q(start,.503,3.097),.068,0xebe9dc,7)
  m.pipe(corner.q(start+.04,.565,-4.226),corner.q(start+.04,.565,-2.41),.083,0x993834,7)
  block(m,corner,start-.307,start-.091,.552,.641,-.368,1.521,0xb28b3f)
  for(let j=0;j<21;j++){
    const t=-1.314+j*.133
    m.pipe(corner.q(start-.034,.435,-.779),corner.q(start-1.214*Math.cos(t),.489,-.779+1.174*Math.sin(t)),.013,0xa6a7a3,4)
  }
  const transition:Strip={w:3.06,q:(s,d,y)=>east.q(east.w-1.587+s,d,y)}
  window(m,transition,.11,2.797,1.341,-1.79,.775,5)
  block(m,transition,.025,2.944,.042,1.508,.698,.187,white)
}
// The low pair, measured independently against the hydrant from B69/70.
// Both white feet are inside the planted strip, clear of the footpath.
const firstPalms:[number,number,number,number][]=[
  [-1276.972,-290.969,.065,.08],[-1280.088,-289.634,-.526,-.251]
]
function firstPlanting(m:Lot){
  for(const [x,z,dx,dz]of firstPalms){
    const y=courtY([x,0,z])
    const p=(f:number):P=>[x+dx*f,y+2.874*f,z+dz*f]
    m.pipe(p(-.08),p(.358),.126,0xe1ded4,8)
    m.pipe(p(.358),p(1),.124,0x685d4b,8)
    for(let i=5;i<14;i++)m.pipe(p(i/14),p(i/14+.011),.134,0x554b40,8)
    const crown=p(1)
    for(let i=0;i<21;i++){
      const a=2.39996*i,r=1.728+.393*m.rand(),u=Math.cos(a),v=Math.sin(a)
      const h=.492+.063*i
      const tip=(q:number,b:number):P=>[
        crown[0]+u*r*q-v*b,crown[1]+h*(1-(1-q)**2)-1.919*q*q*q-.59*Math.abs(b),crown[2]+v*r*q+u*b]
      for(let j=0;j<8;j++){
        const t=j*.125
        const w=.229*Math.sin((t+.059)*Math.PI)
        for(const k of [-1,1]){
          const c=[0x344529,0x486039,0x5b7040,0x747a44][i%4]
          m.quad(tip(t,0),tip(t+.125,0),tip(t+.21,w*k*.81),tip(t+.11,w*k),c)
          if(j>1)m.tri(tip(t,0),tip(t+.11,w*k),tip(t+.17,w*k*1.34),c)
        }
      }
    }
  }
  for(let i=0;i<=29;i++){
    const p=curbAt(56.93+.279*i,5.532-.423*ease(i/18))
    p[1]=Math.max(courtY(p),m.grade.surface.height(p[0],p[2])+.052)
    if(!(i%3))m.pipe(lift(p,-.19),lift(p,.393),.031,0x574c35,4)
    m.plant(lift(p,.143),.563,2)
    m.plant(lift(p,.301),.447,3)
  }
}
// The two upper landings have different bearings. Keep their original
// contours and use the same axes for the stair mesh and walkable runs.
function bookFlights(m?:Lot){
  const steps:number[]=[],rails:number[]=[]
  const sheet=(buf:number[],a:P,b:P,c:P,d:P)=>buf.push(...a,...b,...c,...a,...c,...d)
  const n=19,lo=bookFloor,hi=firstHeight(-1.84),rise=(hi-lo)/n
  // 07:16.5–07:19.5, also visible from the other side at 07:29.
  // A horizontal break in each stringer separates two short runs.
  // Begin on the lower apron so the top step meets the existing slab.
  for(const [heel,d0,head,d1] of [[-6.96,.382,-11.10,.055],[7,.284,11.58,-.468]]){
    const length=Math.hypot(head-heel,d1-d0),x=(head-heel)/length,z=(d1-d0)/length
    const at=(l:number,t:number,y:number)=>bookPoint(heel+x*l-z*t,d0+z*l+x*t,y)
    // Let the first tread end at the heel. A fixed 417 mm projection
    // left only 45–46 cm to the outer columns, so the rounded sole
    // still touched the incline on the lower landing. Keep all 19
    // rises, the level middle landing and the original upper slab.
    const w=.835,mid=lo+8*rise,end=length,landing=.932
    const tread=(end-landing)/(n-1),start=-tread
    const a=start+8*tread,b=a+landing
    const runs=[
      [start,a,lo,mid,8],[a,b,mid,mid,0],[b,end,mid,hi,n-8]
    ]
    for(const [l,r,h,k,count]of runs){
      sheet(steps,at(l,-w,h),at(l,w,h),at(r,w,k),at(r,-w,k))
      for(const side of [-1,1]){
        const edge=(u:number,v:number,t=w)=>at(l+(r-l)*u,t*side,h+u*(k-h)+v)
        sheet(rails,edge(0,-.24),edge(1,-.24),edge(1,1.023),edge(0,1.023))
        if(!m)continue
        for(const t of [w-.09,w+.028])
          m.quad(edge(0,-.245,t),edge(1,-.245,t),edge(1,.201,t),edge(0,.201,t),white)
        for(const v of [-.245,.201])
          m.quad(edge(0,v,w-.09),edge(1,v,w-.09),edge(1,v,w+.028),edge(0,v,w+.028),0xd4d3cb)
        if(l===start)m.quad(edge(0,-.245,w-.09),edge(0,.201,w-.09),edge(0,.201,w+.028),edge(0,-.245,w+.028),white)
        const pt=(u:number,v:number)=>edge(u,v,w-.035)
        for(const v of [.264,.856,1.023])
          m.pipe(pt(0,v),pt(1,v),v>1?.037:.018,0x232629,6)
        const bays=Math.round((r-l)/.493)
        for(let j=0;j<bays;j++){
          const u=j/bays,v=(j+1)/bays,t=(u+v)/2
          m.pipe(pt(u,.192),pt(u,1.025),.024,0x252729,6)
          // 07:17 and 07:29.5. A small crossed frame inside the
          // large panel, and a separate ring under the handrail.
          const l0=u+.223*(v-u),r0=v-.223*(v-u)
          for(const e of [l0,r0])m.pipe(pt(e,.403),pt(e,.709),.013,0x2a2b2c,4)
          for(const y of [.403,.709])m.pipe(pt(l0,y),pt(r0,y),.013,0x2a2b2c,4)
          m.pipe(pt(u,.264),pt(v,.856),.012,0x2a2b2c,4)
          m.pipe(pt(v,.264),pt(u,.856),.012,0x2a2b2c,4)
          const ring=(i:number)=>{
            const a=i*Math.PI/4,s=.061*Math.cos(a)/(r-l)
            return pt(t+s,.93+.061*Math.sin(a)-s*(k-h))
          }
          for(let i=0;i<8;i++)m.pipe(ring(i),ring(i+1),.009,0x28292b,4)
        }
        if(r===end)m.pipe(pt(1,.192),pt(1,1.025),.024,0x252729,6)
      }
      if(!m)continue
      m.quad(at(l,-w,h-.214),at(l,w,h-.214),at(r,w,k-.214),at(r,-w,k-.214),0xaca99e)
      if(!count)m.quad(at(l,-w,h),at(l,w,h),at(r,w,k),at(r,-w,k),0xc2c0b9,105)
      for(let j=0;j<count;j++){
        const u=l+j*(r-l)/count,v=l+(j+1)*(r-l)/count,y=h+(j+1)*rise
        const p=at(u,-w,y),q=at(u,w,y)
        m.quad(p,q,at(v,w,y),at(v,-w,y),0xc2c0b9,105)
        m.quad(p,q,lift(q,-rise),lift(p,-rise),0x918e85,105)
        m.quad(lift(p,.003),lift(q,.003),at(u+.027,w,y+.003),at(u+.027,-w,y+.003),0xe3dfd3)
      }
    }
    sheet(steps,at(end,-w,hi),at(end,w,hi),at(length+1.73,w,hi),at(length+1.73,-w,hi))
  }
  // Returns around the retained hsporch landing slabs. These are
  // guard edges only, leaving the door and the stair mouth open.
  for(const [a,b,c,d]of [
    [-1311.13,-265.78,-1312.46,-264.50],[-1312.46,-264.50,-1311.30,-263.38],
    [-1292.60,-279.20,-1291.08,-280.11],[-1291.08,-280.11,-1290.26,-278.69]
  ]){
    const p=(t:number,h:number):P=>[a+(c-a)*t,hi+h,b+(d-b)*t]
    sheet(rails,p(0,0),p(1,0),p(1,.91),p(0,.91))
    if(!m)continue
    for(let j=0;j<4;j++){
      const u=j/4,v=(j+1)/4,t=(u+v)/2
      m.pipe(p(u,.487),p(u,.874),.022,0x28292b,5)
      for(const s of [u,v])for(const h of [.523,.835])
        m.pipe(p(s,.679),p(t,h),.014,0x28292b,5)
    }
  }
  return {steps,rails}
}
// The outer paving and both planters stay at street grade. Behind
// them the whole portico drops, including the feet of both flights.
// Estimate the four shallow risers from the visible door clearance.
function bookPorch(ground:number[],solid:number[],m?:Lot){
  const q=bookPoint,w=bookWidth,top=bookTop,base=bookFloor
  const sheet=(buf:number[],a:P,b:P,c:P,d:P)=>buf.push(...a,...b,...c,...a,...c,...d)
  const rise=(top-base)/4
  for(let j=0;j<4;j++){
    const a=bookStart-.385*j,b=j===3?bookEnd:a-.385,y=top-(j+1)*rise
    const left=q(-w,a,y),right=q(w,a,y),far=q(w,b,y),near=q(-w,b,y)
    sheet(ground,left,right,far,near)
    if(!m)continue
    m.quad(left,right,far,near,j===3?0xbab7aa:0xc9c7bb,105)
    panel(m,bookBay,-w,w,a,y,y+rise,0xaaa99e)
    m.quad(q(-w,a,y+.004),q(w,a,y+.004),q(w,a-.034,y+.004),q(-w,a-.034,y+.004),0xdfddcf)
    for(const f of [.051,.076])
      m.quad(q(-w,a-f,y+.004),q(w,a-f,y+.004),q(w,a-f-.01,y+.004),q(-w,a-f-.01,y+.004),0x8e8b7f)
    for(let i=-22;i<=22;i++){
      const u=i*w/23
      m.quad(q(u,a,y+.003),q(u+.009,a,y+.003),q(u+.009,b,y+.003),q(u,b,y+.003),0x87867c)
    }
    if(j===3)for(let f=a-.6;f>b;f-=.6)
      m.quad(q(-w,f,y+.003),q(w,f,y+.003),q(w,f-.008,y+.003),q(-w,f-.008,y+.003),0x908e82)
  }
  for(const side of [-1,1]){
    const s=side*w
    const a=q(s,bookStart,base),b=q(s,bookEnd,base),c=q(s,bookEnd,top),d=q(s,bookStart,top)
    sheet(solid,a,b,c,d)
    m?.quad(a,b,c,d,0xb8b6ac,105)
  }
  if(m)panel(m,bookBay,-w,w,bookEnd,base-.02,top,0x9d9b92)
  sheet(solid,q(-w,bookEnd,base),q(w,bookEnd,base),q(w,bookEnd,top),q(-w,bookEnd,top))
  // The rear of the landing stops at the dark recessed glass doors.
  sheet(solid,q(-5.53,-1.485,base),q(5.53,-1.485,base),q(5.53,-1.485,-2.42),q(-5.53,-1.485,-2.42))
  for(const [s,h]of [[-3.128,.824],[3.128,.824],[-5.784,.478],[5.784,.478]]){
    const a=s-h/2,b=s+h/2,lo=base-.17,hi=firstHeight(.82)
    const corners=[q(a,-.31,lo),q(b,-.31,lo),q(b,.421,lo),q(a,.421,lo)]
    corners.forEach((l,j)=>{
      const r=corners[(j+1)%4]
      sheet(solid,l,r,lift(r,hi-lo),lift(l,hi-lo))
    })
    if(!m)continue
    block(m,bookBay,a,b,-.31,.421,lo,hi-lo,0xf5f6f4)
    panel(m,bookBay,a,b,.425,lo,hi,0xe9eae6)
    block(m,bookBay,a-.005,b+.005,-.317,.43,lo,base+.54-lo,0xb1b2ac)
    block(m,bookBay,a-.051,b+.051,-.946,.53,hi-.193,.193,0xe3e2da)
    m.beam(q(s,-1.55,hi-.173),q(s,.452,hi-.173),h-.136,.29,0xc1c0b7)
  }
}
function bookShop(m:Lot,paint:Paint){
  const q=bookPoint,r=bookBay,base=bookFloor,front=-1.057,head=-2.423
  const hi=firstHeight(.825)
  // One continuous white lintel and three groups of metal casements.
  block(m,r,-5.56,5.56,-1.652,front,head,hi-head,0xe5e8e4)
  panel(m,r,-5.56,5.56,front+.004,head,hi,0xd4d7d3)
  for(const s of [-3.45,0,3.45]){
    const a=s-1.365,b=s+1.365
    // Two pairs of sliding lights under a darker, two-pane transom.
    // Keep each pair in a separate plane, with a double meeting stile.
    panel(m,r,a,b,front+.013,-1.069,.958,0x34383a)
    for(let i=0;i<4;i++){
      const l=a+.6825*i,h=l+.6825,d=front+(i===0||i===3 ? .038 : .06)
      const pane=[0x746f67,0x82847b,0x676b69,0x717975][(i+(s>0?1:s<0?3:0))%4]
      panel(m,r,l+.018,h-.018,d,-1.02,.505,pane)
      panel(m,r,l+.02,h-.02,d+.004,-1.02,-.7+(i%3)*.085,0x525451)
      panel(m,r,l+.024,h-.023,d+.006,.331,.495,0x505651)
      if(s>0||i%2===1){
        for(let j=0;j<4;j++){
          const u=l+.073+j*.14
          panel(m,r,u,u+.101,d+.009,-.584,-.351+.031*((i+j)%3),[0x676762,0x85837d,0x867b71,0x76786f][j])
        }
        panel(m,r,l+.02,h-.02,d+.012,-.625,-.584,0x45443e)
      }
      panel(m,r,l+.044,l+.065,d+.015,-1.012,.49,0x92948c)
      for(const u of [l+.009,h-.009])panel(m,r,u-.014,u+.014,d+.022,-1.04,.523,0xb8b8ad)
    }
    for(const y of [-1.045,.506,.924])block(m,r,a,b,front+.03,front+.11,y,.056,0xb6b8b1)
    for(const x of [a,b])block(m,r,x-.031,x+.031,front+.02,front+.088,-1.06,2.025,0xaaaead)
    block(m,r,a-.059,b+.059,front-.001,front+.15,-1.118,.072,0xbfbfb9)
    panel(m,r,a+.026,b-.026,front+.069,.565,.921,0x353938)
    panel(m,r,s-.022,s+.022,front+.091,-1.044,.959,0xadb0a8)
    block(m,r,a-.04,b+.04,front,front+.092,.956,.079,0xdfdfd7)
  }
  // Reuse the original Chinese lettering, now mounted on the recessed
  // beam. The second line sits directly above the glass transom.
  paint(m,'ZROVE BOOKSTORE',(u,v)=>q((u-7)*.174,front+.028,-2.166-.212*v),0x1b1c1c)
  block(m,r,-5.559,5.559,-1.536,front-.002,head-.025,.024,0x989990)
  block(m,r,-5.512,5.512,-1.693,-1.564,base-.07,head-base+.07,0x24292a)
  for(const side of [-1,1]){
    const a=side<0?-5.50:1.409,b=side<0?-1.409:5.50
    panel(m,r,a,b,-1.538,base,head,0x414444)
    panel(m,r,a+.049,b-.049,-1.524,-3.684,-2.76,0x58544d)
    for(let i=0;i<3;i++){
      const x=a+(b-a)*(i+.5)/3
      for(let k=0;k<2;k++){
        const y=-3.583+.386*k
        for(let j=0;j<9;j++){
          const u=x-.499+.107*j,h=y+.187+.028*((i*3+j+k)%5)
          const c=[0xaa9273,0x736254,0x888070,0x697e77,0x924f41,0xa69985][(i*5+j+3*k)%6]
          panel(m,r,u,u+.093,-1.507,y,h,c)
          if(j%3===0)panel(m,r,u,u+.093,-1.497,h-.057,h-.039,0xbaa983)
        }
        block(m,r,x-.558,x+.559,-1.519,-1.461,y-.053,.053,0x856647)
      }
      panel(m,r,x-.62,x-.566,-1.452,-3.842,head,0x343b3a)
      panel(m,r,x-.56,x-.534,-1.448,-3.785,head,0x8d9287)
      panel(m,r,x-.56,x+.57,-1.456,-2.796,-2.758,0x464741)
    }
    block(m,r,a,b,-1.54,-1.207,base-.066,.921,0xd9d9d0)
    const a1=Math.min(0,side*1.406),b1=Math.max(0,side*1.406)
    panel(m,r,a1,b1,-1.481,base,head,0x1b2428)
    panel(m,r,a1+.045,b1-.045,-1.476,base+.079,head-.226,0x4b504e)
    panel(m,r,a1+.045,b1-.045,-1.47,base+.183,base+.572,0x3c4140)
    // Pale reflections in the glass break at the centre stile.
    const glass=(u:number,y:number)=>q(u*side,-1.461,y)
    m.quad(glass(.05,-3.39),glass(1.344,-3.346+.085*side),glass(1.344,-2.819),glass(.05,-2.916),side<0?0x67716f:0x626460)
    for(const u of [.591,.92,1.223]){
      const x=u*side
      panel(m,r,x-.021,x+.016,-1.454,-3.8,-2.72,0x3e4544)
      panel(m,r,x+.017,x+.031,-1.45,-3.31,-2.776,0x8c9388)
    }
    panel(m,r,a1+.044,b1-.047,-1.447,-3.752,-3.713,0x858679)
    panel(m,r,a1+.044,b1-.047,-1.447,base+.049,base+.118,0x777871)
    for(const h of [-2.642,-2.565])panel(m,r,a1+.453,b1-.453,-1.426,h,h+.026,0xd3c5a8)
    block(m,r,a1,b1,-1.489,-1.439,head-.222,.06,0x161a1c)
    m.pipe(q(side*.118,-1.425,base+.776),q(side*.118,-1.425,base+1.492),.018,0xafafa5,6,true)
    block(m,r,a-.054,a+.03,-1.57,-1.348,base,head-base,0x232b2e)
    block(m,r,b-.03,b+.054,-1.57,-1.348,base,head-base,0x232b2e)
    block(m,r,side*5.451-.112,side*5.451+.112,-1.665,front,base-.03,head-base+.03,0xc9c9c5)
    // A102: short black rails stand behind, clear of the two stair runs.
    const l=side<0?-8.54:5.53,h=side<0?-5.53:8.54,y=firstHeight(-1.84)
    block(m,r,l,h,-1.722,-1.237,y-.62,.62,0xeaeae4)
    lace(m,r,l,h,-1.285,()=>y)
    for(const u of [l+.073,h-.073])block(m,r,u-.119,u+.119,-1.56,-1.163,y,hi-y,0xe5e6df)
  }
  m.quad(q(-6.162,.54,hi),q(6.162,.54,hi),q(6.162,-1.678,hi),q(-6.162,-1.678,hi),0xb9b7ad)
  for(const [d,y]of [[-.504,hi-.271],[.172,hi-.185]]){
    m.pipe(q(-6.132,d,y),q(6.132,d,y),.044,0xc5c5bb,6)
    for(let j=-3;j<=3;j++)m.pipe(q(j*1.748,d,y),q(j*1.748,d,hi),.013,0x6c706b,5)
  }
}
function firstCourt(m?:Lot){
  const ground:number[]=[],solid:number[]=[]
  const rows=130,n=12
  bookPorch(ground,solid,m)
  const pos=(i:number,j:number)=>{
    if(i>=45&&i<=91&&j>=5&&j<=11)
      return bookPoint((68-i)*bookWidth/23,bookStart+(bookEnd-bookStart)*(j-5)/6,bookTop)
    const s=-20.64+78.81*i/rows
    // The turf and its pavement wrap the bend without a step at s=0.
    // Blend out the change of bay depth before the sunken shop apron.
    const cap=9.176+2.372*ease(-s/20)+2.604*ease((s+1.92)/3.84)+3.53*ease((s-39)/16)
    const edge=2.833-.532*ease((s-1.52)/6.44)*ease((58.17-s)/3.85)
    const lawn=ease((i-21)/6)*ease((45-i)/4)
    const t=edge+(cap-edge)*j/n+.386*lawn*ease((j-3)/3)*ease((12-j)/4)
    const p=curbAt(s,t)
    p[1]=courtY(p)-.017*ease((s-2.47)/7.65)*ease((58.17-s)/2.86)*ease((4.93-t)/1.476)
    p[1]+=.145*lawn*ease((j-2)/2)*ease((7-j)/2)
    return p
  }
  for(let i=0;i<rows;i++)for(let j=0;j<n;j++){
    if(i>=45&&i<91&&j>=5&&j<11)continue
    const a=pos(i,j),b=pos(i+1,j),c=pos(i+1,j+1),d=pos(i,j+1)
    ground.push(...a,...b,...c,...a,...c,...d)
    if(!m)continue
    const s=-20.64+78.81*(i+.5)/rows
    const garden=j>1&&j<7&&(s<9.614||s>30.5)
    if(garden){
      m.quad(a,b,c,d,i>=24&&i<45?0xa3b76e:0x8fa55e,4)
      if(i>=11&&i<50&&j===2)m.beam(lift(a,.026),lift(b,.026),.114,.069,i%2?0x888983:0x7d7f7d)
      if(i>=24&&i<44&&j===6)m.beam(lift(d,.022),lift(c,.022),.084,.056,0xb9b9aa)
    }
    else{
      m.quad(a,b,c,d,0xd1cfbd)
      m.quad(lift(a,.005),lift(b,.005),lift(lerp(b,c,.018),.005),lift(lerp(a,d,.018),.005),0xa79e90)
      m.quad(lift(a,.005),lift(d,.005),lift(lerp(d,c,.019),.005),lift(lerp(a,b,.019),.005),0xa79e90)
    }
    if(j===0){
      m.quad(a,b,lift(b,-.62),lift(a,-.62),0x928e83)
      m.beam(a,b,.151,.036,0xc5bfb1)
      if(s>11.26)m.quad(lift(a,.018),lift(d,.009),lift(lerp(d,c,.02),.009),lift(lerp(a,b,.02),.018),0x888574)
    }
    if(i===0||i===rows-1){
      const u=i?b:a,v=i?c:d
      m.quad(u,v,lift(v,-.692),lift(u,-.692),0xa5a191)
    }
  }
  for(const [x,z,dx,dz]of firstPalms){
    const y=courtY([x,0,z])
    for(let i=0;i<6;i++){
      const p=(j:number,t:number):P=>[x+dx*t+.12*Math.cos(j*Math.PI/3),y+t*2.874,z+dz*t+.12*Math.sin(j*Math.PI/3)]
      solid.push(...p(i,0),...p(i+1,0),...p(i+1,.873),...p(i,0),...p(i+1,.873),...p(i,.873))
    }
  }
  const corner=strip(shift(1,firstFront))
  for(let i=0;i<10;i++){
    const a=22.109+4.872*i/10,b=a+.4872,y=-1.84
    const p=corner.q(a,-.675,y),q=corner.q(a,.389,y),r=corner.q(b,.389,y),t=corner.q(b,-.675,y)
    for(const u of [p,q,r,t])u[1]=firstHeight(u[1])
    ground.push(...p,...q,...r,...p,...r,...t)
    solid.push(...q,...r,...lift(r,.868),...q,...lift(r,.868),...lift(q,.868))
  }
  const c=strip(shift(1,firstPiers))
  for(let j=0;j<=9;j++){
    if(j>=3&&j<=6)continue
    const a=c.w*j/9
    const p=c.q(a,1.073,0),h=courtY(p)-.188
    const corners=[c.q(a-.26,.813,h),c.q(a+.26,.813,h),c.q(a+.26,1.333,h),c.q(a-.26,1.333,h)]
    corners.forEach((a,k)=>{
      const b=corners[(k+1)%4],u=lift(a,firstHeight(.803)-h),v=lift(b,firstHeight(.803)-h)
      solid.push(...a,...b,...v,...a,...v,...u)
    })
  }
  if(m){
    firstPlanting(m)
    // The two short striped kerb ramps are visible from the approach.
    for(const mid of [56.93,39.49]){
      const p=(s:number,f:number)=>{
        const edge=2.833-.532*ease((s-1.52)/6.44)*ease((58.17-s)/3.85)
        const a=curbAt(s,edge-.514*(1-f))
        a[1]=courtY(a)-.094+.112*f
        return a
      }
      for(let j=0;j<13;j++){
        const a=mid+(j-6.5)*.157,b=a+.157
        m.quad(p(a,0),p(a,1),p(b,1),p(b,0),j%2?0xe0c68f:0x464647)
      }
      const g=mid-2.44
      const grate=(a:number,b:number)=>{
        const p=curbAt(g+a,1.911+b)
        p[1]=courtY(p)-.073
        return p
      }
      m.quad(grate(0,0),grate(0,.331),grate(.583,.331),grate(.583,0),0x494846)
      for(let j=0;j<9;j++)m.beam(lift(grate(.033+j*.064,.013),.006),lift(grate(.033+j*.064,.32),.006),.019,.014,0x9e9a90)
    }
    boxHedge(m,9.412,14.55,5.583,.826)
    boxHedge(m,27.85,31.203,5.127,.842)
    for(const s of [33.944,35.854,37.748]){
      const p=curbAt(s,5.845)
      p[1]=courtY(p)
      for(let j=0;j<6;j++){
        const th=Math.PI*j/3
        m.plant([p[0]+Math.cos(th)*.314,p[1],p[2]+Math.sin(th)*.33],.716,j%2?3:2)
      }
    }
    const p=curbAt(46.53,5.934)
    p[1]=courtY(p)
    m.pipe(lift(p,-.125),lift(p,.702),.097,0xb13229,8,true)
    m.pipe(lift(p,.667),lift(p,.749),.138,0xa32826,10,true)
    m.pipe([p[0]-.16,p[1]+.48,p[2]],[p[0]+.16,p[1]+.48,p[2]],.086,0xb6372e,8,true)
  }
  return {ground,solid}
}
// Render the original landing and three treads at their mounted contact
// coordinates. The building GLBs contain the doorway but end at its sill.
function rearEntry(m:Lot,id:number){
  const [x,z,dx,dz]=rearDoors[id],s=m.grade.surface
  const key='architecture-entry-'+(id===2?2:1)+'-'+(id===0?694564808:694564809)
  const page=s.pages.get(s.cell(x,z))?.find(p=>p.kind===key)
  if(!page)return
  const p=s.triangles(page)
  if(p.length!==72)return
  const point=(i:number):P=>[p[i],p[i+1],p[i+2]]
  const skirt=(a:P,b:P)=>{
    const bottom=(q:P):P=>[q[0],Math.min(q[1]-.21,s.height(q[0],q[2])-.98),q[2]]
    m.quad(a,b,bottom(b),bottom(a),0xab9883,104)
  }
  for(let i=0;i<p.length;i+=18){
    const a=point(i),b=point(i+3),c=point(i+6),d=point(i+15)
    m.quad(a,b,c,d,0xd0c5b5,104)
    skirt(a,b);skirt(b,c);skirt(c,d);skirt(d,a)
  }
  // The approach climbs away from the flight. Keep paving close to the
  // same ground that supports the walk, closing the flanks on the bank.
  const yard=(i:number,j:number):P=>{
    const u=(j-5)*.315,v=i*.24-.08,a=x+u*dz+v*dx,b=z-u*dx+v*dz
    return [a,s.height(a,b)+.023,b]
  }
  for(let i=0;i<14;i++)for(let j=0;j<10;j++){
    const a=yard(i,j),b=yard(i+1,j),c=yard(i+1,j+1),d=yard(i,j+1)
    m.quad(a,b,c,d,0xbab4a7,104)
    if(!j)skirt(a,b)
    if(j===9)skirt(c,d)
    if(i===13)skirt(b,c)
    if(!i)skirt(d,a)
  }
}
export function lakesideFrontages(grade:WestGrade,Builder:typeof Lot,paint:Paint){
  const get=(x:number,z:number)=>grade.surface.height(x,z)
  const first=new Builder(grade,[-1299,3,-267],16279)
  first.finishKind=105
  const draw=first.tri.bind(first)
  const raise=(p:P):P=>[p[0],firstHeight(p[1]),p[2]]
  first.tri=(a,b,c,ink,kind)=>draw(raise(a),raise(b),raise(c),ink,kind)
  firstGallery(first,paint)
  firstLanding(first)
  first.tri=draw
  bookShop(first,paint)
  bookFlights(first)
  firstCourt(first)
  const front=first.finish('hslakeside1','华山 1 栋 · 湖畔外廊','huashan/694564807.0',['district.hsroads.porch'])
  return [front,...([3,2] as const).flatMap(b=>{
    const mid:P=b===2?[-1218,3,-313]:[-1121,3,-317]
    return wall[b].map((_,k)=>{
      const m=new Builder(grade,mid,30273+b+k*7)
      m.finishKind=105
      const {r,straight}=wing(b,k)
      gallery(m,b,k,straight,get,paint)
      if(b===2&&k===1)rearEntry(m,0)
      if(b===3&&k!==1)rearEntry(m,k===2?1:2)
      if(k<2)connect(m,b,k,r,wing(b,k+1).r)
      yard(b,k,r,get,m)
      if(k===0){shop(m,b,r,get,paint);if(b===2){eastCourt(get,m);shopFurniture(m,r)}else{utilityRoom(get,m);doorPalms(m)}}
      if(k===1){middle(m,b,r,get,paint);hedge(m,b)}
      if(k===0&&b===2)crownTips(m,-1180.93,-324.31,-4.569)
      if(k===2&&b===2)cycleWalk(get,m)
      if(k===2&&b===3){
        returnWalk(get,m)
        crownTips(m,-1161.61,-329.02,-4.695)
        doorPalms(m,true)
      }
      return m.finish('hslakeside'+b+'-'+k,'华山 '+b+' 栋 · '+['沿街商铺','社区中心','西侧外廊'][k],
        'huashan/'+(694564806+b)+'.0',[b===3?'district.hsroads.lane':'district.hsroads.lake'])
    })
  })]
}
export function lakesideContacts(get:Ground,place:Place){
  const first=firstCourt()
  place('hs-lakeside-yard-1',first.ground,true)
  const flights=bookFlights()
  place('hs-lakeside-book-steps',flights.steps,true)
  place('hs-lakeside-book-rail',flights.rails)
  place('hs-lakeside-columns-1',first.solid)
  const room=utilityRoom(get)
  place('hs-lakeside-utility-path',room.ground,true)
  place('hs-lakeside-utility',room.solid)
  place('hs-lakeside-road-link',shoulderGround(get),true)
  const bay=cycleWalk(get)
  place('hs-lakeside-cycle-walk',bay.ground,true)
  place('hs-lakeside-parked-cycles',bay.solid)
  const walk=returnWalk(get)
  place('hs-lakeside-walk',walk.ground,true)
  place('hs-lakeside-stems',walk.solid)
  const entry=eastCourt(get)
  place('hs-lakeside-steps-2',entry.ground,true)
  place('hs-lakeside-cheeks-2',entry.solid)
  for(const b of [2,3] as const){
    wall[b].forEach((_,k)=>{
      const {r}=wing(b,k),{q,w}=r
      const ground=yard(b,k,r,get),solid:number[]=[]
      const panel=(a:P,b:P,h:number)=>{
        const c=lift(b,h),d=lift(a,h)
        solid.push(...a,...b,...c,...a,...c,...d)
      }
      if(k===2&&b===3){
        const end=wing(3,2).straight
        for(let j=1;j<=5;j++){
          const a=Math.min(end.w-.182,end.w*j/5)
          for(const e of [1.548,1.961]){
            panel(end.q(a-.186,e,-5.39),end.q(a+.186,e,-5.39),8.53)
          }
        }
      }
      if(k===0){
        const d=apron(b)
        for(let j=0;j<10;j++)panel(q(w*j/10,d,-5.9),q(w*(j+1)/10,d,-5.9),topShop(b)+5.9)
        for(const s of [0,w])panel(q(s,0,-5.9),q(s,d,-5.9),topShop(b)+5.9)
      }else if(k===1){
        const {steps,lo,hi,base,top}=rise(b,r,get)
        for(const {a,h}of steps){
          const p=q(a,lo,base(a)),u=q(a,hi,base(a)),v=q(h,hi,base(h)),t=q(h,lo,base(h))
          ground.push(...p,...u,...v,...p,...v,...t)
          panel(u,v,.92)
          if(base(a)<top-.043)panel(p,t,.92)
        }
        panel(q(w+.79,lo,top),q(w+.79,hi,top),.966)
        for(let j=0;j<=8;j++){
          const a=clamp(w*j/8,.21,w-.21),d=arcade(b)-.32
          for(const e of [d-.197,d+.197])panel(q(a-.2,e,-5.3),q(a+.2,e,-5.3),top+8.132)
        }
      }
      place('hs-lakeside-'+b+'-'+k,ground,true)
      if(solid.length)place('hs-lakeside-edge-'+b+'-'+k,solid)
    })
  }
}
