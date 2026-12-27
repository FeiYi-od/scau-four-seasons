// SPDX-License-Identifier: MIT
// 19 south elevation. Anchor the north entrances and north edge of the
// roof in situ, and keep an intact 1:1 depth on slabs, rooms' windows,
// steps and air conditioners. The change of depth falls inside the block.
import type {ContactPage,SurfaceData} from './surface'
import type {Point} from './xiyuanWest'

type Place=(kind:string,points:number[],support?:boolean)=>void
type Panel=(a:Point,b:Point,c:Point,d:Point,edge:number)=>void
const unit=(k:number)=>Math.min(1,Math.max(0,k))
export const recess19=(x:number)=>Math.min(7.53,Math.max(4.56,6.1+.035*(x+1293)))
export const station19=(x:number,z:number)=>z-recess19(x)*unit((z+377.48)/9.54)

// Street view at 85–88 s shows three occupied gallery levels above
// ground and a raised stair tower. The entrance level, room-number plate
// and lawn are fixed survey pins. The three remaining floors have 3.74 m
// pitch. Separate the end terrace and the upper deck by the original lip.
export const pitch19=3.74/3.15
export const eave19=-1.64+3*3.74
export const level19=(y:number)=>y<=-1.64?y:y<=7.81?-1.64+(y+1.64)*pitch19:
  y<=14.78?eave19+.47*(y-7.81)/6.97:eave19+.47+.84*(y-14.78)

// Short continuations of the original three paved footpaths. The last
// paving joints run parallel to the nosings, even on the skewed east end.
// Preserve the leading end of every path on the authored road mesh.
const landings=[
  [-1327.695,-363.94,-364.01,-5.63,1.16],
  [-1292.965,-362.64,-362.83,-5.30,1.31],
  [-1260.962,-365.13,-365.29,-5.30,1.38],
] as const
export function approaches19(s:SurfaceData,visit:Panel){
  for(const [x,,tip,h,half] of landings){
    const west=x< -1310,ax=west?-1324.55:x< -1270?-1292.57:-1260.84
    const z=west?-354.46:vergeZ(ax)+.036
    const base=west?s.height(ax,z)+.122:kerbY19(s,ax)+.023
    const n=Math.ceil((z-station19(x,tip))/.36)
    const p=(u:number,k:number):Point=>{
      const t=k/n,centre=ax+(x-ax)*(west?unit(t/.651):t)
      const wide=west?1.286:1.465
      const a=centre+u*(wide+(half-wide)*t)
      const origin=west?z-.335*(a-ax):vergeZ(ax+u*wide)+.036
      const b=origin+t*(station19(a,tip)-.041-origin)
      const floor=s.height(a,b)+.094
      const grade=base+(h-.04-base)*t
      const y=Math.max(floor,grade)
      return [a,y+(h-.026-y)*ease((t-.787)/.213),b]
    }
    for(let k=0;k<n;k++){
      const cuts=[-1,-.896,0,.896,1]
      for(let j=1;j<cuts.length;j++){
        const a=cuts[j-1],b=cuts[j]
        visit(p(a,k),p(b,k),p(b,k+1),p(a,k+1),j===1?-1:j===4?1:0)
      }
    }
  }
}

export const mast19=[-1278.55,-5.103,-354.962,6.377] as const
export const bridgeMast19=[-1254.81,-5.035,-359.216,6.51] as const

