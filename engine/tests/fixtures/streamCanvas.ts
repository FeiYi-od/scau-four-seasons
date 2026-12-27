// SPDX-License-Identifier: MIT
// Streaming tests exercise real WSP fetches and geometry in Node. Give
// procedural sign rasterisation a transparent image at the requested size.
export function streamCanvas(){
  const pixels=(_x:number,_y:number,w:number,h:number)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)})
  const context=new Proxy({getImageData:pixels},{get:(target,key)=>Reflect.get(target,key)??(()=>{})})
  return {getContext:()=>context}
}
