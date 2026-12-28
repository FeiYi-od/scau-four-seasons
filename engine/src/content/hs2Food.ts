// SPDX-License-Identifier: MIT
// HS-037 · 8504759. The road in 03:34 is Huashan Road. After the turn,
// the round balcony on the left is Teaching Building 3. The college is
// on the RIGHT in 03:49–03:58. Use the projected corners of the survey
// and retain its two light wells, rear entrances, parapet and roof.
// https://spxy.scau.edu.cn/2020/0610/c10914a240935/page.htm (south wing)
// https://www.gzgs.edu.cn/gxy/info/1213/1917.htm (portal and glass canopy)
import type {BufferGeometry,Group,Mesh} from 'three'
import type {WestGrade} from './xiyuanWest'
import type {ContactPage,SurfaceData} from './surface'
import type {Point as P} from './xiyuanWest'
import type {Place} from './huashanGate'
import type {Lot} from '../view/xiyuanWest'
import {scooter} from './hs2Outer'

type Lots=(pivot:P,label:string)=>Lot|undefined
type Write=(m:Lot,text:string,at:(u:number,v:number)=>P,ink:number,vertical?:boolean)=>void
type Face=(u:number,y:number,d:number)=>P
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const clamp=(r:number)=>Math.min(1,Math.max(0,r))
const lift=([x,y,z]:P,h:number):P=>[x,y+h,z]
const centre=-673.95,portal=6.15,red=0xba8078,light=0xe4b9ae,dark=0x965d56
const stone=0xaca99d,white=0xf2efe5,sash=0xe6eee0,shadow=0x434c49
const windows=[0x69905e,0x507855,0x75a26c,0x56825c,0x89b27d,0x406b47]
const front=[
  [-717.5,-151],[-700.2,-155.1],[-691.3,-156.3],[-680.9,-157],
  [-670.5,-156.8],[-660.1,-155.9],[-649.8,-154.1],[-639.7,-151.6],[-630.4,-148.5]
]
// The WSP's west field is a single 17.8 m chord. Share its plane even
// when the nearer pilasters subdivide it into several individual bays.
function bow(x:number){
  let i=1
  while(i<front.length-1&&x>front[i][0])i++
  const [a,b]=front[i-1],[c,d]=front[i]
  return mix(b,d,(x-a)/(c-a))
}
const face:Face=(u,h,d)=>[centre+u,h,bow(centre+u)+d]
const endX=(z:number,side:number)=>side>0?-630.4-(z+148.5)*5.2/12:-717.5+(z+151)*4.2/12.5
const endWall=(side:number):Face=>(u,y,d)=>{
  const z=(side>0?-148.5:-151)-u
  return [endX(z,side)+side*d,y,z]
}
const inlet=-156.422,stepTop=3.245,stepBase=stepTop-3*.147
const port:Face=(u,y,d)=>[centre+u,y,inlet+.022*u+d]
const rear=(x:number)=>-195.5+.7*(x+629.1)/31.1
const north:Face=(x,y,d)=>[x,y,rear(x)-d]

// Pull only complete decorative triangles behind the original shell.
// A displaced middle-distance mullion must not leave its old collision
// face in front of a new recess. Door and roof pages are independent.
function backing(p:Float32Array|Int16Array,i:number,ox:number,oz:number,q:number){
  const x=ox+(p[i]+p[i+3]+p[i+6])*q/3
  const z=oz+(p[i+2]+p[i+5]+p[i+8])*q/3
  if(z< -196.04||z> -147.4||x< -722.28||x> -624.58)return
  let dx=0,dz=0
  if(z< -182.844&&Math.abs(x+629.1+(z+195.5)*.02439)<.688){dx=-.938;dz=.629}
  else if(z< -164.05)return
  else if(x> -631.08&&z> -160.9&&Math.abs(x-endX(z,1))<.82){dx=-.91;dz=-.61}
  else if(x< -716.88&&Math.abs(x-endX(z,-1))<.8){dx=.87;dz=-.61}
  else if(x> -718.05&&x< -629.92&&Math.abs(z-bow(x))<.78)dz=-.888
  else return
  const u=q===1?dx:Math.round(dx/q),v=q===1?dz:Math.round(dz/q)
  for(let j=i;j<i+9;j+=3)if(Math.abs(p[j]+u)>32767||Math.abs(p[j+2]+v)>32767)return
  for(let j=i;j<i+9;j+=3){p[j]+=u;p[j+2]+=v}
}
// Only the two ground primitives of the signed HS-037 model run out
// across the new grade. Shift its paving and edge skirt together; its
// doorway, indoor flights and the canopy retain their building datum.
const seated=new WeakSet<BufferGeometry>()
export function meshes(root:Group,grade:WestGrade){
  const {x,z}=root.position
  if(Math.abs(x+672.0492)>.001||Math.abs(z+175.0057)>.001)return
  root.traverse(obj=>{
    const m=obj as Mesh
    if(!m.isMesh||m.userData.siteZone!=='ground'||seated.has(m.geometry))return
    const p=m.geometry.getAttribute('position')
    for(let i=0;i<p.count;i++){
      const shift=grade.delta(x+p.getX(i),z+p.getZ(i))
      if(shift)p.setY(i,p.getY(i)+shift)
    }
    p.needsUpdate=true
    m.geometry.computeVertexNormals()
    m.geometry.computeBoundingBox()
    m.geometry.computeBoundingSphere()
    seated.add(m.geometry)
  })
}
export function contact(row:ContactPage,p:Float32Array,grade:WestGrade){
  if(row.key.startsWith('surface.buildings-hs037-apron.')){
    for(let i=0;i<p.length;i+=3)p[i+1]+=grade.delta(p[i],p[i+2])
    return
  }
  if(row.kind!=='wall-walls'||row.x< -736||row.x> -640||row.z< -224||row.z> -160)return
  for(let i=0;i<p.length;i+=9)backing(p,i,0,0,1)
}
function tint(ink:Uint8Array,j:number,value:number,k:number){
  for(let a=j;a<j+12;a+=4){
    ink[a]=value>>16;ink[a+1]=value>>8;ink[a+2]=value;ink[a+3]=k
  }
}
export function drape(s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
  const span=q*32768
  if(ox+span< -723||ox-span> -624||oz+span< -203||oz-span> -146)return
  // One original grass fan and one concrete fan share a high point
  // under the new court. Match by vertex so every adjacent triangle
  // stays welded. The common drape adds the terrain delta afterwards.
  if(band===0&&ox+span> -640&&oz-span< -195.5){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const x=ox+p[i]*q,z=oz+p[i+2]*q
      if(x<=-639.2||x>=-626||z<=-204.86||z>=-195.51)continue
      const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
      if(rgb!==0x99b761&&rgb!==0xaeaa99)continue
      const bed=s.height(x,z)-(s.west?.delta(x,z)??0)
      if(Math.abs(oy+p[i+1]*q-bed)>.59)continue
      const y=Math.round((bed-.068-oy)/q)
      if(y>=-32768&&y<p[i+1])p[i+1]=y
    }
  }
  for(let i=0,j=0;i<p.length;i+=9,j+=12){
    const x=ox+(p[i]+p[i+3]+p[i+6])*q/3,z=oz+(p[i+2]+p[i+5]+p[i+8])*q/3
    if(x< -722.5||x> -624.64||z< -203||z> -147.62)continue
    const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2],k=ink[j+3]
    // The existing rear doorway has a pale fascia and two columns. Keep
    // its steps and door intact, and match the fascia to the shaded brick.
    if(rgb===0xe2ddd0&&x> -647.74&&x< -641.47&&z< -196.53&&z> -198.7&&
      oy+Math.max(p[i+1],p[i+4],p[i+7])*q<=5.801){
      tint(ink,j,oy+Math.min(p[i+1],p[i+4],p[i+7])*q<5.46?0x945c54:0x82534c,106)
      continue
    }
    if(rgb===0x953d2d&&oy+Math.min(p[i+1],p[i+4],p[i+7])*q<21.85&&
      (p[i+1]!==p[i+4]||p[i+1]!==p[i+7])){
      tint(ink,j,red,106)
      continue
    }
    if(k!==6&&rgb!==0xdfd2be&&rgb!==0x8d867a&&rgb!==0xb1bab7&&rgb!==0xe2ddd0&&
      rgb!==0xc6bbab&&rgb!==0xbfc8c5&&rgb!==0x566264&&rgb!==0x9da6a2)continue
    // Suppress only the small stock appliances and sill ends sticking
    // through the barred windows. Keep the lintel, wall and door.
    const oldSill=x> -642.16&&x< -629.719&&z<rear(x)+.038&&z>rear(x)-.471&&
      (rgb===0xc6bbab||rgb===0xe2ddd0||rgb===0xb1bab7)&&
      oy+Math.min(p[i+1],p[i+4],p[i+7])*q>3.244&&oy+Math.max(p[i+1],p[i+4],p[i+7])*q<5.838
    if(oldSill||x> -632.57&&x< -631.51&&z<rear(x)-.04&&z>rear(x)-.73&&
      (rgb===0xbfc8c5||rgb===0x566264||rgb===0x9da6a2)&&
      oy+Math.min(p[i+1],p[i+4],p[i+7])*q>6.49&&oy+Math.max(p[i+1],p[i+4],p[i+7])*q<18.59){
      const offset=Math.round(.754/q)
      if(Math.max(p[i+2],p[i+5],p[i+8])+offset<=32767)
        for(let a=i+2;a<i+9;a+=3)p[a]+=offset
    }
    else if((z> -164.05||x> -630.07&&z< -182.844)&&oy+Math.min(p[i+1],p[i+4],p[i+7])*q<21.65)backing(p,i,ox,oz,q)
    else if(k===6&&rgb!==0x1d3339&&rgb!==0x446670)tint(ink,j,windows[ink[j]%windows.length],6)
    else if(rgb===0xdfd2be)tint(ink,j,0xab6c60,106)
  }
}

