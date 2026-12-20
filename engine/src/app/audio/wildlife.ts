// SPDX-License-Identifier: MIT
// Procedural sound colours for near/far trees. These do not identify a bird
// or insect species. Independent tapes make a sparse chorus without camera-
// locked repetition, per-frame oscillators or a crop of overlapping cues.
export const canopyRate=12000
const tau=2*Math.PI
export function groveVoice(night:boolean,near:boolean){
  const sr=canopyRate,n=Math.round(sr*(night?(near?13.183:11.697):(near?19.127:13.483)))
  const a=new Float32Array(n)
  let seed=night?(near?456319:1329783):(near?8736841:2591829)
  const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296}
  const range=(lo:number,hi:number)=>lo+(hi-lo)*random()
  // Soft onset, curved pitch and a broken noisy trailing edge. A quiet
  // offset between calls is as important as their changing duration.
  function note(at:number,duration:number,level:number,centre:number,sweep:number,arch:number){
    const start=Math.round(at*sr),count=Math.round(duration*sr)
    if(start+count>=n-1)return
    let phase=range(0,tau)
    const trill=range(2.15,4.86)
    for(let j=0;j<count;j++){
      const u=j/count
      const f=centre*(1+sweep*(u-.5)+arch*Math.sin(Math.PI*u)+
        (night?.015:.008)*Math.sin(tau*u*trill)+(night?.025:.005)*(random()-.5))
      phase+=tau*f/sr
      const edge=Math.sin(Math.PI*u)
      const envelope=level*edge*(1-u)*(night?1.3:1.5)
      const body=night?Math.sin(phase)+.36*(random()-.5):Math.sin(phase)+.19*Math.sin(2*phase)+.057*(random()-.5)
      a[start+j]+=body*envelope
    }
  }
  if(night){
    // Nearby: irregular paired chirps with a rest. Far: lower, faster
    // trills from another direction. Avoid a single high metronome.
    let start=near?.83:.167
    while(start<n/sr-.32){
      const pitch=near?range(3010,3570):range(2330,2740)
      const groups=near?1+Math.floor(3*random()):1
      const strength=range(.49,.92)*(near?.86:.59)
      for(let k=0;k<groups;k++){
        const pulses=near?4+Math.floor(random()*5):22+Math.floor(random()*37)
        const spacing=near?range(.024,.042):range(.011,.017)
        const width=range(.57,.89)*spacing
        for(let i=0;i<pulses;i++){
          const u=(i+.5)/pulses
          const envelope=.16+.79*Math.sin(Math.PI*u)
          note(start,width*range(.79,1.16),strength*envelope*range(.61,1.11),
            pitch*(1+.035*u),range(-.085,.012),.036)
          start+=spacing*range(.87,1.15)
        }
        start+=range(.061,.21)
      }
      start+=near?range(1.04,2.79):range(.14,1.08)
    }
  }else{
    let start=near?1.37:.35
    while(start<n/sr-.33){
      const base=near?range(1430,1950):range(1160,1670)
      const calls=2+Math.floor(random()*3)
      const strength=range(.32,.69)
      for(let i=0;i<calls;i++){
        const duration=range(.036,.158)
        const pitch=base*range(.823,1.09)
        const rise=i===0||random()>.52
        note(start,duration,strength*range(.68,1.13),pitch,rise?range(.1,.51):range(-.42,-.24),rise?.096:.24)
        start+=duration+range(.028,.182)
      }
      start+=near?range(1.89,4.95):range(2.52,4.43)
    }
  }
  return a
}
