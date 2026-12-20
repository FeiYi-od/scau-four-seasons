// SPDX-License-Identifier: MIT

export const dropRate=16000
const tau=2*Math.PI

/** Two unrelated beds of small impacts. Use one buffer on each side of the
 * listener, not an audio node for every drop. The existing filtered air
 * carries the distant wash between the sharper nearby taps. */
export function rainTrack(left:boolean){
  const seconds=left?7.941:9.713
  const a=new Float32Array(Math.round(dropRate*seconds))
  let state=left?13951173:3781591
  function random(){
    state^=state<<13;state^=state>>>17;state^=state<<5
    return (state>>>0)/4294967296
  }
  const range=(lo:number,hi:number)=>lo+(hi-lo)*random()
  function tap(at:number,hz:number,energy:number,life:number){
    const first=Math.round(at*dropRate),count=Math.round(life*6*dropRate)
    const k=Math.exp(-1/(life*dropRate))
    const angle=tau*hz/dropRate,b=k*k,g=2*k*Math.cos(angle)
    let a1=Math.sin(angle),a2=0,impulse=0,envelope=1
    // Excite a short damped body and scatter the upper edge of the drop.
    const edge=range(.14,.41)
    for(let i=0;i<count;i++){
      const next=g*a1-b*a2
      const noise=random()-.5
      const spray=(noise-impulse)*envelope
      const rise=Math.min(1,i/8)
      const sample=(a1*edge+spray*(1-edge))*energy*rise
      a[(first+i)%a.length]+=sample
      a2=a1;a1=next
      impulse=noise
      envelope*=k
    }
  }
  for(let t=0;t<seconds;t+=range(.002,.017)){
    const close=random()<.086
    const energy=close?range(.36,.82):range(.05,.24)
    const hz=close?range(644,3040):range(1346,4340)
    const span=close?range(.003,.008):range(.001,.0035)
    tap(t,hz,energy,span)
    if(close)tap(t+range(.004,.019),hz*.71,energy*.46,span*1.22)
  }
  return a
}
