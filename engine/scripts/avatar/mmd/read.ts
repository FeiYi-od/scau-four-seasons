// SPDX-License-Identifier: MIT
// MMD's vertex indices are unsigned. Other PMX indices are signed, with
// -1 denoting "none". A single cursor checks all spans before reading.
export const MiB=1024**2
type Width=1|2|4
type Point=[number,number,number]
export type Bone={name:string;english:string;position:Point;parent:number}
export type Material={name:string;rgba:number[];double:boolean;count:number;texture?:string}
export type Morph={name:string;english:string;vertices:Uint32Array;delta:Float32Array}
export type Geometry={
  position:Float32Array;normal:Float32Array;uv:Float32Array;joints:Uint16Array;weights:Float32Array
}
export interface Model{
  format:'PMX'|'PMD'
  version:number
  name:string
  geometry:Geometry
  indices:Uint32Array
  bones:Bone[]
  materials:Material[]
  morphs:Morph[]
  warnings:Set<string>
}

class Cursor{
  private readonly view:DataView
  private at=0
  private offsetCount=0
  decoder=new TextDecoder('utf-8',{fatal:true})
  constructor(private readonly data:Uint8Array){
    if(data.byteLength>64*MiB)throw Error('MMD 源文件超过 64 MiB')
    this.view=new DataView(data.buffer,data.byteOffset,data.byteLength)
  }
  get left(){return this.data.byteLength-this.at}
  skip(n:number){
    if(!Number.isSafeInteger(n)||n<0||n>this.left)throw Error('MMD 文件截断或长度无效，偏移 '+this.at)
    this.at+=n
    return this.at-n
  }
  u8(){return this.view.getUint8(this.skip(1))}
  u16(){return this.view.getUint16(this.skip(2),true)}
  i32(){return this.view.getInt32(this.skip(4),true)}
  f(){
    const v=this.view.getFloat32(this.skip(4),true)
    if(!Number.isFinite(v)||Math.abs(v)>1e7)throw Error('MMD 的坐标、权重或颜色超出范围')
    return v
  }
  width():Width{
    const w=this.u8()
    if(w!==1&&w!==2&&w!==4)throw Error('PMX 索引宽度应为 1、2 或 4 字节')
    return w
  }
  index(w:Width){
    return w===1?this.view.getInt8(this.skip(1)):w===2?this.view.getInt16(this.skip(2),true):this.i32()
  }
  vertex(w:Width,n:number){
    const v=w===1?this.u8():w===2?this.u16():this.i32()
    if(v<0||v>=n)throw Error('MMD 顶点索引越界')
    return v
  }
  count(limit:number,label:string,value=this.i32()){
    if(value<0||value>limit)throw Error('MMD '+label+'数量无效或超过 '+limit)
    return value
  }
  offsets(){
    const n=this.count(1_500_000-this.offsetCount,'表情位移')
    this.offsetCount+=n
    return n
  }
  fixed(n:number){
    const start=this.skip(n),field=this.data.subarray(start,start+n),zero=field.indexOf(0)
    return this.decoder.decode(zero<0?field:field.subarray(0,zero))
  }
  text(max=4096){
    const n=this.count(max,'字符串字节')
    if(this.decoder.encoding==='utf-16le'&&n%2)throw Error('PMX UTF-16 字符串长度有误')
    const start=this.skip(n)
    return this.decoder.decode(this.data.subarray(start,start+n))
  }
  labels():[string,string]{return [this.text(),this.text()]}
  note(){this.skip(this.count(MiB,'说明字节'))}
  point(s:number):Point{return [s*this.f(),s*this.f(),-s*this.f()]}
}

const skinNote='SDEF / QDEF 已按普通线性蒙皮转换'
const dynamics='保留静止骨架和原权重，未导入 IK、追加变换或物理模拟'
const shaderNote='使用基础色与漫反射贴图，未烘焙描边、球面图或卡通光照'
const otherMorph='仅导出顶点形态，未导入组合、骨骼、材质或物理形态'

