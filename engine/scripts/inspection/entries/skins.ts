// SPDX-License-Identifier: MIT
// Test the final mounted surface, including material levels that stream
// separately. Looking only at the contact heights misses a lawn on a stair.
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

type Face={ax:number;az:number;ay:number;ux:number;uz:number;uy:number
  vx:number;vz:number;vy:number;inv:number;ink:number}
type Box=[x0:number,z0:number,x1:number,z1:number]

export function skins([x0,z0,x1,z1]:Box,lo:number,hi:number,twoSided=false){
  const dir=mkdtempSync(join(tmpdir(),'wushan-skins-'))
  let data:Buffer
  try{
    const out=join(dir,'world')
    execFileSync(process.execPath,['--import','tsx','scripts/inspection/sitefit/capture.ts',
      out,...[x0,z0,x1,z1,1].map(String),'--authoring'],{stdio:['ignore','ignore','inherit']})
    data=readFileSync(join(out,'visible.bin'))
  }finally{rmSync(dir,{recursive:true,force:true})}
  if(!data.length||data.length%44)throw Error('Incomplete mounted surface')
  const cells=new Map<number,Face[]>()
  const bucket=(x:number,z:number)=>Math.floor(x)*65536+Math.floor(z)
  for(let i=0;i<data.length;i+=44){
    const ay=data.readFloatLE(i+12),by=data.readFloatLE(i+24),cy=data.readFloatLE(i+36)
    if(Math.max(ay,by,cy)<lo||Math.min(ay,by,cy)>hi)continue
    const ax=data.readFloatLE(i+8),bx=data.readFloatLE(i+20),cx=data.readFloatLE(i+32)
    const az=data.readFloatLE(i+16),bz=data.readFloatLE(i+28),cz=data.readFloatLE(i+40)
    const ux=bx-ax,vx=cx-ax,uz=bz-az,vz=cz-az
    const det=uz*vx-ux*vz
    // Imported stair flights can have a reflected local frame. For these
    // inspect the upper envelope of the signed finish on either winding.
    if((twoSided?Math.abs(det):det)<=1e-9)continue
    const f:Face={ax,az,ay,ux,uz,uy:by-ay,vx,vz,vy:cy-ay,inv:1/det,ink:data.readUInt32BE(i+4)}
    const mx=Math.min(x1,Math.floor(Math.max(ax,bx,cx))),mz=Math.min(z1,Math.floor(Math.max(az,bz,cz)))
    for(let x=Math.max(x0,Math.floor(Math.min(ax,bx,cx)));x<=mx;x++)
      for(let z=Math.max(z0,Math.floor(Math.min(az,bz,cz)));z<=mz;z++){
        const k=bucket(x,z),row=cells.get(k)
        if(row)row.push(f)
        else cells.set(k,[f])
      }
  }
  return (x:number,z:number,accept:(ink:number)=>boolean,ceiling=Infinity)=>{
    let level=-Infinity
    for(const f of cells.get(bucket(x,z))??[]){
      if(!accept(f.ink))continue
      const dx=x-f.ax,dz=z-f.az
      const a=(dz*f.vx-dx*f.vz)*f.inv,b=(f.uz*dx-f.ux*dz)*f.inv
      if(a>=-1e-6&&b>=-1e-6&&a+b<=1.000001){
        const y=f.ay+a*f.uy+b*f.vy
        if(y<=ceiling)level=Math.max(level,y)
      }
    }
    return level
  }
}
