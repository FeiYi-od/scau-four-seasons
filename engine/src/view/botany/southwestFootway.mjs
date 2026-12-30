// SPDX-License-Identifier: MIT
export const gateYaw = .14471, c = Math.cos(gateYaw), s = Math.sin(gateYaw)
export const gate = (u, v) => [-683.794 + c*u - s*v, 487.591 - s*u - c*v]
export const width = z=>z<445 ? 4.8 : 5.055
export const outer = z=>z<485 ? 7.72 : z<486.35 ? 7.72-(z-485)*1.472 : z<489 ? 5.732 : 6.62
export const start = 402.6, end = 494.4
// 烘焙路面并非导航高程。前段按可见面每 2 m 采样，末段顺接原门前铺装。
// 2m 采样点从粤汉路 z=402 开始。z=448 起原地形有一道横向台阶。
const walkY = [5.617,5.620,5.620,5.624,5.629,5.639,5.648,5.666,5.688,5.719,
  5.754,5.793,5.833,5.874,5.915,5.942,5.967,5.984,5.997,5.996,5.992,5.981,5.971,
  5.811,5.799,5.786,5.722,5.713,5.720,5.695,5.690,5.688,5.683,5.704,5.706]
export function pavement(z, d) {
  if (z > 468) {
    const v = (487.591-z-s*d)/c
    const [x] = gate(d,v)
    const y = -5.639 - (d-5.3)*.0139 - v*.00371 + Math.max(0,-v-2)*.007
    if (z >= 470) return [x,y,z]
    const [x0,h0] = pavement(468,d), t = (z-468)/2
    return [x0+(x-x0)*t,h0+(y-h0)*t,z]
  }
  const i = Math.floor((z-402)/2), t = (z-402)/2 - i
  const x = z<427.03 ? -694.825+(z-402.554)*.04935 : -693.617+(z-427.03)*.16746
  const y = -walkY[i]*(1-t)-walkY[i+1]*t
  return [x+d,y+.026+(d-5.7)*(z>424 && z<448 ? .013 : 0),z]
}


export function onPaving(x,z,inset=0){
  // Keep the grass sampler clear of the east parking stalls, the two
  // hedge kerbs, and the continuous stair head / push strip. Preserve
  // the planted middle of the bed and the bank beyond the stairs.
  if(x>=-542.55-inset&&x<=-533.9+inset&&z>=330-inset&&z<=349.282+inset){
    if(z>=346.63-inset)return true
    if(z>=345.46-inset&&x<=-537.38+inset)return true
    if(z>=330.74-inset&&x>=-540.89-inset&&x<=-537.34+inset)return true
    if(z<=346.28+inset&&Math.min(Math.abs(x+542.22),Math.abs(x+540.92))<=.065+inset)return true
  }
  if(z<start-inset||z>end+inset||x< -692||x> -672)return false
  return x>=pavement(z,width(z))[0]-inset&&x<=pavement(z,outer(z))[0]+inset
}
