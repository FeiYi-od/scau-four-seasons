// SPDX-License-Identifier: MIT
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {board,parcelPrint} from './parcelPrint'
import type {Vec} from '../../content/schema'

const width=.584,height=.342,depth=.404,thickness=.009
type Tile=keyof typeof board
function card(w:number,h:number,d:number,front:Tile,top:Tile){
  const g=new RoundedBoxGeometry(w,h,d,1,.0028),uv=g.attributes.uv
  const panels:Tile[]=['paper','paper',top,'paper',front,'paper']
  for(let i=0;i<uv.count;i++){
    const [x,y,w,h]=board[panels[Math.floor(i*6/uv.count)]]
    uv.setXY(i,(x+w*uv.getX(i))/1024,1-(y+h*(1-uv.getY(i)))/1024)
  }
  return g
}

/** All four scored walls and the recessed floor share one draw call. The
 * top is two boards meeting at the line of the tape, pivoted at the folds. */
export function makeCarton(){
  const map=parcelPrint()
  const stock=new T.MeshStandardMaterial({map:map??null,roughness:.9,color:map?0xffffff:0xc19563})
  const casework=new T.Group()
  casework.name='parcel'
  const panel=(g:T.BufferGeometry,name:string)=>{
    const mesh=new T.Mesh(g,stock)
    mesh.name=name;mesh.castShadow=mesh.receiveShadow=true
    casework.add(mesh)
    return mesh
  }
  const y=height/2,lip=(depth-thickness)*.5
  const walls=[card(width-2*thickness,thickness,depth-2*thickness,'paper','paper').translate(0,.009,0)]
  const lids=[]
  for(const s of [-1,1]){
    walls.push(card(width,height,thickness,'front','edge').rotateY(s<0?Math.PI:0).translate(0,y,s*lip))
    walls.push(card(depth-2*thickness,height,thickness,'end','edge').rotateY(s*Math.PI/2).translate(s*(width-thickness)/2,y,0))
    const lid=panel(card(width,thickness,depth/2-.001,'edge',s<0?'far':'near')
      .translate(0,0,-s*depth*.25),s<0?'lid-back':'lid-front')
    lid.position.set(0,height+.004,depth*.5*s)
    lids.push(lid)
  }
  panel(mergeGeometries(walls)!,'kraft')
  return {casework,lids,stock}
}

const panels=12,steps=8,bands=12,angle=Math.PI*2/panels
const sine=Math.sin,cosine=Math.cos
const silk=['#146150','#136052','#f1ddae','#e8d4a6','#156754','#d89e4b']
const rim=.76

/** A vented, unlined silk canopy with lobes held by sewn load tapes.
 * Each vertex has an inflated and a slumped position. The same suspension
 * ring is used for fabric and lines in both, so there is no sliding join. */
export function silkCanopy(){
  const verts:number[]=[],fall:number[]=[],folds:number[]=[],colors:number[]=[],triangles:number[]=[]
  function vertex(p:Vec,f:Vec,shade:T.Color,ao=1,line=1){
    verts.push(...p);folds.push(...f);colors.push(shade.r*ao,shade.g*ao,shade.b*ao)
    // Spill sideways while the skirt is still raised. A direct morph to
    // the final pile would draw the fabric right through the carton.
    const t=.78*line
    fall.push(p[0]+(f[0]-p[0])*t,p[1]*.36+line*(.06+.075*p[2]),
      p[2]*(1-line)+(-.46+.22*p[2])*line)
  }
  function quad(a:number,b:number,c:number,d:number){triangles.push(a,b,c,a,c,d)}
  function cloth(k:number,s:number,t:number):[Vec,Vec]{
    const a=(k+s)*angle,phi=t*1.49
    const seam=sine(s*Math.PI),pleat=sine(3*Math.PI*s)*.004*sine(4*phi)
    const r=.678*cosine(phi)*(1+.065*seam)+pleat
    const y=rim+.61*sine(phi)+seam*(.055-.044*t)+.006*sine(a*3+phi)
    // Gather the cloth into ridges on the far side of the parcel. The
    // centre vent stays above the folds, even after the lines go slack.
    const bundle=.042+.195*(1-t),rib=sine(a*6+3.7*t)
    return [[r*sine(a),y,r*cosine(a)],[bundle*sine(a),-.327+.069*t+.025*seam+.024*rib*rib,-.334+bundle*.31*cosine(a)+.016*rib]]
  }
  for(let k=0;k<panels;k++){
    const start=verts.length/3
    const color=new T.Color(silk[k%silk.length])
    for(let j=0;j<=bands;j++)for(let i=0;i<=steps;i++){
      const s=i/steps,t=j/bands
      const [at,fold]=cloth(k,s,t)
      vertex(at,fold,color,(.80+.20*sine(Math.PI*s))*(.78+.22*t))
      const h=start+j*(steps+1)+i
      if(i&&j)quad(h-steps-2,h-steps-1,h,h-1)
    }
    const cord=new T.Color('#c6b792'),cuff=new T.Color('#224b40')
    // Lay a narrow reinforcing tape over each radial seam and both hems.
    for(let m=0;m<3;m++){
      const n=m===0?bands:steps
      for(let j=0;j<=n;j++){
        for(let edge=0;edge<=1;edge++){
          const t=m===0?j/n:m===1?.02*edge:1-.011*edge,s=m===0?.037*edge:j/n
          const [a,b]=cloth(k,s,t)
          a[0]*=1.003;a[2]*=1.003;a[1]+=.002
          b[1]+=.001
          vertex(a,b,m===1?cuff:cord)
        }
        const l=verts.length/3
        if(j)quad(l-4,l-3,l-1,l-2)
      }
    }
    const a=k*angle
    // Three lines run down to each of the four webbing loops.
    const x=sine(a+.12)>0?.227:-.227,z=cosine(a+.12)>0?.197:-.197
    const [ring,loose]=cloth(k,0,0)
    for(let i=0;i<=7;i++){
      const t=i/7,e=sine(t*Math.PI)
      const flex=z>0?.109*e:0
      for(let j=0;j<4;j++){
        const dx=.0029*cosine(j*Math.PI*.5),dz=.0029*sine(j*Math.PI*.5)
        const live:Vec=[x+(ring[0]-x)*t+dx,ring[1]*t-.018*e,z+(ring[2]-z)*t+dz]
        // The first half runs back over the top. Only the last part
        // trails below the back fold when the canopy is fully gathered.
        const feed=z>0?Math.max(0,(t-.714)/.286):t
        const slack:Vec=[x+(loose[0]-x)*feed+dx+flex*.16*sine(k),.003*(1-t)+loose[1]*feed+.012*e,
          z+(loose[2]-z)*t+dz-(z<0?.035:.055)*e]
        vertex(live,slack,cord,1,t)
      }
      const l=verts.length/3
      if(i)for(let j=0;j<4;j++){
        const h=l-8+j,n=l-8+(j+1)%4
        quad(h,n,n+4,h+4)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(triangles)
  g.computeVertexNormals()
  const shapes=[fall,folds].map(vertices=>{
    const shape=new T.BufferGeometry()
    shape.setIndex(g.index);shape.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    shape.computeVertexNormals()
    return shape
  })
  for(const attr of ['position','normal'] as const)
    g.morphAttributes[attr]=shapes.map(shape=>shape.attributes[attr] as T.BufferAttribute)
  g.computeBoundingSphere()
  return g
}
