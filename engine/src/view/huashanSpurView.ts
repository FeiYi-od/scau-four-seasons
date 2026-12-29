// SPDX-License-Identifier: MIT
import type {Group,Mesh,BufferGeometry} from 'three'
import type {Lot} from './xiyuanWest'
import {onRoad} from '../content/huashanAvenue'
import {spurDelta} from '../content/huashanSpur'
import {parcelBikes,parcelSlide,crestPad,cabinShift,uphillDetail,plazaRamp} from '../content/huashanParcelGrade'
import type {WestGrade,Point as P} from '../content/xiyuanWest'

const placed=new WeakSet<Group>()
function forecourtCycles(root:Group,g:WestGrade){
  if(placed.has(root))return
  const body=root.getObjectByName('hsyard-ten-0') as Mesh|undefined
  const trim=root.getObjectByName('hsyard-delivery-0') as Mesh|undefined
  if(!body?.isMesh||!trim?.isMesh||!body.parent||!trim.parent)return
  if(body.geometry.getAttribute('position').count!==6474||trim.geometry.getAttribute('position').count!==1758)return
  // If the instance was streamed after standVisuals, the first native
  // rank has already been rigidly relocated to the Xiyuan paving.
  const relocated=body.geometry.getAttribute('position').getX(0)< -1124
  const dx=relocated?1135.93:1114.14,dz=relocated?411.32:409.93
  const bays=parcelBikes(g.surface)
  const bottom=[-2.82735,-2.823749,-2.814407,-2.802331,-2.780725,-2.755338,-2.719995]
  function copy(o:Mesh,stops:number[],paint:boolean){
    for(const [j,bikes] of bays.entries()){
      const c=o.clone(false),geometry=c.geometry=o.geometry.clone()
      const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal'),rgb=geometry.getAttribute('color')
      let id=0
      for(let i=0;i<p.count;i++){
        if(i===stops[id])id++
        const {at,cs,sn,color}=bikes[id]
        const [x,y,z]=at(p.getX(i)+dx-id*.808342,p.getZ(i)+dz+id*.051805,p.getY(i)-(relocated?-2.873:bottom[id]))
        p.setXYZ(i,x,y,z)
        if(n)n.setXYZ(i,n.getX(i)*cs+n.getZ(i)*sn,n.getY(i),n.getZ(i)*cs-n.getX(i)*sn)
        if(paint&&rgb){
          const r=rgb.getX(i),g=rgb.getY(i),b=rgb.getZ(i)
          if(Math.max(r,g,b)-Math.min(r,g,b)>.114){
            const k=(q:number)=>((q&255)/255)**2.2
            rgb.setXYZ(i,k(color>>16),k(color>>8),k(color))
          }
        }
      }
      p.needsUpdate=true
      if(n)n.needsUpdate=true
      if(rgb)rgb.needsUpdate=true
      geometry.computeBoundingBox()
      geometry.computeBoundingSphere()
      c.name=o.name+'-forecourt-'+j
      o.parent!.add(c)
    }
  }
  copy(body,[908,1822,2732,3671,4617,5531,6474],true)
  copy(trim,[242,484,742,996,1244,1496,1758],false)
  placed.add(root)
}

