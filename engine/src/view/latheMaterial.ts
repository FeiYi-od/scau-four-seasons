// SPDX-License-Identifier: MIT
// Interpolate unit vectors rather than octahedral codes across the fold.
// The existing panel varying is free for surfaces without window UVs.
export const latheVertex=/*glsl*/`
      float packedAxis=paneCorner-256.;
      float family=1.+floor(packedAxis/16384.);
      vec2 uv=vec2(mod(packedAxis,128.),mod(floor(packedAxis/128.),128.))/63.-1.;
      vec3 n=vec3(uv.x,1.-abs(uv.x)-abs(uv.y),uv.y);
      if(n.y<0.)n.xz=(1.-abs(n.zx))*sign(n.xz);
      panel=normalize(n)+vec3(0.,family*4.,0.);
`

export const latheStone=/*glsl*/`
vec3 mineralGrain(vec3 p,vec3 weights){
  return texture2D(surfaceNoise,p.zy).rgb*weights.x
       + texture2D(surfaceNoise,p.xz).rgb*weights.y
       + texture2D(surfaceNoise,p.xy).rgb*weights.z-.5;
}
`

export const latheLighting=/*glsl*/`
      // Only the surveyed spun pieces use this branch. Blend three
      // mip-filtered projections to avoid seams at grazing angles.
      vec3 weights=n*n;
      weights*=weights;
      weights/=dot(weights,vec3(1.));
      vec3 grain=mineralGrain(point*2.48,weights);
      vec3 vein=mineralGrain(point*.344,weights);
      float nearby=1.-smoothstep(4.,13.,d);
      float pores=smoothstep(.21,.42,-vein.g+grain.r*.31);
      float quartz=smoothstep(.2,.42,grain.b+.18*vein.g);
      float occluded=max(0.,-n.y);
      float water=wetness*sky*(.34+.66*smoothstep(-.4,.5,n.y));
      bool stripe=lathe==1.&&(pigment(paint.rgb)==0xeec533||pigment(paint.rgb)==0x282a2b);
      float grainGain=stripe?.14:lathe==2.?.61:.79;
      tint*=1.+grainGain*nearby*(.183*grain.r+.115*grain.g-.097*pores+.133*quartz+.075*vein.g+.061*vein.b);
      if(lathe==2.)tint*=vec3(1.076,1.045,1.007);
      tint*=1.-water*.117;
      smoothness=(stripe?.23:lathe==1.?.097:.046)+.224*water;
      smoothness*=1.+.16*grainGain*grain.r;
      vec3 r=reflect(-eye,n);
      float horizon=smoothstep(-.24,.165,r.y);
      vec3 lobe=mix(skyTint*vec3(.137,.129,.118),skyTint,horizon);
      float sheen=pow(clamp(1.-dot(n,eye),0.,1.),4.);
      specular+=lobe*(.012+.147*sheen)*(.48*water+smoothness)*sky;
      float rim=.017+.165*pow(facing,3.);
      specular+=skyTint*sky*rim*(.13+smoothness);
      ambient+=vec3(.081,.066,.051)*day*sky*(.34+occluded);
`