function site(m:Lot|undefined,place?:Place){
  const deck:number[]=[],walls:number[]=[]
  function floor(a:P,b:P,c:P,d:P,ink:number,k=88){
    if((b[2]-a[2])*(c[0]-a[0])<(b[0]-a[0])*(c[2]-a[2])){
      const t=b;b=d;d=t
    }
    m?.quad(a,b,c,d,ink,k)
    if(place)deck.push(...a,...b,...c,...a,...c,...d)
  }
  function barrier(a:P,b:P,h:number){
    if(place)walls.push(...a,...b,...lift(b,h),...a,...lift(b,h),...lift(a,h))
  }
  function block(p:P,w:number,d:number,h:number){
    const [x,y,z]=p
    const q=(a:number,b:number):P=>[x+w*a/2,y,z+d*b/2]
    const a=q(-1,-1),b=q(1,-1),c=q(1,1),e=q(-1,1)
    barrier(a,b,h);barrier(b,c,h);barrier(c,e,h);barrier(e,a,h)
  }
  function finish(id:string){
    if(deck.length)place?.('hs2-food-'+id+'-deck',deck,true)
    if(walls.length)place?.('hs2-food-'+id+'-wall',walls)
  }
  return {m,floor,barrier,block,finish}
}
type Part=ReturnType<typeof site>
function panel(m:Lot,p:Face,a:number,b:number,lo:number,hi:number,d:number,ink:number,kind=105){
  m.quad(p(a,lo,d),p(b,lo,d),p(b,hi,d),p(a,hi,d),ink,kind)
}
function strip(m:Lot,p:Face,a:number,b:number,y:number,back:number,out:number,ink:number,kind=105){
  m.quad(p(a,y,back),p(b,y,back),p(b,y,out),p(a,y,out),ink,kind)
}
function cheek(m:Lot,p:Face,a:number,lo:number,hi:number,back:number,out:number,ink:number,k=106){
  m.quad(p(a,lo,back),p(a,lo,out),p(a,hi,out),p(a,hi,back),ink,k)
}
// Real reveals and recessed side-mounted outdoor units. The unit in the
// end bay is seen edge-on in 03:50, double-stacked at the lobby jamb.
function cooler(m:Lot,wall:Face,u:number,y:number,d:number,wide=1,tall=1,brace=true){
  const p:Face=(x,h,z)=>wall(u+(x-u)*wide,y+(h-y)*tall,d+(z-d)*wide)
  const l=u-.413,r=u+.413
  panel(m,p,l,r,y,y+.602,d+.337,0xe5e1d8)
  for(const a of [l,r]){
    const t=a===l?-.008:.008
    cheek(m,p,a,y,y+.602,d,d+.337,0xf0ede4,105)
    cheek(m,p,a+t,y+.063,y+.542,d+.043,d+.28,0x414a46,105)
    for(let k=0;k<7;k++)cheek(m,p,a+2*t,y+.106+k*.062,y+.124+k*.062,d+.04,d+.286,0xa49f96,105)
    cheek(m,p,a+3*t,y+.052,y+.561,d+.117,d+.134,white,105)
  }
  strip(m,p,l,r,y+.602,d,d+.337,white)
  strip(m,p,l,r,y,d,d+.337,0x827e79)
  panel(m,p,l-.008,r+.008,y+.572,y+.616,d+.349,0xfffcf4)
  const x=u-.088,h=y+.301
  const v=(j:number,r:number)=>p(x+r*Math.cos(j*Math.PI/6),h+r*Math.sin(j*Math.PI/6),d+.348)
  for(let j=0;j<12;j++)m.tri(v(j,.225),v(j+1,.225),p(x,h,d+.348),j%2?0x636c6d:0x495455)
  for(let j=-2;j<=2;j++){
    const l=Math.sqrt(.049-j*j*.0064),a=h+j*.08
    panel(m,p,x-l,x+l,a-.008,a+.008,d+.354,0xadb0a8)
  }
  panel(m,p,x-.034,x+.034,h-.033,h+.033,d+.36,0xbfc3bc)
  panel(m,p,u+.218,u+.346,y+.429,y+.475,d+.348,0x658692)
  for(const a of [l+.11,r-.11]){
    strip(m,p,a-.025,a+.025,y-.018,d-.038,d+.36,0x585f5c)
    cheek(m,p,a,y-.075,y-.016,d-.024,d+.35,0x77766e,105)
    if(brace)m.quad(p(a,y-.3,d),p(a,y-.26,d),p(a,y-.075,d+.325),p(a,y-.117,d+.325),0x7d8178,105)
  }
}
function windowBay(m:Lot,p:Face,u:number,w:number,lo:number,h:number,d:number,n:number,id:number){
  const a=u-w/2,b=u+w/2,t=lo+h
  panel(m,p,a-.059,b+.059,lo-.055,t+.051,d,0x344940)
  const glaze=d+.019,edge=d+.073
  for(let j=0;j<n;j++){
    const x=mix(a,b,j/n),y=mix(a,b,(j+1)/n)
    panel(m,p,x,y,lo,t,glaze,windows[(id+(j===0?2:0))%windows.length],6)
    if((id+3*j)%4===1)panel(m,p,x+.024,y-.024,lo+.03,t-h*.281,glaze+.006,0x6a9361,105)
    if(j>0){
      panel(m,p,x-.039,x+.039,lo,t,edge,sash)
      cheek(m,p,x-.039,lo,t,glaze,edge,0x95a993,105)
      cheek(m,p,x+.039,lo,t,glaze,edge,0xc1cfbd,105)
    }
  }
  for(const x of [a,b]){
    const sign=x===a?-1:1
    panel(m,p,x-.046,x+.046,lo,t,edge,sash)
    cheek(m,p,x+sign*.046,lo,t,d-.041,edge,0xa6b69f,105)
    cheek(m,p,x-sign*.046,lo,t,glaze,edge,0xc5cfbe,105)
  }
  for(const v of [lo,t-h*.26,t]){
    panel(m,p,a-.046,b+.046,v-.041,v+.041,edge+.014,0xf1f3e9)
    strip(m,p,a-.046,b+.046,v-.041,glaze,edge+.014,0x889985)
  }
  strip(m,p,a-.081,b+.081,lo-.052,d-.045,d+.159,0xf4efe2)
  panel(m,p,a-.081,b+.081,lo-.135,lo-.052,d+.159,0xd9dbca)
  strip(m,p,a-.081,b+.081,lo-.135,d-.044,d+.159,0x88877b)
  for(const x of [a-.081,b+.081])cheek(m,p,x,lo-.135,lo-.052,d-.044,d+.159,0xc4c4b5,105)
}

// The shallow arc has one flush bay against each side of the lobby,
// then seven full recesses and a narrower terminal light. The continuous
// string courses pass in front of the square piers at levels 3 and 5.
function elevation(g:Part,side:number,write?:Write){
  const {m}=g
  const p:Face=(u,h,d)=>face(u*side,h,d)
  const start=10.17,pitch=3.682
  const cuts=[portal,...Array.from({length:8},(_,i)=>start+i*pitch),38.11,43.55]
  const edge=endWall(side)
  g.barrier(edge(0,1.26,.082),edge(side>0?12:12.5,1.26,.082),20.49)
  if(m){
    panel(m,edge,0,side>0?12:12.5,1.25,3.387,.082,stone,88)
    if(side>0){
      // The blue disc and single ventilation slit on the splayed end.
      // Its normal is oblique to both road axes.
      const disc=(v:number):P=>{
        const [x,y,z]=edge(4.56,7.99,.105)
        return [x+v*.91756,y,z+v*.39761]
      }
      m.pipe(disc(-.038),disc(0),.338,0xdcdbcf,22,true)
      m.pipe(disc(.001),disc(.011),.312,0x175878,22,true)
      write?.(m,'26',(u,v)=>edge(4.56+(u-.5)*.227,8.162-.358*v,.134),0xf1f2df)
      panel(m,edge,5.812,6.761,3.387,6.452,.104,0x29322e)
      panel(m,edge,5.942,6.664,3.693,6.316,.118,0x495a51,6)
      for(const h of [4.028,5.361,6.298])panel(m,edge,5.942,6.664,h,h+.042,.13,0x788273)
      strip(m,edge,5.766,6.817,3.389,.024,.268,stone,88)
    }
  }
  for(let j=0;j<cuts.length-1;j++){
    const l=cuts[j],r=cuts[j+1],x=(l+r)/2,last=j===cuts.length-2,flat=j===0
    // The survey changes direction inside four of the window bays.
    // Glass, backing and sill must all share that bay's straight chord.
    const zL=p(l,0,0)[2],zR=p(r,0,0)[2]
    const bay:Face=(u,h,d)=>[centre+side*u,h,mix(zL,zR,(u-l)/(r-l))+d]
    const depth=last?.15:flat?.68:.185
    g.barrier(p(l,1.25,depth),p(r,1.25,depth),20.51)
    if(j>0&&!last){
      const w=j===8?.407:.574
      const ring=[p(l-w,1.3,.131),p(l-w,1.3,1.349),p(l+w,1.3,1.349),p(l+w,1.3,.131)]
      for(let k=0;k<3;k++)g.barrier(ring[k],ring[k+1],16.69)
      if(m){
        const tone=[0xe4bdb4,0xe8c1b5,0xdeb4ad][j%3]
        for(const [lo,hi,d,ink] of [[1.25,3.387,1.374,stone],[3.387,10.422,1.349,tone],[10.422,17.984,1.183,light]]){
          const bevel=lo<3?.016:.042
          panel(m,p,l-w+bevel,l+w-bevel,lo,hi,d,ink,lo<3?88:106)
          for(const s of [-1,1]){
            const x=l+s*w,u=x-s*bevel
            cheek(m,p,x,lo,hi,.02,d-bevel,lo<3?0x858476:dark,lo<3?88:106)
            m.quad(p(x,lo,d-bevel),p(u,lo,d),p(u,hi,d),p(x,hi,d-bevel),lo<3?0xb9b4a6:0xf1d8c8,106)
          }
        }
        strip(m,p,l-w,l+w,3.387,.108,1.381,0xd1cbbf)
        // The lower grille at the lobby is taller than the upper one.
        // Both sit between the window reveal and the pier's outer arris.
        const ac:Face=(u,h,d)=>p(l+w+d,h,.737+u)
        if(j===1){
          cooler(m,ac,0,7.929,0,1.119,1.204)
          cooler(m,ac,0,8.872,0,.964,1.013,false)
          cooler(m,ac,0,12.88,0,1,1.12)
          cooler(m,ac,0,16.238,0,.955,1.01)
        }else if(j===8)cooler(m,ac,0,8.445,0,.944,1.27)
        else{
          cooler(m,ac,0,12.193+.128*(j%3),0,.942,1.153)
          cooler(m,ac,0,16.238-.104*(j%4),0,.923,1.104)
        }
        if(side<0&&j===4){
          cooler(m,p,l,3.416,1.376,.972,1.119)
          cooler(m,p,l,4.199,1.376,.972,1.119,false)
          cooler(m,p,l,7.915,1.376,.972,1.119)
        }
        if(j===1||j%2===0)m.pipe(p(l+w+.055,3.415,.257),p(l+w+.055,17.787,.257),.018,0xd1c5af,6)
      }
    }
    if(!m)continue
    panel(m,p,l,r,1.248,3.387,depth,stone,88)
    panel(m,p,l,r,3.387,last?21.849:18.274,depth,last?red:flat?0xcc988e:0x965f5a,106)
    if(last){
      cheek(m,p,l,1.3,21.817,0,.22,dark)
      // Join the end plinth to the front, instead of leaving an 82 mm
      // slot lit from behind at the bottom of the splayed corner.
      m.quad(p(r,1.248,depth),edge(0,1.248,.082),edge(0,3.387,.082),p(r,3.387,depth),stone,88)
      m.tri(p(r,3.387,depth),edge(0,3.387,.082),edge(0,3.387,0),stone,88)
      cheek(m,p,r,3.387,21.849,0,depth,red)
      strip(m,edge,0,side>0?12:12.5,3.387,0,.082,stone,88)
      const a=x-1.056,b=x+1.056
      panel(m,p,a-.084,b+.084,3.548,21.594,.173,0x253c37)
      for(let i=0;i<10;i++){
        const y=3.631+i*1.783
        panel(m,bay,a,b,y,y+1.721,.19,i%2===0?0x589a5b:0x45734b,6)
        panel(m,p,a,b,y+.048,y+.081,.208,0x6b9180)
      }
      for(const k of [a,b])panel(m,p,k-.043,k+.043,3.612,21.498,.207,0x486b60)
      continue
    }
    panel(m,p,l,r,18.265,21.856,.151,white,106)
    for(const [lo,hi,v] of [[9.91,11.204,1.484],[17.55,18.722,1.307]]){
      panel(m,p,l,r,lo,hi,v,light,106)
      strip(m,p,l,r,lo,.13,v,0x947267)
      strip(m,p,l,r,hi,.13,v+.068,white)
      for(const h of [lo,hi]){
        panel(m,p,l,r,h-.073,h+.071,v+.077,0xf7f2e7)
        strip(m,p,l,r,h-.073,v-.027,v+.077,0x9b9283)
        strip(m,p,l,r,h+.071,v-.027,v+.077,white)
      }
      for(const a of j===8?[r]:j===0?[l]:[]){
        cheek(m,p,a,lo,hi,.112,v,red)
        for(const h of [lo,hi])cheek(m,p,a,h-.073,h+.071,.146,v+.077,white,105)
      }
    }
    const narrow=j===8
    for(let i=0;i<5;i++){
      const y=3.697+3.827*i,w=narrow?1.028:flat?2.084:i===4?2.271:1.601
      windowBay(m,bay,x+(narrow?.049:0),w,y,2.106,(i===4?.151:depth)+.016,narrow?1:3,13*j+i+side+8)
      if(side>0&&i===2&&(j===3||j===6)){
        const at=(d:number)=>bay(x-.562,y+1.821,d)
        m.pipe(at(.223),at(.336),.129,0xd6d3c3,12,true)
        m.pipe(at(.34),at(.346),.102,0x424839,12,true)
      }
    }
    if(!narrow&&j%2===0)cooler(m,bay,l+.495,20.56,.173)
  }
  if(m){
    for(let i=1;i<cuts.length-1;i++){
      const a=cuts[i-1],b=cuts[i]
      panel(m,p,a,b,21.589,21.67,.345,0xe2e2d9)
      strip(m,p,a,b,21.589,.147,.345,0x979c90)
      strip(m,p,a,b,21.67,.147,.345,white)
    }
    // End-wall plaque and the glazed stairwell meet at the original
    // splayed corner. Cap the gap behind the return against the WSP.
    cheek(m,p,portal,1.25,21.842,-.046,.683,red)
  }
}

