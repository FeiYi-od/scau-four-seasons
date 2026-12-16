// SPDX-License-Identifier: GPL-3.0-only
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {makeSun, refreshLook} from '@engine'
import {campusShell} from './exterior.js'

export const xyz = ([x,y,z]) => new T.Vector3(x,z,-y)
const up = new T.Vector3(0,1,0)
const C = s => new T.Color('#'+s)
const white = new T.Color(1,1,1)
const identity = new T.Matrix4()
const radians = Math.PI/180
const matrix = (p, a, s) => new T.Matrix4().compose(p,new T.Quaternion().setFromAxisAngle(up,a),s)
const unit = new T.Vector3(1,1,1)
const at = (x,y,z,a) => matrix(xyz([x,y,z]),a,unit)
const cache = new WeakMap()

// Synthetic timber and ceramic patterns use room coordinates rather than image files.
function finish(kind, web) {
  const surface = new T.MeshStandardMaterial({
    roughness:({wood:.4,water:.21,metal:.32,plastic:.45,glass:.33,paint:.46,tile:.45})[kind]??.76,
    metalness:kind==='metal'?.42:.02, vertexColors:true, side:T.DoubleSide,
  })
  if(kind==='light') return new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false})
  if(kind==='glass') surface.metalness=.21
  if(kind==='water'||kind==='window'){
    surface.transparent=true
    surface.opacity=kind==='water'?.65:.4
    surface.depthWrite=false
  }
  if (!['wood','tile','water'].includes(kind)) return surface
  const clock = surface.userData.clock = {value:0}
  surface.customProgramCacheKey=()=>kind+web
  surface.onBeforeCompile = shader => {
    shader.uniforms.wsTime = clock
    shader.vertexShader='varying vec3 wsPos;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',`
        #include <worldpos_vertex>
        vec4 wsP = vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wsP = instanceMatrix * wsP;
        #endif
        wsPos = wsP.xyz;
    `)
    const wood = `
      vec2 cell = vec2(p.x/1.65+0.44*floor(p.y*8.),p.y*8.);
      vec2 edge = abs(fract(cell)-0.5);
      vec2 aa = max(vec2(0.00001),fwidth(cell));
      vec2 joint = smoothstep(vec2(.499,.493)-aa*.42,vec2(.499,.493)+aa*.42,edge);
      float stripe = sin(p.y*136.+2.*sin(p.x*2.5+p.y)+sin(p.x*9.+p.y*61.));
      float density = mix(.94,1.06,wsHash(floor(cell)));
      float line = max(joint.x,joint.y);
      diffuseColor.rgb *= density * (1.-.13*line+.018*stripe);
    `
    const tile = `
      vec2 t = p*2.32;
      vec2 aa = max(vec2(.00001),fwidth(t));
      vec2 joint = smoothstep(vec2(.494)-aa*.53,vec2(.494)+aa*.53,abs(fract(t)-.5));
      diffuseColor.rgb *= (.978+.043*wsHash(floor(t)))*(1.-.22*max(joint.x,joint.y));
    `
    const water = `
      float t = wsTime;
      float wave = sin(p.x*7.4+t*2.34+sin(p.y*6.7+1.73*t))+sin(p.y*12.1-1.8*t+cos(p.x*6.8));
      float r = sin(p.x*12.+p.y*3.+t*2.3+wave)+cos(p.y*18.-p.x*3.-t*2.31+wave);
      float light = clamp(.69+.22*wave+.17*r,.17,1.22);
      diffuseColor.rgb *= light;
      diffuseColor.rgb += vec3(.47,.88,.94) * pow(max(.0,(r+wave)*.255),4.);
    `
    shader.fragmentShader=`
      varying vec3 wsPos;
      uniform float wsTime;
      float wsHash(vec2 v) {
        vec3 u=fract(vec3(v.xyx)*vec3(.1031,.1030,.0973));
        u+=dot(u,u.yxz+33.33);
        return fract((u.x+u.y)*u.z);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=wsPos.xz;
      ${kind==='wood'?wood:kind==='tile'?tile:water}
    `)
  }
  return surface
}

function label(text,mat,w,h) {
  const canvas=document.createElement('canvas')
  const scale=Math.min(1760/w,160/h)
  canvas.width=Math.max(64,Math.round(scale*w))
  canvas.height=Math.max(32,Math.round(scale*h))
  const g=canvas.getContext('2d')
  const size=canvas.height*.9
  g.font='bold '+size+'px "Microsoft YaHei", "PingFang SC", sans-serif'
  g.textAlign='center'
  g.textBaseline='middle'
  g.fillStyle='#'+mat
  g.fillText(text,canvas.width/2,canvas.height*.53,canvas.width*.99)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false})
}

