// SPDX-License-Identifier: MIT
// The output is a CC BY 4.0 adaptation of Ian Mason's 100STYLE, not MIT.
// Run from engine/. See docs/combat.md for the original BVH files.
import {mkdirSync,existsSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {alignCycle} from './cycle'
import {bakeClip} from './bake'
import {loadTake} from './load'

const hashes={
  Crouched_FW:'e4242640c94810a6c5f1df0d0d0bb78c8ffaed4bb79a7569ba3391e57a34ac8a',
  Neutral_FW:'2f28800baa299547c42c257d1c926172542a1e69b46a3d3e6aa0aded0e9b40f6',
  Crouched_TR1:'fcb754755b3237e4b0611d5013f324b5b24ceb14364a1df1589e7669ea99dcf5',
  Crouched_ID:'aa03c9671f38ca05e1073e8b15f961d3c4672f3e4e9ef21748dca1dabfa95e95',
  Crouched_SW:'e23e286f6b8479535f021460825fc7a8981b658935ea118501c1c59a0b8059cf',
  Crouched_BW:'78c11bacb0883e04c6f3af8e191e3b9c0e7ca0d80afbd62a968996a5a7400125',
  Neutral_FR:'f46ca526027a3654c8939a0123413f6008906fb32125d5e885eafcaa830831cb',
  Crouched_FR:'8ec7db28feddd2bb1de3d6ab52a55d5675f76e41c564ff748eb9672c6abf4622'
}
// Zero-based inclusive samples. A stride starts with left support. The
// middle sample is the opposite heel strike. Pivots play once in full.
const takes:[keyof typeof hashes,string,number,number,number,boolean][]=[
  ['Crouched_FW','low-walk',1688,1723,1760,true],
  ['Crouched_TR1','low-stride',1206,1246,1284,true],
  ['Crouched_TR1','low-fast',708,734,760,true],
  ['Crouched_FW','low-cut',6074,6114,6145,false],
  ['Crouched_TR1','low-pivot',3743,3769,3795,false],
  ['Crouched_BW','low-back',1209,1246,1282,true],
  ['Crouched_SW','low-side',910,948,988,true],
  ['Crouched_ID','low-rest',811,901,991,true],
  ['Crouched_FR','low-reverse',1807,1840,1873,false],
  ['Neutral_FW','cut',1074,1115,1166,false],
  ['Neutral_FW','pivot',6308,6335,6362,false],
  ['Neutral_FR','reverse',1828,1860,1892,false]
]
const [folder,output]=process.argv.slice(2)
if(!folder||!output)throw Error('style100.ts <original BVH directory> <new output directory>')
if(existsSync(output))throw Error('Choose a new directory for the conversion')
mkdirSync(output,{recursive:true})
for(const [key,digest] of Object.entries(hashes)){
  const take=await loadTake(join(folder,key+'.bvh'))
  if(take.sha256!==digest)throw Error('Unexpected capture '+key)
  for(const [file,name,from,opposite,to,loop] of takes){
    if(key!==file)continue
    // Use the exact channel period from the BVH header, even late in a
    // two minute take. The source frame numbers are stable across exports.
    const {clip}=bakeClip(take,{start:from*.016667,end:to*.016667,fps:60,name,metres:.01,
      license:'CC BY 4.0',url:'https://zenodo.org/records/8127870',
      credit:'The 100STYLE Dataset - Ian Mason (Mason, Starke, Komura 2022). '+file+'.bvh '+from+'–'+to+'. Adapted for Wushan.'})
    const result=alignCycle(clip,opposite-from,loop)
    const start=result.frames[0],last=result.frames.at(-1)!
    console.log(name,result.frames.length,'direction',Math.round(180*(last.yaw-start.yaw)/Math.PI),
      'travel',Math.hypot(...last.travel).toFixed(2),'contact',start.contact,result.frames[(result.frames.length-1)/2].contact,last.contact)
    writeFileSync(join(output,name+'.json'),JSON.stringify(result)+'\n',{flag:'wx'})
  }
}