function entrance(g:Part,write?:Write){
  const {m}=g,p=port
  const width=5.44,canopy=4.318,door=2.412
  g.barrier(p(-portal,1.29,.127),p(portal,1.29,.127),20.52)
  for(const u of [-4.114,4.114])g.block(p(u,stepTop-.08,3.616),.257,.32,4.304)
  if(!m)return
  panel(m,p,-portal,portal,1.25,21.853,.118,white,106)
  panel(m,p,-portal,portal,1.25,3.398,.168,stone,88)
  // Between the two staircase windows the outer curtain wall flanks
  // the doors at ground level, interrupted by the tiled lintel above.
  for(const side of [-1,1]){
    const a=side*door,b=side*(portal-.37)
    panel(m,p,a,b,4.019,9.635,.201,0x6d9d62,6)
    for(let k=0;k<=4;k++){
      const t=mix(a,b,k/4)
      panel(m,p,t-.032,t+.032,4.019,9.663,.246,0xb3c7b2)
    }
    for(let k=0;k<=5;k++){
      const y=mix(4.019,9.635,k/5)
      panel(m,p,a,b,y-.031,y+.031,.258,0xbccec2)
    }
    panel(m,p,a,b,3.38,4.01,.231,0xdeddd3,106)
    strip(m,p,a,b,4.03,.126,.532,0xd8d5c9)
    panel(m,p,a,b,3.954,4.027,.532,0xbab8a9)
    panel(m,p,a,b,4.018,4.072,.548,0xf6f5e6)
    panel(m,p,side*door,side*(door+.354),stepTop,7.102,.345,stone,88)
    for(let k=0;k<4;k++)panel(m,p,side*door,side*(door+.354),stepTop+k*.847,stepTop+k*.847+.021,.357,shadow)
  }
  panel(m,p,-door,door,stepTop,7.36,.146,0x344943,6)
  for(let i=-2;i<=2;i++){
    const u=i*door/2
    panel(m,p,u-.04,u+.04,stepTop,6.111,.197,0xc9cec4)
    if(i!==2)panel(m,p,u+.042,u+door/2-.042,stepTop+.044,5.782,.168,i===-1||i===0?0x233e38:0x3d534c,6)
  }
  for(const y of [3.28,5.81,6.104])panel(m,p,-door,door,y-.039,y+.039,.204,0xc9cbbc)
  for(const u of [-.142,.142,-2.257,2.257]){
    m.pipe(p(u,4.044,.273),p(u,4.68,.273),.019,white,6,true)
    for(const y of [4.096,4.628])m.pipe(p(u,y,.153),p(u,y,.273),.017,0xbec7bc,6)
  }
  panel(m,p,-door,door,4.25,4.305,.214,0x994336)
  panel(m,p,-door,door,6.107,7.263,.243,0xd6d3c6,106)
  panel(m,p,-door,door,7.263,9.635,.216,0x4f7866,6)
  panel(m,p,-portal,portal,9.648,10.851,.339,white,106)
  for(let j=-2;j<=2;j++)windowBay(m,p,2.223*j,1.839,11.232,2.357,.164,2,4+j)
  for(let j=0;j<3;j++){
    const a=14.235+j*2.442,b=a+2.383
    for(let i=0;i<9;i++){
      const x=(i-4)*1.254
      panel(m,p,x-.614,x+.614,a,b,.214,windows[(i+2*j+2)%5],6)
      panel(m,p,x-.628,x-.6,a,b,.228,0x97ac9a)
    }
    panel(m,p,-5.637,5.637,b,b+.054,.241,0x95ac99)
  }
  for(const h of [9.641,10.84,13.969,21.767]){
    strip(m,p,-portal,portal,h,.116,.536,0xd9d6cb)
    panel(m,p,-portal,portal,h-.092,h+.046,.544,0xe9e7dc)
  }
  for(const u of [-4.114,4.114]){
    const a=p(u,stepTop,3.616)
    m.box(lift(a,2.098),.257,4.224,.318,0x9ca79e)
    m.box(lift(a,.107),.35,.214,.4,stone)
    panel(m,p,u-.081,u+.081,stepTop+.24,7.358,3.792,0xdeddd1)
  }
  for(const u of [-5.36,-4.114,-1.377,1.377,4.114,5.36]){
    m.beam(p(u,7.276,.128),p(u,7.355,canopy),.098,.196,0x91a099)
    m.beam(p(u,7.174,.128),p(u,7.253,canopy),.118,.038,0xc5cbc0)
  }
  for(let j=0;j<10;j++){
    const a=mix(-width,width,j/10),b=mix(-width,width,(j+1)/10)
    m.quad(p(a,7.386,.143),p(b,7.386,.143),p(b,7.479,canopy),p(a,7.479,canopy),0xaccab3,6)
    m.beam(p(a,7.357,.146),p(a,7.443,canopy),.048,.073,0x808c84)
  }
  m.beam(p(width,7.357,.146),p(width,7.443,canopy),.048,.073,0x808c84)
  m.beam(p(-width,7.383,canopy),p(width,7.383,canopy),.093,.216,0x93a29b)
  panel(m,p,-width,width,7.446,7.482,canopy+.059,0xd6ded0)
  panel(m,p,-width,width,7.297,7.361,canopy+.059,0xb4c0b4)
  for(const u of [-width+.08,-1.366,1.366,width-.08]){
    m.pipe(p(u,7.461,canopy-.047),p(u,9.637,.174),.021,0x979b94,6)
    m.box(p(u,9.583,.264),.143,.181,.113,0xa3a299)
  }
  // Four metal letters above the outer fascia, cast shadows offset
  // towards the inner edge. Keep the glass joints visible between them.
  for(let i=0;i<4;i++){
    const u=(i-1.5)*1.494
    m.beam(p(u-.47,7.521,canopy),p(u+.47,7.521,canopy),.071,.081,0x72746f)
    for(const dx of [-.221,.221])m.box(p(u+dx,7.852,canopy),.031,.754,.031,0x747a71)
    write?.(m,'食品学院'[i],(x,y)=>p(u+.926*x,8.521-.989*y,canopy+.042),0x534838)
    write?.(m,'食品学院'[i],(x,y)=>p(u-.025+.926*x,8.546-.989*y,canopy+.065),0xbda36d)
  }
}