export function parts(model, current, records, match=false) {
  const web=model.edition==='web'
  const primitives = {b:new T.BoxGeometry(), r:new T.CylinderGeometry(1,1,1,web?6:12)}
  const groups = new Map(), faces = new Map(), signs = new Map()
  const objects = new T.Group()
  objects.name='室内 / '+current
  const materials = new Map()
  const byKind = kind=>{
    if(!materials.has(kind))materials.set(kind,finish(kind,web))
    return materials.get(kind)
  }
  function describe(rec) {
    const [type,mat,...a] = rec
    const [color,base]=model.palette[mat]
    const kind=mat==='board'?'window':base
    let m, g
    if(type==='b'){
      const [x,y,z,w,d,h,yaw]=a
      m=matrix(xyz([x,y,z]),yaw,new T.Vector3(w,h,d))
      g=primitives.b
    }else if(type==='r'){
      const p=xyz(a),q=xyz(a.slice(3)),r=a[6]
      const dir=q.clone().sub(p),len=dir.length()
      m=new T.Matrix4().compose(p.lerp(q,.5),new T.Quaternion().setFromUnitVectors(up,dir.normalize()),
                             new T.Vector3(r,len,r))
      g=primitives.r
    }else if(type==='f'){
      const pts=a[0].map(xyz)
      const seq=pts.length===3?[0,1,2]:[0,1,2,0,2,3]
      g=new T.BufferGeometry().setFromPoints(seq.map(i=>pts[i]))
      g.computeVertexNormals()
      m=identity
    }
    return {g,m,kind,c:C(color)}
  }
  const groupFor=(key,g,kind)=>{
    if(!groups.has(key))groups.set(key,{g,kind,data:[]})
    return groups.get(key)
  }
  // Compose the seat shell and hardware just once per mesh. Colours are per vertex.
  function prototype(key) {
    const id='@'+key
    if (groups.has(id)) return groups.get(id)
    const segments=[]
    for(const rec of model.library[key]){
      const {g,m,c}=describe(rec)
      const geom=g.index ? g.toNonIndexed() : g
      geom.deleteAttribute('uv')
      geom.applyMatrix4(m)
      const colors=new T.Float32BufferAttribute(new Float32Array(geom.attributes.position.count*3),3)
      for(let j=0;j<colors.count;j++)colors.setXYZ(j,c.r,c.g,c.b)
      geom.setAttribute('color',colors)
      segments.push(geom)
    }
    const geo=mergeGeometries(segments)
    for(const g of segments)g.dispose()
    return groupFor(id,geo,'plastic')
  }
  function place(rec, parent=identity){
    const [type,mat,...a]=rec
    if(type==='@'){
      const [key,x,y,z,angle]=a, world=at(x,y,z,angle).premultiply(parent)
      if(key.startsWith('seat.'))prototype(key).data.push([world,white])
      else for(const part of model.library[key])place(part,world)
    }else if(type==='t'){
      const [str,x,y,z,w,h,angle]=a
      const dynamic=match && current==='main' && ['00','10:00','第  1  节'].includes(str)
      const id=[mat,str,w,h,dynamic?Math.sign(y):''].join('|')
      if(!signs.has(id))signs.set(id,{mat:label(str,model.palette[mat][0],w,h),g:new T.PlaneGeometry(w,h),list:[]})
      if(dynamic)signs.get(id).field=str==='00'?(y<0?'left':'right'):str==='10:00'?'clock':'period'
      signs.get(id).list.push(at(x,y,z,angle).premultiply(parent))
    }else{
      const {g,m,c,kind}=describe(rec)
      if(type==='f'){
        if(!faces.has(kind))faces.set(kind,{pts:[],colors:[]})
        const face=faces.get(kind)
        g.applyMatrix4(parent)
        face.pts.push(...g.attributes.position.array)
        for(let j=0;j<g.attributes.position.count;j++)face.colors.push(c.r,c.g,c.b)
        g.dispose()
      }else{
        groupFor(type+'-'+kind,g,kind).data.push([m.premultiply(parent),c])
      }
    }
  }
  for(const r of records)place(r)
  for(const [id,{g,kind,data}] of groups){
    const mesh=new T.InstancedMesh(g,byKind(kind),data.length)
    mesh.name=id
    data.forEach(([m,col],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,col)})
    if(!g.attributes.color){
      const color=new Float32Array(g.attributes.position.count*3).fill(1)
      g.setAttribute('color',new T.BufferAttribute(color,3))
    }
    mesh.receiveShadow=kind!=='light'
    mesh.castShadow=!match&&['plastic','paint'].includes(kind)&&!id.startsWith('@')
    mesh.frustumCulled=false
    objects.add(mesh)
  }
  for(const [kind,face] of faces){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(face.pts,3))
    g.setAttribute('color',new T.Float32BufferAttribute(face.colors,3))
    g.computeVertexNormals()
    objects.add(new T.Mesh(g,byKind(kind)))
  }
  for(const {mat,g,list,field} of signs.values()){
    const mesh=new T.InstancedMesh(g,mat,list.length)
    if(field)mesh.userData.field=field
    list.forEach((m,i)=>mesh.setMatrixAt(i,m))
    mesh.frustumCulled=false
    objects.add(mesh)
  }
  for(const [k,g] of Object.entries(primitives)){
    if(![...groups.keys()].some(i=>i.startsWith(k+'-')))g.dispose()
  }
  return objects
}

