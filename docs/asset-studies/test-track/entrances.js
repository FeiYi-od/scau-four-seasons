// SPDX-License-Identifier: GPL-3.0-only
import {MathUtils} from 'three';

const oldHooks=[1.27,.421,-.422,-1.269];
const hooks=[1.48,.635,-.21,-1.055];

// Cab depths and hook mounts in the original photo study were estimates.
// Only the drivable instance uses the shallower passenger-side dash. Keep
// the payment label square, and move the extinguisher as a complete unit.
export function fitCabin(name,p){
  const web=/^Safety\.(Webbing|Hooks|RedLoops)/.test(name),fire=name.startsWith('Cab.Fire');
  const dash=/^Cab\.(Dash|Hatch|Fixing)/.test(name),label=name.startsWith('Fare.');
  const arch=/^(ArchPanel|ArchLip|ArchLiner|Mudflap|InnerWheelhouse)\./.test(name);
  if(!web&&!fire&&!dash&&!label&&!arch)return false;
  for(let i=0;i<p.length;i+=3){
    const x=p[i],z=p[i+2];
    if(x>=0)continue;
    // Radius the upper corners of the fibreglass enclosure without
    // taking space from the tread or changing the steering pivots.
    if(arch&&x<-.435){
      const y=MathUtils.smoothstep(p[i+1],.54,.68);
      if(z>1){
        const front=MathUtils.smoothstep(z,1.75,2.036);
        p[i+2]+=.029*y*(1-front)-front*(.069+.025*y);
      }
      if(z< -1)p[i+2]-=.039*MathUtils.smoothstep(z,-1.60,-1.38);
    }
    if(fire)p[i]+=.351;
    if(dash&&z<2.30)p[i+2]+=(2.30-z)*.60*Math.min(1,-x*5);
    if(label&&z>2.1)p[i+2]+=.027;
    if(web){
      // Keep the spare loop at the leading end of the front armrest.
      if(Math.abs(z-1.593)<.1){
        p[i+2]=1.734+(z-1.593)*.70;
        p[i+1]-=.04;
      }
      const k=oldHooks.findIndex(pos=>Math.abs(z-pos)<.1);
      if(k>=0){
        p[i+2]+=hooks[k]-oldHooks[k];
        p[i+1]-=.018;
      }
    }
  }
  return true;
}

// The open-side export still ships the short weather screen over the
// rear wheel. Wind that panel onto its roller for this dry-weather run.
export function entrances(bus,node){
  for(const part of bus.children){
    if(!part.isMesh)continue;
    const name=part.userData.name||part.name;
    if(fitCabin(name,part.geometry.attributes.position.array)){
      const g=part.geometry;
      g.attributes.position.needsUpdate=true;
      if(name.startsWith('Cab.Dash'))g.computeVertexNormals();
      g.computeBoundingSphere();g.computeBoundingBox();
    }
    if(!name.startsWith('RainCurtain.R.05.'))continue;
    const g=part.geometry=part.geometry.clone(),p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const d=1.934-p.getY(i),a=d/.034;
      const r=.035+(p.getX(i)+.8)*.5-d*.004;
      p.setXY(i,-.785-r*Math.cos(a),1.95-r*Math.sin(a));
    }
    g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox();
  }

  // Swing each hanging safety loop forward around its sewn eye. The two
  // rigid guard rods and all hooks remain fixed. Loop meshes are combined
  // by material in the GLB, so index them once by hook position.
  const swing=[0,0,0,0];
  const groups=['Safety.Webbing.minibus_black','Safety.RedLoops.minibus_safety'].map(name=>{
    const o=node(name),g=o.geometry=o.geometry.clone();
    const p=g.attributes.position,n=g.attributes.normal;
    const base=p.clone(),norm=n.clone();
    const ids=hooks.map(()=>[]);
    for(let i=0;i<p.count;i++){
      if(p.getX(i)>0)continue;
      const k=hooks.findIndex(z=>Math.abs(p.getZ(i)-z)<.1);
      if(k>=0)ids[k].push(i);
    }
    return {g,p,n,base,norm,ids};
  });
  return riders=>{
    hooks.forEach((z,k)=>{
      const walker=riders.find(r=>r.seat.userData.row===k+2&&r.board<1);
      const t=walker?.board??1;
      const angle=-(k===0?.33:.56)*MathUtils.smoothstep(t,-.11,.12)*(1-MathUtils.smoothstep(t,.48,.72));
      if(angle===swing[k])return;
      swing[k]=angle;
      const s=Math.sin(angle),c=Math.cos(angle);
      for(const {g,p,n,base,norm,ids} of groups){
        if(!ids[k].length)continue;
        for(const i of ids[k]){
          const y=base.getY(i)-1.028,dz=base.getZ(i)-z;
          p.setY(i,1.028+c*y-s*dz);p.setZ(i,z+s*y+c*dz);
          n.setY(i,c*norm.getY(i)-s*norm.getZ(i));
          n.setZ(i,s*norm.getY(i)+c*norm.getZ(i));
        }
        p.needsUpdate=n.needsUpdate=true;
        g.computeBoundingSphere();
      }
    });
  };
}