// f0418–0424. The visible white line is the return of the blade
// cornice, not a sixth storey. Join the front and splayed end with
// the same mitre, leaving the original roof and its parapet intact.
function eaves(m:Lot,write?:Write){
  const corners=[
    [-717.5,-151,-718.614,-148.73],
    ...front.slice(1,-1).map(([x,z])=>[x,z,x,z+1.988]),
    [-630.4,-148.5,-629.223,-146.106],
    [-625.2,-160.5,-623.367,-160.679]
  ]
  const profile=[
    [0,21.689,0x9e9c93],[.26,21.797,0xb8b7ae],[.51,22.091,0xc3c1b8],
    [.765,22.314,0xd6d3c8],[.94,22.386,0x84857d],[1,22.386,0xc3c1b7],
    [1,22.485,0x838880],[.981,22.485,0x8e918b],[.981,22.544,0xedece3],
    [1,22.544,0xe3e3dc],[1,22.91,0xf5f3e9],[.014,22.72,0xd9d6ca],[0,22.504,0xa8aba0]
  ]
  const at=(j:number,i:number):P=>{
    const [x,z,a,b]=corners[j],[t,h]=profile[i]
    return [mix(x,a,t),h,mix(z,b,t)]
  }
  const last=corners.length-1
  for(let j=1;j<=last;j++)for(let i=0;i<profile.length-1;i++)
    m.quad(at(j-1,i),at(j,i),at(j,i+1),at(j-1,i+1),profile[i][2],105)
  for(const j of [0,last]){
    const [x,z,a,b]=corners[j],mid:P=[mix(x,a,.56),22.516,mix(z,b,.56)]
    for(let i=0;i<profile.length;i++)m.tri(mid,at(j,i),at(j,(i+1)%profile.length),0xc6c7be,105)
  }
  // The narrow end is nearly edge-on in the approach from the north.
  // Locate both braces on top of the coping, not across the roof gap.
  const q:Face=(u,h,d)=>[-630.4+u*5.2/12+.91756*d,h,-148.5-u+.39761*d]
  for(let j=0;j<4;j++){
    const u=2.15+2.681*j
    for(const x of [u-.426,u+.426]){
      m.box(q(x,23.692,.967),.044,1.948,.043,0x647169)
      m.beam(q(x,22.712,.244),q(x,24.166,.967),.037,.034,0x808578)
    }
    for(const h of [23.217,24.207])m.beam(q(u-.68,h,.978),q(u+.68,h,.978),.033,.033,0x697c69)
    write?.(m,'食品学院'[j],(x,y)=>q(u+x*1.493,24.829-y*1.571,.93),0x265041)
    write?.(m,'食品学院'[j],(x,y)=>q(u+x*1.493,24.829-y*1.571,1.005),0x357841)
  }
}

// 858352690.0. Keep the forecourt at its surveyed setback, 9.262 m
// from the centre line. Match the cycle shoulder visible in 03:49,
// leaving the road markings and lamps to the continuous street layer.
const road=(x:number)=>x< -744.76?-132.01+.17*(x+744.76)/8.74:
  x< -620.24?-129.64+2.37*(x+620.24)/124.52:-129.64+.21*(x+620.24)/11.35
const kerb=(x:number)=>road(x)-4.95
const verge=1.938,pathEnd=4.312,rootLine=.985
const threshold=(u:number)=>kerb(centre+u)-port(u,0,5.011)[2]
const doorWidth=5.21
const dropped=(x:number)=>clamp((8.6-Math.abs(x-centre+5.1))/1.48)
const apron=(s:SurfaceData,x:number,d:number,h=0):P=>{
  const z=kerb(x)-d,u=x-centre
  const y=s.height(x,z)+.127-.093*dropped(x)*clamp(1-d/verge)
  const pad=clamp((9.04-Math.abs(u))/(9.04-doorWidth))*clamp((d-11.145)/(threshold(u)-1.284-11.145))
  return [x,mix(y,stepBase,pad)+h,z]
}
const gate=-672.855,neck=2.07
function entryPaving(s:SurfaceData,x:number,d:number,mounted:boolean,h=0):P{
  const p=apron(s,x,d,h)
  if(mounted){
    const blend=clamp((3.31-Math.abs(x-gate))/(3.31-neck))
    if(blend)p[1]=mix(p[1],s.height(x,p[2])+.022+h,blend)
  }
  return p
}
function stair(g:Part){
  const m=g.m
  let x=5.011,y=stepBase
  for(let i=0;i<3;i++){
    const b=i===2?.037:x-.349,h=y+.147,w=doorWidth
    g.floor(port(-w,h,x),port(w,h,x),port(w,h,b),port(-w,h,b),0xb6b3ab,84)
    if(m){
      panel(m,port,-w,w,y,h,x,0x877e71,88)
      for(const side of [-1,1])cheek(m,port,w*side,2.274,h,b,x,stone,88)
      for(const t of [.068,.093,.118])strip(m,port,-w,w,h+.004,x-t,x-t-.009,0x69655e)
      m.beam(port(-w,h-.018,x+.008),port(w,h-.018,x+.008),.028,.041,0xd6d3c8)
      if(i===2)for(let k=-8;k<=8;k++){
        const u=w*k/9
        strip(m,port,u-.006,u+.006,h+.004,.14,x-.146,0x817e72)
      }
    }
    x=b;y=h
  }
  for(const k of [-doorWidth,doorWidth])g.barrier(port(k,2.34,.126),port(k,2.34,4.304),stepTop-2.34)
}
function ball(g:Part,at:P){
  const {m}=g
  const foot=lift(at,-.024)
  g.block(foot,.38,.39,.551)
  if(!m)return
  m.pipe(foot,lift(at,.075),.246,0xa39b8d,12,true)
  m.pipe(lift(at,.075),lift(at,.113),.183,0xc0b9a9,12)
  const point=(i:number,j:number):P=>{
    const phi=Math.PI*(j/8-.5),r=.252*Math.cos(phi),a=Math.PI*i/8
    return [at[0]+r*Math.sin(a),at[1]+.324+.248*Math.sin(phi),at[2]+r*Math.cos(a)]
  }
  for(let i=0;i<16;i++)for(let j=0;j<8;j++){
    const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1)
    const ink=j<2?0xa19889:j<4?0xbcb4a5:j<6?0xcfc9bc:0xe0d9cb
    if(!j)m.tri(a,c,d,ink,104)
    else if(j===7)m.tri(a,b,c,ink,104)
    else m.quad(a,b,c,d,ink,104)
  }
}

// The low granite edge beyond the seven stone balls is separate from
// the road kerb. In 03:58–04:04 the taller part supports a hedge and has
// a narrow timber seat. Fade back into the grass before the old tree row.
const slopeEnd=-736.1, seatEnd=-730.27,seatStart=-703.82,slopeStart=-694.86
function gardenSeat(s:SurfaceData,g:Part,l:number,r:number){
  const x=(l+r)*.5,m=g.m,bench=x>seatEnd&&x<seatStart
  const heel=pathEnd+.196,back=heel+.442
  const base=(t:number,d:number)=>apron(s,t,d)
  const h=(t:number)=>.116*clamp(Math.min((t-slopeEnd)*1.1,(slopeStart-t)*1.1))
  const edge=(t:number,d:number,off=0):P=>{
    const [u,y,z]=base(t,d)
    return [u,y+h(t)+off,z]
  }
  const riser=(t:number,d:number)=>edge(t,d,bench?.314:0)
  const inner=(t:number,d:number):P=>{
    const a=riser(t,back),b=base(t,d)
    const w=clamp((d-back)/(9.369-back)),drop=.116*clamp((-717.5-t)/1.35)
    return [t,mix(a[1]-.036,b[1]-drop,w),b[2]]
  }
  const granite=0xb4afa3
  const a=edge(l,pathEnd),b=edge(r,pathEnd),c=edge(r,heel),d=edge(l,heel)
  g.floor(a,b,c,d,0xd9d4c8,84)
  const e=riser(l,heel),f=riser(r,heel),u=riser(l,back),v=riser(r,back)
  g.floor(e,f,v,u,bench?0xa1846a:granite,bench?104:84)
  if(bench)g.barrier(d,c,.314)
  const rows=[back,6.077,7.48,8.43,9.369]
  for(let j=1;j<rows.length;j++){
    const [p,q]=[rows[j-1],rows[j]]
    g.floor(inner(l,p),inner(r,p),inner(r,q),inner(l,q),0x799151,4)
  }
  if(!m)return
  if(h(l)>0)m.tri(base(l,pathEnd),b,a,granite,88)
  if(h(r)>0)m.tri(base(l,pathEnd),base(r,pathEnd),b,granite,88)
  if(bench)m.quad(d,c,f,e,0xb4afa6,88)
  m.quad(u,v,inner(r,back),inner(l,back),granite,88)
  if(bench){
    m.beam(lift(e,-.012),lift(f,-.012),.054,.053,0x9b775e)
    for(let k=0;k<4;k++){
      const z=heel+.06+k*.11
      m.beam(lift(riser(l,z),.014),lift(riser(r,z),.014),.103,.032,k%2?0x916952:0x825d49)
    }
    for(const t of [l,r])if(t===seatStart||t===seatEnd){
      const p=edge(t,heel),q=edge(t,back)
      m.quad(p,q,lift(q,.314),lift(p,.314),granite,88)
      g.barrier(p,q,.314)
    }
  }
  if(x< -705.41&&x> -734.08){
    for(const t of [mix(l,r,.19),mix(l,r,.72)]){
      m.plant(inner(t,5.646+.092*Math.cos(t)),.702+.165*Math.sin(t*.84),5)
      m.plant(inner(t,6.307),.465+.114*Math.cos(t*.64),3)
    }
  }
}