// B085–087. The black wagon is side-on behind the blue scooter. Only
// the very end of the field bank is cut back, clear of the gate steps.
export const wagon19=['wagon',-1329.75,-355.765,90,1.938,4.841,1.799,1.3605,0x171a21] as const
export const westPad19=(x:number,z:number)=>-5.694-.009*(x+1326)+.014*(z+355)
export function westCut19(x:number,y:number,z:number){
  const f=ease((-z-353.02)/.711)*ease((z+359.05)/1.1)
  return y+f*(Math.min(y,westPad19(x,z)-.185)-y)
}
export const middlePad19=(s:SurfaceData,x:number,z:number)=>s.height(x,z)+.066
function eastPad19(s:SurfaceData,x:number,z:number){
  const y=-5.106+.015*(x+1255)+.029*(z+372)
  const a=-1260.84,base=kerbY19(s,a)+.023
  const p=unit((vergeZ(a+1.465)+.036-z)/(vergeZ(a+1.465)+.077-station19(x,-365.29)))
  const h=base+(-5.34-base)*p
  const edge=h+(-5.326-h)*ease((p-.787)/.213)
  return Math.max(s.height(x,z)+.078,y+(edge-y)*ease((-1257.45-x)/1.96))
}
// B094–096. The visible two-wheelers are beneath the east end of
// the existing gallery. Leave the through path and its landing empty.
export function galleryBikes19(s:SurfaceData){
  const bikes=[0x373633,0xc4c6ba,0x343739,0x222932].map((color,i)=>{
    const at=(d:number):Point=>{
      const x=-1256.38+i*.841+d*(i%2?.16:.09),z=-372.793-.985*d+(i%2?.122:0)
      return [x,eastPad19(s,x,z),z]
    }
    return {color,at}
  })
  // B095–097. Keep the two kerbside scooters apart at the dropped
  // kerb. The third, farther down the bend, already exists in Stop.
  for(const [centre,sign,color] of [[-1263.91,1,0xa2cadc],[-1257.94,-1,0x34373d]]){
    const at=(d:number):Point=>{
      const x=centre+sign*.984*d,c=normal19(x),z=axis19(x)
      return [x,s.height(x,z-1.74/c)+.135,z-(kerb19(x)-.397)/c]
    }
    bikes.push({color,at})
  }
  return bikes
}
export function parkingFloors19(s:SurfaceData,visit:Panel){
  // Each bay starts at an existing path. Its short side kerbs stop
  // before the mouth, leaving a flush opening for wheels and pedestrians.
  const bay=(n:number,m:number,point:(u:number,v:number)=>Point,openLeft:boolean)=>{
    let p=Array.from({length:n+1},(_,i)=>point(i/n,0))
    for(let j=0;j<m;j++){
      const q=p.map((_,i)=>point(i/n,(j+1)/m))
      for(let i=0;i<n;i++){
        const lip=i===0&&!openLeft?-2:i===n-1&&openLeft?2:
          (openLeft?i>1:i<n-2)?j===0?-1:j===m-1?1:0:0
        visit(p[i],p[i+1],q[i+1],q[i],lip)
      }
      p=q
    }
  }
  bay(18,12,(u,v)=>{
    const z=-353.96-3.87*v,left=-1331.975+.533*(z+353.5)+.226
    const x=left+u*(-1325.69+.322*(z+354)-left)
    const base=s.height(-1324.55,-354.46)+.122
    const tie=Math.max(base+(-5.67-base)*unit((-354.03-z)/14.8)+.005,-5.674+.028*(z+354))
    const h=westPad19(x,z),y=h+(tie-h)*ease((u-.787)/.213)
    return [x,y,z]
  },false)
  bay(9,10,(u,v)=>{
    const x=-1296.54+(2.50-.75*ease((v-.723)/.105))*u,z=-366.92-2.682*v
    const y=middlePad19(s,x,z),h=-5.281-.009*v
    return [x,y+Math.max(0,h-y)*ease((x+1294.64)/.54),z]
  },false)
  bay(22,11,(u,v)=>{
    const west=-1259.43-.18*v+1.08*ease((v-.537)/.23),x=west+u*(-1251.82-west),z=-370.29-3.473*v
    return [x,eastPad19(s,x,z),z]
  },true)
}

