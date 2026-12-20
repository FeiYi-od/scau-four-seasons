// SPDX-License-Identifier: GPL-3.0-only
// Estimated extension for the reverse-facing bench of the test vehicle.
// Metres in glTF vehicle space: X across, Y up, Z towards the driver.
import {BoxGeometry,BufferAttribute,BufferGeometry,CylinderGeometry,
        Quaternion,TorusGeometry,Vector3} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const v=(...args)=>new Vector3(...args);
const up=v(0,1,0),extraRibs=4,pitch=.046,end=2.675+extraRibs*pitch;
const post=.680,z=.068-end,top=1.015,bend=.063;
const label='Rear.Platform.';

// Pull back just the aft vertices of the original deck and brackets.
// This preserves the chamfer, rubber lip and forward mounting holes.
function extendStep(g,parts){
  const step=g.nodes.find(n=>n.name==='RearStep.wheel_fibreglass');
  const primitive=n=>g.meshes[n.mesh].primitives[0];
  const delta=end+g.accessors[primitive(step).attributes.POSITION].min[2];
  if(Math.abs(delta-extraRibs*pitch)>.00001)throw Error('尾踏板尺寸与 Zijing-04 不符');
  for(const n of g.nodes){
    if(!/^Rear(Step|StepEdge|StepInlay|Nosing|Brackets)\./.test(n.name))continue;
    const p=primitive(n),{POSITION:i,NORMAL:j}=p.attributes;
    const points=new Float32Array(parts[i].buffer,parts[i].byteOffset,parts[i].byteLength/4).slice();
    for(let k=2;k<points.length;k+=3)if(points[k]<-2.55)points[k]-=delta;
    const geo=new BufferGeometry().setAttribute('position',new BufferAttribute(points,3));
    geo.computeBoundingBox();
    Object.assign(g.accessors[i],{min:geo.boundingBox.min.toArray(),max:geo.boundingBox.max.toArray()});
    parts[i]=points;
    if(n.name==='RearBrackets.wheel_hot_rolled'){
      const bytes=parts[p.indices];
      const idx=new Uint16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2);
      geo.setIndex(new BufferAttribute(idx,1));
      geo.computeVertexNormals();
      parts[j]=geo.attributes.normal.array;
    }
  }
}

function metalwork(){
  const black=[],silver=[],rubber=[];
  const box=(group,at,x,y,d)=>group.push(new BoxGeometry(x,y,d).translate(...at));
  function rod(group,a,b,r,sides=16,open=false){
    const axis=b.clone().sub(a),centre=a.clone().lerp(b,.5);
    const q=new Quaternion().setFromUnitVectors(up,axis.clone().normalize());
    group.push(new CylinderGeometry(r,r,axis.length(),sides,1,open)
      .applyQuaternion(q).translate(...centre.toArray()));
  }
  // Match the original 46 mm tread spacing. Keep the two outer sockets clear.
  for(let i=1;i<=extraRibs;i++)box(rubber,[0,.3195,-2.607-pitch*i],i<extraRibs?1.355:1.245,.005,.014);
  // Toe stop sits below the lamps, whose bottom edges are at y=.400.
  box(black,[0,.349,z-.029],1.394,.067,.016);
  box(rubber,[0,.382,z-.029],1.397,.006,.020);
  for(const x of [-.611,-.42,-.21,0,.21,.42,.611])
    rod(silver,v(x,.349,z-.040),v(x,.349,z-.018),.005,8);
  // The main hoop has continuous quarter-circle bends, open at the joins.
  rod(black,v(-post+bend,top,z),v(post-bend,top,z),.018,20,true);
  rod(black,v(-post,.755,z),v(post,.755,z),.015,20);
  for(const side of [-1,1]){
    const x=side*post;
    const vertical=(group,y0,y1,r)=>rod(group,v(x,y0,z),v(x,y1,z),r,20);
    rod(black,v(x,.319,z),v(x,top-bend,z),.018,20,true);
    black.push(new TorusGeometry(bend,.018,20,12,Math.PI/2)
      .rotateZ(side<0?Math.PI/2:0).translate(x-side*bend,top-bend,z));
    vertical(black,.316,.329,.041);
    vertical(silver,.329,.342,.031);
    vertical(black,.342,.407,.024);
    vertical(silver,.407,.414,.025);
    for(const dx of [-.032,.032]){
      rod(silver,v(x+dx,.328,z),v(x+dx,.335,z),.005,6);
    }
    // Two ties run forward into the original sloping side rail.
    const slope=v(0,1.250-.674,-2.635+2.404).normalize();
    for(const y of [.755,.935]){
      const mount=v(x,y,-2.404-(y-.674)*.231/.576);
      rod(black,v(x,y,z),mount,.013);
      rod(black,mount.clone().addScaledVector(slope,-.027),mount.clone().addScaledVector(slope,.027),.020);
      vertical(black,y-.026,y+.026,.023);
      vertical(silver,y-.024,y-.017,.024);
      vertical(silver,y+.017,y+.024,.024);
      for(const pt of [v(x,y,z),mount]){
        const out=v(side,0,0);
        rod(silver,pt,pt.clone().addScaledVector(out,.026),.006,6);
      }
    }
  }
  return {minibus_black:black,minibus_nickel:silver,wheel_gasket:rubber};
}

// The stock GLB uses one tightly packed buffer view per accessor. Add only
// three draw calls; all fasteners share the existing satin nickel finish.
export function rearPlatform(g,parts){
  const root=g.nodes.find(n=>n.name==='Zijing.04');
  if(g.nodes.some(n=>n.name===label+'minibus_black'))return;
  extendStep(g,parts);
  root.extras.collision_half_length_m=Math.max(2.865,root.extras.collision_half_length_m);
  function attribute(data,bounds={}){
    const index=data.itemSize===1;
    const bufferView=parts.push(data.array)-1;
    g.bufferViews.push({buffer:0,target:index?34963:34962});
    return g.accessors.push({bufferView,componentType:index?5123:5126,count:data.count,
      type:index?'SCALAR':'VEC3',...bounds})-1;
  }
  for(const [key,shapes] of Object.entries(metalwork())){
    const material=g.materials.findIndex(m=>m.name===key+'.GLB');
    if(material<0)throw Error('找不到车尾材质 '+key);
    const geo=mergeGeometries(shapes);
    if(!(geo.index.array instanceof Uint16Array))throw Error('车尾结构过大');
    geo.computeBoundingBox();
    const bounds={min:geo.boundingBox.min.toArray(),max:geo.boundingBox.max.toArray()};
    const attributes={POSITION:attribute(geo.attributes.position,bounds),NORMAL:attribute(geo.attributes.normal)};
    const name=label+key,indices=attribute(geo.index);
    const mesh=g.meshes.push({name,primitives:[{attributes,indices,material}]})-1;
    root.children.push(g.nodes.push({name,mesh})-1);
  }
}
