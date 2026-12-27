// SPDX-License-Identifier: MIT
// Based on the CC BY 4.0 DeCIMo trials. Scripts and per-file SHA-256
// digests are in scripts/avatar/clips/perturbations.py.
import {Quaternion,Vector3} from 'three'
import {clamp} from '../../kernel/math'
import {smooth} from '../../systems/strike'
import type {Impact} from '../../systems/community/impact'
import data from '../../systems/clips/performance/reactions.json'
import type {Side} from './model'

const trials=data.trials
export type TrialName=keyof typeof trials
if(data.schema!=='wushan.reaction.v1'||data.rate!==50||Object.values(trials).some(t=>
  t.end-t.start!==4*(t.frames.length-1)||t.peak<=t.start||t.peak>=t.end||
  t.frames.some(f=>f.length!==32||!f.every(Number.isFinite))))throw Error('Invalid impact capture')

// Stateless across people and saves. Positions are in metres and the
// angular channels are exponential coordinates in the actor's basis.
export class RecoilSample{
  private readonly axis=new Vector3()
  private a:number[]=[]
  private b:number[]=[]
  private u=0
  private x=1
  private z=1
  weight=0
  name:TrialName='touch'
  sample(r:Impact,dir:Vector3,age:number,gain:number,contact:number){
    const light=r.response==='flinch'
    const across=Math.abs(dir.x)
    const side=across>(light?.63:.85)
    this.name=light?(side?'side-touch':'touch'):side?'lateral':across>.37?'glance':'stagger'
    const trial=trials[this.name]
    // The lab pushed from the back and the sides. Reflect fore/aft for
    // a frontal blow. A sagittal reflection also exchanges the limbs.
    this.z=dir.z>.02?-1:1
    const right=across>.37?(dir.x>0?1:-1):r.side
    this.x=side?-right:right
    const last=trial.frames.length-1
    const peak=(trial.peak-trial.start)/4
    const time=clamp(peak*clamp(contact)+(last-peak)*age/(light?31:34),0,last)
    const i=Math.floor(time)
    this.a=trial.frames[i];this.b=trial.frames[Math.min(i+1,last)]
    this.u=time-i
    this.weight=r.response==='fall'?0:gain*smooth(contact)*(1-smooth((age-(light?13:21))/(light?22:19)))
    return this
  }
  private scalar(k:number){return (this.a[k]+this.u*(this.b[k]-this.a[k]))*.0001}
  private index(side:Side){return (side==='L')===(this.x===1)?12:22}
  get force(){return this.scalar(11)*this.weight}
  get drop(){return -this.scalar(9)*this.weight}
  get travel(){return this.scalar(10)*this.weight}
  step(side:Side){return this.scalar(this.index(side)+6)}
  lift(side:Side){return this.scalar(this.index(side)+7)}
  roll(side:Side){return this.scalar(this.index(side)+8)*this.z}
  rotation(k:'chest'|'head'|'waist'|'arm'|'fore',gain:number,limit:number,side:Side='L'){
    const i=k==='chest'?0:k==='head'?3:k==='waist'?6:this.index(side)+(k==='arm'?0:3)
    // Axial vectors transform by det(M) M under either reflection.
    const v=this.axis.set(this.z*this.scalar(i),this.x*this.z*this.scalar(i+1),this.x*this.scalar(i+2))
    const a=v.length()
    const q=new Quaternion()
    return a<1e-7?q:q.setFromAxisAngle(v.multiplyScalar(1/a),Math.min(limit,a*gain)*this.weight)
  }
}
