// Build the index only for repeatedly sampled immutable pages. Candidate
// offsets are emitted in archive order. The engine still decides the exact
// height, hit order and face number, including overlapping walkable layers.
type Grid={lx:number,lz:number,sx:number,sz:number,n:number, cells:number[][]}
const cache=new WeakMap<Float32Array,Grid|number>()
const none:number[]=[]
function grid(v:Float32Array):Grid{
 let lx=Infinity,lz=Infinity,hx=-Infinity,hz=-Infinity
 for(let k=0;k<v.length;k+=3){
   lx=Math.min(lx,v[k]);hx=Math.max(hx,v[k]);lz=Math.min(lz,v[k+2]);hz=Math.max(hz,v[k+2])
 }
 const n=Math.max(3,Math.min(24,Math.ceil(Math.sqrt(v.length/90))))
 const sx=(n-1)/Math.max(.001,hx-lx),sz=(n-1)/Math.max(.001,hz-lz)
 const cells:number[][]=[]
 for(let k=0;k<v.length;k+=9){
   const a=Math.floor((Math.min(v[k],v[k+3],v[k+6])-lx)*sx)
   const b=Math.floor((Math.max(v[k],v[k+3],v[k+6])-lx)*sx)
   const c=Math.floor((Math.min(v[k+2],v[k+5],v[k+8])-lz)*sz)
   const d=Math.floor((Math.max(v[k+2],v[k+5],v[k+8])-lz)*sz)
   for(let j=c;j<=d;j++)for(let i=a;i<=b;i++)(cells[j*n+i]??=[]).push(k)
 }
 return {lx,lz,sx,sz,n,cells}
}
export function nightFaces(v:Float32Array,x:number,z:number){
 if(v.length<576)return null
 let g=cache.get(v)??0
 if(typeof g==='number'){
   if(g<4){cache.set(v,g+1);return null}
   g=grid(v);cache.set(v,g)
 }
 const a=Math.floor((x-g.lx)*g.sx),b=Math.floor((z-g.lz)*g.sz)
 return a<0||b<0||a>=g.n||b>=g.n?none:g.cells[a+g.n*b]??none
}
