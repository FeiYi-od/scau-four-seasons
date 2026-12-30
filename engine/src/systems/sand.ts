// SPDX-License-Identifier: MIT
// The current campus still has the old east bleachers. Keep the training
// strip on the nearby level apron until the whole track is replaced.
import type {World} from '../kernel/world'

export const SAND_PIT={cx:1127.2,cz:-104.5,baseY:-17.302,width:4.03,length:9.52,yaw:.00654886} as const
const {cx,cz,width,length,yaw}=SAND_PIT
const c=Math.cos(yaw),s=Math.sin(yaw)
export function containsSand(x:number,z:number,margin=0){
  const a=x-cx,b=z-cz
  return Math.abs(c*a-s*b)<=width/2+margin && Math.abs(s*a+c*b)<=length/2+margin
}
const clamp01=(n:number)=>Math.min(1,Math.max(0,n))
const nx=205,nz=481,dx=width/(nx-1),dz=length/(nz-1)
const edge=(i:number,j:number)=>clamp01(Math.min(i*dx,(nx-1-i)*dx,j*dz,(nz-1-j)*dz)/.072)
const full={x0:0,x1:nx-1,z0:0,z1:nz-1}
function fresh(){
  const h=new Float32Array(nx*nz)
  let seed=875393855
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/2147483648-1
  }
  // Repeatable mounds, displaced lips of old landings and small clumps.
  // Their height is part of the initial bed, not a shader-only offset.
  for(const [pitch,scale] of [[.55,.008],[.20,.004],[.086,.0028],[.038,.0017]]){
    const stride=Math.ceil(width/pitch)+1
    const noise=Float32Array.from({length:stride*(Math.ceil(length/pitch)+1)},random)
    for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
      const x=i*dx/pitch,z=j*dz/pitch,a=Math.floor(x),b=Math.floor(z)
      const k=a+b*stride,u=(x-a)**2*(3-2*(x-a)),v=(z-b)**2*(3-2*(z-b))
      h[i+j*nx]+=scale*((1-v)*((1-u)*noise[k]+u*noise[k+1])
        +v*((1-u)*noise[k+stride]+u*noise[k+stride+1]))
    }
  }
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const x=i*dx,z=j*dz,k=i+j*nx
    const near=Math.min(x,width-x,z,length-z)
    h[k]+=.007*Math.exp(-(((near-.11)/.087)**2))
    h[k]*=edge(i,j)
  }
  for(const [x,z] of [[.74,2.3],[1.16,5.08],[2.66,3.29],[2.94,7.1]]){
    for(const foot of [-1,1]){
      const i0=Math.round((x+.105*foot)/dx),j0=Math.round((z+.035*random())/dz)
      for(let j=-14;j<=14;j++)for(let i=-9;i<=9;i++){
        const r=Math.hypot(i*dx/.077,(j*dz-i*dx*.16)/.135)
        h[i0+i+(j0+j)*nx]+=-.019*Math.exp(-1.4*r*r)+.006*Math.exp(-(((r-1.08)/.36)**2))
      }
    }
  }
  return h
}
function sample(a:Float32Array,i:number,j:number){
  const x=Math.max(0,Math.min(nx-2,Math.floor(i))),z=Math.max(0,Math.min(nz-2,Math.floor(j)))
  const u=i-x,v=j-z,k=z*nx+x
  return (a[k]*(1-u)+a[k+1]*u)*(1-v)+(a[k+nx]*(1-u)+a[k+nx+1]*u)*v
}

/** Local height field, metres. Only allocate it on approaching the pit.
 * The same vertices provide the rendered surface and the sole support. */
