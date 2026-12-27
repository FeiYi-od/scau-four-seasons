// SPDX-License-Identifier: MIT
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type {Vec} from '../content/schema'
import {stoolHeight} from './festival'

const cream='#fff6dd',teal='#158c89',red='#e44734',navy='#23394a',amber='#f5ab45'
/** One draw call per movable prop. No textures, canvas, asset requests or
 * world entities. Every part is in metres and owned by the current round. */
class Model{
  parts:T.BufferGeometry[]=[]
  part(g:T.BufferGeometry,ink:string,x:number,y:number,z:number){
    const a=g.index?g.toNonIndexed():g
    if(g!==a)g.dispose()
    const count=a.getAttribute('position').count,colors=new Float32Array(count*3)
    const c=new T.Color(ink)
    for(let i=0;i<count;i++)c.toArray(colors,3*i)
    a.setAttribute('color',new T.BufferAttribute(colors,3))
    a.translate(x,y,z);this.parts.push(a)
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,color:string){
    this.part(new T.BoxGeometry(w,h,d),color,x,y,z)
  }
  round(x:number,y:number,z:number,r:number,base:number,h:number,color:string,n=20){
    this.part(new T.CylinderGeometry(r,base,h,n),color,x,y,z)
  }
  oval(x:number,y:number,z:number,w:number,h:number,d:number,color:string){
    this.part(new T.SphereGeometry(1,12,8).scale(w,h,d),color,x,y,z)
  }
  mesh(p?:Vec){
    const geo=mergeGeometries(this.parts,false)!
    for(const g of this.parts)g.dispose()
    const el=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.69}))
    if(p)el.position.fromArray(p)
    el.castShadow=true;el.receiveShadow=true
    return el
  }
}
export function dairy(){
  const m=new Model()
  m.round(0,0,0,.054,.058,.17,cream)
  m.round(0,-.012,0,.057,.059,.085,red)
  m.round(0,.099,0,.034,.054,.035,cream)
  m.round(0,.126,0,.034,.034,.025,cream)
  m.round(0,.148,0,.042,.042,.025,red)
  m.round(0,.161,0,.037,.037,.003,amber)
  for(const side of [-1,1]){
    m.oval(0,-.011,.057*side,.027,.028,.003,cream)
    m.box(0,-.012,.061*side,.029,.008,.002,teal)
  }
  return m.mesh()
}
export function cooler(p:Vec){
  const m=new Model()
  m.box(0,.44,0,1.14,.84,.75,teal)
  m.box(0,.27,0,1.17,.35,.78,cream)
  m.box(0,.88,0,1.18,.07,.82,cream)
  m.box(0,.943,0,.98,.055,.65,navy)
  for(const side of [-1,1]){
    m.box(0,.65,side*.38,.53,.12,.025,cream)
    m.box(0,.65,side*.395,.27,.044,.02,red)
    m.box(side*.59,.54,0,.07,.11,.47,navy)
  }
  for(const x of [-.35,-.12,.12,.35]){
    m.round(x,1.04,.15,.068,.072,.21,cream)
    m.round(x,1.15,.15,.071,.071,.042,red)
  }
  return m.mesh([p[0],p[1],p[2]+.9])
}
function item(m:Model,k:number,x:number,y:number,z:number,size:number){
  if(k===0){
    m.oval(x,y,z,size,.89*size,size,red)
    m.round(x,y+size*.89,z,.63*size,.2*size,.18*size,'#46a64c',5)
  }else if(k===1){
    m.oval(x,y,z,.75*size,1.04*size,.76*size,'#ffd89c')
  }else{
    m.round(x,y-size*.1,z,1.1*size,.58*size,size,teal)
    m.oval(x,y+.45*size,z,size,size*.64,size,cream)
  }
}
export function stall(p:Vec,k:number){
  const m=new Model()
  m.box(0,.37,0,.96,.72,.68,'#af6844')
  m.box(0,.15,0,1,.14,.71,'#774434')
  m.box(0,.76,0,1.15,.09,.86,amber)
  for(const x of [-.48,.48])m.round(x,1.33,-.3,.029,.046,1.42,'#754732',8)
  for(let j=-3;j<=3;j++){
    const color=j%2?cream:[red,amber,teal][k]
    m.box(.194*j,2.03,0,.194,.105,1.03,color)
    m.oval(.194*j,1.977,.491,.097,.118,.04,color)
  }
  for(let j=0;j<6;j++)item(m,k,(j%3-1)*.306,.948,(Math.floor(j/3)-.5)*.324,.138)
  item(m,k,0,1.17,0,.16)
  return m.mesh([p[0],p[1],p[2]-.82])
}
export function portion(k:number){
  const m=new Model()
  m.round(0,.025,0,.153,.084,.076,cream)
  m.round(0,.054,0,.157,.151,.017,teal)
  item(m,k,0,.123,0,.101)
  return m.mesh()
}
/** Chopped ingredients sit directly in the wok. Opposite half-portions
 * rotate independently when the cook tosses the dish. */
