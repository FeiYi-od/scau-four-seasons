// SPDX-License-Identifier: MIT
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {rounded} from '../art/moulding'
import type {Entity,Vec} from '../../content/schema'
import {angle,attractIndex,tunes,type Song} from '../../systems/rhythm/songs'
import type {Deck} from '../../systems/rhythm/session'
import {paper,sleeve,tau} from './ink'
import {badge,door,glowTexture,hardware,lacquer,lightbox,speaker,wing} from './decals'
import {face} from './face'

const enamel='#f4f7f2',dark='#172336',rubber='#0f1629',silver='#b3c5d8',carbon='#263b50'
const color=['#38fbea','#ff805f']
const pitch=-.075
const centre=(side:number):Vec=>[side?.521:-.521,.152,.364]
const texture=(art:HTMLCanvasElement)=>{
  const tex=new T.CanvasTexture(art)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}
const display=(art:HTMLCanvasElement)=>new T.MeshBasicMaterial({map:texture(art),toneMapped:false})
const covers=new Map<Song,HTMLCanvasElement>()
function cover(song:Song){
  let art=covers.get(song)
  if(!art){art=sleeve(song);covers.set(song,art)}
  return art
}
function join(parts:T.BufferGeometry[]){
  const g=mergeGeometries(parts)
  for(const p of parts)p.dispose()
  return g
}
// Model the eight actuators as solid rounded sectors. Faces and legends
// share one UV space with the glass but sit 14 mm above it.
function controlFace(){
  const parts:T.BufferGeometry[]=[new T.CircleGeometry(.365,128)]
  const walls:T.BufferGeometry[]=[]
  for(let i=0;i<8;i++){
    const mid=-angle(i),r0=.38,r1=.479,pad=Math.PI/8-.022
    const a=mid-pad,b=mid+pad
    const s=new T.Shape()
    s.absarc(0,0,r1,a,b,false)
    s.absarc(0,0,r0,b,a,true);s.closePath()
    const key=new T.ExtrudeGeometry(s,{depth:.019,curveSegments:10,bevelEnabled:true,bevelSize:.0035,bevelThickness:.004,bevelSegments:2})
    const {position:p,normal:n}=key.attributes,points:number[]=[],edges:number[]=[],normals:number[]=[]
    for(let j=0;j<p.count;j++){
      const corner=j-j%3,front=n.getZ(corner)>.999&&p.getZ(corner)>.018
      ;(front?points:edges).push(p.getX(j),p.getY(j),p.getZ(j)-.009)
      if(!front)normals.push(n.getX(j),n.getY(j),n.getZ(j))
    }
    const cap=new T.BufferGeometry(),edge=new T.BufferGeometry()
    cap.setAttribute('position',new T.Float32BufferAttribute(points,3))
    edge.setAttribute('position',new T.Float32BufferAttribute(edges,3))
    edge.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    parts.push(cap);walls.push(edge)
    key.dispose()
  }
  const disk=parts.shift()!
  const screen=disk.toNonIndexed()
  disk.dispose()
  screen.deleteAttribute('uv');screen.deleteAttribute('normal')
  parts.push(screen)
  const combined=join(parts),p=combined.attributes.position,uv=new Float32Array(p.count*2)
  combined.computeVertexNormals()
  for(let i=0;i<p.count;i++){uv[2*i]=p.getX(i)+.5;uv[2*i+1]=p.getY(i)+.5}
  combined.setAttribute('uv',new T.BufferAttribute(uv,2))
  return {front:combined,walls:join(walls)}
}

