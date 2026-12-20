// SPDX-License-Identifier: GPL-3.0-only
import {BufferAttribute,Mesh,MeshBasicMaterial,PlaneGeometry,DoubleSide} from 'three';
import {Vehicle,stops} from './drive.js';

// Centreline of 紫荆路, Way 433 in the Wushan atlas, with a 5 m carriageway.
// Test only the straight section. Keep the entire bus inside this strip.
const centre=x=>483.73+(956.09-x)*.001;
const start={x:921.0621,z:482.2,a:-Math.PI/2+.001};
export class RoadVehicle extends Vehicle {
  constructor(meta,height){
    Object.assign(stops[0],start);
    super(meta);
    this.height=height;
  }
  at(p){
    return Math.abs(this.z-p.z)<1.42&&Math.abs(this.x-p.x)<4.25&&Math.cos(this.a-p.a)>.935;
  }
  distance(p){return Math.hypot(this.x-p.x,this.z-p.z)}
  fits(ax,az,a){
    for(const side of [-this.width,this.width])for(const f of [this.rear-this.len,this.rear+this.len]){
      const x=ax+side*Math.cos(a)+f*Math.sin(a),z=az-side*Math.sin(a)+f*Math.cos(a);
      if(x<818||x>1008||Math.abs(z-centre(x))>2.5)return false;
    }
    return true;
  }
  place(bus){
    const c=Math.cos(this.a),s=Math.sin(this.a);
    const contact=(f,l)=>this.height(this.ax+f*s+l*c,this.az+f*c-l*s);
    const w=this.track*.5,b=this.wheelbase;
    const fl=contact(b,w),fr=contact(b,-w),rl=contact(0,w),rr=contact(0,-w);
    const grade=(fl+fr-rl-rr)*.5/b,bank=(fl+rl-fr-rr)*.5/this.track;
    this.grade=grade;
    bus.position.set(this.x,(rl+rr)*.5+grade*this.rear,this.z);
    bus.rotation.set(-Math.atan(grade),this.a,Math.atan(bank),'YXZ');
  }
}

// Keep the diffuse shadow attached to the sampled road, including at grade
// changes. The directional shadow map alone leaves the underside very bright.
export function makeContact(scene,car){
  const geo=new PlaneGeometry(2.68,6.36,20,42);
  const pos=geo.attributes.position,xy=pos.array.slice(),rgba=[];
  for(let i=0;i<pos.count;i++){
    const x=Math.abs(pos.getX(i)),z=pos.getY(i);
    const distance=Math.max(0,x-.60)**2+Math.max(0,Math.abs(z)-2.15)**2;
    const wheel=(x-car.track/2)**2+Math.min((z+car.rear)**2,(z+car.rear-car.wheelbase)**2);
    rgba.push(.013,.016,.02,.43*Math.exp(-distance*8.8)+.37*Math.exp(-wheel*26));
  }
  geo.setAttribute('color',new BufferAttribute(new Float32Array(rgba),4));
  const mat=new MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    side:DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  mat.forceSinglePass=true;
  const mesh=new Mesh(geo,mat);
  mesh.frustumCulled=false;mesh.renderOrder=-1;
  scene.add(mesh);
  let lastX,lastZ,lastA;
  return ()=>{
    if(car.x===lastX&&car.z===lastZ&&car.a===lastA)return;
    lastX=car.x;lastZ=car.z;lastA=car.a;
    const c=Math.cos(lastA),s=Math.sin(lastA);
    for(let i=0;i<pos.count;i++){
      const x=lastX+xy[i*3]*c+xy[i*3+1]*s,z=lastZ-xy[i*3]*s+xy[i*3+1]*c;
      pos.setXYZ(i,x,car.height(x,z)+.019,z);
    }
    pos.needsUpdate=true;
  };
}
