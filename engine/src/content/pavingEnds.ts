// SPDX-License-Identifier: MIT
import type {RimBlock} from './groundRims'

// [the one retired paving face, complete command fingerprint, earlier
// additive block if present, surveyed return]. Each candidate still binds
// every prior command. Keep both generations of the seven clipped stones.
// The full block includes the frame, original count and quantisation.
const ends:Record<string,readonly [number,number,number?,number?]>={
  '3b1e156dbffcd536/16':[273,2926203575],
  '28c8e109d0d07c8d/9':[472,3624089627,undefined,1546876397],
  '50be594b8b6b083f/20':[367,643390105,3467920437,4050723616],
  '4d7c450bc290119b/0':[252,3545640086,563231993,1043005677],
  'e26ddfe1439a26aa/7':[254,3192490459,3569378312,4157866457],
  '7a6c8c514aba2cf5/10':[413,2769615584,undefined,2627903905],
  'ebc531eed754f266/3':[156,742618787]
}

// Grass uprights are additive. Only signed full-block stamps give
// the listed native donors this recipe. Never retire a grass triangle.
const lawns:Record<string,readonly [number,...number[]][]>={
  '4d7c450bc290119b/0':[[2975415104,1824]],
  // Only the latest course includes the third upright below the landing.
  'e26ddfe1439a26aa/7':[
    [2391860198,1810,1821],[1172928872,1810,1821],[1706729620,1810,1820,1821]
  ],
  '7a6c8c514aba2cf5/10':[[2515709841,1247,1259]],
  'ebc531eed754f266/3':[[2537067782,1305]]
}

export function pavingEnd(block:RimBlock){
  const key=block[0]+'/'+block[1]
  const entry=ends[key]
  if(!entry)return
  const [at,expected,prior,returned]=entry
  let h=2166136261
  for(const ch of JSON.stringify(block))h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0
  if(h===prior)return
  // One continuous turf sheet at the veterinary steps. Both sides of
  // each edge keep all the original knots. Only four longer sides split.
  if(key==='3b1e156dbffcd536/16'&&h===2973725254)return {
    cut:(parent:number)=>parent===at||[534,625,1964,1970].includes(parent),
    recipe:()=>'tools/terrain_survey/paving_ends.py#panels'
  }
  const lawn=lawns[key]?.find(row=>row[0]===h)
  if(h!==expected&&h!==returned&&!lawn)throw Error('Unverified paving end')
  return {
    cut:(parent:number)=>parent===at,
    recipe:(parent:number)=>parent===at||lawn?.includes(parent,1)?
      'tools/terrain_survey/paving_ends.py#panels':
      'tools/terrain_survey/ground_rims.py#compile_rims'
  }
}