// The yellow line follows a smooth bend, whereas the survey centreline
// is a polygon with corners. Fit a cubic through A170–173 road picks in a
// rotated local frame. Only paint moves. Each new point is projected onto
// the existing asphalt triangles, retaining the original carriageway.
const paintCurve=[
  [-10.25,2.687,-.2621],[-4.6,1.985,-.063],[3.3,1.208,-.198],
  [8.56,-.031,-.268],[14.4,-1.636,-.193],[20.23,-2.344,-.028],
  [24.65,-2.274,.061],[30.34,-1.594,.145],[40.0704,0,.137]
]
function stripeDisplacement(u:number){
  if(u<=-10.25||u>=40.0704)return 0
  const j=paintCurve.findIndex(row=>row[0]>u)
  const [a,y,m]=paintCurve[j-1],[b,z,n]=paintCurve[j]
  const f=(u-a)/(b-a)
  const v=y+(z-y)*f*f*(3-2*f)+(b-a)*f*(1-f)*(m*(1-f)-n*f)
  const old=u<5.73?-1.5019*u/5.73:u<21.9658?-1.5019-1.0342*(u-5.73)/16.2358:
    -2.5361*(40.0704-u)/18.1046
  return v-old
}
function bendPaint(geo:BufferGeometry,g:WestGrade){
  const p=geo.getAttribute('position'),c=geo.getAttribute('color'),index=geo.index
  if(!p||!c||!index)return false
  const axis=onRoad(g.surface,'613986269.0')
  const asphalt=new Set<number>(),paint:number[]=[]
  const f=(x:number,z:number)=>-(x+964.711)*.61626519-(z+304.188)*.7875387
  for(let k=0;k<p.count;k++){
    const x=p.getX(k),z=p.getZ(k)
    if(z> -282||x< -1011||x> -943||z< -386)continue
    const r=Math.round(c.getX(k)*255),b=Math.round(c.getZ(k)*255)
    if(!(r===21&&b===24||r===220&&b===12))continue
    const {s,t}=axis.project(x,z)
    if(s<52||s>159.91||t< -9.42||t>2.56)continue
    const w=Math.min(1,(s-52)/10,(159.91-s)/13)
    if(r===21){
      if(s<=114)asphalt.add(k)
      if(g.court)c.setXYZ(k,.08235+.024*w,.0902+.021*w,.09412+.021*w)
      else c.setXYZ(k,.08235+.152*w,.0902+.143*w,.09412+.135*w)
    }else{
      if(s<112&&t< -2.39&&t> -4.74)paint.push(k)
      c.setXYZ(k,.863+.012*w,.478+.184*w,.047+.172*w)
    }
  }
  if(!asphalt.size)return false
  const triangles:number[][]=[]
  for(let j=0;j<index.count;j+=3){
    const a=index.getX(j),d=index.getX(j+1),e=index.getX(j+2)
    if(!asphalt.has(a)||!asphalt.has(d)||!asphalt.has(e))continue
    const x=p.getX(a),y=p.getY(a),z=p.getZ(a)
    const u=p.getX(d)-x,v=p.getZ(d)-z,i=p.getX(e)-x,l=p.getZ(e)-z
    const det=u*l-i*v
    if(Math.abs(det)<.000001)continue
    triangles.push([x,y,z,u,v,i,l,p.getY(d)-y,p.getY(e)-y,1/det])
  }
  for(const k of paint){
    const x=p.getX(k),z=p.getZ(k),u=f(x,z),shift=stripeDisplacement(u)
    if(!shift)continue
    const a=x+shift*.7875387,b=z-shift*.61626519
    for(const q of triangles){
      const r=a-q[0],t=b-q[2]
      const h=(r*q[6]-t*q[5])*q[9]
      if(h<-.00001||h>1.00001)continue
      const v=(t*q[3]-r*q[4])*q[9]
      if(v<-.00001||h+v>1.00001)continue
      p.setXYZ(k,a,q[1]+h*q[7]+v*q[8]+.013,b)
      break
    }
  }
  c.needsUpdate=true
  return true
}

