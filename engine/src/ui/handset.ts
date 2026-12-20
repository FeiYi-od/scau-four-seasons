// SPDX-License-Identifier: MIT
// This clock belongs to the presenter, not the simulation. Reversing a
// gesture (even before the handset leaves the pocket) retraces the path.
export const raiseTime=.72,stowTime=.536
export function smoothRange(value:number,start:number,end:number){
  const x=Math.max(0,Math.min(1,(value-start)/(end-start)))
  return x*x*(3-2*x)
}
export function stepHandset(u:number,dt:number,open:boolean,reduced=false){
  if(reduced)return open?1:0
  const v=u+Math.max(0,dt)*(open?1/raiseTime:-1/stowTime)
  return v>1-1e-9?1:v<1e-9?0:v
}
// The pocket, wrist and screen are on one timeline. Keep the operating
// surface strictly unavailable until a real device has been raised.
export function screenLift(u:number){
  return smoothRange(u,.63,.988)
}
