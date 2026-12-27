// SPDX-License-Identifier: MIT
import type {RimBlock} from './groundRims'

// Third Teaching Building. The earlier additive strips share these blocks
// with the millimetre joins. Bind both complete command streams, then only
// retire the original parent faces listed in the survey.
const profiles:Record<string,readonly [number|null,number,500|2000,number[]]>={
  'c3ce87a6f63f027e/5':[null,1069840334,2000,[3202,3218,3219]],
  '16ab5ab8b30be437/26':[3011332802,1865642437,500,[206,208,209,210,211,212,215,216]],
  '392b4363ceab0055/0':[3186705510,3402527483,500,[250,251,254,256,257,259]],
  '392b4363ceab0055/31':[1997107798,1536081966,500,[31,32,33,34,35,38,39,40]],
  '392b4363ceab0055/61':[3669481756,387985197,500,[71,72,74]],
  '392b4363ceab0055/62':[null,3019743465,500,[179]]
}

// The original additive faces precede the new cut in these four commands.
const priorFaces:Record<string,number>={'26/206':4,'26/216':10,'0/250':2,'0/259':5}

function fingerprint(block:RimBlock){
  let h=2166136261
  for(const ch of JSON.stringify(block))h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0
  return h
}

// Second Teaching Building. Only these native lawn parents change shape.
// The two tread returns keep their tops, and 1719 predates this entrance.
const lawn=[432,453,454,455,456,457,711,713,743,744,767,768,769,807,1716]
export function secondEntrance(block:RimBlock){
  if(block[0]!=='b7ee4a7a8d1382cf'||block[1]!==11)return
  const h=fingerprint(block)
  if(h===2224122080)return
  if(h!==4211282317||block[5]!==1000)throw Error('Unverified second teaching entrance')
  return {
    cut:(parent:number)=>lawn.includes(parent),
    recipe:(parent:number)=>parent===1719?'tools/terrain_survey/ground_rims.py#compile_rims':
      'tools/terrain_survey/teach2_entrance.py#close'
  }
}

export function teachingJoins(block:RimBlock){
  const profile=profiles[block[0]+'/'+block[1]]
  if(!profile)return
  const [prior,expected,quantum,parents]=profile
  const h=fingerprint(block)
  // In the full map the north entrance and the return on the adjacent
  // street (4) occupy the same WSP chunk. The latter is additive. Check the
  // complete payload for each assembly, including the pre-entrance versions.
  const profileRun=block[0]==='392b4363ceab0055'&&block[1]===31&&block[6][0][1]===4
  if(h===(profileRun?998131013:prior))return
  if(h!==(profileRun?2949570067:expected)||block[5]!==quantum)throw Error('Unverified teaching entrance joint')
  const cut=(parent:number)=>parents.includes(parent)
  const recipe=(parent:number,index:number,donor:number)=>
    profileRun&&parent===4?'tools/terrain_survey/profile_courses.py#close':
    cut(parent)&&donor===parent&&index>=(priorFaces[block[1]+'/'+parent]??0)?
      'tools/terrain_survey/teaching_joins.py#close':'tools/terrain_survey/ground_rims.py#compile_rims'
  return {cut,recipe}
}
