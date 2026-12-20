// SPDX-License-Identifier: MIT
import type {Vec} from '../../../src/content/schema'
import type {SurfaceData} from '../../../src/content/surface'
import type {Basin} from '../../../src/content/water'

// Changing one sample only changes its six incident triangles. Their
// union is the hexagon |u|, |v|, |u+v| <= pitch in local XZ. Use all six
// separating axes so narrow water slivers between lattice points count.
export function shoreline(bodies:Basin[],quays:[Vec,Vec,Vec][]=[]){
  const mesh=bodies.flatMap(({faces})=>faces).concat(quays).map(t=>{
    const x=t.map(p=>p[0]),z=t.map(p=>p[2]),d=x.map((u,i)=>u+z[i])
    const axes=t.map((p,i)=>{
      const q=t[(i+1)%3],a=q[2]-p[2],b=p[0]-q[0],m=t.map(r=>a*r[0]+b*r[2])
      return {a,b,l:Math.min(...m),r:Math.max(...m),span:Math.max(Math.abs(a),Math.abs(b),Math.abs(a-b))}
    })
    return {x0:Math.min(...x),x1:Math.max(...x),z0:Math.min(...z),z1:Math.max(...z),
      d0:Math.min(...d),d1:Math.max(...d),axes}
  })
  const bins=new Map<number,typeof mesh>(),side=16
  const key=(x:number,z:number)=>Math.floor(x/side)*65536+Math.floor(z/side)
  for(const t of mesh){
    for(let i=Math.floor((t.x0-2.01)/side);i<=Math.floor((t.x1+2.01)/side);i++)
    for(let j=Math.floor((t.z0-2.01)/side);j<=Math.floor((t.z1+2.01)/side);j++){
      const k=i*65536+j
      if(!bins.has(k))bins.set(k,[])
      bins.get(k)!.push(t)
    }
  }
  return (x:number,z:number,pitch:number)=>{
    if(pitch>2)throw Error('Unsupported road grid pitch')
    for(const f of bins.get(key(x,z))??[]){
      const r=pitch+.001
      if(x+r<f.x0||x-r>f.x1||z+r<f.z0||z-r>f.z1||x+z+r<f.d0||x+z-r>f.d1)continue
      if(f.axes.every(a=>{
        const d=a.a*x+a.b*z
        return d+r*a.span>=a.l&&d-r*a.span<=a.r
      }))return false
    }
    return true
  }
}

export function quays(s:SurfaceData){
  const out:[Vec,Vec,Vec][]=[],seen=new Set<string>()
  for(const pages of s.pages.values())for(const page of pages)if(page.kind==='quay'&&!seen.has(page.key)){
    seen.add(page.key)
    const p=s.triangles(page),v=(i:number):Vec=>[p[i],p[i+1],p[i+2]]
    for(let j=0;j<p.length;j+=9)out.push([v(j),v(j+3),v(j+6)])
  }
  return out
}