export class SandBed{
  readonly cx=cx;readonly cz=cz;readonly yaw=yaw;readonly baseY=SAND_PIT.baseY
  readonly width=width;readonly length=length;readonly nx=nx;readonly nz=nz
  private bed?:{rest:Float32Array;heights:Float32Array;pressure:Float32Array}
  revision=0
  dirty=full
  private previous=full
  private changed(area:typeof full){
    this.previous=this.dirty
    this.dirty=area
    this.revision++
  }
  /** Both shoes can land in one tick. Track two patches per bed, without
   * consuming them, so independent cameras may skip different frames. */
  changesSince(revision:number){
    if(revision===this.revision-1)return this.dirty
    if(revision!==this.revision-2)return full
    const a=this.previous,b=this.dirty
    return {x0:Math.min(a.x0,b.x0),x1:Math.max(a.x1,b.x1),
      z0:Math.min(a.z0,b.z0),z1:Math.max(a.z1,b.z1)}
  }
  private data(){
    if(!this.bed){
      const rest=fresh()
      this.bed={rest,heights:rest.slice(),pressure:new Float32Array(nx*nz)}
    }
    return this.bed
  }
  get heights(){return this.data().heights}
  get pressure(){return this.data().pressure}
  reset(){
    if(!this.bed)return
    this.bed.heights.set(this.bed.rest)
    this.bed.pressure.fill(0)
    this.changed(full)
  }
  contact(x:number,z:number){
    if(!containsSand(x,z))return
    const a=x-cx,b=z-cz,i=(c*a-s*b+width/2)/dx,j=(s*a+c*b+length/2)/dz
    const pressure=sample(this.pressure,i,j)
    return {height:this.baseY+sample(this.heights,i,j),pressure,drag:edge(i,j)*(.245-.115*pressure)}
  }

  /** One load event per footfall, not one per display frame. Approximate
   * mean normal force from weight and the energy stopped in a bent leg.
   * Compaction hardens the bed and limits further plastic settlement.
   * Part of the displaced material is pushed into the outline of the shoe. */
  stamp(x:number,z:number,heading:number,massKg:number,impactSpeed:number){
    if(!containsSand(x,z,.16)||!(massKg>0)||!Number.isFinite(massKg+impactSpeed+heading))return
    const i=(c*(x-cx)-s*(z-cz)+width/2)/dx,j=(s*(x-cx)+c*(z-cz)+length/2)/dz
    const x0=Math.max(0,Math.floor(i-.21/dx)),x1=Math.min(nx-1,Math.ceil(i+.21/dx))
    const z0=Math.max(0,Math.floor(j-.21/dz)),z1=Math.min(nz-1,Math.ceil(j+.21/dz))
    const u=Math.cos(heading-yaw),v=Math.sin(heading-yaw)
    const speed=Math.max(0,Math.min(8,impactSpeed))
    const load=massKg*(9.81+speed*speed/(2*.19))/.021  // Pa across a single sole
    const yieldFraction=1-Math.exp(-load/83000)
    const {rest,heights,pressure}=this.data()
    let displaced=0,total=0
    const rim:number[]=[]
    for(let b=z0;b<=z1;b++)for(let a=x0;a<=x1;a++){
      const tx=(a-i)*dx,tz=(b-j)*dz
      const side=tx*u-tz*v,along=-(tx*v+tz*u)
      // Broader ball of the foot, narrower waist and round heel.
      const r=Math.min(Math.hypot(side/.056,(along-.045)/.094),
                       Math.hypot(side/.046,(along+.073)/.064))
      if(r>=1.73)continue
      const k=b*nx+a,fade=edge(a,b)
      if(r>1.02){
        const w=fade*Math.sin(Math.PI*(r-1.02)/.71)**2
        rim.push(k,w);total+=w
        continue
      }
      const shape=clamp01((1.02-r)*1.52)
      const gain=yieldFraction*shape*shape*(3-2*shape)*fade
      const p=pressure[k]
      const target=p+(1-p)*gain
      const y=Math.max(-.05,rest[k]-.047*target)
      const drop=Math.max(0,heights[k]-y)
      heights[k]-=drop
      displaced+=drop
      pressure[k]=target
    }
    if(displaced<=0)return
    // The rest compacts in place. Distribute the ejected fraction, accounting
    // for the solid border, and bound the crest on repeated landings.
    if(total>0)for(let a=0;a<rim.length;a+=2){
      const k=rim[a]
      heights[k]=Math.min(rest[k]+.014,heights[k]+.35*displaced*rim[a+1]/total)
    }
    this.changed({x0,x1,z0,z1})
  }
}

// Deformation is local to the current play session, like water wakes.
const beds=new WeakMap<World,SandBed>()
export function sandFor(w:World){
  if(w.def.id!=='campus')return
  let bed=beds.get(w)
  if(!bed){bed=new SandBed();beds.set(w,bed)}
  return bed
}
