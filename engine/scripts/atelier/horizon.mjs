// SPDX-License-Identifier: MIT
// Bake diffuse visibility on each deforming control point in rest pose.
// Rectangular depth buffers are only intermediate geometric samples.
// Result is one byte per vertex and morph, no new runtime render pass.
export function horizon(bytes,steps=144){
  const N=bytes.readUInt16LE(6),F=bytes.readUInt16LE(8)
  const faces=[],nbr=Array.from({length:N},()=>new Set())
  function tri(a,b,c){
    faces.push(a,b,c)
    nbr[a].add(b).add(c);nbr[b].add(a).add(c);nbr[c].add(a).add(b)
  }
  for(let f=0;f<F;f++){
    const at=10+N*33+8*f
    const a=bytes.readUInt16LE(at),b=bytes.readUInt16LE(at+2)
    const c=bytes.readUInt16LE(at+4),d=bytes.readUInt16LE(at+6)
    tri(a,b,c)
    if(c!==d)tri(a,c,d)
  }
  const size=576,scale=1.55,depth=new Float32Array(size*size)
  const output=Buffer.alloc(N*4)
  for(let form=0;form<4;form++){
    const array=()=>new Float64Array(N)
    const x=array(),y=array(),z=array(),nx=array(),ny=array(),nz=array()
    const u=array(),v=array(),d=array(),weight=array(),shade=array()
    for(let j=0;j<N;j++){
      const at=10+form*N*8+j*6
      x[j]=bytes.readInt16LE(at)*.01;y[j]=bytes.readInt16LE(at+2)*.01+27
      z[j]=bytes.readInt16LE(at+4)*.01+54
    }
    for(let k=0;k<faces.length;k+=3){
      const a=faces[k],b=faces[k+1],c=faces[k+2]
      const ax=x[b]-x[a],ay=y[b]-y[a],az=z[b]-z[a]
      const bx=x[c]-x[a],by=y[c]-y[a],bz=z[c]-z[a]
      for(const j of [a,b,c]){
        nx[j]+=ay*bz-az*by;ny[j]+=az*bx-ax*bz;nz[j]+=ax*by-ay*bx
      }
    }
    for(let i=0;i<steps;i++){
      const phi=i*2.399963229728653,h=2*(i+.5)/steps-1,r=Math.sqrt(1-h*h)
      const a=Math.cos(phi),b=Math.sin(phi)
      depth.fill(-1e3)
      for(let j=0;j<N;j++){
        const q=x[j]*a+z[j]*b
        u[j]=(z[j]*a-x[j]*b)*scale+size*.5
        v[j]=(y[j]*r-q*h)*scale+size*.5
        d[j]=q*r+y[j]*h
      }
      for(let k=0;k<faces.length;k+=3){
        const j=faces[k],m=faces[k+1],n=faces[k+2]
        const ax=u[m]-u[j],ay=v[m]-v[j],az=d[m]-d[j]
        const bx=u[n]-u[j],by=v[n]-v[j],bz=d[n]-d[j]
        const det=ax*by-ay*bx
        if(Math.abs(det)<.001)continue
        const x0=Math.ceil(Math.min(u[j],u[m],u[n])),x1=Math.floor(Math.max(u[j],u[m],u[n]))
        const y0=Math.ceil(Math.min(v[j],v[m],v[n])),y1=Math.floor(Math.max(v[j],v[m],v[n]))
        for(let t=y0;t<=y1;t++)for(let s=x0;s<=x1;s++){
          const r=s-u[j],f=t-v[j],l=(r*by-f*bx)/det,g=(f*ax-r*ay)/det
          if(l<0||g<0||l+g>1)continue
          const p=t*size+s
          depth[p]=Math.max(depth[p],d[j]+l*az+g*bz)
        }
      }
      for(let j=0;j<N;j++){
        const k=Math.max(0,((nx[j]*a+nz[j]*b)*r+ny[j]*h))*(.78+.33*h)
        if(k<=0)continue
        const p=Math.round(v[j])*size+Math.round(u[j])
        const delta=depth[p]-d[j]
        const occ=Math.min(1,Math.max(0,(delta-.49)/1.44))
        shade[j]+=k*occ/(1+.00037*delta*delta)
        weight[j]+=k
      }
    }
    const raw=shade.map((s,j)=>weight[j]>.000001?s/weight[j]:0)
    for(let j=0;j<N;j++){
      let total=0
      for(const i of nbr[j])total+=raw[i]
      const val=.68*raw[j]+.32*total/Math.max(1,nbr[j].size)
      output[form*N+j]=Math.round(255*Math.min(1,val))
    }
  }
  return output
}
