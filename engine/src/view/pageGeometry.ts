// SPDX-License-Identifier: MIT
// Region packet decoding. Interpret the transposed offsets without making
// an expanded Float32 vertex copy or revisiting the whole mesh on first draw.
import * as T from 'three'

export type Fragment=[number,number,number,number,number,number]
const unit=4096
export function checkLayout(rows:Fragment[],size:number,faces:number,materials:number){
  let at=0,n=0
  if(!Array.isArray(rows)||rows.length>65536)throw Error('Invalid geometry directory')
  for(const row of rows){
    if(!Array.isArray(row)||row.length!==6||!row.every(Number.isFinite))throw Error('Malformed geometry fragment')
    const [count,,,,step,mat]=row
    if(!Number.isSafeInteger(count)||count<1||step<=0||!Number.isInteger(mat)||mat<0||mat>=materials)
      throw Error('Invalid geometry fragment')
    n+=count
    at+=count*(mat>=2?27:22)
    if(n>faces||at>size)throw Error('Geometry fragment out of range')
  }
  if(n!==faces||at!==size)throw Error('Geometry size mismatch')
}

export function* decodeFragment(data:Uint8Array,at:number,part:Fragment){
  const [count,,,,,material]=part,position=new Int16Array(count*9)
  const ink=material>=2?new Float32Array(count*12):new Uint8Array(count*12)
  const paint=at+18*count
  for(let begin=0;begin<count;begin+=unit){
    const end=Math.min(begin+unit,count)
    for(let k=0;k<9;k++){
      const offset=at+2*k*count
      if(k<3){
        for(let i=begin;i<end;i++)position[9*i+k]=data[offset+i]|data[offset+count+i]<<8
      }else{
        const ref=k%3
        for(let i=begin;i<end;i++)position[9*i+k]=position[9*i+ref]+(data[offset+i]|data[offset+count+i]<<8)
      }
    }
    if(material>=2){
      // Interpolate in UV space. Interpolating packed RGB would cross glyphs.
      for(let i=begin;i<end;i++)for(let j=0;j<3;j++){
        const start=paint+j*3*count+i,k=i*12+4*j
        const r=data[start],g=data[start+count],b=data[start+2*count]
        ink[k]=(r*16+(g>>4))/4095;ink[k+1]=1-((g&15)*256+b)/4095
      }
    }else for(let i=begin,k=begin*12;i<end;i++,k+=12){
      ink[k]=ink[k+4]=ink[k+8]=data[paint+i]
      ink[k+1]=ink[k+5]=ink[k+9]=data[paint+count+i]
      ink[k+2]=ink[k+6]=ink[k+10]=data[paint+2*count+i]
      ink[k+3]=ink[k+7]=ink[k+11]=data[paint+3*count+i]
    }
    if(end<count)yield
  }
  return {position,ink,at:paint+count*(material>=2?9:4)}
}

/** Match Three's exact local-space AABB and bounding sphere. Calling the
 * default BufferGeometry methods in the first visible frame walks every
 * vertex through three BufferAttribute getters several times. */
export function* regionBounds(p:Int16Array|Float32Array){
  let x=Infinity,y=x,z=x,X=-Infinity,Y=X,Z=X
  for(let i=0;i<p.length;){
    const end=Math.min(p.length,i+unit*9)
    for(;i<end;i+=3){
      const u=p[i],v=p[i+1],w=p[i+2]
      x=Math.min(u,x);X=Math.max(u,X)
      y=Math.min(v,y);Y=Math.max(v,Y)
      z=Math.min(w,z);Z=Math.max(w,Z)
    }
    if(i<p.length)yield
  }
  const box=new T.Box3(new T.Vector3(x,y,z),new T.Vector3(X,Y,Z))
  const c=box.getCenter(new T.Vector3())
  let radius2=0
  for(let i=0;i<p.length;){
    const end=Math.min(p.length,i+unit*9)
    for(;i<end;i+=3){
      const a=p[i]-c.x,b=p[i+1]-c.y,d=p[i+2]-c.z
      radius2=Math.max(radius2,a*a+b*b+d*d)
    }
    if(i<p.length)yield
  }
  return {box,sphere:new T.Sphere(c,Math.sqrt(radius2))}
}