function walk(s:SurfaceData,g:Part,start:number,end:number){
  const {m}=g
  // The installed forecourt has a 4.15 m approach meeting a wider landing.
  // Reserve the approach in BOTH meshes. Use the same cut for the planter,
  // flags and kerb so no buried strip can catch a pedestrian at the door.
  const mounted=s.layers?.cuts?.sites.some(c=>c.asset==='hs037')
  const at=(x:number,d:number,h=0)=>entryPaving(s,x,d,!!mounted,h)
  const breaks=[start,slopeEnd,seatEnd,centre-43.55,seatStart,slopeStart,centre-9.04,centre-doorWidth,
    centre+doorWidth,centre+9.04,centre+43.55,end]
    .concat(mounted?[gate-neck,gate+neck,gate-3.31,gate+3.31,gate-9.5,gate+9.5]:[])
    .filter(x=>x>=start&&x<=end)
  const stations=[...new Set(breaks)].sort((a,b)=>a-b)
  const cuts=[0,.185,verge,2.984,3.24,pathEnd]
  for(let j=1;j<stations.length;j++){
    const a=stations[j-1],b=stations[j]
    const n=Math.ceil((b-a)/1.677)
    for(let i=0;i<n;i++){
      const l=i===0?a:mix(a,b,i/n),r=i===n-1?b:mix(a,b,(i+1)/n),x=(l+r)/2,u=x-centre
      if(mounted&&Math.abs(x-gate)<neck)continue
      const crossing=dropped(x)>.3,inLot=Math.abs(u)<43.55
      for(let k=0;k<cuts.length-1;k++){
        const d=cuts[k],e=cuts[k+1],planted=k===1&&!crossing
        const ink=planted?0x85945a:k===0?0xd2cfc1:k===3?0xbfa990:0xc5c0b3
        g.floor(at(l,d),at(r,d),at(r,e),at(l,e),ink,planted?4:k===0?84:88)
      }
      if(m){
        m.quad(at(l,0),at(r,0),at(r,0,-.265),at(l,0,-.265),0xa6a599,84)
        m.quad(at(l,pathEnd),at(r,pathEnd),at(r,pathEnd,-.32),at(l,pathEnd,-.32),0x948d7d,88)
        for(const k of [0,.184,verge-.008])m.beam(at(l,k,.011),at(r,k,.011),k===0?.061:.039,.022,0xd5d2c5)
        for(let k=0;k<4;k++)m.beam(at(l,3.022+.061*k,.009),at(r,3.022+.061*k,.009),.027,.016,0xd2bea0)
        m.beam(at(r,.01),at(r,.181),.015,.012,0x77766d)
        if(!crossing)for(let k=0;k<6;k++)m.plant(at(mix(l,r,m.rand()),.312+1.48*m.rand(),-.017),.07+.084*m.rand(),1)
      }
      const bank=x>slopeEnd&&x<slopeStart
      if(bank)gardenSeat(s,g,l,r)
      if(!inLot)continue
      const entry=Math.abs(u)<doorWidth
      const last=(x:number)=>entry?threshold(x-centre):kerb(x)-bow(x)+.073
      const paved=u> -20.34&&u<43.55
      // Make the two outside rows meet the same *vertices* as the
      // entrance ramp. They continue to the wall beside the stairs.
      const rows=(x:number)=>{
        const v=x-centre,e=threshold(v),end=last(x)
        const soft=clamp((14.14-Math.abs(v))/(14.14-9.04))
        const cuts=[11.145,mix(11.145,e-1.284,.5),e-1.284,e,e+1.052,e+2.796,end]
        const ds=entry?cuts.slice(0,4):cuts.map((d,i)=>mix(mix(9.369,end,(i+1)/7),d,soft))
        return [pathEnd,5.259,7.284,9.369,...ds]
      }
      const left=rows(l),right=rows(r)
      // Keep the side tree wells and paving up to HS-037's actual
      // leading edge (24.85 m in its own slightly rotated frame).
      if(mounted&&Math.abs(x-gate)<9.5){
        const lip=(x:number)=>kerb(x)-(-175.0057+24.85/.99973862+.022868*(x+672.0492))
        const n=left.findIndex((d,i)=>d>=lip(l)||right[i]>=lip(r))
        if(n>0){
          left.splice(n,left.length,lip(l))
          right.splice(n,right.length,lip(r))
        }
      }
      for(let k=0;k<left.length-1;k++){
        if(bank&&k<3)continue
        const planted=!crossing&&(!paved||k===0||k>=4&&u>14.14&&u<38.26)
        const ink=planted?0x819450:crossing?0xbeb39f:k<=2?0xa8756d:0xb8917c
        g.floor(at(l,left[k]),at(r,right[k]),at(r,right[k+1]),at(l,left[k+1]),ink,planted?4:crossing?80:89)
        if(m&&planted&&k===0&&paved){
          const h=.38+.34*m.rand(),v=4.65+.19*m.rand()
          m.plant(at(x,v,-.026),h,5)
          m.plant(at(x-.124,v+.073,.067),h*.74,5)
          m.plant(at(l+.146,4.81,-.019),.241+.091*m.rand(),1)
          if(i%3===0)m.plant(at(x+.13,v,-.026),h*.51,3)
        }
      }
      if(m){
        for(const [t,sign] of [[l,-1],[r,1]]){
          if(Math.abs(Math.abs(t-centre)-43.55)<.008&&Math.sign(t-centre)===sign)
            for(let k=bank?3:0;k<left.length-1;k++){
              const v=rows(t),a=at(t,v[k]),b=at(t,v[k+1])
              m.quad(a,b,lift(b,-.277),lift(a,-.277),0x979182,88)
            }
        }
        if(u>=7.42&&u<43.55){
          for(const d of [5.233,9.358]){
            m.beam(at(l,d,.138),at(r,d,.138),.054,.062,i%2?0x3d3c35:0xddb348)
            m.pipe(at(l,d,-.021),at(l,d,.153),.023,0x474842,5)
          }
        }
      }
    }
  }
}

// Keep the original forest row IDs. Move the trunks off the footway
// and out of the opening between the two groups of parked scooters.
// Taller whitewashed banyans stand on the road side, palms behind.
const palmRows=[
  [-682,-145.3,-685.79,10.874],[-690.8,-150.1,-692.78,11.535],
  [-659.2,-150.4,-661.82,12.409],[-668.7,-149.2,-663.65,10.081],
  [-627.6,-136.7,-627.134,6.17]
]
// Four successive views give the positions of the large foreground
// trunks relative to the two blue parking signs and the six piers.
const banyans=[
  [-636.3,-633.693,7.134,13.51],[-645,-643.604,6.947,13.82],
  [-653.7,-649.71,6.386,12.74],[-662.4,-658.694,6.483,13.67],
  [-671.1,-667.84,7.152,14.73],[-679.8,-688.94,6.518,14.17]
]
const westTree=-742.93
const wash=(x:number)=>1.069+.103*Math.sin(x)
export function tree(x:number,z:number):[number,number,number,number,number,number?]|undefined{
  if(Math.abs(x+747.8)<.034&&Math.abs(z+141.1)<.034)
    return [-745.99,kerb(-745.99)-rootLine,4.81,9.5,2,.049]
  if(x< -747||x> -615||z< -152||z> -135)return
  for(const [a,b,u,d] of palmRows)if(Math.abs(x-a)<.04&&Math.abs(z-b)<.04)
    return [u,kerb(u)-d,2.98,14.027+.884*Math.sin(u),5,u> -630.4?-.054:.035]
  // The signed HS-037 packet moves tree 966 before this verge is set out.
  if(Math.abs(x+667.9)<.034&&Math.abs(z+137.9)<.034)
    return [-667.84,kerb(-667.84)-rootLine,7.152,14.73,1,.05]
  if(Math.abs(z-road(x)+6.956)>.36)return
  for(const [a,u,r,h] of banyans)if(Math.abs(a-x)<.034)return [u,kerb(u)-rootLine,r,h,1,.05]
  const u=Math.abs(x+688.5)<.034?-693.44:Math.abs(x+740.7)<.034?westTree:x
  return [u,kerb(u)-rootLine,5.915+.683*Math.cos(u),14.073+1.89*Math.sin(u*.821),1,.049]
}
export function paint(s:SurfaceData,heights:Map<number,number>){
  const old=s.west?.survey.trees
  if(!old)return
  for(let i=0;i<old.length;i+=6){
    const move=tree(old[i],old[i+2])
    if(move&&Math.abs(s.trees[i]-move[0])<.02&&Math.abs(s.trees[i+2]-move[1])<.02)
      heights.set(i/6,wash(move[0]))
  }
}
// Low folds of the whitewashed flare merge into the bark. The upper
// cords wrap in pairs and terminate inside the existing fork.
function roots(s:SurfaceData,m:Lot,x:number,r:number){
  banyanFlare(m,apron(s,x,rootLine),r,wash(x))
}
export function banyanFlare(m:Lot,root:P,r:number,white:number){
  const [x,y,z]=root,w=r*.05
  const p=(a:number,d:number,h:number):P=>[x+Math.cos(a)*d,y+h,z+Math.sin(a)*d]
  for(let i=0;i<10;i++){
    const a=x+.62832*i+.18*m.rand(),k=.66+.48*m.rand(),v=(i%2?1:-1)*(.14+.53*m.rand())
    const r0=(.062+.054*m.rand())*k,c=white-.097+.087*Math.sin(a)
    const rings=[
      [a,w+.338*k,-.096,r0*1.34],[a+.096,w+.129*k,.278,r0*1.09],
      [a+v*.34,w+.057*k,c,r0*.86],[a+v*.72,w-.022,1.609+.187*k,r0*.76],
      [a+v,w+.081*Math.sin(i),2.315+.276*k,r0*.53],[a+v*1.5,w*.31,3.542+.591*k,r0*.32]
    ]
    const point=(j:number,i:number):P=>{
      const [a,d,h,r]=rings[j],b=a+i*1.256637
      const [x,y,z]=p(a,d,h)
      return [x+r*Math.cos(b),y,z+r*Math.sin(b)]
    }
    for(let j=1;j<rings.length;j++)for(let k=0;k<5;k++){
      const tone=(j<=2?[0xb9b6ad,0xe0ded2,0xf1ede3,0xe4dfd5,0xccc7bd]:
        [0x635449,0x846e5b,0x96816b,0x806c5b,0x604f45])[k]
      m.quad(point(j-1,k),point(j,k),point(j,k+1),point(j-1,k+1),tone,104)
    }
    if(i%3===0){
      const [t,d,h]=rings[4]
      m.pipe(p(a+v*.37,w+.036,c-.117),p(t+.163,d+.034,h+.04),.029,0x5b4e40,5)
      m.pipe(p(t+.163,d+.034,h+.04),p(t+.493,w*.16,4.436),.023,0x81715d,5)
    }
  }
}
// The black uprights bracket the short staked trees in 03:50–03:52.5.
// Two palms sit on the opposite edge of the scooter rack. The trunks by
// the doorway and the west wall units align separately in 03:53.5–03:54.5.
const forecourtTrees=[
  [-658.975,4.722,3.14,16.39,5],[-657.841,4.871,3.476,17.184,5],
  [-650.29,10.719,1.487,3.756],[-647.674,10.822,1.714,4.052],
  [-644.855,10.748,1.716,4.313],[-641.609,10.38,1.698,4.257],
  [-638.475,10.294,1.493,4.588],[-668.094,11.739,3.415,10.216,1],
  [-679.723,13.54,2.694,9.198,1],[-682.916,12.887,3.51,9.89,1],
  [-696.418,11.45,3.982,10.717]
]
export function crowns(s:SurfaceData,trees:{p:P;radius:number;h:number;code:number;white:number}[]){
  for(const [x,d,radius,h,code=0] of forecourtTrees)
    trees.push({p:apron(s,x,d,-.062),radius,h,code,white:h>7?.803:0})
}
function furnishings(s:SurfaceData,g:Part,write?:Write){
  const {m}=g
  const p=(x:number,d:number,h=0)=>apron(s,x,d,h)
  if(m)for(const [,x,r] of banyans)roots(s,m,x,r)
  for(const x of [-695.276,-665.64,-656.98,-647.24,-640.84]){
    const a=p(x-1.203,1.71),b=p(x+1.203,1.71)
    g.block(p(x,1.71,-.083),2.4,.44,.536)
    if(!m)continue
    m.beam(lift(a,.171),lift(b,.171),.422,.476,0xafa99d)
    for(let j=0;j<5;j++)m.beam(p(x-1.206,1.493+j*.107,.427),p(x+1.206,1.493+j*.107,.427),.098,.056,j%2?0x9d6854:0x895745)
  }
  for(const [x,t] of [[-651.328,8.24],[-639.926,8.57]]){
    g.block(p(x,t),.074,.074,2.17)
    if(!m)continue
    m.pipe(p(x,t),p(x,t,2.218),.031,0x858581,7,true)
    const sign:Face=(u,h,d)=>p(x+.873*u+.487*d,t+.487*u-.873*d,h)
    if(x> -649){
      // f0459–0461: a dark P inside a white disc on the narrower sign.
      // Keep the second sign's three rows separate from the cycle sign.
      panel(m,sign,-.306,.306,1.438,2.398,.039,0x20518c)
      const edge=(i:number)=>sign(.157*Math.cos(i*Math.PI/10),2.175+.157*Math.sin(i*Math.PI/10),.048)
      for(let i=0;i<20;i++)m.tri(sign(0,2.175,.048),edge(i),edge(i+1),0xf2f3ed,105)
      write?.(m,'P',(u,v)=>sign(u*.183,2.28-v*.209,.057),0x243240)
      // The lettering is below legible resolution in the source frames.
      for(let j=0;j<3;j++)for(let k=0;k<(j===2?5:4);k++){
        const u=-.225+k*(j===2?.094:.119),y=1.883-.153*j
        panel(m,sign,u,u+(j===2?.066:.081),y-.033,y+.032,.05,0xdfebe9)
      }
      continue
    }
    panel(m,sign,-.385,.385,1.438,2.398,.031,white)
    panel(m,sign,-.37,.37,1.456,2.38,.039,0x20518c)
    write?.(m,'P',(u,v)=>sign(u*.606,2.353-v*.657,.05),0xf1f0ea)
    panel(m,sign,-.37,.37,1.658,1.673,.05,white)
    if(x< -649)write?.(m,'单车停放点',(u,v)=>sign((u-2)*.133,1.636-v*.159,.056),white)
  }
  // The three open black uprights behind the cycle rail project at
  // x ≈ 90, 404 and 895 in the 1920 px still at 03:50.
  for(const x of [-652.26,-644.3,-636.31]){
    const d=9.317,b=p(x,d)
    g.block(b,.215,.112,3.22)
    if(!m)continue
    const dark=0x282825
    m.box(lift(b,.375),.215,.782,.112,dark)
    for(const u of [-.081,.081])m.box(p(x+u,d,1.974),.053,2.451,.112,dark)
    m.box(lift(b,3.198),.221,.206,.12,dark)
    m.box(p(x,d-.011,3.076),.083,.062,.082,0xbfbdb2)
  }
  bin(g,p(-664.751,4.597,.503))
  for(const [x,d,r,h] of forecourtTrees){
    const base=p(x,d,-.035),w=.089*r
    g.block(base,w,w,h*.696)
    if(!m||h>7)continue
    const tie=1.384+.028*Math.sin(x)
    m.pipe(lift(base,tie-.032),lift(base,tie+.047),w*.692,0x504438,7)
    for(let j=0;j<3;j++){
      const a=j*2.094+.82+.214*Math.cos(x),u=Math.sin(a),v=Math.cos(a)
      m.pipe(p(x+.58*u,d+.58*v,-.038),lift(base,tie),.026,0x645647,5)
    }
  }
}
function bin(g:Part,refuse:P){
  const {m}=g
  g.block(lift(refuse,-.54),.916,.508,1.078)
  if(!m)return
  m.box(refuse,.916,.508*2,.508,0xb5ab94)
  m.box(lift(refuse,.524),.963,.052,.533,0xd1c4af)
  m.box([refuse[0],refuse[1]+.163,refuse[2]+.267],.837,.185,.033,0x383f3e)
  for(const dx of [-.209,.209])m.box([refuse[0]+dx,refuse[1]-.158,refuse[2]+.266],.387,.422,.036,dx>0?0x38646c:0x4a504c)
}