export class CabinetArt{
  readonly root=new T.Group()
  readonly screens:T.Mesh[]=[]
  private films:{ink:CanvasRenderingContext2D;tex:T.Texture;revision:string;full:boolean}[]=[]
  constructor(public e:Entity,private compact:boolean){
    const root=this.root
    root.name=e.id
    root.position.fromArray(e.p);root.rotation.y=e.yaw??0
    const shell:T.BufferGeometry[]=[],lights:T.BufferGeometry[]=[]
    const batch=(g:T.BufferGeometry,tint:string,at:Vec,rot:Vec=[0,0,0],led=false)=>{
      g.clearGroups();g.rotateX(rot[0]);g.rotateY(rot[1]);g.rotateZ(rot[2]);g.translate(...at)
      const m=g.index?g.toNonIndexed():g
      if(m!==g)g.dispose()
      m.deleteAttribute('uv')
      const {position:p}=m.attributes,paint=new T.Color(tint),rgb=new Float32Array(p.count*3)
      for(let i=0;i<p.count;i++)paint.toArray(rgb,3*i)
      m.setAttribute('color',new T.BufferAttribute(rgb,3))
      ;(led?lights:shell).push(m)
    }
    const box=(w:number,h:number,d:number,x:number,y:number,z:number,paint:string,r=.01,led=false,turn=0)=>
      batch(rounded([w,h,d],r,r>.025?2:1),paint,[x,y,z],[turn,0,0],led)
    const panel=(mat:T.MeshBasicMaterial,w:number,h:number,x:number,y:number,z:number,rx=0,ry=0,round=false)=>{
      const mesh=new T.Mesh(round?new T.CircleGeometry(w*.5,64):new T.PlaneGeometry(w,h),mat)
      mesh.position.set(x,y,z);mesh.rotation.set(rx,ry,0);root.add(mesh);return mesh
    }
    const grille=display(speaker()),print=display(door()),back=display(hardware()),sidePrint=display(wing())
    const {front,walls}=controlFace()
    // Feet, toe-kick, shelves, twin filter housings and structural frame.
    box(2.004,1.92,.646,0,-.05,-.129,dark,.064)
    box(2.04,.12,.756,0,-1.019,-.043,rubber,.033)
    box(2.069,.042,.768,0,-.978,-.044,silver)
    box(.044,1.82,.716,0,-.032,-.075,'#23364c')
    box(.009,.884,.01,0,-.503,.31,silver,.002)
    for(const i of [0,1]){
      const side=i?1:-1,x=side*.521,v=color[i]
      const [mx,my,mz]=centre(i)
      for(const u of [-1,1])for(const depth of [-.318,.245])
        box(.091,.067,.084,x+u*.396,-1.076,depth,carbon)
      box(.989,.697,.744,x,-.622,-.01,enamel,.051)
      box(.954,.091,.071,x,-.907,.351,dark,.012)
      box(.882,.012,.015,x,-.903,.391,v,.004,true)
      box(.903,.503,.02,x,-.593,.364,silver,.01)
      box(.883,.484,.018,x,-.593,.377,carbon,.008)
      panel(print,.858,.457,x,-.592,.387)
      panel(back,.366,.366,x,-.556,-.455,0,Math.PI)
      box(.965,1.169,.42,x,.251,.058,enamel,.089)
      box(.946,.964,.38,x,.196,.084,carbon,.1)
      for(const edge of [-1,1]){
        box(.022,.5,.045,x+edge*.475,-.611,.325,carbon,.007)
        box(.016,.43,.012,x+edge*.475,-.604,.352,v,.005,true)
        for(const y of [-.796,-.416])box(.022,.013,.011,x+edge*.417,y,.389,silver,.003)
      }
      // An angled service shelf, status display and physical reader.
      box(.967,.126,.176,x,-.319,.326,rubber,.024,false,-.16)
      box(.976,.022,.142,x,-.371,.355,silver,.009)
      box(.891,.009,.012,x,-.38,.428,v,.003,true)
      box(.301,.084,.038,x,-.316,.423,carbon)
      panel(display(badge(i)),.29,.0725,x,-.314,.444,-.12)
      for(const u of [-1,1]){
        box(.154,.066,.023,x+u*.292,-.311,.417,carbon,.017)
        box(.134,.042,.015,x+u*.292,-.312,.431,enamel,.011)
        box(.094,.013,.008,x+u*.292,-.312,.442,dark,.003)
        box(.068,.005,.005,x+u*.292,-.314,.447,v,.002,true)
      }
      // Luminescent rings inset into the actual lacquered shell.
      const axis:Vec=[mx,my,mz]
      const round=(r:number,z:number,d:number,paint:string,lit=false)=>{
        const g=new T.CylinderGeometry(r,r,d,112).rotateX(Math.PI/2).translate(0,0,z)
        batch(g,paint,axis,[pitch,0,0],lit)
      }
      const torus=(r:number,z:number,d:number,paint:string,lit=false)=>
        batch(new T.TorusGeometry(r,d,7,120).translate(0,0,z),paint,axis,[pitch,0,0],lit)
      round(.508,-.087,.139,enamel)
      round(.499,-.044,.064,dark)
      torus(.499,-.013,.008,silver);torus(.489,-.002,.008,v,true)
      torus(.482,-.007,.004,rubber);torus(.369,-.003,.007,silver)
      torus(.375,.001,.003,'#effffa',true)
      batch(walls.clone(),'#cfdeeb',axis,[pitch,0,0])
      const ink=paper(512),mat=display(ink.canvas)
      const mesh=new T.Mesh(front,mat)
      mesh.name='Ripple.'+(i?'R':'L');mesh.position.set(...axis);mesh.rotation.x=pitch
      root.add(mesh)
      this.films.push({ink,tex:mat.map!,revision:'',full:false})
      this.screens.push(mesh)
      const glow=display(glowTexture('halo'))
      glow.transparent=true;glow.depthWrite=false;glow.blending=T.AdditiveBlending;glow.opacity=.19
      glow.color.set(v)
      panel(glow,1.24,1.24,mx,my,mz+.026,pitch)
      // A pair of two-way speakers recessed under the illuminated canopy.
      for(const u of [-1,1]){
        const ox=x+.338*u
        box(.217,.22,.152,ox,.666,.244,dark,.052)
        batch(new T.CylinderGeometry(.096,.099,.024,48).rotateX(Math.PI/2),silver,[ox,.665,.321])
        batch(new T.TorusGeometry(.085,.005,6,54),v,[ox,.665,.339],[0,0,0],true)
        panel(grille,.157,.157,ox,.665,.342,0,0,true)
      }
      box(.829,.06,.246,x,.788,.125,rubber,.018)
      box(.57,.023,.058,x,.818,.321,v,.009,true)
      const edge=side*1.02
      box(.09,1.856,.684,edge,-.021,-.073,enamel,.04)
      box(.052,1.66,.266,edge,.025,.192,carbon,.025)
      box(.026,1.522,.02,edge,.025,.333,v,.007,true)
      panel(sidePrint,.34,1.694,side*1.0665,-.019,.059,0,side*Math.PI/2)
      box(.014,1.682,.024,side*1.064,-.018,-.144,v,.006,true)
      box(.014,1.682,.041,side*1.064,-.018,-.188,carbon,.006)
      box(.023,.817,.028,x,-.145,-.455,carbon,.005)
    }
    walls.dispose()
    box(2.111,.374,.427,0,.914,.083,dark,.054)
    box(2.09,.349,.04,0,.916,.295,silver,.019)
    box(2.066,.335,.028,0,.916,.321,'#152543',.013)
    panel(display(lightbox()),2.02,.315,0,.916,.337)
    box(1.953,.012,.055,0,1.091,.291,'#d3fbff',.005,true)
    box(1.945,.011,.035,0,.74,.32,'#c0faff',.004,true)
    const cast=new T.Mesh(join(shell),new T.MeshMatcapMaterial({matcap:texture(lacquer()),vertexColors:true,toneMapped:false}))
    cast.castShadow=true
    cast.name='Ripple.Chassis'
    root.add(cast,new T.Mesh(join(lights),new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})))
    // A contact strip and two light pools fade out on the existing tiles.
    const shade=display(glowTexture('shade'))
    shade.transparent=true;shade.opacity=.52;shade.depthWrite=false
    panel(shade,2.47,1.25,0,-1.104,0,-Math.PI/2)
    const pool=display(glowTexture('pool'))
    pool.transparent=true;pool.blending=T.AdditiveBlending;pool.depthWrite=false;pool.opacity=.32
    panel(pool,2.89,.99,0,-1.102,.43,-Math.PI/2)
  }
  draw(tick:number,session?:Deck,record?:(id:Song)=>number,pad=false){
    this.films.forEach((f,i)=>{
      const selected=session?.id===this.e.id&&session.side===i?session:undefined
      const song=selected?selected.songs[selected.index]:this.e.rhythm!.songs[attractIndex(i,this.e.rhythm!.songs.length)]
      const full=!!selected
      const dim=!!session&&!selected
      const stamp=selected?[song,selected.round&&!selected.round.finished&&!selected.round.paused?tick:
        selected.round?.finished??selected.round?.paused??Math.floor(tick/3),pad,record?.(song),
        !!selected.round?.paused,!!selected.round?.finished].join(':'):song+(dim?':dim':':idle:'+Math.floor(tick/14))
      if(f.revision===stamp)return
      if(f.full!==full){
        f.full=full
        // A texture whose storage dimensions change must be reallocated.
        f.tex.dispose()
        f.ink=paper(full?(this.compact?768:1024):512)
        f.tex.image=f.ink.canvas
      }
      f.revision=stamp
      face(f.ink,cover(song),tunes[song],i,tick,selected,record?.(song),pad)
      if(dim){
        f.ink.fillStyle='#071b399e'
        f.ink.fillRect(-500,-500,1000,1000)
      }
      f.tex.needsUpdate=true
    })
  }
  dispose(){
    const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>()
    this.root.traverse(o=>{if(o instanceof T.Mesh){geometries.add(o.geometry);materials.add(o.material)}})
    geometries.forEach(g=>g.dispose())
    materials.forEach(m=>{if('map' in m&&m.map instanceof T.Texture)m.map.dispose()
      if(m instanceof T.MeshMatcapMaterial)m.matcap?.dispose()
      m.dispose()})
    this.root.removeFromParent()
  }
}
