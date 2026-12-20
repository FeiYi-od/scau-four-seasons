// SPDX-License-Identifier: MIT
// A sparse tile directory in the first rows of a single R8 image. Only
// horizontal storeys with real receivers and occluders consume texels.
import type {Vec} from '../../content/schema'

export const block=8,texels=8,heightScale=8,side=block*texels+2
export type Layout={size:Vec;width:number;height:number}
export type Shadows=Layout&{url:string}
export function checkImprint(l:Layout,bytes:number){
  const {size,width,height}=l
  if(size.length!==3||size.some(v=>!Number.isInteger(v)||v<1||v>2048)||
    !Number.isInteger(width)||!Number.isInteger(height)||width%side||height%side||
    width<side||width>4096||height<side||height>4096||width*height!==bytes||
    2*size[0]*size[1]*size[2]>=bytes)throw Error('invalid-imprint')
}

export const imprint=/*glsl*/`
uniform sampler2D fixtureOcclusion;
uniform ivec3 stampSize;
uniform float stampWeight;
float obstruction(vec3 p){
  if(stampWeight<.001)return 0.;
  vec3 pos=p-lightMin;
  ivec3 cell=ivec3(floor(pos*vec3(1./${block}.,${heightScale}.,1./${block}.)+vec3(0.,.5,0.)));
  if(any(lessThan(cell,ivec3(0)))||any(greaterThanEqual(cell,stampSize)))return 0.;
  int head=(cell.x+stampSize.x*(cell.z+cell.y*stampSize.z))*2;
  ivec2 dims=textureSize(fixtureOcclusion,0);
  ivec2 ref=ivec2(head%dims.x,head/dims.x);
  float low=texelFetch(fixtureOcclusion,ref,0).r;
  float high=texelFetch(fixtureOcclusion,ref+ivec2(1,0),0).r;
  int slot=int(floor(low*255.+high*65280.+.5));
  if(slot==0)return 0.;
  int columns=dims.x/${side};
  vec2 origin=vec2(slot%columns,slot/columns)*${side}.+1.;
  vec2 st=(origin+(pos.xz-vec2(cell.xz)*${block}.)*${texels}.)/vec2(dims);
  return stampWeight*textureLod(fixtureOcclusion,st,0.).r;
}
`