// B081–086 and A091–095. The soil between the two retained kerbs was
// sampled from underwater grid corners. Take its grade from dry pavement.
// End at chainage 22.5 of 613986274.0, where northShore takes over.
export function westVerge19(s:SurfaceData,visit:Panel){
  const cross=(i:number)=>{
    const z=-301.9-.5*Math.min(i,88)
    const road=z> -331?-1326.2-(z+301)*1.3/30:-1324.9-(z+331)*2.07/18.52
    const leading=road+2.272
    const along=4.5+.5*Math.max(0,i-96)
    const x1=-1322.83+.98255*along+.186*2.059,z1=-349.52-.186*along+.98255*2.059
    const t=unit((i-88)/8),a=(1-t)**2,b=2*t*(1-t)
    const x=a*leading-b*1320.682+t*t*x1,r=a*z-b*347.82+t*t*z1
    const w=.62+.76*ease((i-1)/23)-.29*ease((i-75)/13)+.38*ease((i-96)/32)
    const angle=.052+.059*ease((i-55)/6)+1.273*t
    const dx=Math.cos(angle),dz=Math.sin(angle)
    const h=s.height(x-.36*dx,r-.36*dz)+.106
    const p=(u:number,y:number):Point=>[x+dx*u,h+y,r+dz*u]
    return [p(-.018,-.09),p(.002,.105),p(.14,.105),p(.14,.053),p(w,.021),p(w,-.76)]
  }
  let a=cross(0)
  for(let i=1;i<=132;i++){
    const b=cross(i)
    for(let k=0;k<5;k++)visit(a[k],b[k],b[k+1],a[k+1],k)
    a=b
  }
}
export function paint19(s:SurfaceData,heights:Map<number,number>){
  // The white bands stop below the first fork. Only existing instances
  // lining this lawn receive limewash, even if the forest is reordered.
  for(const [x,z,h] of [
    [-1318.82,-359.39,1.01],[-1299.08,-360.62,1.16],
    [-1266.95,-366.75,1.04],[-1258.14,-368.25,1.11],[-1244.80,-374.6,1.07]
  ]){
    const id=s.forest.get(s.cell(x,z))?.find(k=>Math.hypot(s.trees[k]-x,s.trees[k+2]-z)<.005)
    if(id!==undefined)heights.set(id/6,h)
  }
}

