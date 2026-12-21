// SPDX-License-Identifier: MIT
// Horizon of the visible geometry in view space. For each direction a
// single blocker owns the missing sky, even when several samples fall
// on the same column. The colour of that blocker returns a little light
// to the receiver. Both terms fade out before the screen boundary.
export const horizon=/*glsl*/`
vec3 nearbyLight(vec3 p,vec3 normal,vec2 centre){
  float z=-p.z;
  float radius=min(2.55,.48+z*.104);
  float reach=clamp(radius/(2.*z*slope.y*pixel.y),6.,142.);
  float bias=.0024+.00068*z;
  // Deterministic, no temporal accumulation (including after travel).
  float phase=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583718))));
  float angle=.78539816*phase;
  vec2 ray=vec2(cos(angle),sin(angle));
  vec3 loss=vec3(0.);
  float jitter=fract(phase*5.839);
  for(int i=0;i<8;i++){
    float rise=0.;
    vec2 source=centre;
    for(int j=0;j<3;j++){
      float t=(float(j)+.29+.44*jitter)/3.;
      vec2 screen=centre+pixel*ray*(1.65+reach*t*t);
      vec3 delta=pointAt(clamp(screen,.5*pixel,1.-.5*pixel))-p;
      float d2=dot(delta,delta);
      float h=max(0.,(dot(normal,delta)-bias)*inversesqrt(max(.00001,d2))-.045);
      float gap=clamp(1.-d2/(radius*radius),0.,1.);
      vec2 edge=min(screen,1.-screen);
      float candidate=h*gap*gap*smoothstep(.0,.027,min(edge.x,edge.y));
      if(candidate>rise){rise=candidate;source=screen;}
    }
    vec3 bounce=vec3(0.);
    if(rise>.001)bounce=textureLod(sceneColor,source,0.).rgb;
    // Bound the return from signs and bulbs. A bright neighbour can
    // soften an occlusion but must not become a second light source.
    vec3 transfer=.52*bounce/(.31+bounce);
    loss+=rise*(vec3(.948,.933,.901)-transfer);
    ray=mat2(.70710678,.70710678,-.70710678,.70710678)*ray;
    jitter=fract(jitter+.618034);
  }
  float fade=(1.-smoothstep(20.,52.,z))*smoothstep(.19,.68,z);
  return vec3(1.)-min(.62*vec3(1.),loss*.242)*fade;
}
`
