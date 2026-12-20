// SPDX-License-Identifier: MIT
import sweep from '../../content/hairstyles/sweep.json'
import fringe from '../../content/hairstyles/fringe.json'
import crop from '../../content/hairstyles/crop.json'
import wave from '../../content/hairstyles/wave.json'
import part from '../../content/hairstyles/part.json'
import quiff from '../../content/hairstyles/quiff.json'
import curtain from '../../content/hairstyles/curtain.json'
import fade from '../../content/hairstyles/fade.json'
import {ramp} from './surface'
import type {Pin,Trace} from './tress'

/** Per haircut. Counts cover the swept volumes only, excluding the shared
 * scalp and facial mesh. The two tessellations are checked independently. */
export const cutLimits=Object.freeze({locks:108,pins:11,fine:24000,coarse:11000})
type Strand={id:string;seed:number;bias:number;pins:Pin[]}
const name=/^[a-z][a-z0-9-]{0,39}$/
function fields(value:unknown,allowed:string[]):value is Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value))return false
  const proto=Object.getPrototypeOf(value)
  if(proto!==Object.prototype&&proto!==null)return false
  return Reflect.ownKeys(value).length===allowed.length&&allowed.every(k=>plain(value,k))
}
function plain(value:object,key:string|number){
  const desc=Object.getOwnPropertyDescriptor(value,key)
  return desc?.enumerable&&'value' in desc
}
function list(v:unknown,min:number,max:number):v is unknown[]{
  if(!Array.isArray(v)||v.length<min||v.length>max||Object.getPrototypeOf(v)!==Array.prototype||
    Reflect.ownKeys(v).length!==v.length+1)return false
  for(let i=0;i<v.length;i++)if(!plain(v,i))return false
  return true
}
function within(n:unknown,low:number,high:number):n is number{
  return typeof n==='number'&&n>=low&&n<=high
}
function pin(v:unknown):v is Pin{
  return list(v,5,5)&&within(v[0],-135,135)&&within(v[1],-130,169)&&
    within(v[2],-220,80)&&within(v[3],0,29)&&within(v[4],0,23)
}

/** Validate a JSON document once, before allocating any geometry. Units
 * match metric(...,source). A named strand can be reviewed or moved in isolation. */
export function readCut(doc:unknown,expected?:1|3){
  if(!fields(doc,['schema','id','source','unit','locks'])||doc.schema!==1||(doc.source!==1&&doc.source!==3)||doc.unit!=='mm'||
    typeof doc.id!=='string'||!name.test(doc.id)||!list(doc.locks,1,cutLimits.locks))throw Error('发型格式或发束数量有误')
  if(expected!==undefined&&doc.source!==expected)throw Error(doc.id+' 标准头型与注册不符')
  const locks:Strand[]=[],seen=new Set<string>()
  let fine=0,coarse=0
  for(const [i,s] of doc.locks.entries()){
    if(!fields(s,['id','seed','bias','pins'])||typeof s.id!=='string'||!name.test(s.id)||seen.has(s.id)||
      !within(s.seed,-64,64)||!within(s.bias,-1,1)||!list(s.pins,4,cutLimits.pins))throw Error(doc.id+' 第 '+(i+1)+' 束格式或编号有误')
    seen.add(s.id)
    const pins:Pin[]=[]
    let width=0
    for(const [j,p] of s.pins.entries()){
      if(!pin(p)||(j===s.pins.length-1?p[3]!==0||p[4]!==0:p[3]<=0||p[4]<=0))
        throw Error(s.id+' 第 '+(j+1)+' 点位置或半径有误')
      const a=pins[j-1]
      if(a&&!within(Math.hypot(a[0]-p[0],a[1]-p[1],a[2]-p[2]),.5,100))
        throw Error(s.id+' 的相邻控制点重复或跨距过大')
      width=Math.max(width,p[3])
      pins.push([...p])
      Object.freeze(pins[j])
    }
    // Source registration scales and edge subdivisions must match groomPath.
    const px=width*(doc.source===3?2.07:2.11),n=pins.length-1
    fine+=n*(px<5.8?32:60)
    coarse+=n*(px<5.8?0:px<24?20:28)
    if(fine>cutLimits.fine||coarse>cutLimits.coarse)throw Error(doc.id+' 超出发束三角面预算')
    Object.freeze(pins)
    locks.push({id:s.id,seed:s.seed,bias:s.bias,pins})
  }
  return {id:doc.id,source:doc.source,stats:{locks:locks.length,fine,coarse},
    draw(lock:Trace){for(const s of locks)lock(s.pins,s.seed,s.bias)}}
}
const cuts={sweep:readCut(sweep,1),fringe:readCut(fringe,1),crop:readCut(crop,3),wave:readCut(wave,1),
  part:readCut(part,1),quiff:readCut(quiff,3),curtain:readCut(curtain,1),fade:readCut(fade,3)}
for(const [id,cut] of Object.entries(cuts)){
  if(id!==cut.id)throw Error('发型文件编号与注册名不符 '+id)
}
export function drawCut(style:keyof typeof cuts,lock:Trace){
  cuts[style].draw(lock)
}

/** Reserve room for the loose layers before fitting the cap to each skull.
 * Pull the nape in and trim the temples above the ears. Pass only tag 3
 * positions from the unraised shell, before the character's own scalp fit. */
