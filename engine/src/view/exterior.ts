// SPDX-License-Identifier: MIT
// WSP stores source materials as a kind and a flat sRGB swatch. Use
// measured finishes from campus/{archkit,master,libdetail}.py, the south
// and centre district models and sampled vertical faces. An arbitrary
// red surface (paint, wood, roof, signs) is not evidence of masonry.
export const finishes={
  brick:[0xb85641,0xa14737,0x953d2d,0xb05941,0xa35238,0xba6a53,0xa85845,
    0xb5674e,0x9b533e,0xbc7258,0xb88161,0xa55f49,0xa85d43,0xc57f6f],
  stone:[0xd4caaf,0xc6b390,0xdbccb3,0x969185,0xacafae,0xcbc1b1,0x8e877c,0xb9b3ac,0xc2ad94],
  plaster:[0xe9e5d8,0xd6cfbb,0xd1ccbf,0xd8ceba,0xd8bc99,0xc88e65,0xbebeb7,0xe5e4de,0xe8e5dc,0xf5f4ed,0xebe9e1],
  metal:[0x838884,0xb4b09a,0xa9afad,0x969794,0x665f59,0xa8adb1]
} as const

export const matches=(swatches:readonly number[])=>swatches.map(code=>'id=='+code).join('||')

export const exterior=/*glsl*/`
int pigment(vec3 ink){
  ivec3 rgb=ivec3(floor(ink*255.+.5));
  return rgb.x*65536+rgb.y*256+rgb.z;
}
int finishOf(int id){
  if(${matches(finishes.brick)})return 1;
  if(${matches(finishes.stone)})return 2;
  if(${matches(finishes.plaster)})return 3;
  if(${matches(finishes.metal)})return 4;
  return 0;
}
// World-locked running bond with filtered joints and a shallow bevel.
// Fade colour and relief separately before they turn into distant noise.
// Return the firing variation, grout, and the two signed edge slopes.
vec4 coursing(vec2 uv,vec2 tile,float halfWidth,float pixel){
  vec2 q=uv/tile;
  q.x+=.5*mod(floor(q.y),2.);
  vec2 edge=fract(q)-.5;
  vec2 mm=(.5-abs(edge))*tile;
  float d=min(mm.x,mm.y);
  float blur=max(.001,pixel);
  float grout=1.-smoothstep(max(.0,halfWidth-blur),halfWidth+blur,d);
  float fade=1.-smoothstep(.14,.47,blur/min(tile.x,tile.y));
  grout*=min(1.,halfWidth/blur)*fade;
  vec2 slope=1.-smoothstep(vec2(.0),vec2(halfWidth*2.+blur),mm);
  slope*=sign(edge)*(1.-grout)*(1.-smoothstep(.43,2.7,blur/halfWidth));
  return vec4((seed(floor(q))-.5)*fade,grout,slope);
}
`

export const wall=/*glsl*/`
      if((k==0.||k==11.)&&abs(n.y)<.17&&d<106.){
        int surface=finishOf(id);
        float nearby=1.-smoothstep(34.,106.,d);
        if(surface>0&&surface<4){
          // Overall bleaching and vertical stains remain at middle
          // distance. Small pores and mineral grains are mip-filtered.
          vec2 drip=texture2D(surfaceNoise,uv*vec2(.032,.0026)+scale.xy*.0014).rg-.5;
          float stain=smoothstep(.048,.43,drip.r*.68+drip.g*.36+scale.b*.36+variation*.18);
          float worn=stain*nearby*(.58+.42*sky+.42*wetness*sky);
          tint*=1.-vec3(.058,.078,.095)*worn;
          tint*=1.+(variation*.068+scale.b*.036)*nearby;
          vec3 sand=texture2D(surfaceNoise,uv*.65+fleck.bg*.004).rgb-.5;
          float grit=close*(sand.r*.089+sand.b*.077);
          if(surface==1){
            // Measured face brick modules include a 7 mm bed joint.
            vec4 brick=coursing(uv+.0016*fleck.xy,vec2(.227,.067),.0035,pixel)*nearby;
            float glaze=brick.x;
            tint*=1.+vec3(.083,.119,.152)*glaze+grit+fleck.r*.057*close;
            vec3 lime=vec3(.774,.681,.576)*(.85+.15*tint.r);
            tint=mix(tint,lime,.64*brick.y);
            vec2 light=vec2(abs(n.z)>abs(n.x)?sunDir.x:sunDir.z,sunDir.y);
            sun*=1.+.58*dot(brick.zw,light)-.30*brick.y;
            ambient*=1.+.32*brick.w-.173*brick.y;
          }else if(surface==2){
            float crystal=smoothstep(.11,.34,-sand.r+.19*fleck.r);
            tint*=1.+grit-close*(.139*crystal-.072*fleck.b);
            smoothness=.118*nearby;
          }else{
            tint*=1.+grit*.63+.068*fleck.b*close;
          }
        }else if(surface==4){
          smoothness=nearby*.46;
          specular+=skyTint*sky*nearby*(.017+.087*facing*facing);
        }
      }
`
