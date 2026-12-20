// SPDX-License-Identifier: MIT
const smooth=(x:number)=>{
  x=Math.min(1,Math.max(0,x))
  return x*x*(3-2*x)
}

// In the CC0 mesh a single sloping triangle spans each iris and both lids.
// Split shared edges locally in the bind pose, then round the socket. All
// new points bind rigidly to the cranium. No extra pass or facial mesh.
export function sockets(position:Float32Array,normal:Int8Array,uv:Uint16Array,index:Uint16Array){
  const n=position.length/3,max=n+1536
  const p=new Float32Array(max*3),norm=new Int8Array(max*3),st=new Uint16Array(max*2)
  const out=new Uint16Array(index.length+6*(max-n))
  p.set(position);norm.set(normal);st.set(uv)
  let count=n,k=0
  const edges=new Map<number,number>()
  const split=(a:number,b:number)=>{
    const key=Math.min(a,b)*65536+Math.max(a,b),found=edges.get(key)
    if(found!==undefined)return found
    if(count===max)throw Error('Facial patch budget exceeded')
    const i=count++
    for(let t=0;t<3;t++){
      p[3*i+t]=.5*(p[3*a+t]+p[3*b+t])
      norm[3*i+t]=Math.round(.5*(norm[3*a+t]+norm[3*b+t]))
    }
    for(let t=0;t<2;t++)st[2*i+t]=Math.round(.5*(st[2*a+t]+st[2*b+t]))
    edges.set(key,i)
    return i
  }
  function lengthSq(a:number,b:number){
    const x=Math.abs((p[3*a]+p[3*b])*500)-33.2
    const y=(p[3*a+1]+p[3*b+1])*500-1629.1
    if(x*x/484+y*y/169>1)return 0
    return ((p[3*a]-p[3*b])*1000)**2+((p[3*a+1]-p[3*b+1])*1000)**2
  }
  const face=(a:number,b:number,c:number)=>{out[k++]=a;out[k++]=b;out[k++]=c}
  function refine(a:number,b:number,c:number){
    const ab=lengthSq(a,b),bc=lengthSq(b,c),ca=lengthSq(c,a)
    const longest=Math.max(ab,bc,ca)
    if(longest<=3.6**2){face(a,b,c);return}
    if(longest===bc)[a,b,c]=[b,c,a]
    else if(longest===ca)[a,b,c]=[c,a,b]
    const j=split(a,b)
    refine(a,j,c);refine(j,b,c)
  }
  const near=(j:number)=>p[3*j+1]>1.59&&p[3*j+1]<1.666&&p[3*j+2]<-.045
  for(let j=0;j<index.length;j+=3){
    const a=index[j],b=index[j+1],c=index[j+2]
    if(near(a)||near(b)||near(c))refine(a,b,c)
    else face(a,b,c)
  }
  // Work in millimetres. Use the same outer canthus rise and gaze
  // centre as the lid shader; taper back into the nasal bridge.
  for(let i=0;i<count;i++){
    const j=i*3
    if(p[j+1]<1.607||p[j+2]>-.055)continue
    const x=Math.abs(p[j])*1000-33.2,y=p[j+1]*1000-1629.1-.039*x
    const weight=1-smooth((x*x/289+y*y/75-.386)/1.24)
    if(!weight)continue
    const depth=-88.9+.203*x+.015*x*x+.011*y*y-.192*y
    p[j+2]+=weight*(depth*.001-p[j+2])
    const ny=.022*y-.192,nx=Math.sign(p[j])*(.203+.030*x-.039*ny)
    const scale=127/Math.hypot(nx,ny,1)
    norm[j]=Math.round(norm[j]+weight*(nx*scale-norm[j]))
    norm[j+1]=Math.round(norm[j+1]+weight*(ny*scale-norm[j+1]))
    norm[j+2]=Math.round(norm[j+2]+weight*(-scale-norm[j+2]))
  }
  return {pos:p.subarray(0,count*3),normals:norm.subarray(0,count*3),uv:st.subarray(0,count*2),index:out.subarray(0,k)}
}