function geometry(r:Cursor,n:number,minimum:number):Geometry{
  if(!n||n*minimum>r.left)throw Error('MMD 顶点数据为空或截断')
  return {position:new Float32Array(3*n),normal:new Float32Array(3*n),uv:new Float32Array(2*n),
    joints:new Uint16Array(4*n),weights:new Float32Array(4*n)}
}
function point(r:Cursor,g:Geometry,i:number,s:number){
  g.position.set(r.point(s),i*3)
  const x=r.f(),y=r.f(),z=-r.f(),d=Math.hypot(x,y,z)
  g.normal.set(d?[x/d,y/d,z/d]:[0,1,0],i*3)
  // PMX/PMD textures and glTF TEXCOORD_0 both start at the top left.
  g.uv[2*i]=r.f()
  g.uv[2*i+1]=r.f()
}
function setWeight(g:Geometry,i:number,bone:number,w:number){
  if(w<-.00001||w>1.00001||w>.00001&&(bone< -1||bone>=65535))throw Error('MMD 骨骼索引或权重无效')
  g.weights[i]=Math.max(0,Math.min(1,w))
  g.joints[i]=w>0?bone:0
}
function surfaces(r:Cursor,w:Width,n:number){
  const count=r.count(2_100_000,'面索引')
  if(!count||count%3||count*w>r.left)throw Error('MMD 三角面为空、截断或索引数有误')
  const indices=new Uint32Array(count)
  for(let i=0;i<count;i+=3){
    indices[i]=r.vertex(w,n)
    indices[i+2]=r.vertex(w,n)
    indices[i+1]=r.vertex(w,n)
  }
  return indices
}
function validate(g:Geometry,bones:Bone[],materials:Material[],indices:Uint32Array){
  if(materials.some(m=>m.count%3)||materials.reduce((n,m)=>n+m.count,0)!==indices.length)
    throw Error('MMD 材质分面与三角面数量不符')
  let lo=Infinity,hi=-Infinity
  for(let j=1;j<g.position.length;j+=3){lo=Math.min(lo,g.position[j]);hi=Math.max(hi,g.position[j])}
  if(hi-lo<1e-6)throw Error('MMD 网格缺少有效高度')
  for(let i=0;i<bones.length;i++){
    let at=i
    for(let level=0;at!==-1;level++){
      if(!bones[at]||level>=125)throw Error('骨架层级无效、过深或存在循环')
      at=bones[at].parent
    }
  }
  if(!bones.length)return
  for(let i=0;i<g.weights.length;i+=4){
    let sum=0
    for(let k=i;k<i+4;k++){
      if(g.joints[k]>=bones.length)throw Error('蒙皮引用了不存在的骨骼')
      sum+=g.weights[k]
    }
    if(sum<1e-6)throw Error('顶点缺少有效骨骼权重')
    for(let k=i;k<i+4;k++)g.weights[k]/=sum
  }
}