const shifted=new WeakSet<BufferGeometry>()
const pieces=/^(hsparcel-(bank-[12]|parcel-[125]|east-6)|hscourts-entries-(mesh|scene)|hscanopy-ten-[56]|hsquay-bank-20|hsreturns-(bank-17|parcel-17|streets-verge)|hsmosaic-parcel-18|hsapron-streets-9|hsmosaic-streets-18)$/
// 11:53–11:59. The old yellow ribbons are separate faces on bank-1.
// Their height crosses the fitted road at several points. Retain the
// island, speed cushion and kerbs. The inlaid lines are in spurPaving.
function retireStripes(g:BufferGeometry){
  const p=g.getAttribute('position'),c=g.getAttribute('color'),idx=g.index
  if(!p||!c||!idx||g.groups.length)return
  const paint=(j:number)=>Math.round(c.getX(j)*255)===220&&Math.round(c.getY(j)*255)===131&&
    Math.round(c.getZ(j)*255)===14&&p.getX(j)>-988.05&&p.getX(j)<-967.1&&p.getZ(j)>-299.3&&p.getZ(j)<-287.7
  const kept:number[]=[]
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),d=idx.getX(i+2)
    if(!paint(a)||!paint(b)||!paint(d))kept.push(a,b,d)
  }
  if(kept.length===idx.count-214*3)g.setIndex(kept)
}
export function spurMeshes(root:Group,g:WestGrade){
  forecourtCycles(root,g)
  const delta=spurDelta(g.surface),detail=uphillDetail(g.surface)
  root.traverse(obj=>{
    if(!pieces.test(obj.name))return
    const o=obj as Mesh
    if(!o.isMesh||shifted.has(o.geometry))return
    const geo=o.geometry
    shifted.add(geo)
    if(obj.name==='hsparcel-bank-1')retireStripes(geo)
    const v=geo.getAttribute('position')
    const crest=obj.name==='hsparcel-bank-2'?geo.getAttribute('color'):undefined
    let changed=obj.name==='hsapron-streets-9'&&bendPaint(geo,g)
    for(let j=0;j<v.count;j++){
      if(obj.name==='hsparcel-bank-1'){
        const pt=detail.cushion(v.getX(j),v.getY(j),v.getZ(j))
        if(pt){v.setXYZ(j,pt[0],pt[1],pt[2]);changed=true;continue}
      }
      const dx=parcelSlide(obj.name,v.getX(j),v.getY(j),v.getZ(j))
      if(dx){
        v.setZ(j,v.getZ(j)+cabinShift(obj.name,v.getX(j),v.getZ(j)))
        v.setX(j,v.getX(j)+dx)
        changed=true
      }
      if(obj.name==='hsparcel-bank-1'||obj.name==='hsparcel-bank-2'||obj.name==='hsparcel-parcel-2'||obj.name==='hsreturns-parcel-17'){
        const y=crestPad(v.getX(j),v.getY(j),v.getZ(j))
        if(y!==v.getY(j)){v.setY(j,y);changed=true}
      }
      // The last few metres also carry the old export's fan of dark
      // asphalt. Use its own height just as on the contact mesh. The
      // coarser soil grid lets this bed rise through the new edge line.
      const asphalt=crest&&v.getX(j)>-972&&v.getZ(j)<-296&&
        crest.getX(j)<.09&&crest.getY(j)<.095&&crest.getZ(j)<.099
      const d=delta(v.getX(j),v.getZ(j),asphalt?v.getY(j):undefined)
      if(d!==0){v.setY(j,v.getY(j)+d);changed=true}
      // The old asphalt under the tiled mouth has a second, coarser
      // triangulation. At the two breaks in crossfall it emerged up to
      // 25 mm above the tile. Recess only the buried part of this bed.
      if(obj.name==='hsquay-bank-20'){
        const x=v.getX(j),z=v.getZ(j)
        const w=Math.min(1,(x+989.58)/.51,(-986.68-x)/.46,(z+294.45)/.52,(-288.56-z)/.47)
        if(w>0){v.setY(j,v.getY(j)-.038*w);changed=true}
      }
    }
    if(changed){
      v.needsUpdate=true
      geo.computeBoundingBox()
      geo.computeBoundingSphere()
    }
  })
}

// The return lane meets the parcel bank on a skew. The old taper
// stops about a metre inside the surveyed left edge and exposes the
// planted slope under the wheel track. Follow the actual slab to its
// edge, over the apron and back to the existing brickwork.
function returnShoulder(m:Lot){
  const s=m.grade.surface,main=onRoad(s,'613986269.0')
  const row=(u:number):P[]=>{
    const t=Math.max(0,Math.min(1,(u-66)/11))
    const edge=-8.13-1.04*t*t*(3-2*t)
    const tip=Math.min(1,(u-74)/2,(93-u)/2)
    return [0,.25,.5,.75,1].map((k):P=>{
      const [x,,z]=main.at(u,edge+.01+1.57*k)
      return [x,s.roadHeight(x,z)+.009*tip,z]
    })
  }
  let previous=row(74)
  for(let i=1;i<=76;i++){
    const next=row(74+i*.25)
    for(let k=1;k<next.length;k++)
      m.quad(previous[k-1],previous[k],next[k],next[k-1],0x65686a,5)
    const toe=(p:P):P=>[p[0],p[1]-.21,p[2]]
    m.quad(previous[0],next[0],toe(next[0]),toe(previous[0]),0x777368,5)
    previous=next
  }
}

