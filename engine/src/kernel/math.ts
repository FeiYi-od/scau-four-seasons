import type {Vec,Quat} from '../content/schema'
type XYZ={x:number;y:number;z:number}
export const xyz=([x,y,z]:Vec)=>({x,y,z})
export const vec=({x,y,z}:XYZ):Vec=>[x,y,z]
export const quat=({x,y,z,w}:XYZ&{w:number}):Quat=>[x,y,z,w]
export const rot=([x,y,z,w]:Quat)=>({x,y,z,w})
export const vadd=(a:Vec,b:Vec,k=1):Vec=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]
export const delta=(a:Vec,b:Vec):Vec=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
export const mul=(v:Vec,k:number):Vec=>[v[0]*k,v[1]*k,v[2]*k]
export const norm=(v:Vec)=>Math.hypot(...v)
export const dist=(a:Vec,b:Vec)=>norm(delta(a,b))
export const plane=(a:Vec,b:Vec)=>Math.hypot(a[0]-b[0],a[2]-b[2])
export const dot=(a:Vec,b:Vec)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export const clamp=(x:number,a=0,b=1)=>Math.max(a,Math.min(b,x))
export const wave=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x))
export const approach=(x:number,target:number,dx:number)=>x+clamp(target-x,-dx,dx)
export function forward(yaw:number,pitch=0):Vec{
  const c=Math.cos(pitch)
  return [-Math.sin(yaw)*c,Math.sin(pitch),-Math.cos(yaw)*c]
}
export const right=(yaw:number):Vec=>[Math.cos(yaw),0,-Math.sin(yaw)]
export const look=(from:Vec,to:Vec)=>Math.atan2(from[0]-to[0],from[2]-to[2])
export function yawQ(a:number):Quat{return [0,Math.sin(a/2),0,Math.cos(a/2)]}
export function euler([x,y,z]:Vec):Quat{
  const a=Math.cos(x/2),b=Math.cos(y/2),c=Math.cos(z/2),i=Math.sin(x/2),j=Math.sin(y/2),k=Math.sin(z/2)
  return [i*b*c+a*j*k,a*j*c-i*b*k,a*b*k+i*j*c,a*b*c-i*j*k]
}
export function inBox(p:Vec,c:Vec,s:Vec,margin=0):boolean{
  return Math.abs(p[0]-c[0])<s[0]/2+margin&&Math.abs(p[1]-c[1])<s[1]/2+margin&&Math.abs(p[2]-c[2])<s[2]/2+margin
}
export const zero=():Vec=>[0,0,0]
