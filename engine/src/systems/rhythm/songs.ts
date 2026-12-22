// SPDX-License-Identifier: MIT
// Eight petals numbered clockwise from 1 o'clock. One character per eighth.
// Uppercase = sustain to the next beat. A '+' is the two top keys together.
export const songs=['lagoon','soda','orbit'] as const
export type Song=typeof songs[number]
export const keys=['J','K','L',';','A','S','D','F']
export const attractIndex=(side:number,count:number)=>(1-side)%count
export const codes=['KeyJ','KeyK','KeyL','Semicolon','KeyA','KeyS','KeyD','KeyF']
export const angle=(lane:number)=>(lane+.5)*Math.PI/4-Math.PI/2
export type Note={at:number;lane:number;length:number}
export type SongData={
  id:Song;title:string;genre:string;level:string;bpm:number
  beat:number;duration:number;notes:Note[];lanes:number[];color:string;accent:string
}
const bars=(id:Song,title:string,genre:string,level:string,bpm:number,color:string,accent:string,score:string):SongData=>{
  const sheet=score.replace(/\s/g,'')
  const beat=60/bpm,notes:Note[]=[]
  // Four beats of lead-in, then a DJ tail to let the last hit ring out.
  for(const [i,c] of [...sheet].entries()){
    if(c==='.')continue
    const at=(4+i/2)*beat,hold=/[A-H]/.test(c)
    for(const lane of c==='+'?[7,0]:[hold?c.charCodeAt(0)-65:Number(c)])
      notes.push({at,lane,length:hold?beat:0})
  }
  const lanes=[...new Set(notes.map(n=>n.lane))].sort((a,b)=>a-b)
  return {id,title,genre,level,bpm,color,accent,beat,notes,lanes,duration:(4+sheet.length/2+2)*beat}
}
// Original arrangements. Start with two alternating fingers, introduce
// neighbours in pairs, then move to long tones and two-hand accents.
export const tunes:Record<Song,SongData>={
  lagoon:bars('lagoon','风过星湖','LAKE POP','轻松',100,'#42fbe0','#ffe57d',`
    7.0.7.0. 7.0.7... 6.1.6.1. 6.1.7...
    7.0.6.1. 7.0.6.1. 6.7.0.1. 1.0.7...
    7.0.6.1. 7.06..1. 6.70..1. 7.0.7...
  `),
  soda:bars('soda','木棉汽水','CITY FUNK','进阶',120,'#ff897d','#ffde70',`
    6.7.0.1. 6.70..1. 5.6.1.2. F...2.1.
    7.0.61.2 .5.6.10. 7.02..51 B...6.1.
    5.6.7.0. 1.20..71 5.61.2.1 H...0.2.
    7.61.20. 7.06..15 2.17.6.0 G...1...
  `),
  orbit:bars('orbit','天台信号','NEON BREAKS','挑战',135,'#be9bff','#68eeff',`
    +.70.61. 5.42.31. 7.61.52. A...7.6.
    50.71.62 4.35.27. +.61.70. E...31.7
    7.601.52 3.42.51. 7.62.41. H...1.2.
    +.60.52. 4.3.5160 2.51.70. C...6.4.
    4.35.26. 7.01.25. 6.70.61. +...+...
  `)
}
