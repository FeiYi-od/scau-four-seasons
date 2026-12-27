// SPDX-License-Identifier: MIT
import type {RoadProjection} from '../roadOverlay'

// 852603757.0: the 1 mm side of four complete asphalt fans shares the
// 2 mm frame's XZ. Recompute from the WSP with sitefit/roadJoints.ts and
// tests/road-joints.test.ts. Only ordinates change; no extra render slots.
const ties=[
  [1333,-453,-454],[1372,-453,-454],[1552,-869,-868],[1615,-869,-868],
  [1621,-627,-628],[2035,-869,-868],[2059,-869,-868],[2095,-735,-736],
  [2101,-869,-868],[2104,-735,-736],[2107,-735,-736],[2110,-627,-628]
]

export function eastRoadJoints(frame:RoadProjection['chunks'][number]){
  if(frame.page!=='48a86ba74b82e287'||frame.chunk!==4)return frame
  // The caller has verified the geometry and all three parcel layers.
  // Never mutate the shared source projection or hide an existing owner.
  return {...frame,ties:frame.ties?[...frame.ties,...ties].sort((a,b)=>a[0]-b[0]):ties}
}