// The visual road surface shares the original fine-grained tyre contact.
// Reuse the original speed cushion at the foot of the incline.
export function spurPaving(m:Lot){
  const s=m.grade.surface,r=onRoad(s,'865860595.0')
  const point=(u:number,t:number):P=>{
    const [a,y,b]=r.at(u,t)
    const x=a+Math.min(0,u)*.993989,z=b-Math.min(0,u)*.109418
    // The through lane takes over from the older parcel bed at the crest.
    const h=u>21?s.roadHeight(x,z):s.levels(x,z).find(q=>q.id.startsWith('surface.hsreal-lower-paving.'))?.y??y+.105
    const crown=u>15.4&&u<17.8?.005:0
    const bed=.014-.008*Math.min(1,Math.max(0,(u-20.5)/1.2))
    return [x,h+bed+crown,z]
  }
  const inside=[-2.739,-2.597,-2.482],outside=[2.482,2.597,2.739]
  const coarse=[...inside,-2,-1,0,1,1.5,2,2.25,...outside]
  const fine=[...inside,-2,...Array.from({length:35},(_,i)=>-1.875+i*.125),...outside]
  // A158–161. The last metre of the tiled square used to cover the first
  // asphalt strip. Share its exact edge across the shoulder.
  const seam=fine.map(t=>point(-1.12,t))
  const tile=(x:number,z:number):P=>{
    const h=s.levels(x,z).find(q=>q.id.startsWith('surface.hsreal-lower-paving.'))?.y??s.height(x,z)+.095
    return [x,h+.014,z]
  }
  const low=(x:number)=>-299.54+.557*(x+998.25)
  const join=-988.25
  const left=Array.from({length:19},(_,i)=>tile(join,low(join)+(-287.51-low(join))*i/18))
  // The square has 18 spans across its width, the ramp has 41. Keep
  // every vertex on both profiles, including the short left shoulder.
  let i=0,j=0
  while(i<left.length-1||j<seam.length-1){
    const a=left[i],b=seam[j]
    const advance=i<left.length-1&&(j===seam.length-1||left[i+1][2]<seam[j+1][2])
    m.tri(a,advance?left[++i]:seam[++j],b,0xe1dcd4,110)
  }
  // Continue the two narrow shoulders to the existing service apron.
  for(const t of [-2.739,2.739]){
    const edge=(x:number)=>tile(x,t<0?low(x):-287.51)
    let a=point(-1.12,t)
    if(t<0)m.tri(edge(join),a,edge(a[0]),0xe1dcd4,110)
    else m.tri(edge(join),edge(a[0]),a,0xe1dcd4,110)
    for(let j=1;a[0]< -987.25&&j<=8;j++){
      const b=point(-1.12+.105*j,t)
      if(b[0]> -987.25){
        const f=(-987.25-a[0])/(b[0]-a[0])
        b[1]=a[1]+(b[1]-a[1])*f
        b[2]=a[2]+(b[2]-a[2])*f
        b[0]=-987.25
      }
      if(t<0)m.quad(edge(a[0]),a,b,edge(b[0]),0xe1dcd4,110)
      else m.quad(edge(a[0]),edge(b[0]),b,a,0xe1dcd4,110)
      a=b
    }
  }
  // F1425–33. The square tiles continue across the foot of the
  // incline. The rubber still crosses at the original station.
  // The white line turns away from the kerb at the grass nose.
  const tileEnd=.14
  const strip=(a:number,b:number,n:number,edge:number[],tiles=false)=>{
    const section=(u:number)=>{
      const bow=tiles?0:.184*Math.sin(Math.PI*Math.min(1,(u-tileEnd)/3.84))**2
      // As the island begins, draw the lines in towards the ends of
      // the rubber. Leave the flared section at the plaza untouched.
      const inset=.172*Math.min(1,Math.max(0,(u-2.24)/2.6))
      return edge.map((t,i)=>point(u,i===1||i===2?t+bow+inset:
        i===edge.length-3||i===edge.length-2?t-inset:t))
    }
    let last=section(a)
    for(let j=1;j<=n;j++){
      const u=a+(b-a)*j/n,row=section(u)
      for(let i=1;i<edge.length;i++){
        if(tiles){
          m.quad(last[i-1],last[i],row[i],row[i-1],0xe1dcd4,110)
          continue
        }
        // 11:53–12:01. The tile ends at the dark bitumen. A pale
        // edge line runs around the inside of the bend, the shop apron
        // has an open lip until the right grass shoulder starts.
        const paint=i===2?u<20.25:i===edge.length-2&&u>4.84&&u<21.57
        m.quad(last[i-1],last[i],row[i],row[i-1],paint?(i===2?0xf1efdf:0xe6d5a2):0x727575,paint?105:5)
      }
      last=row
    }
  }
  // Carry the fine section across the tile to asphalt join.
  strip(-1.12,tileEnd,12,fine,true)
  strip(tileEnd,2.24,20,fine)
  // Match the intersecting carriageway across the short crest.
  const crest=23.23-9*(23.23-2.24)/96
  strip(2.24,crest,87,coarse)
  strip(crest,23.23,36,fine)
  const draw=(a:P,b:P,c:P,d:P,ink:number,k:number)=>m.quad(a,b,c,d,ink,k)
  uphillDetail(s).build(draw,draw)
  plazaRamp(draw,draw)
  returnShoulder(m)
}
