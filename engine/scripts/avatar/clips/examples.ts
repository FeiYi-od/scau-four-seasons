// SPDX-License-Identifier: MIT
/** Rebuild the bundled, retargeted excerpts from a local copy. This tool
 * intentionally has no downloader. See docs/clip-import.md for provenance. */
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {loadTake} from './load'
import {bakeClip} from './bake'

const [input,output]=process.argv.slice(2)
if(!input||!output)throw Error('examples.ts <input-directory> <new-output-directory>')
const cmu=(subject:number,trial:number)=>({
  credit:'CMU Graphics Lab Motion Capture Database, NSF EIA-0196217. BVH conversion by Bruce Hahne. Cropped, filtered and retargeted to Wushan.',
  url:`https://mocap.cs.cmu.edu/search.php?subjectnumber=${subject}&trinum=${trial}`,
  license:'LicenseRef-CMU-Mocap',metres:.0254/.45,smooth:.047
})
const wave='d428d2c4fa8873d077537567ad32c95b9687a479a10522d314b203fddea37daf'
const explain='ec71249b3b3315325a57268e3d26b8b06fc895007573d60b78a9805e3295b845'
const pieces=[
  ['welcome','141_16.bvh',wave,{...cmu(141,16),start:.01,end:2.17}],
  ['guide','19_08.bvh',explain,{...cmu(19,8),start:13.63,end:15.98}],
  ['conversation','19_08.bvh',explain,{...cmu(19,8),start:.04,end:2.33}],
  ['relaxed','Idle_relaxed.fbx','4e6581cf8173167ed64a6c69e66394d9299ea00addd3118dfd3760bc1e7f8925',{
    credit:'Quaternius, Universal Animation Library. Converted by KinemIQ. Retargeted to Wushan.',
    license:'CC0-1.0',url:'https://github.com/Kinemiq/free-game-animations/releases/tag/v1.0'
  }]
] as const
mkdirSync(output,{recursive:true})
for(const [key,file,sha,selection] of pieces){
  const take=await loadTake(join(input,file))
  if(take.sha256!==sha)throw Error('源文件不一致 '+file)
  const {clip}=bakeClip(take,{name:file,head:'first',...selection})
  writeFileSync(join(output,key+'.json'),JSON.stringify(clip)+'\n',{flag:'wx'})
  console.log(key,clip.duration,clip.frames.length)
}