// 04:04–04:05.5. Both the fire hydrant and sign are inside the grass
// verge. The plate faces riders approaching Hongze Road from the east.
function westernCrossing(s:SurfaceData,g:Part,write?:Write){
  const {m}=g
  const sign=apron(s,-741.84,.61),base=apron(s,-745.056,.325)
  g.block(sign,.084,.084,3.302)
  firePost(g,base)
  bin(g,apron(s,-736.422,1.663,.503))
  if(!m)return
  roots(s,m,westTree,5.915+.683*Math.cos(westTree))
  m.pipe(lift(sign,-.076),lift(sign,3.216),.039,0x86847a,9,true)
  const p:Face=(u,h,d)=>[sign[0]+d,sign[1]+h,sign[2]-u]
  const black=0x28251e,yellow=0xdea930
  m.box(p(0,2.8,.053),.027,.982,.812,0xa7a49a)
  panel(m,p,-.404,.404,2.311,3.289,.071,yellow)
  for(const y of [2.913,2.508]){
    m.tri(p(-.239,y,.075),p(.239,y,.075),p(0,y+.363,.075),black,105)
    m.tri(p(-.188,y+.03,.08),p(.188,y+.03,.08),p(0,y+.305,.08),yellow,105)
  }
  panel(m,p,-.08,.08,3.025,3.05,.088,black)
  panel(m,p,-.013,.013,2.961,3.105,.088,black)
  write?.(m,'慢',(u,v)=>p(u*.157,2.686-v*.155,.088),black)
  panel(m,p,-.314,.314,2.327,2.489,.078,black)
  panel(m,p,-.304,.304,2.337,2.479,.083,yellow)
  write?.(m,'减速慢行',(u,v)=>p((u-1.5)*.14,2.472-.124*v,.091),black)
}
function firePost(g:Part,base:P){
  const {m}=g
  g.block(base,.194,.17,.632)
  if(!m)return
  const red=0xab2333,iron=0x684442
  for(const [a,b,r,ink] of [[-.046,.061,.099,iron],[.054,.505,.079,red],[.065,.091,.098,0xcb3741],
    [.469,.511,.107,0xc83743],[.508,.535,.094,red],[.599,.638,.031,iron]]){
    m.pipe(lift(base,a),lift(base,b),r,ink,12,true)
  }
  const cap=(i:number,t:number):P=>{
    const r=.097*Math.cos(t),a=i*Math.PI/6
    return [base[0]+r*Math.cos(a),base[1]+.533+.076*Math.sin(t),base[2]+r*Math.sin(a)]
  }
  for(let i=0;i<12;i++){
    for(const v of [0,.423,.846])m.quad(cap(i,v),cap(i+1,v),cap(i+1,v+.423),cap(i,v+.423),red,105)
    if(i%2===0)m.pipe(lift(cap(i,0),-.023),lift(cap(i,0),-.014),.01,iron,6,true)
  }
  for(const [a,b] of [[0,1],[.857,-.515],[-.857,-.515]]){
    const q=(d:number):P=>[base[0]+a*d,base[1]+.379,base[2]+b*d]
    m.pipe(q(.057),q(.123),.056,red,9)
    m.pipe(q(.117),q(.137),.067,0xc73742,10,true)
    m.pipe(q(.135),q(.156),.04,red,8,true)
    m.pipe(q(.156),q(.172),.019,iron,6,true)
  }
}
function parkingStrip(s:SurfaceData,g:Part){
  const {m}=g,tyre=0x292d2f
  const colors=[0x484d50,0x789194,0x6f6c6b,0xe8e5da,0xc5c5bf,0x374247,0x996966]
  for(const [x,d,n] of [[-665.69,6.325,10],[-656.38,6.329,6],[-639.67,6.335,3],[-635.537,6.386,5],[-665.21,8.349,7],[-693.283,6.874,5]]){
    for(let j=0;j<n;j++){
      const u=x+j*.892,l=d+.041*Math.sin(4*j),sin=.187*Math.cos(u),cos=Math.sqrt(1-sin*sin)
      const a=apron(s,u-.502*sin,l-.502*cos),b=apron(s,u+.502*sin,l+.502*cos)
      const p=(r:number,t:number,h:number):P=>{
        const x=u+r*cos+t*sin
        return [x,mix(a[1],b[1],.5+t/1.004)+h,kerb(x)-l-t*cos+r*sin]
      }
      const ring=[p(-.216,-.663,-.02),p(.216,-.663,-.02),p(.216,.663,-.02),p(-.216,.663,-.02)]
      for(let k=0;k<4;k++)g.barrier(ring[k],ring[(k+1)%4],.968)
      if(!m)continue
      const hue=colors[(j*3+Math.round(l))%7]
      scooter(m,p,hue,j%4===1,j%5===0)
      m.beam(p(-.289,-.313,.988),p(.289,-.313,.988),.037,.039,tyre)
      m.beam(p(0,-.319,1),p(0,-.513,.218),.044,.043,tyre)
      m.beam(p(0,.502,.221),p(0,.264,.403),.044,.047,tyre)
      for(const t of [-.502,.502]){
        const f=(k:number,r:number,u:number)=>p(u,t+Math.sin(k*Math.PI/5)*r,.22+Math.cos(k*Math.PI/5)*r)
        for(let k=0;k<10;k++){
          m.quad(f(k,.22,-.056),f(k,.22,.056),f(k+1,.22,.056),f(k+1,.22,-.056),tyre)
          for(const w of [-.056,.056])m.quad(f(k,.22,w),f(k+1,.22,w),f(k+1,.146,w),f(k,.146,w),tyre)
          m.tri(f(k,.146,0),f(k+1,.146,0),p(0,t,.22),k%2?0x92918b:0x595b59)
        }
      }
      if(j%3!==1)for(const v of [-1,1]){
        m.pipe(p(v*.221,-.305,.988),p(v*.314,-.332,1.172),.011,shadow,4)
        m.beam(p(v*.258,-.342,1.182),p(v*.368,-.342,1.182),.04,.062,tyre)
      }
    }
  }
}

export function pavement(s:SurfaceData,x:number,z:number){
  if(x< -749||x> -609||z< -224||z> -133)return
  if(z> -161&&z>kerb(x)||z<=-161&&z> -192)return
  return s.levels(x,z).find(q=>q.id.startsWith('surface.hs2-food-')&&q.id.includes('-deck'))?.y
}

// Lower only the small bank between the Huashan sidewalk and the
// northeast plinth. The same-x section at x=-629.1 has a 0.95 m walk
// and a 1.55 m wall toe. Keep all roadway and gate samples untouched.
export function grade(x:number,z:number,old:number){
  if(x<=-650.2||x>=-621.1||z<=-206.8||z>=-186.1)return old
  const ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t)}
  if(x< -638.6){
    // The first stock tread starts at 2.027 m. Sink the soil beneath
    // the landing here so it cannot occlude that first 171 mm riser.
    const w=ease((5.55-Math.abs(x+644.59))/2.25)*ease((z+203.8)/3.51)*ease((-193.7-z)/2.73)
    return mix(old,Math.min(1.887,old),w)
  }
  const edge=-204.779+(x+630.293)*(x> -630.293?8.139/15.943:5.311/23.177)
  const d=z-edge
  if(d<=.482)return old
  const w=ease((x+638.6)/5.3)*ease((-621.1-x)/5.1)*ease((d-.482)/3.2)*ease((-186.1-z)/7.5)
  const bed=.855-.073*(x+629.1)+.024*d
  return mix(old,Math.max(old-.586,Math.min(old,bed)),w)
}