export function setback19(s:SurfaceData,edges:Map<ContactPage,Float32Array>,place:Place){
  const pages=new Set([-1328,-1293,-1261].flatMap(x=>s.pages.get(s.cell(x,-370))??[]))
  if(!Array.from(pages).some(e=>e.key==='surface.architecture-entry-1-614119145.-42.-12'))return
  // Re-register existing trunks from multi-view intersections. The four
  // lake-side trees that crossed the bridge sightline stand on the dorm
  // lawn in 88–98; the trees themselves and the signed count are reused.
  const trees=s.trees
  for(const [x,z,u,v,crown,tall,species] of [
    [-1324.70,-361.05,-1318.82,-359.39,5.44,9.21,1],
    [-1291.4,-349.3,-1304.42,-368.11,3.22,10.94,0],
    [-1301.8,-359.7,-1297.12,-367.75,3.39,11.51,0],
    [-1289.77,-359.01,-1299.08,-360.62,5.06,10.84,1],
    [-1283.5,-352.1,-1266.95,-366.75,4.91,11.25,0],
    [-1265,-354.3,-1258.14,-368.25,4.11,9.96,1],
    [-1251.9,-358.7,-1244.80,-374.6,5.31,12.27,0]
  ]){
    if(s.isWet(u,v))continue
    const from=s.cell(x,z),to=s.cell(u,v)
    const i=s.forest.get(from)?.find(k=>Math.abs(trees[k]-x)<.036&&Math.abs(trees[k+2]-z)<.036)
    if(i===undefined)continue
    if(from!==to){
      s.forest.set(from,(s.forest.get(from)??[]).filter(k=>k!==i))
      s.forest.set(to,[...(s.forest.get(to)??[]),i])
    }
    trees[i]=u;trees[i+2]=v
    trees[i+1]=s.height(u,v)-.073
    trees[i+3]=crown;trees[i+4]=tall;trees[i+5]=species
  }
  // The single-arm white mast in frames 90–93 replaces only the middle
  // dark fixture. Keep the foot and its small contact on the lake verge.
  const lamp=Array.from(pages).find(row=>row.key==='surface.hsreal-lamp.-40.-12')
  if(lamp){
    const p=s.triangles(lamp).slice()
    for(let i=0;i<p.length;i+=3){
      if(Math.abs(p[i]+1278.04)>.25||Math.abs(p[i+2]+354.84)>.25)continue
      p[i]=mast19[0]+.61*(p[i]+1278.04)
      p[i+1]=p[i+1]<-2?mast19[1]-.224:mast19[1]+mast19[3]
      p[i+2]=mast19[2]+.61*(p[i+2]+354.84)
    }
    edges.set(lamp,p)
  }
  // Near the bridge a return loop supports the lamp. Its old contact
  // page is shared with the next post on the bridge. Keep that post.
  const bridge=s.pages.get(s.cell(-1247.5,-362.82))?.find(row=>row.key==='surface.hsreal-lamp.-39.-12')
  if(bridge){
    const p=s.triangles(bridge).slice()
    for(let i=0;i<p.length;i+=3){
      if(Math.abs(p[i]+1247.5)>.2||Math.abs(p[i+2]+362.82)>.2)continue
      p[i]=bridgeMast19[0]+.61*(p[i]+1247.5)
      p[i+1]=p[i+1]<-2?bridgeMast19[1]-.205:bridgeMast19[1]+bridgeMast19[3]
      p[i+2]=bridgeMast19[2]+.61*(p[i+2]+362.82)
    }
    edges.set(bridge,p)
    const next=s.pages.get(s.cell(bridgeMast19[0],bridgeMast19[2]))
    if(next&&!next.includes(bridge))next.push(bridge)
  }
  for(const row of pages){
    const shell=/^surface\.wall-(ground|walls)\.-4[012]\.-12$/.test(row.key)
    if(!shell&&!row.key.includes('-614119145.'))continue
    const p=s.triangles(row).slice()
    let changed=false
    for(let i=0;i<p.length;i+=9){
      // The east wall page also contains three lakeside retaining faces.
      if(shell&&Math.max(p[i+2],p[i+5],p[i+8])>-361)continue
      for(let j=i;j<i+9;j+=3){
        const z=station19(p[j],p[j+2])
        const y=level19(p[j+1])
        if(z!==p[j+2]||y!==p[j+1]){p[j+2]=z;p[j+1]=y;changed=true}
      }
    }
    if(changed)edges.set(row,p)
  }
  // The old western stoop contained a raised patch of terrain that would
  // otherwise bury the first three risers after the facade was moved.
  const {x:x0,z:z0,step}=s.shape
  for(let z=-370;z<=-364;z+=2)for(let x=-1330;x<=-1326;x+=2){
    const i=(z-z0)/step*s.cols+(x-x0)/step
    s.grid[i]=Math.min(s.grid[i],z===-370?-567:-574)
  }
  for(let z=-374;z<=-366;z+=2)for(let x=-1264;x<=-1258;x+=2){
    const i=(z-z0)/step*s.cols+(x-x0)/step
    s.grid[i]=Math.min(s.grid[i],z===-374?-521:z===-366?-525:-537)
  }
  for(let j=0;j<landings.length;j++){
    const line=s.roads?.meta.roads.find(row=>row[0]==='hs.link.d19.'+(j+1))?.[4]
    if(!line||line.length!==2)continue
    const [x,z,tip]=landings[j]
    line.push([x,z],[x,station19(x,tip)+.134])
    if(!s.roads)continue
    for(let q=Math.ceil(station19(x,tip));q<=z;q++){
      const key=s.roads.cell(Math.round(x),q)
      if(key>=0)s.roads.cost[key]=10
    }
  }
  const strip:number[]=[]
  approaches19(s,(a,b,c,d)=>strip.push(...a,...b,...c,...a,...c,...d))
  if(strip.length)place('d19-approaches',strip,true)
  const pad:number[]=[]
  ground19(s,(a,b,c,d)=>pad.push(...a,...b,...c,...a,...c,...d))
  if(pad.length)place('d19-lawn',pad,true)
  const stripEdge:number[]=[]
  walkway19(s,(a,b,c,d)=>stripEdge.push(...a,...b,...c,...a,...c,...d))
  if(stripEdge.length)place('d19-pavement',stripEdge,true)
  const bays:number[]=[]
  parkingFloors19(s,(a,b,c,d)=>bays.push(...a,...b,...c,...a,...c,...d))
  place('d19-parking',bays,true)
  const verge:number[]=[]
  westVerge19(s,(a,b,c,d,k)=>{
    if(k===1||k===3)verge.push(...a,...d,...c,...a,...c,...b)
  })
  place('d19-west-verge',verge,true)
}


