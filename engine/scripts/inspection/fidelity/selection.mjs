// SPDX-License-Identifier: MIT
// Build a reversible draw list. The source vertex attributes and their order
// remain intact. Indices refer directly to the verified signed page.
export function subset(count,omit){
  if(!Number.isSafeInteger(count)||count<1||count>1e6||!Array.isArray(omit)||!omit.length)
    throw Error('Invalid draw list')
  const all=count*3
  const index=all<65535?new Uint16Array(all):new Uint32Array(all)
  let shown=0,p=0
  for(const [start,length] of omit){
    if(!Number.isSafeInteger(start)||start*3<p||!Number.isSafeInteger(length)||length<1||start+length>count)
      throw Error('Overlapping or out-of-bounds delivery fragments')
    while(p<start*3)index[shown++]=p++
    p+=length*3
  }
  while(p<all)index[shown++]=p++
  return index.slice(0,shown)
}
export function choose(level,distance,previous,present=true){
  if(level==='delivered'||!present)return null
  if(level==='auto'&&distance<(previous==='near'?8:6.5))return 'near'
  return 'mid'
}
