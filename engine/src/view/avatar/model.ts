// SPDX-License-Identifier: MIT
import { Tailor } from './geometry'

export const parts=['hip','spine','thorax','neck','head','helmet','phone','shoulderL','shoulderR','wristL','wristR',
  'thighL','kneeL','shinL','footL','armL','elbowL','sleeveL','handL','fingersL','tipsL',
  'thighR','kneeR','shinR','footR','armR','elbowR','sleeveR','handR','fingersR','tipsR'] as const
export type Part=typeof parts[number]
export type Side='L'|'R'

const ink=0x1b2334,orange=0xf36927,ivory=0xffefcf,sand=0xe2d2b5
const teal=0x207872,inkBlue=0x273753

function lid(m:Tailor){
  // Helmet rides on a separate joint, so removing it never changes the hair silhouette.
  m.loft([[-.011,.114,.135,.007],[-.005,.124,.145,.004],[.01,.131,.15,.001],[.011,.133,.151,.001],
    [.03,.137,.156,.001],[.031,.137,.156,.001],[.071,.14,.157,.002],[.126,.131,.151,0],
    [.17,.105,.117,.004],[.202,.06,.069,.003],[.214,.014,.016,0]],
    i=>i<3?ink:i<5?orange:ivory,28,.92,(p,i,t)=>{
      const d=[.097,.097,.091,.091,.081,.081,.056,.022]
      if(i<d.length)p.y+=Math.max(0,Math.cos(t))*d[i]
    })
  m.oval([0,.106,-.13],[.104,.009,.065],ink,18,5)
  m.oval([0,.114,-.13],[.103,.009,.064],orange,18,5)
  for(const s of [-1,1]){
    m.cord([[s*.105,.028,-.032],[s*.088,-.043,-.019],[s*.065,-.069,-.027],[0,-.085,-.03]],.006,ink)
    m.cord([[s*.101,.033,.042],[s*.089,-.045,-.021]],.005,ink)
    m.oval([s*.128,.044,-.026],[.01,.013,.013],ink)
    m.oval([s*.136,.044,-.026],[.004,.007,.007],sand)
    m.cord([[s*.038,.163,.115],[s*.043,.187,.079],[s*.045,.2,.044],[s*.044,.204,.006],[s*.044,.2,-.043],[s*.041,.184,-.084]],.0065,inkBlue)
  }
  m.block([0,.067,.157],[.086,.021,.007],teal)
}

function helmetPattern(){
  const helmet=new Tailor()
  lid(helmet)
  return helmet.build()
}

// Keep exactly one unmounted pattern. Each rider still fits a private
// chin-strap morph, and can release its buffers without affecting others.
let pattern:ReturnType<typeof helmetPattern>|undefined
export function accessories(){
  return {helmet:(pattern??=helmetPattern()).clone()}
}