// Huashan Road, 03:33.5–03:35. Retain the surveyed seven window
// axes and the two openings by the central projection. Only the blind
// east gable lost its generic sashes. No roof or courtyard face moves.
function northWing(s:SurfaceData,g:Part){
  const m=g.m
  const e:Face=(u,h,d)=>[-629.1-u*.02439+d,h,-195.5+u]
  g.barrier(e(0,.54,.103),e(12.286,.54,.103),20.93)
  // Thin sheet awning below the balcony. Both the white post and
  // the top of the barred vent are visible in f0425, f0428 and f0429.
  const foot:P=[-625.26,s.height(-625.26,-185.9)-.052,-185.9]
  const head:P=[foot[0],3.76,foot[2]]
  g.block(foot,.234,.244,head[1]-foot[1])
  if(m){
    m.box(lift(foot,(head[1]-foot[1])/2),.234,head[1]-foot[1],.244,0xe3dfd5)
    m.box(lift(head,-.068),.309,.134,.312,white)
    const roof=(u:number,t:number):P=>[mix(-629.304,-625.054,t),mix(4.424,3.818,t),-195.5+u]
    m.quad(roof(8.056,0),roof(8.056,1),roof(11.204,1),roof(11.204,0),0xb8b7ae,105)
    for(const u of [8.056,9.6,11.204]){
      m.beam(lift(roof(u,0),-.04),lift(roof(u,1),-.04),.054,.084,0xd2d2c9)
      if(u!==9.6)m.beam(lift(head,-.279),lift(roof(u,.95),-.086),.041,.047,0xb0b7ac)
    }
    m.beam(lift(roof(8.056,1),-.019),lift(roof(11.204,1),-.019),.059,.069,white)
    panel(m,e,8.092,10.959,2.589,4.614,.141,0x344138)
    for(let i=0;i<20;i++){
      const u=8.136+i*.146
      panel(m,e,u-.014,u+.014,2.589,4.613,.193,0xa8aba0)
    }
    for(const y of [2.61,3.524,4.589])panel(m,e,8.084,10.971,y-.022,y+.022,.204,0xc0beb1)
  }
  const arc=[[-633.7,-179.5],[-631.9,-177.6],[-631.4,-175.6],[-631.3,-173.9],
    [-631.6,-171.9],[-632.8,-169.6],[-634,-168.4]]
  for(const j of [1,3,5]){
    const [u,z]=arc[j],x=u+.492,h=s.height(x,z)-.119,t=6.082
    g.block([x,h,z],.362,.356,t-h)
    m?.box([x,(t+h)/2,z],.362,t-h,.356,0xd8d7cc)
    m?.box([x,t-.143,z],.494,.259,.476,0xdedbd2)
  }
  if(!m)return
  // In f0426 the exposed base is about two fifths of the distance
  // from the ground to the pipe. It wraps beneath three barred bays.
  const plinth=2.493
  panel(m,e,0,12.286,.28,plinth,.109,stone,88)
  panel(m,e,0,12.286,plinth,21.85,.105,0xbd786d,106)
  strip(m,e,0,12.286,plinth,.081,.141,stone,88)
  panel(m,e,0,12.286,6.024,6.242,.14,0xa35f56,89)
  panel(m,e,0,12.286,5.332,5.518,.122,0xb56d62,106)
  for(let i=0;i<138;i++){
    const u=.023+.089*i
    panel(m,e,u,u+.006,5.332,5.518,.128,0xd09585,106)
  }
  cheek(m,e,12.286,.893,21.85,-.091,.114,red)
  for(const [a,b,c] of [[.289,plinth,stone],[plinth,21.85,red]]){
    m.quad(e(0,a,.108),e(0,a,-.151),e(0,b,-.151),e(0,b,.108),c,c===stone?88:106)
    m.quad(e(0,a,.108),north(-629.1,a,.153),north(-629.1,b,.153),e(0,b,.108),c,c===stone?88:106)
  }
  cooler(m,e,2.354,3.184,.155)
  // Thin shadow below the conduit, separate from the upright course.
  m.pipe(e(0,4.712,.19),e(12.251,4.712,.19),.042,0xe1d6c3,8)
  for(let j=0;j<8;j++)m.pipe(e(.304+j*1.651,4.712,.104),e(.304+j*1.651,4.712,.19),.034,0xc4bca9,6)
  for(const [u,h,v,t] of [[2.365,3.741,1.622,3.801],[1.622,3.801,1.492,3.911],
    [1.492,3.911,1.443,4.062],[1.443,4.062,1.443,5.554]])
    m.pipe(e(u,h,.286),e(v,t,.286),.019,0xcebda2,6)
  m.pipe(e(1.443,5.554,.105),e(1.443,5.554,.31),.056,0x766a59,7,true)
  m.pipe(e(0,4.712,.19),north(-629.1,4.712,.204),.038,0xcebda7,7)
  for(const x of [-629.1,-633.752,-638.131]){
    m.pipe(north(x,4.712,.204),north(x-.503,4.937,.241),.022,0xa0816d,6)
    m.pipe(north(x-.503,4.937,.241),north(x-3.62,4.937,.241),.022,0xa0816d,6)
    m.pipe(north(x-3.62,4.937,.241),north(x-3.62,5.155,.241),.022,0xac9179,6)
  }
  const n=north
  for(const [a,b,t] of [[-660.2,-646.784,3.446],[-642.186,-629.1,plinth]]){
    panel(m,n,a,b,.286,t,.153,stone,88)
    strip(m,n,a,b,t,.027,.175,stone,88)
    panel(m,n,a,b,t-.059,t,.175,0x878572)
    if(t===plinth)panel(m,n,a,b,t,6.091,.153,red,106)
  }
  for(let j=0;j<7;j++){
    const x=-631.61-4.347*j,u=x-2.1735
    if(j<6){
      if(j!==2&&j!==3){
        panel(m,n,u-.367,u+.367,2.317,21.436,.449,red,106)
        for(const k of [u-.367,u+.367])cheek(m,n,k,2.317,21.436,.021,.449,dark)
        panel(m,n,u-.376,u+.376,1.084,j<2?plinth:3.386,.452,stone,88)
        m.pipe(n(u+.521,2.136,.293),n(u+.521,21.438,.293),.038,0xd2c3ac,6)
      }
      if(j!==2&&j!==3)for(const y of [7.336,11.584,15.414])cooler(m,n,u-.494,y,.477)
      if(j===0||j===1||j===4||j===5){
        cooler(m,n,u,j===1?5.356:j===0?3.671:4.183,.463,.908,1.07)
        m.pipe(n(u-.326,3.391,.51),n(u-.326,6.304,.51),.024,0xcfbea4,6)
      }
    }
    if(j===3)continue
    for(let k=0;k<5;k++){
      const lo=j<3&&!k?plinth+.015:3.452+3.83*k
      panel(m,n,x-1.672,x+1.672,lo-.046,lo+2.298,.201,0x414941)
      panel(m,n,x-1.611,x+1.611,lo+.027,lo+2.242,.222,windows[(j+2*k+1)%6],6)
      for(const y of [lo+1.562,lo+2.243])panel(m,n,x-1.676,x+1.676,y,y+.052,.258,0x8d9e8f)
      for(const u of [x-1.114,x-.553,x+.553,x+1.114])
        panel(m,n,u-.019,u+.019,lo,lo+2.244,.257,0x8a9b8e)
      for(const u of [x-1.672,x+1.672])cheek(m,n,u,lo-.046,lo+2.298,.013,.201,0x754b42)
      strip(m,n,x-1.672,x+1.672,lo+2.298,.017,.203,0x704339)
      strip(m,n,x-1.685,x+1.685,lo-.046,.021,.314,0x99947f)
      if(!k&&j<3){
        for(let i=0;i<22;i++){
          const t=x-1.629+i*.155
          panel(m,n,t-.011,t+.011,lo-.017,lo+2.264,.313,0x46504a)
        }
        for(const h of [lo+.608,lo+1.556])
          panel(m,n,x-1.652,x+1.652,h,h+.021,.32,0x545f53)
      }
    }
  }
  // The curved bay to the left of the brick end is visible between
  // the parked cars. Fit its red aprons to the six existing WSP chords.
  for(let i=1;i<arc.length;i++){
    const [x,z]=arc[i-1],[X,Z]=arc[i]
    const chord:Face=(u,h,d)=>[mix(x,X,u)+d,h,mix(z,Z,u)]
    for(let k=1;k<=4;k++){
      const y=2.588+k*3.829
      panel(m,chord,0,1,y-.284,y+.914,.9,red,106)
      strip(m,chord,0,1,y-.284,.025,.92,0xbfbdb0)
      panel(m,chord,0,1,y-.406,y-.284,.92,0xcfc8bb)
      strip(m,chord,0,1,y+.914,.025,.909,0x9a806c)
      panel(m,chord,0,1,y+.929,y+3.384,.464,0x3c5350,6)
      panel(m,chord,0,.05,y+.919,y+3.394,.509,sash)
      panel(m,chord,0,1,y+2.621,y+2.674,.518,sash)
      if(i===1||i===arc.length-1){
        const end=i===1?0:1
        cheek(m,chord,end,y-.406,y+.914,-.056,.92,red)
        cheek(m,chord,end,y+.914,y+3.425,-.056,.472,dark)
      }
    }
  }
}