export function chopped(k:number){
  const m=new Model()
  for(let i=0;i<13;i++){
    const a=i*2.4,r=.065+Math.sqrt(i/12)*.16
    const x=r*Math.sin(a),z=r*Math.cos(a)*1.48,y=(i%3)*.018+Math.abs(z)*.14
    if(k===0){
      const wedge=new T.CylinderGeometry(.091,.073,.08,5,1,false,0,2.2)
      wedge.rotateY(a);wedge.rotateZ(.21)
      m.part(wedge,i%2?'#fc4824':'#ea301d',x,y,z)
      m.oval(x,y+.035,z,.032,.011,.024,'#ff9a27')
    }else if(k===1){
      m.part(new T.IcosahedronGeometry(.071,0).scale(1.34,.74,1).rotateY(a),i%3?'#ffb510':'#ffe270',x,y,z)
    }else{
      m.oval(x,y,z,.109,.05,.098,i%2?'#fff4ce':'#f4cf81')
      for(let n=0;n<3;n++)m.oval(x+.05*Math.cos(a+n*2),y+.043,z+.05*Math.sin(a+n*2),.018,.014,.033,cream)
    }
    if(i%2===0)m.part(new T.BoxGeometry(.073,.02,.026).rotateY(a),i%4?'#67a841':'#97d957',x,y+.056,z)
  }
  return m.mesh()
}

export function pennant(p:Vec,previous:Vec,r:number){
  const m=new Model()
  for(const side of [-1,1]){
    const x=r*side
    m.round(x,.61,0,.025,.037,1.22,cream,8)
    m.round(x,.1,0,.06,.089,.2,teal,9)
    m.oval(x,1.235,0,.043,.043,.043,amber)
    const flag=new T.Shape()
    flag.moveTo(0,0);flag.lineTo(.49*side,-.11);flag.lineTo(.37*side,-.24)
    flag.lineTo(.49*side,-.37);flag.lineTo(0,-.31);flag.closePath()
    m.part(new T.ExtrudeGeometry(flag,{depth:.015,bevelEnabled:false}),red,x,1.194,0)
    m.box(x+.092*side,1.026,.008,.037,.307,.019,cream)
  }
  const mesh=m.mesh(p)
  mesh.rotation.y=Math.atan2(previous[0]-p[0],previous[2]-p[2])
  return mesh
}

export function stove(p:Vec){
  const m=new Model()
  m.round(0,.32,0,.465,.54,.64,'#ac4931',12)
  m.round(0,.16,0,.54,.55,.065,navy,12)
  m.round(0,.62,0,.51,.502,.11,navy)
  m.round(0,.729,0,.464,.36,.13,'#ffa331')
  const profile=[[0,.785],[.26,.785],[.48,.869],[.615,1.017],[.585,1.017],[.45,.92],[.26,.89],[0,.89]]
  m.part(new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),32),navy,0,0,0)
  m.part(new T.TorusGeometry(.611,.019,6,32).rotateX(Math.PI/2),'#a4acb0',0,1.017,0)
  for(let i=0;i<15;i++){
    const a=2*Math.PI*i/15
    m.round(Math.sin(a)*.416,.79,Math.cos(a)*.416,.004,.073,.18,i%2?amber:'#ff6c31',5)
  }
  for(const x of [-.68,.68])m.box(x,.975,0,.22,.068,.17,'#704434')
  for(const dx of [-.14,0,.14])m.box(dx,.36,.52,.082,.18,.023,amber)
  return m.mesh(p)
}
export function stool(p:Vec){
  const m=new Model()
  for(const x of [-.21,.21])for(const z of [-.21,.21]){
    m.box(x,.25,z,.078,.5,.078,'#a04d32')
    m.box(x,.09,z,.088,.085,.088,navy)
  }
  for(const z of [-.21,.21]){
    m.box(0,.21,z,.43,.05,.056,amber)
    m.box(z,.245,0,.056,.05,.43,amber)
  }
  m.round(0,.5,0,.398,.37,.094,'#b26334')
  m.round(0,.555,0,.378,.396,.034,amber)
  m.round(0,.575,0,.287,.29,.011,'#fed898')
  m.round(0,.581,0,.071,.071,.007,'#86432d')
  const model=m.mesh(p)
  model.scale.y=stoolHeight/.5845
  return model
}
