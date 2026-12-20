// SPDX-License-Identifier: MIT
import type {Vector4} from 'three'

/** A tree and the surface under it must disappear into the same horizon.
 * The nearer of the two streaming limits sets the far falloff, even on
 * software renderers where terrain can end before the last trees. The
 * existing near-ground coefficient still follows the terrain budget. */
export function setRangeFog(veil:Vector4,density:number,terrain:number,forest:number){
  const reach=Math.min(terrain,forest)
  veil.set(density,1.53*.68/terrain,1.53*1.24/reach,1/reach)
}

// Preserve the atmospheric curve in rain and mist. In clear air the
// streaming veil only thickens towards the edge of the shared view.
// Both passes use radial distance and mix in linear light before output.
export const rangeFog=/*glsl*/`
uniform vec4 veil;
float rangeFog(float d){
  float air=veil.x*mix(.68,1.24,smoothstep(55.,180.,d));
  float edge=mix(veil.y,veil.z,smoothstep(.73,1.06,d*veil.w));
  float depth=d*max(air,edge);
  return 1.-exp(-depth*depth);
}
`

export function treeFog(fragment:string){
  return 'uniform vec3 skyTint;\n'+rangeFog+fragment.replace('#include <fog_fragment>','')
    .replace('#include <tonemapping_fragment>',`
      float haze=rangeFog(length(toLeaf));
      #ifdef TONE_MAPPING
        // Direct output has no HDR finish pass. A small amount of bright
        // sky before ACES can wash out a dark nearby crown. Ease in from
        // the low-light slope, without changing the distant optical depth.
        haze*=mix(.085,1.,smoothstep(.027,.45,haze));
      #endif
      gl_FragColor.rgb=mix(gl_FragColor.rgb,skyTint,haze);
      #include <tonemapping_fragment>`)
}