function pmx(r:Cursor,scale:number):Model{
  const v=r.f(),version=v===2?2:v===Math.fround(2.1)?2.1:0
  if(!version||r.u8()!==8)throw Error('仅支持标准 PMX 2.0 或 2.1')
  const enc=r.u8(),uv=r.u8()
  if(enc>1||uv>4)throw Error('PMX 文本编码或扩展 UV 数量无效')
  if(!enc)r.decoder=new TextDecoder('utf-16le',{fatal:true})
  const vi=r.width(),ti=r.width(),mi=r.width(),bi=r.width(),fi=r.width(),ri=r.width()
  const names=r.labels(),name=names[0]||names[1],warnings=new Set<string>()
  r.note();r.note()
  const n=r.count(600_000,'顶点'),g=geometry(r,n,37+bi+16*uv)
  if(uv)warnings.add('仅保留第一套 UV')
  for(let i=0;i<n;i++){
    point(r,g,i,scale)
    r.skip(16*uv)
    const kind=r.u8(),j=i*4
    if(kind===3||kind===4)warnings.add(skinNote)
    if(!kind)setWeight(g,j,r.index(bi),1)
    else if(kind===1||kind===3){
      const a=r.index(bi),b=r.index(bi),w=r.f()
      setWeight(g,j,a,w);setWeight(g,j+1,b,1-w)
      if(kind===3)r.skip(36)
    }else if(kind===2||kind===4&&version===2.1){
      const ids=[r.index(bi),r.index(bi),r.index(bi),r.index(bi)]
      for(let k=0;k<4;k++)setWeight(g,j+k,ids[k],r.f())
    }else throw Error('不支持的 PMX 蒙皮类型')
    r.skip(4)
  }
  const indices=surfaces(r,vi,n),textures=Array.from({length:r.count(4096,'贴图')},()=>r.text())
  const materials:Material[]=[]
  for(let i=0,count=r.count(256,'材质');i<count;i++){
    const [label,en]=r.labels(),rgba=[r.f(),r.f(),r.f(),r.f()]
    r.skip(28)
    const flags=r.u8()
    r.skip(20)
    const tex=r.index(ti),env=r.index(ti)
    if(tex< -1||tex>=textures.length)throw Error('PMX 贴图索引越界')
    if(r.u8()>3)throw Error('PMX 球面贴图模式无效')
    const shared=r.u8()
    if(shared>1)throw Error('PMX 卡通贴图模式无效')
    const toon=shared?r.u8():r.index(ti)
    if(shared||toon>=0||env>=0||flags&16)warnings.add(shaderNote)
    r.note()
    materials.push({name:label||en,rgba,double:!!(flags&1),count:r.count(indices.length,'材质面索引'),texture:textures[tex]})
  }
  const bones:Bone[]=[]
  for(let i=0,count=r.count(3500,'骨骼');i<count;i++){
    const [name,english]=r.labels(),position=r.point(scale),parent=r.index(bi)
    bones.push({name,english,position,parent})
    r.skip(4)
    const flags=r.u16()
    r.skip(flags&1?bi:12)
    if(flags&0x300)r.skip(bi+4)
    if(flags&0x400)r.skip(12)
    if(flags&0x800)r.skip(24)
    if(flags&0x2000)r.skip(4)
    if(flags&0x320)warnings.add(dynamics)
    if(flags&0x20){
      r.skip(bi+8)
      for(let j=0,links=r.count(4096,'IK 关节');j<links;j++){
        r.skip(bi)
        const limited=r.u8()
        if(limited>1)throw Error('PMX IK 限制标记无效')
        if(limited)r.skip(24)
      }
    }
  }
  const morphs:Morph[]=[]
  for(let i=0,count=r.count(4096,'形态');i<count;i++){
    const [name,english]=r.labels()
    r.skip(1)
    const kind=r.u8(),length=r.offsets()
    if(kind===1){
      const vertices=new Uint32Array(length),delta=new Float32Array(length*3)
      for(let k=0;k<length;k++){
        vertices[k]=r.vertex(vi,n)
        delta.set(r.point(scale),3*k)
      }
      if(length)morphs.push({name,english,vertices,delta})
    }else{
      const size=[fi+4,0,bi+28,vi+16,vi+16,vi+16,vi+16,vi+16,mi+113,fi+4,ri+25][kind]
      if(!size||version<2.1&&kind>=9)throw Error('无法识别的 PMX 形态')
      warnings.add(otherMorph)
      r.skip(size*length)
    }
  }
  // Read past non-rendered sections as well. A file truncated after the
  // visible geometry should not be silently accepted as an intact model.
  for(let i=0,count=r.count(4096,'显示组');i<count;i++){
    r.labels();r.skip(1)
    for(let j=0,k=r.count(65536,'显示项');j<k;j++){
      const type=r.u8()
      if(type>1)throw Error('PMX 显示项类型无效')
      r.skip(type?fi:bi)
    }
  }
  for(let i=0,count=r.count(65536,'刚体');i<count;i++){
    r.labels();r.skip(bi+61);warnings.add(dynamics)
  }
  for(let i=0,count=r.count(65536,'物理关节');i<count;i++){
    r.labels();r.skip(1+2*ri+96);warnings.add(dynamics)
  }
  if(version===2.1)for(let i=0,count=r.count(4096,'软体');i<count;i++){
    r.labels();r.skip(mi+125)
    r.skip(r.count(600_000,'软体锚点')*(ri+vi+1))
    r.skip(r.count(600_000,'软体固定点')*vi)
    warnings.add(dynamics)
  }
  return {format:'PMX',version,name,geometry:g,indices,materials,bones,morphs,warnings}
}

