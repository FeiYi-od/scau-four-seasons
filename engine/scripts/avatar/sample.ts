// SPDX-License-Identifier: MIT
// Original "Sundial" field courier, built entirely from lofted profiles.
// The fixture deliberately has horizontal arms and no engine-specific data.
import {Matrix4,Vector3} from 'three'
import {Tailor,type Point} from '../../src/view/avatar/geometry'

type Layout='mixamo'|'vrm'|'rigid'|'standard'|'blender'
const ink=0x172735,moss=0x43515c,fog=0xf1eddb,gold=0xffb338,saffron=0xf37922,ice=0x62e9d7
export function sample(layout:Layout='mixamo'){
  const rigid=layout==='rigid'
  const v:number[]=[],n:number[]=[],c:number[]=[],faces:number[]=[],joints:number[]=[],inv:number[]=[],weights:number[]=[]
  const nodes:{name:string;translation:Point;children:number[]}[]=[],origins:Vector3[]=[]
  const labels:Record<string,{node:number}>={}
  function joint(mix:string,id:string,vrm:string,base:Point,parent:number,angle:number,draw:(m:Tailor)=>void){
    const idx=nodes.length
    const origin=new Vector3(...base),local=origin.clone()
    if(parent>=0){nodes[parent].children.push(idx);local.sub(origins[parent])}
    const blender=id.replace(/^arm([LR])$/,'upper_arm.$1').replace(/^sleeve([LR])$/,'forearm.$1')
      .replace(/^(foot|hand|shin|thigh)([LR])$/,'$1.$2')
    const name=layout==='blender'?blender:layout==='standard'?id:layout==='vrm'?'joint'+idx:'mixamorig:'+mix
    nodes.push({name,translation:local.toArray(),children:[]})
    labels[vrm]={node:idx}
    origins.push(origin)
    inv.push(...new Matrix4().makeTranslation(-base[0],-base[1],-base[2]).elements)
    const m=new Tailor()
    draw(m)
    const g=m.build().rotateZ(angle).translate(...base)
    const first=v.length/3
    for(const f of g.index!.array)faces.push(f+first)
    v.push(...g.attributes.position.array);n.push(...g.attributes.normal.array)
    const tint=g.attributes.color
    for(let i=0;i<tint.count;i++)c.push(Math.round(255*tint.getX(i)),Math.round(255*tint.getY(i)),Math.round(255*tint.getZ(i)),255)
    for(let i=0;i<g.attributes.position.count;i++){joints.push(idx,0,0,0);weights.push(255,0,0,0)}
    g.dispose()
    return idx
  }
  const hips=joint('Hips','hip','hips',[0,.9,0],-1,0,m=>{
    m.loft([[-.083,.127,.096],[-.062,.165,.104],[.074,.168,.104],[.094,.16,.094]],ink,14,.64)
    m.block([0,.062,-.109],[.076,.05,.018],gold)
  })
  const body=joint('Spine2','thorax','chest',[0,1.154,0],hips,0,m=>{
    m.loft([[-.204,.15,.108],[-.184,.18,.125],[-.148,.18,.128],[-.142,.18,.124],[-.119,.173,.125],
      [.024,.177,.139],[.04,.177,.139],[.146,.202,.143],[.202,.199,.135],[.237,.154,.108],[.252,.075,.069]],i=>i<3?ink:i<5?saffron:i<8?gold:fog,18,.76)
    m.cord([[0,-.147,-.131],[0,.019,-.143],[0,.147,-.147],[0,.202,-.141],[0,.244,-.096]],.005,ink)
    m.block([-.087,.091,-.14],[.081,.046,.015],ink)
    m.block([-.087,.091,-.15],[.041,.009,.007],ice)
    m.block([0,.037,.165],[.276,.31,.113],moss,.038)
    m.block([0,.067,.222],[.248,.205,.034],ink,.022)
    m.block([0,.072,.238],[.054,.131,.013],gold)
    m.oval([0,.006,.243],[.027,.027,.007],fog)
    for(const s of [-1,1])m.block([.099*s,-.06,.226],[.018,.14,.021],fog)
  })
  const neck=joint('Neck','neck','neck',[0,1.456,0],body,0,m=>{
    m.loft([[-.085,.123,.107],[-.055,.139,.119],[.009,.136,.122],[.027,.098,.093]],saffron,18)
    m.oval([0,.018,0],[.096,.14,.09],ink)
  })
  joint('Head','head','head',[0,1.55,0],neck,0,m=>{
    m.loft([[-.068,.074,.077],[-.059,.124,.128],[-.021,.144,.145],[.107,.153,.154],[.146,.153,.143],
      [.178,.121,.122],[.205,.081,.088],[.21,.016,.018]],i=>i<2?ink:i<4?gold:fog,24,.75)
    m.loft([[-.022,.089,.023,-.139],[-.013,.123,.039,-.135],[.026,.146,.049,-.13],
      [.096,.144,.055,-.129],[.118,.112,.036,-.14],[.119,.093,.019,-.142]],ink,20,.66)
    for(const s of [-1,1]){
      m.oval([.057*s,.048,-.181],[.012,.03,.008],ice,10)
      m.oval([.145*s,.055,-.028],[.023,.049,.046],saffron,12)
    }
  })
  for(const s of [-1,1]){
    const k=s<0?'L':'R',w=s<0?'Left':'Right',z=s<0?'left':'right'
    const thigh=joint(w+'UpLeg','thigh'+k,z+'UpperLeg',[.098*s,.892,0],hips,0,m=>{
      m.loft([[-.438,.062,.057],[-.379,.074,.074],[-.22,.078,.087],[-.04,.088,.102],[.033,.081,.084]],moss)
      m.block([s*.076,-.156,.006],[.025,.117,.115],ink,.008)
      m.block([s*.085,-.12,.006],[.016,.019,.097],saffron)
    })
    const shin=joint(w+'Leg','shin'+k,z+'LowerLeg',[.098*s,.477,0],thigh,0,m=>{
      m.loft([[-.419,.052,.052],[-.347,.067,.069],[-.304,.062,.066],[-.249,.063,.069],[-.2,.072,.075],
        [-.061,.077,.072],[.041,.07,.068]],i=>i<3?ink:i<4?gold:moss)
      m.oval([0,0,0],[.075,.081,.074],ink,12)
      m.oval([0,-.036,-.063],[.066,.079,.025],ink,12)
    })
    joint(w+'Foot','foot'+k,z+'Foot',[.098*s,.083,0],shin,0,m=>{
      m.loft([[-.083,.066,.139,-.06],[-.071,.072,.143,-.06],[-.049,.073,.145,-.06],
        [-.043,.07,.142,-.06],[.002,.065,.139,-.06],[.037,.059,.075],[.079,.058,.065]],i=>i<2?ink:i<4?fog:gold,16,.69)
    })
    const pt=(l:number):Point=>[s*(.192+(rigid?0:l)),1.365-(rigid?l:0),0]
    const a=rigid?0:s*Math.PI/2
    const arm=joint(w+'Arm','arm'+k,z+'UpperArm',pt(0),body,a,m=>{
      m.loft([[-.286,.055,.055],[-.239,.072,.073],[-.197,.067,.069],[-.135,.072,.08],
        [-.071,.083,.091],[.004,.084,.089],[.057,.067,.063],[.074,.032,.032]],i=>i<2?saffron:i<5?gold:fog)
    })
    const lower=joint(w+'ForeArm','sleeve'+k,z+'LowerArm',pt(.279),arm,a,m=>{
      m.loft([[-.264,.046,.047],[-.225,.059,.059],[-.199,.06,.06],[-.169,.057,.058],[-.072,.069,.071],[-.006,.057,.057]],i=>i<2?ink:i<4?fog:gold)
      m.oval([0,0,0],[.065,.069,.064],saffron,12)
    })
    joint(w+'Hand','hand'+k,z+'Hand',pt(.525),lower,a,m=>{
      m.oval([0,-.062,0],[.047,.094,.058],ink,12)
      m.oval([-.029*s,-.049,-.039],[.03,.055,.029],moss)
    })
  }
  const pieces:Buffer[]=[],bufferViews:{buffer:number;byteOffset:number;byteLength:number}[]=[],accessors:unknown[]=[]
  let size=0
  function field(data:Float32Array|Uint8Array|Uint16Array,d:number,unit=false,box=false){
    const b=Buffer.from(data.buffer,data.byteOffset,data.byteLength)
    const bufferView=bufferViews.length
    bufferViews.push({buffer:0,byteOffset:size,byteLength:b.length})
    pieces.push(b,Buffer.alloc(-b.length&3));size+=b.length+(-b.length&3)
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
    if(box)for(const [i,a] of data.entries()){
      min[i%3]=Math.min(min[i%3],a);max[i%3]=Math.max(max[i%3],a)
    }
    const bounds=box?{min,max}:{}
    accessors.push({bufferView,componentType:data instanceof Uint16Array?5123:data instanceof Uint8Array?5121:5126,
      count:data.length/d,type:d===16?'MAT4':d===1?'SCALAR':'VEC'+d,...(unit?{normalized:true}:{}),...bounds})
    return accessors.length-1
  }
  const attributes={POSITION:field(new Float32Array(v),3,false,true),NORMAL:field(new Float32Array(n),3),
    COLOR_0:field(new Uint8Array(c),4,true),...(!rigid?{JOINTS_0:field(new Uint8Array(joints),4),WEIGHTS_0:field(new Uint8Array(weights),4,true)}:{})}
  const indices=field(new Uint16Array(faces),1)
  const skin=rigid?{}:{skins:[{joints:nodes.map((_,i)=>i),skeleton:0,inverseBindMatrices:field(new Float32Array(inv),16)}]}
  const extras=layout==='vrm'?{extensionsUsed:['VRMC_vrm'],extensions:{VRMC_vrm:{humanoid:{humanBones:labels}}}}:{}
  const normalized=nodes.map(j=>j.children.length?j:{name:j.name,translation:j.translation})
  const meta=JSON.stringify({asset:{version:'2.0',generator:'Sundial'},scene:0,scenes:[{nodes:rigid?[0]:[0,nodes.length]}],
    nodes:rigid?[{name:'Sundial',mesh:0}]:[...normalized,{name:'Sundial',mesh:0,skin:0}],
    materials:[{pbrMetallicRoughness:{metallicFactor:.04,roughnessFactor:.63}}],
    meshes:[{primitives:[{attributes,indices,material:0}]}],...skin,...extras,accessors,bufferViews,buffers:[{byteLength:size}]})
  const json=Buffer.from(meta+' '.repeat(-meta.length&3)),bytes=Buffer.alloc(28+json.length+size)
  const words=new DataView(bytes.buffer)
  ;[0x46546c67,2,bytes.length,json.length,0x4e4f534a].forEach((a,i)=>words.setUint32(i*4,a,true))
  json.copy(bytes,20);words.setUint32(20+json.length,size,true);words.setUint32(24+json.length,0x004e4942,true)
  Buffer.concat(pieces).copy(bytes,28+json.length)
  return bytes.buffer
}
