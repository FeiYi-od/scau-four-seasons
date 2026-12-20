// SPDX-License-Identifier: MIT
export const leafEdge=/*glsl*/`
  // Resolve the outline inside a pixel on the multisampled target.
  // Centre the ramp on the same isocontour as the compact cutout.
  #ifdef ALPHA_TO_COVERAGE
    float edge=clamp(fwidth(diffuseColor.a)*.54,.09,.30);
    diffuseColor.a=smoothstep(alphaTest-edge,alphaTest+edge,diffuseColor.a);
    if(diffuseColor.a==0.)discard;
  #else
    #include <alphatest_fragment>
  #endif
`