// Follow the inside edge of Huashan Road into the service court. The
// original entry steps finish at z=-198.22. Keep that landing exposed.
function serviceCourt(s:SurfaceData,g:Part,a:P,b:P){
  const m=g.m,x=(a[0]+b[0])*.5
  if(x> -625.72||x< -652.48)return
  const stop=(x:number)=>x> -629.02?-195.646:rear(x)-.022
  // The last step is skewed by 90 mm across its four metres. Meet it
  // beneath the nosing so no strip of the old lawn shows at the join.
  const toe=(x:number)=>-198.204+.0225*(x+646.59)
  const court=(x:number,z:number):P=>{
    const weight=clamp((4.76-Math.abs(x+644.59))/1.65)*clamp((z+201.73)/2.26)
    const offset=mix(.109,.149,clamp((toe(x)-z)/3.28))
    return [x,mix(s.height(x,z)+offset,2.027,weight),z]
  }
  const at=(p:P,t:number):P=>{
    const x=p[0]
    return court(x,mix(p[2],toe(x),t))
  }
  const rows=10
  for(let i=0;i<rows;i++){
    const l=at(a,i/rows),r=at(b,i/rows),u=at(a,(i+1)/rows),v=at(b,(i+1)/rows)
    const treePit=i<2&&(x> -638.73||x< -640.02&&x> -642.64||x< -648.91)
    const paved=x< -629.55||i<3
    const garden=treePit||!paved
    g.floor(l,r,v,u,garden?0x778747:i<3?0xa26e5d:0xac8c78,garden?4:89)
    if(!m)continue
    if(i===0){
      m.quad(a,b,r,l,0xa49c8f,88)
      m.beam(lift(l,-.017),lift(r,-.017),.143,.069,0xcac4b5)
    }
    if(treePit&&i===1)m.beam(u,v,.092,.061,stone)
    if(x> -626.8||x< -651.3){
      const [one,two]=x> -626.8?[l,u]:[r,v]
      m.quad(one,two,lift(two,-.252),lift(one,-.252),0x837e70,88)
    }
  }
  if(x< -641.45&&x> -647.76){
    const l=at(a,1),r=at(b,1)
    m?.quad(l,r,lift(r,-.288),lift(l,-.288),0x847566,88)
    return
  }
  const edge=(p:P,t:number):P=>{
    const x=p[0]
    return court(x,mix(toe(x),stop(x),t))
  }
  for(let k=0;k<4;k++){
    const l=edge(a,k/4),r=edge(b,k/4),u=edge(a,(k+1)/4),v=edge(b,(k+1)/4)
    g.floor(l,r,v,u,x> -629.55?0x778747:0x9d826c,x> -629.55?4:89)
  }
}

// The grey flags in f0418–0425 continue north beyond the first cut in
// hs2East.islandCurbs. Leave the art hall's bronze sign in its grass bed.
function palmWalk(s:SurfaceData,g:Part){
  const {m}=g,n=38
  const at=(i:number,t:number,h=0):P=>{
    const u=i/n,z=mix(-213.25,-248.65,u),x=mix(-599.284,-602.55,t)-.198*u
    const rise=mix(.102,.103,t)-.073*clamp((i-n+2)/2)
    return [x,s.height(x,z)+rise+h,z]
  }
  for(let i=0;i<n;i++){
    const a=at(i,0),b=at(i+1,0),c=at(i+1,1),d=at(i,1)
    g.floor(a,b,c,d,0xc2c1b8,88)
    if(!m)continue
    m.quad(b,a,lift(a,-.266),lift(b,-.266),0xaaa89c,84)
    m.quad(d,c,lift(c,-.341),lift(d,-.341),0x918b81,88)
    m.beam(lift(a,-.025),lift(b,-.025),.174,.074,0xe3ddce)
    m.beam(lift(d,-.021),lift(c,-.021),.117,.071,0xd8d3c6)
    const q=(j:number,t:number):P=>{
      const l=at(j,0),r=at(j,1)
      return [mix(l[0],r[0],t),mix(l[1],r[1],t)+.013,l[2]]
    }
    m.quad(q(i+1,.52),q(i,.52),q(i,.61),q(i+1,.61),0xcbb692,105)
    m.beam(lift(b,.001),lift(c,.001),.018,.008,0x77756d)
    if(i===n-1)m.quad(c,b,lift(b,-.341),lift(c,-.341),0x918b81,88)
  }
}
function huashanWalk(s:SurfaceData,g:Part,write?:Write){
  const {m}=g
  palmWalk(s,g)
  // First pairs are shared exactly with islandCurbs. The northern
  // pavement is a little wider where it turns into the palm avenue.
  const banks=[
    [[-613.038,-199.061,-614.35,-196.64],[-629.517,-207.341,-630.293,-204.779],
     [-653.06,-212.677,-653.47,-210.09],[-690.58,-213.956,-690.691,-211.428]],
    [[-609.37,-205.626,-610.883,-208.66],[-627.227,-214.192,-626.482,-216.694],
     [-651.963,-219.863,-651.437,-222.432],[-682.507,-220.919,-682.448,-223.526]]
  ]
  for(const bank of banks)for(let j=1;j<bank.length;j++){
    const a=bank[j-1],b=bank[j],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/1.12)
    const at=(i:number,v:number,h=0):P=>{
      const x=mix(mix(a[0],b[0],i/n),mix(a[2],b[2],i/n),v)
      const z=mix(mix(a[1],b[1],i/n),mix(a[3],b[3],i/n),v)
      return [x,s.height(x,z)+mix(.117,.103,v)+h,z]
    }
    for(let i=0;i<n;i++){
      const a=at(i,0),b=at(i+1,0),c=at(i+1,1),d=at(i,1)
      g.floor(a,b,c,d,i%2?0xb28676:0xae8172,89)
      if(bank===banks[0])serviceCourt(s,g,d,c)
      if(!m)continue
      m.quad(a,b,lift(b,-.265),lift(a,-.265),0xaba596,84)
      m.quad(c,d,lift(d,-.391),lift(c,-.391),0x87857c,84)
      m.beam(lift(a,-.025),lift(b,-.025),.174,.074,0xe3ddce)
      m.beam(lift(c,-.021),lift(d,-.021),.117,.071,0xd8d3c6)
      m.beam(a,d,.017,.009,0x827870)
    }
  }
  const point=(x:number,z:number,h=0):P=>[x,s.height(x,z)+h,z]
  // The pole foot, disc and hydrant are all tied to the northeast
  // corner in f0424–0429. Use the local lawn and sidewalk heights.
  firePost(g,point(-615.59,-191.8,-.064))
  for(const [x,z,flag] of [[-619.4,-199.51,0],[-633.81,-200.59,1]]){
    const b=point(x,z,flag?.129:.107)
    const high=flag?2.47:2.853
    g.block(b,.069,.074,high)
    if(!m)continue
    m.pipe(lift(b,-.128),lift(b,high),.031,0xb6bab1,8,true)
    const p:Face=flag?(u,y,d)=>[x-.327*u+.945*d,b[1]+y,z-.945*u-.327*d]:
      (u,y,d)=>[x+.177*u+.984*d,b[1]+y,z-.984*u+.177*d]
    if(!flag){
      panel(m,p,-.255,.255,2.254,2.559,.04,0x343835)
      panel(m,p,-.242,.242,2.267,2.546,.046,white)
      write?.(m,'消防通道',(u,v)=>p((u-1.5)*.114,2.532-.119*v,.054),0x262923)
      write?.(m,'禁止停车',(u,v)=>p((u-1.5)*.114,2.397-.119*v,.054),0x262923)
      panel(m,p,-.25,.25,2.562,3.008,.036,0xeeeede)
      m.pipe(p(0,2.782,.037),p(0,2.782,.047),.203,0xaa2330,24,true)
      m.pipe(p(0,2.782,.048),p(0,2.782,.054),.167,0x244882,24,true)
      for(const d of [-1,1])m.beam(p(-.122,2.782-.128*d,.063),p(.122,2.782+.128*d,.063),.015,.039,0xb42636)
    }else{
      // Charging point pictogram. The small lines below the icon
      // are not sufficiently legible to transcribe.
      panel(m,p,-.302,.302,1.705,2.549,.049,0x20538d)
      panel(m,p,-.126,.122,2.196,2.458,.057,white)
      panel(m,p,-.077,.015,2.224,2.403,.066,0x255788)
      panel(m,p,-.081,-.058,2.399,2.439,.068,0x255788)
      panel(m,p,-.011,.011,2.399,2.439,.068,0x255788)
      m.tri(p(-.02,2.246,.073),p(-.009,2.343,.073),p(-.056,2.324,.073),white,105)
      for(const [v,n] of [[1.793,5],[1.918,6],[2.049,3]])for(let i=0;i<n;i++){
        const t=(i-(n-1)/2)*(n===3?.119:.079)
        for(const y of [v,v+.025,v+.052])panel(m,p,t-.023,t+.022,y,y+.013,.064,0xd1dad8)
      }
    }
  }
  // Low steel rack in front of the original door canopy. The roof is
  // distinct from the doorway and the centre of the steps remains open.
  const lintel=4.52
  for(const x of [-650.734,-647.61,-641.648,-638.58]){
    const low=point(x,-200.82,.06),a=lift(low,lintel-low[1])
    g.block(low,.074,.074,a[1]-low[1])
    if(!m)continue
    m.pipe(low,a,.041,0xbdbab1,7)
    for(const t of [-1,1])m.beam(lift(a,-.463),[x+t*.537,a[1],a[2]],.046,.044,0xd5d2c8)
    m.beam([x,a[1],-201.29],[x,a[1],-199.154],.052,.059,0x777872)
  }
  if(!m)return
  m.box([-644.657,lintel+.061,-200.223],13.54,.071,2.15,0x7f7e71)
  m.box([-644.657,lintel+.047,-201.341],13.568,.113,.091,0x6d6256)
  m.box([-644.657,lintel+.034,-199.134],13.568,.092,.056,0x948473)
  for(let j=0;j<26;j++){
    const z=-193.72+j*.351
    m.plant(point(-627.413+.166*Math.cos(j),z,-.031),.932+.17*m.rand(),3)
  }
  for(let j=0;j<18;j++){
    const x=-639.936+j*.557
    m.plant(point(x,-203.043+(x+639.936)*.21,-.045),.738+.14*m.rand(),2)
  }
}

export function build(s:SurfaceData,lot:Lots,place?:Place,write?:Write){
  const mounted=s.layers?.cuts?.sites.some(c=>c.asset==='hs037')
  if(!mounted){
    const main=site(lot([centre,8,-154],'食品学院 · 黄河西路南立面'),place)
    for(const side of [-1,1])elevation(main,side,write)
    entrance(main,write)
    if(main.m)eaves(main.m,write)
    stair(main)
    main.finish('south')
  }
  const court=site(lot([centre,4,-146],'食品学院 · 门前单车带和座椅'),place)
  furnishings(s,court,write)
  parkingStrip(s,court)
  court.finish('forecourt')
  const back=site(lot([-650,4,-197],'华山路 · 食品学院北翼和路口红砖步道'),place)
  if(!mounted)northWing(s,back)
  huashanWalk(s,back,write)
  back.finish('north')
  for(const [a,b,id] of [[-748.6,centre,'west'],[centre,-612.2,'east']] as const){
    const path=site(lot([(a+b)/2,3,-142],'黄河西路 · 食品学院步道'),place)
    walk(s,path,a,b)
    if(a<centre){
      westernCrossing(s,path,write)
    }
    // f0469–0474. The last two stones bracket the walk to the door.
    // Seat their collision and the visible bases on the same blended
    // pavement as the walk, including the installed HS-037 apron.
    for(const x of [-684.62,-682.64,-680.66,-678.68,-676.79,-675.29,-671.65])
      if(x>=a&&x<b)ball(path,entryPaving(s,x,1.49,!!mounted))
    path.finish(id)
  }
}
