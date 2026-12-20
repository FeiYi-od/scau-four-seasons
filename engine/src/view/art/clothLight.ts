// SPDX-License-Identifier: MIT
import {Mesh,MeshStandardMaterial,type Object3D} from 'three'

/** The campus sky is modelled by a hemisphere and a small number of suns.
 * At grazing angles a purely Lambertian weave drops into the ACES toe.
 * Approximate broad fibre scattering with the incident diffuse irradiance
 * already evaluated for this pixel. No extra light, texture or render pass. */
export function clothLight(root:Object3D){
  const installed=new Set<MeshStandardMaterial>()
  root.traverse(o=>{
    if(!(o instanceof Mesh)||!(o.material instanceof MeshStandardMaterial)||installed.has(o.material))return
    const m=o.material,prior=m.onBeforeCompile,key=m.customProgramCacheKey()
    const face=o.name==='head'
    installed.add(m)
    m.customProgramCacheKey=()=>key+(face?'|wushan-face-sky-1':'|wushan-fabric-sky-1')
    m.onBeforeCompile=(s,r)=>{
      prior.call(m,s,r)
      const patch=face?`
        reflectedLight.indirectDiffuse *= vec3(1.18,1.13,1.12);
      `:`
        vec3 yarn = max(diffuseColor.rgb,vec3(0.0));
        float thread = pow(1.-saturate(dot(geometryNormal,geometryViewDir)),2.7);
        float textile = smoothstep(.23,.65,roughnessFactor)*(1.-metalnessFactor);
        float darkYarn = 1.-smoothstep(.035,.42,dot(yarn,vec3(.26,.62,.12)));
        reflectedLight.indirectDiffuse *= 1.12 + textile*(.15+.38*darkYarn);
        reflectedLight.indirectSpecular += irradiance*RECIPROCAL_PI*textile
          *(.011+.063*thread)*(.44+1.70*sqrt(yarn));
      `
      s.fragmentShader=s.fragmentShader.replace('#include <lights_fragment_end>',
        '#include <lights_fragment_end>\n#if defined(RE_IndirectDiffuse)\n'+patch+'\n#endif')
    }
    m.needsUpdate=true
  })
}
