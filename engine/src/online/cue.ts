// SPDX-License-Identifier: MIT
// Only short-lived body contacts cross the wire. The receiving game owns
// its skeleton, motion bank, clothing and all IK. No scene object, model
// identifier, animation time source or joint matrix comes from a peer.
export type BodyCue =
  | ['pose', depth:number, phone:number]
  | ['air', flags:number, vertical:number, flight:number, gather:number, land:number, fall:number, touch:number]
  | ['edge', kind:number, phase:number, flags:number, progress:number,
      x:number,y:number,z:number, lx:number,ly:number,lz:number, rx:number,ry:number,rz:number,
      height:number,rise:number,start:number,end:number,drop:number,travel:number,release:number,stride:number,
      up:number,forward:number,grade:number]

const unit=(n:number)=>n>=0&&n<=1000
export function validCue(v:unknown):v is BodyCue{
  if(!Array.isArray(v)||v.length>25)return false
  for(let i=1;i<v.length;i++)if(!Number.isSafeInteger(v[i])||Math.abs(v[i])>32000)return false
  switch(v[0]){
    case 'pose':return v.length===3&&unit(v[1])&&unit(v[2])
    case 'air':return v.length===8&&v[1]>=0&&v[1]<=31&&Math.abs(v[2])<=3200&&v.slice(3).every(unit)
    case 'edge':return v.length===25&&v[1]>=0&&v[1]<3&&v[2]>=0&&v[2]<5&&v[3]>=0&&v[3]<64&&
      unit(v[4])&&v.slice(5,14).every(n=>Math.abs(n)<=5500)&&unit(v[20])&&v.slice(22).every(n=>Math.abs(n)<=1500)
    default:return false
  }
}

// Resample contact targets at the same instant as the root. The measured
// grip minus the root is linear between packets, so a planted hand stays
// planted even when the torso is travelling rapidly past it.
export function blendCue(a:BodyCue|undefined,b:BodyCue|undefined,t:number):BodyCue|undefined{
  if(t<=0||a===b)return a
  if(t>=1)return b
  if(a?.[0]==='pose'&&!b)return ['pose',a[1]*(1-t),a[2]*(1-t)]
  if(!a&&b?.[0]==='pose')return ['pose',b[1]*t,b[2]*t]
  const next=t<.5?a:b
  if(!a||!b||a[0]!==b[0]||!next||a[0]==='edge'&&a[1]!==b[1])return next
  const result:BodyCue=[...next]
  const first=a[0]==='pose'?1:a[0]==='air'?2:4
  for(let i=first;i<a.length;i++)result[i]=Number(a[i])*(1-t)+Number(b[i])*t
  return result
}
