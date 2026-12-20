// SPDX-License-Identifier: MIT
// Capture only tread contacts whose actual source triangles were removed.
// The old terrain arrays are kept unchanged, including these stale samples.
export function removedTreads(groups,packed,[faces,ranges],step){
  if(packed.length!==42*faces)throw Error('Retired step source mismatch')
  const data=new DataView(packed.buffer,packed.byteOffset,packed.byteLength)
  let first=0,group=0
  const grid=new Map()
  for(const [begin,n] of ranges)for(let f=begin;f<begin+n;f++){
    const offset=42*f
    // Original tread colours and material 40 in steps.js. Railings,
    // vertical risers, recessed nosings and general floors are ineligible.
    const swatch=data.getUint32(offset+6)
    if(swatch!==0xa19f9728&&swatch!==0xa29e9428)continue
    while(f>=first+groups[group][0]/3)first+=groups[group++][0]/3
    const g=groups[group]
    const vertices=[0,1,2].map(i=>[0,1,2].map(j=>
      g[j+2]+g[j+5]*data.getInt16(offset+14*i+j*2,true)))
    const [[x,y,z],[a,b,c],[u,v,w]]=vertices
    const det=(a-x)*(v-y)-(u-x)*(b-y)
    if(det<=1e-6)continue
    for(let i=Math.ceil(Math.min(x,a,u)/step);i<=Math.floor(Math.max(x,a,u)/step);i++)
      for(let j=Math.ceil(Math.min(y,b,v)/step);j<=Math.floor(Math.max(y,b,v)/step);j++){
        const dx=i*step-x,dy=j*step-y
        const m=(dx*(v-y)-dy*(u-x))/det,l=(dy*(a-x)-dx*(b-y))/det
        if(m< -1e-7||l< -1e-7||m+l>1.0000001)continue
        const entry={x:i*step,z:-j*step,y:z+m*(c-z)+l*(w-z),group,face:f,cut:[begin,n]}
        const key=i+'/'+j
        if(!grid.has(key)||grid.get(key).y<entry.y)grid.set(key,entry)
      }
  }
  return [...grid.values()]
}

export function retiredSupport(treads,grade,api,land,con,rev){
  const rows=[]
  for(const {x,z,y,group,face,cut} of treads){
    const step=grade.detail.steps.height(x,-z)
    if(step==null||Math.abs(step-y)>.001||grade.zijing(x,-z)!=null||con.lake(x,-z)!=null)continue
    const base=api.rideTerrain.surface(x,-z,land)+grade.rise(x,-z)
    const street=grade.pavement.surface(x,-z,base)
    const active=grade.detail.relief.contact(x,-z,street)
    const before=con.surface(x,-z,grade.detail.support(x,-z,base))
    const after=con.surface(x,-z,active)
    if(Math.abs(before-step)>.001||Math.abs(after-street)>.001||before-after<.12)continue
    rows.push({x,z,group,face,cut,before:Math.round(before*1000),after:Math.round(after*1000)})
  }
  return {schema:1,rev,units:'elevation-mm',rows:rows.sort((a,b)=>a.x-b.x||a.z-b.z)}
}