export function seatCap(style:Exclude<keyof typeof cuts,'fringe'|'sweep'>,q:[number,number,number]){
  const [x,y,z]=q,short=style==='crop'||style==='quiff'||style==='fade'
  const rear=ramp(z,-88,-166)*ramp(y,111,50)
  q[2]+=rear*(short?16+12*ramp(y,16,-52):9+13*ramp(y,7,-50))
  if(short){
    q[1]+=11*ramp(y,-51,-91)*ramp(z,-61,-99)-10*ramp(y,75,130)
    q[2]-=6*ramp(z,-16,23)*ramp(y,23,62)*ramp(y,122,90)
  }
  const nape=ramp(z,-90,-119)*ramp(y,-51,-77)
  q[2]-=2*nape
  q[1]+=nape*(.7+1.1*Math.sin((x+4)*.37))
  q[1]+=5*ramp(z,-39,-68)*ramp(z,-115,-92)*ramp(y,38,-3)
  q[1]+=10*ramp(Math.abs(x),34,54)*ramp(z,-37,5)*ramp(y,0,27)*ramp(y,68,37)
  q[0]-=Math.sign(x)*(short?11:5)*ramp(Math.abs(x),49,84)*ramp(y,-6,38)

  if(style==='quiff'||style==='part'||style==='fade'){
    // Tighten the temple and clear the ear without moving the rim off the skin.
    const fade=style==='fade'
    q[0]-=Math.sign(x)*(fade?7:3)*ramp(Math.abs(x),54,88)*ramp(y,4,37)
    q[2]+=(fade?9:3)*rear*ramp(y,-70,-28)
    q[1]+=ramp(z,-26,-61)*ramp(y,35,-8)*(fade?8:3)
    if(fade)fitFade(q,x,y,z)
  }
}

function fitFade(q:[number,number,number],x:number,y:number,z:number){
  // Keep a few mm of clearance over the convex skull, especially where
  // the rear of the head rotates away from the partially skinned neck.
  const side=ramp(Math.abs(x),53,88)
  q[0]+=Math.sign(x)*4.3*side*ramp(y,18,48)
  q[1]-=2.8*ramp(y,51,125)
  q[2]-=2.8*ramp(z,-62,-113)*ramp(y,27,72)
  q[2]-=5.5*ramp(z,-106,-144)*ramp(y,24,-5)*ramp(y,-64,-36)
  // Shallow temple corners and an almost straight, brushed-up front.
  q[1]+=4*ramp(z,-15,15)*ramp(y,109,45)-17*ramp(z,-15,8)*ramp(y,107,52)*ramp(Math.abs(x),53,1)
  q[2]-=7*ramp(z,-18,26)*ramp(y,28,62)
  q[2]+=9*ramp(z,-11,25)*ramp(y,99,62)*ramp(Math.abs(x),70,6)
  // Tuck the rim into the head below the last visible stubble.
  q[0]*=1-.127*ramp(z,-75,-110)*ramp(y,-16,-52)
  q[0]*=1-.15*ramp(y,17,-10)*ramp(z,-105,-40)
  q[2]+=11*ramp(z,-95,-140)*ramp(y,-28,-61)
}

/** Coordinates in neutral head space keep the temple fade and the
 * lower neckline aligned on all head sizes. Never colour the loose locks. */
export function taperHair(values:Float32Array,points:number[],chart:number[],headSize:number,normals?:{[key:number]:number}){
  for(let i=0;i<values.length&&chart[4*i+3]===3;i++){
    const j=3*i,y=points[j+1]/headSize,z=(points[j+2]+74)/headSize-74
    const back=ramp(z,-84,-159)
    const skin=1-ramp(y,10-20*back,60-28*back)
    // Positive even at the crown, marking a short cut whose coarse cap
    // must remain intact when hairLod reduces the other strips.
    values[i]=.001+.999*skin*ramp(z,3,-28)
    if(!normals||values[i]<=.32||z>=-55)continue

    // The rim curves back inside the skull. Its geometric normal points
    // down or even forward, creating a dark seam on exposed skin. Follow
    // the nape of the neutral cage as it rounds out into the neck.
    const a=ramp(values[i],.32,.98)*ramp(z,-55,-92)
    const ny=-.565*ramp(y,24,-32)*(1-.7*ramp(y,-35,-72))
    const nx=points[j]/headSize*1.1,nz=z+62
    const radial=Math.sqrt(1-ny*ny)/(Math.hypot(nx,nz)||1)
    const x=normals[j]*(1-a)+nx*radial*a
    const up=normals[j+1]*(1-a)+ny*a
    const rear=normals[j+2]*(1-a)+nz*radial*a
    const length=Math.hypot(x,up,rear)
    if(length>1e-6){
      normals[j]=x/length
      normals[j+1]=up/length
      normals[j+2]=rear/length
    }
  }
}

/** Applied inside wsHair. Noise is attached to the scalp, not the camera.
 * The offline albedo pass shares this code and the same cavity attribute. */
export const fadeShade=/* glsl */`
  if(tag<3.5&&vCavity>0.){
    vec2 stubble=vec2(p.x*1.02-.64*p.z,p.y*.63+.73*p.z);
    vec2 filaments=vec2(p.x*1.29-p.z*.61,p.z*.34-p.y*.48);
    float detail=wsWash(filaments);
    float crisp=1.-smoothstep(.62,2.8,max(fwidth(filaments.x),fwidth(filaments.y)));
    float grain=wsWash(stubble)-.5;
    float t=clamp(vCavity+.24*grain*crisp,0.,1.);
    color+=vec3(.11)*(detail-.48)*crisp*(1.-vCavity);
    color=mix(color,complexion,min(1.,vCavity*(.67+.38*t)));
  }
`