function pmd(r:Cursor,scale:number):Model{
  if(r.f()!==1)throw Error('仅支持 PMD 1.0')
  r.decoder=new TextDecoder('shift_jis')
  const name=r.fixed(20),warnings=new Set<string>()
  r.skip(256)
  const n=r.count(65536,'顶点'),g=geometry(r,n,38)
  for(let i=0;i<n;i++){
    point(r,g,i,scale)
    const a=r.u16(),b=r.u16(),w=r.u8()/100
    setWeight(g,4*i,a===65535?-1:a,w)
    setWeight(g,4*i+1,b===65535?-1:b,1-w)
    r.skip(1)
  }
  const indices=surfaces(r,2,n),materials:Material[]=[]
  for(let i=0,count=r.count(256,'材质');i<count;i++){
    const rgba=[r.f(),r.f(),r.f(),r.f()]
    r.skip(28)
    const toon=r.u8(),edge=r.u8(),size=r.count(indices.length,'材质面索引')
    // PMD can combine a diffuse map and a sphere map in either order.
    const maps=r.fixed(20).split('*').filter(Boolean)
    const texture=maps.find(x=>!/\.sp[ha]$/i.test(x))
    if(toon!==255||edge||maps.length>Number(!!texture))warnings.add(shaderNote)
    materials.push({name:'PMD-'+i,rgba,double:rgba[3]<1,texture,count:size})
  }
  const bones:Bone[]=[]
  for(let i=0,count=r.count(3500,'骨骼',r.u16());i<count;i++){
    const name=r.fixed(20),parent=r.u16()
    r.skip(5)
    bones.push({name,english:'',parent:parent===65535?-1:parent,position:r.point(scale)})
  }
  for(let i=0,count=r.u16();i<count;i++){
    r.skip(4)
    r.skip(6+2*r.u8())
    warnings.add(dynamics)
  }
  const morphs:Morph[]=[],faces=r.count(4096,'表情',r.u16())
  let base:Uint32Array|undefined
  for(let i=0;i<faces;i++){
    const name=r.fixed(20),length=r.offsets(),type=r.u8()
    if(!i&&type!==0||i&&type===0)throw Error('PMD 缺少正确的表情基底')
    const vertices=new Uint32Array(length)
    if(!i){
      // PMD offsets index this table, not the model vertex array.
      base=vertices
      for(let k=0;k<length;k++){vertices[k]=r.vertex(4,n);r.skip(12)}
    }else{
      const delta=new Float32Array(length*3)
      for(let k=0;k<length;k++){
        vertices[k]=base![r.vertex(4,base!.length)]
        delta.set(r.point(scale),3*k)
      }
      morphs.push({name,english:'',vertices,delta})
    }
  }
  r.skip(2*r.u8())
  const groups=r.u8()
  r.skip(groups*50)
  r.skip(r.count(65536,'骨骼显示项')*3)
  // Early PMD writers stop after display data. Later writers append the
  // English labels, ten toon names, then the physics records, in that order.
  if(r.left){
    const en=r.u8()
    if(en>1)throw Error('PMD 英文扩展标记无效')
    if(en){
      r.skip(276)
      for(const bone of bones)bone.english=r.fixed(20)
      for(const morph of morphs)morph.english=r.fixed(20)
      r.skip(50*groups)
    }
    if(r.left)r.skip(1000)
    if(r.left){
      const rigid=r.count(65536,'刚体')
      r.skip(rigid*83)
      const joints=r.count(65536,'物理关节')
      r.skip(joints*124)
      if(rigid||joints)warnings.add(dynamics)
    }
  }
  return {format:'PMD',version:1,name,geometry:g,indices,materials,bones,morphs,warnings}
}

export function readMmd(input:Uint8Array,scale:number){
  if(!(input instanceof Uint8Array)||!Number.isFinite(scale)||scale<=0||scale>100)
    throw Error('请提供 MMD 文件字节与有效的米制比例 (0,100]')
  const r=new Cursor(input)
  const magic=r.fixed(3)
  let model:Model
  if(magic==='PMX'&&r.u8()===32)model=pmx(r,scale)
  else if(magic==='Pmd')model=pmd(r,scale)
  else throw Error('需要 PMX 2.0、2.1 或 PMD 1.0 文件')
  if(r.left)throw Error('MMD 文件有无法识别的附加数据')
  validate(model.geometry,model.bones,model.materials,model.indices)
  return model
}