// The measurements at 90–94 are relative to the existing bank-road
// axis. Use its exact two directions. Keep all work north of the old
// edge stripe and return to the original cross section before the bridge.
const ease=(a:number)=>{const t=unit(a);return t*t*(3-2*t)}
const turn19=(u:number)=>u< -3?0:u>3?u:(u+3)**2/12
const axis19=(x:number)=>-349.52-.18930*(x+1322.83)-.2617*turn19(x+1256.8)
const normal19=(x:number)=>.98255-.071*ease((x+1259.8)/6)
const reach19=(x:number)=>ease((x+1318.4)/9.2)*ease((-1251.41-x)/12.9)
const kerb19=(x:number)=>2.094+1.445*reach19(x)
export const turnWidth19=1.58
const width19=(x:number)=>Math.max(.57+1.314*reach19(x),.57+(turnWidth19-.57)*ease((x+1263)/3.75))
const vergeZ=(x:number)=>axis19(x)-(kerb19(x)+width19(x))/normal19(x)
const crossing19=(x:number)=>Math.max(ease((2.51-Math.abs(x+1292.57))/.89),ease((2.4-Math.abs(x+1260.84))/.95))
function kerbY19(s:SurfaceData,x:number){
  return s.height(x,axis19(x)-1.74/normal19(x))+.159+.102*(1-crossing19(x))
}
export function walkway19(s:SurfaceData,visit:Panel){
  const count=156
  const row=(i:number)=>{
    const x=-1318.42+66.99*i/count
    const z=axis19(x),c=normal19(x),d=kerb19(x),w=width19(x),y=s.height(x,z-1.74/c)
    const p=(h:number,r:number):Point=>[x,h,z-r/c]
    const h=kerbY19(s,x)
    return [p(y+.089,1.675),p(y+.138,1.918),p(y+.134,d),
      p(h,d+.013),p(h+.003,d+.158),p(h+.017,d+w-.087),p(h+.012,d+w)]
  }
  for(let i=0;i<count;i++){
    const a=row(i),b=row(i+1)
    for(let j=0;j<6;j++)visit(a[j],b[j],b[j+1],a[j+1],j)
  }
}

const sillZ=(x:number)=>station19(x,x< -1318.779?-366.934:x< -1270.54?-365.12:-367.59)
export function ground19(s:SurfaceData,visit:Panel){
  for(const [west,east,wa,ea] of [
    [-1326.58,-1294.13,-1323.12,-1293.974],
    [-1291.79,-1262.15,-1291.17,-1262.24],
    [-1259.74,-1250.77,-1259.44,-1250.77]
  ]){
    const n=Math.ceil(east-west)
    const v=(i:number,k:number):Point=>{
      const t=k/19,a=i/n
      const x=west+(east-west)*a+((wa-west)*(1-a)+(ea-east)*a)*t
      const z0=sillZ(x)
      const z=z0+(vergeZ(x)-z0+.212)*t
      const y0=s.height(x,z)+.047
      const end=kerbY19(s,x)-.013
      const y=y0+(end-y0)*ease((t-.701)/.299)
      return [x,y,z]
    }
    for(let i=0;i<n;i++)for(let k=0;k<19;k++){
      const a=v(i,k),b=v(i+1,k),c=v(i+1,k+1),d=v(i,k+1)
      visit(a,d,c,b,k===0?-2:k===1?1:0)
    }
  }
}

// Volume pages still own the entrance stairs, porch, some metalwork and
// window strips. Move these exact vertices together with the GLB and its
// support triangles. The road, lake wall, soil and concrete underlay stay.
export function drape19(p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,s?:SurfaceData){
  const span=32768*q
  if(ox+span< -1338.6||ox-span> -1250.72||oz+span< -381.95||oz-span> -351.5)return
  for(let k=0,j=0;k<p.length;k+=3,j+=4){
    const x=ox+q*p[k],z=oz+q*p[k+2]
    if(x< -1338.6||x> -1250.72||z<=-381.95||z> -351.5)continue
    const kind=ink[j+3],rgb=(ink[j]<<16)+(ink[j+1]<<8)+ink[j+2]
    const y=oy+q*p[k+1]
    if(kind===4||kind===5||rgb===0xb5ad99||rgb===0xaeaa99||rgb===0x797b77||rgb===0x7e776a){
      if(s&&x> -1326.75&&z> sillZ(x)-.95&&z<vergeZ(x)+.16&&y> -6.57){
        const h=Math.round((s.height(x,z)-.064-oy)/q)
        if(h>=-32768&&h<=32767)p[k+1]=h
      }
      continue
    }
    if(z> -361.9||y< -8.25)continue
    const level=Math.round((level19(y)-oy)/q)
    if(level>=-32768&&level<=32767)p[k+1]=level
    const next=Math.round((station19(x,z)-oz)/q)
    if(next>=-32768&&next<=32767)p[k+2]=next
  }
}
