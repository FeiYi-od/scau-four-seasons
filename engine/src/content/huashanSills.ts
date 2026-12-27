// SPDX-License-Identifier: MIT
// Only these signed GLB walks may carry non-bank XYZ welds. The
// archive and checkpoints also bind the full packet and records by SHA.
import type {GradedPart} from './relief'

const porch='daf3ac20abf68d31f87a9a4b2c69dba20786a1d46712b7cdcbd5043e69a701da'
const lake='3283283191a5121ff55f3f25f06f7c65a6943889c9ce80f5ebf2d11bc7b61ed9'
const turf='hsporch-verge-0'
const east='hseast-road_mesh-0'
const expected=new Map<string,[string,string,number,number,number,number]>([
  ['hsporch-road_mesh-0',['hsporch',porch,16510,0,8,3484466193]],
  ['hsporch-entries-mesh',['hsporch',porch,2576,0,42,2361741364]],
  ['hslake-road_mesh-0',['hslake',lake,19264,127,8,3403430954]],
  // The pre-join observatory grade has no XYZ welds. Only the complete
  // five-knot return may accompany the same three required Huashan walks.
  [east,['hseast','a9c1d1284bd36a81b69eabd2cbb72f388b206e0934a22197ba68c20841791de5',6405,1645,5,980872338]],
  // The later Huashan 4 bend adjusts just the four split grass knots.
  // It cannot move XZ and is never a replacement for a required walk.
  [turf,['hsporch',porch,1332,22,0,2048914804]]
])

export function checkSills(parts:GradedPart[]){
  const joints=parts.filter(p=>p.asset==='hsporch'||p.part.startsWith('hsporch-')||
    p.weld!==undefined&&(!p.bank||p.part==='hslake-road_mesh-0'||p.part===east))
  if(!joints.length)return
  const count=3+Number(joints.some(p=>p.part===turf))+Number(joints.some(p=>p.part===east))
  if(joints.length!==count||new Set(joints.map(p=>p.part)).size!==count)
    throw Error('Incomplete Huashan sills')
  for(const p of joints){
    const spec=expected.get(p.part)
    if(!spec||p.asset!==spec[0]||p.sha256!==spec[1]||p.vertices!==spec[2]||
      p.rows.length!==spec[3]||(p.part===turf?'weld'in p:p.weld?.length!==spec[4])||
      Object.keys(p).some(k=>!['asset','part','sha256','vertices','rows','weld'].includes(k)))
      throw Error('Unknown Huashan sill')
    let h=2166136261
    for(const a of [[p.vertices,p.rows.length,spec[4]],...p.rows,...(p.weld??[])])
      for(const n of a)h=Math.imul(h^n,16777619)
    if((h>>>0)!==spec[5])throw Error('Changed Huashan sill')
  }
}