export function bindPanel(session){
  const displays=[]
  session.view.scene.traverse(o=>{if(o.userData.field)displays.push(o)})
  if(!displays.length)return
  const engine=session.app.engine
  const frame=engine.onFrame
  engine.onFrame=(dt,raw)=>{
    frame(dt,raw)
    const state=session.state
    const board=session.sim.scoreboard(state)
    const volley=session.opts.sport==='volleyball'
    const fields={left:board.left.main.padStart(2,'0'),right:board.right.main.padStart(2,'0'),
      clock:volley?state.target+' 分':board.center,period:volley?'排  球':'半场 1v1'}
    for(const display of displays){
      const {field}=display.userData, text=fields[field]
      if(display.userData.last===text)continue
      display.userData.last=text
      const map=display.material.map
      const c=map.image,ctx=c.getContext('2d')
      ctx.clearRect(0,0,c.width,c.height)
      ctx.fillText(text,c.width*.5,c.height*.53,c.width*.99)
      map.needsUpdate=true
    }
  }
}

// Each match uses metres in the physics engine. Rebase only the surroundings.
const matchFrames = {
  'main/basketball':[-90,0,-7.775,'basketball'],
  'hoops/basketball':[180,0,9.125,'practice.0'],
  'main/volleyball':[-90,0,0,'volleyball'],
  'bird/badminton':[-90,4.055,0,'shuttle.3'],
  'net/tennis':[0,10.86,0,'racket.0'],
  'upper/tennis':[0,-10.86,0,'racket.1'],
  'table/table-tennis':[0,3.42,0,'table.2'],
}

export function roomParts(model,id,layout,skip='',match=false) {
  const r=model.rooms[id]
  const records = []
  for(const [key,rows] of Object.entries(r.layers)){
    if(key===skip)continue
    if(r.variants&&!['building','access'].includes(key)&&key!==(r.variants[layout]||r.variants[r.sports[0]]))continue
    if(id==='main'&&['basketball','volleyball','teaching'].includes(key)&&(key!==layout||match))continue
    if(id==='main'&&layout==='teaching'&&['sideline','retractable'].includes(key))continue
    records.push(...rows)
  }
  return parts(model,id,records,match)
}

export function addInterior(model,id,scene,parent,engine,layout='basketball',sport=null) {
  const r=model.rooms[id]
  const match=!!sport
  const [yaw,x,z,skip]=match?matchFrames[id+'/'+sport]:[0,0,0,'']
  const root=roomParts(model,id,layout,skip,match)
  root.position.set(x,match?-.018:0,z)
  root.rotation.y=yaw*radians
  parent.add(root)
  if(!match&&id!=='skate'){
    // Keep the adjoining corridor behind an open door when only the match is loaded.
    const [a,b,h]=r.world
    const shell=new T.Group()
    shell.rotation.y=-r.origin[3]*radians
    const channel=parts(model,'passage',Object.values(model.route.geometry).flat())
    channel.position.set(-a,-h,b)
    shell.add(channel)
    parent.add(shell)
  }
  const pool=['pool','short'].includes(id)
  const main=id==='main'
  const look=refreshLook()
  scene.userData.venue=id
  scene.userData.envIntensity=main?.29:.39
  // Indoor skylight shows the campus sky through glass; the arena keeps its dark backing.
  scene.background=main?new T.Color(0x171d22):new T.Color().copy(look.background)
  if(!main)scene.userData.lookHaze=true
  const {hemi,sun}=makeSun(parent,{size:id==='skate'?54:match?16:main?37:25,dir:[-5,27,8],
    intensity:main?1.93:1.76,color:pool?'#ddf6ff':'#fff2da',shadowMap:engine.q.shadow})
  hemi.intensity=main?1.13:1.57
  hemi.groundColor.set(main?0xb9a294:0xb4c8c5)
  hemi.color.set(0xf7fcff)
  if(id==='skate')campusShell(scene,r.origin,model.edition==='web',sun)
  if(!match){
    sun.shadow.autoUpdate=false
    sun.shadow.needsUpdate=true
  }
  const fill=new T.DirectionalLight(pool?0xbaeaff:0xffecd9,main?.58:.4)
  fill.position.set(5,7,-12)
  parent.add(fill)
  if(main){
    const glow = new T.PointLight(0xffdfac,340,43,2)
    glow.position.copy(xyz([30,0,10]).applyAxisAngle(up,root.rotation.y)).add(root.position)
    parent.add(glow)
  }
  let water
  root.traverse(o=>{if(o.name==='b-water')water=o.material.userData.clock})
  cache.set(scene,{root,water})
  return root
}

export function tickWater(scene,seconds) {
  const water=cache.get(scene)?.water
  if(water)water.value=seconds
}
