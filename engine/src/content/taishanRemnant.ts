// SPDX-License-Identifier: MIT
import type {Elevations} from './elevation'
import type {Renewal,SiteCut} from './siteCuts'

// In walls.raw group 601, each eight-face box at 2178/2186/2194
// has six zero-area faces. Only 2181/2184, 2189/2192 and 2197/2200
// survived. The replacement flight, ground 1460, has ten live treads
// east of them. No contact triangle belongs to the three loose ends.
const page='9de0094872f1bebf',fragment=2729,host='campus.plot.859509434'

export function taishanRemnant(r:Renewal,elevation?:Pick<Elevations,'component'|'owner'>):SiteCut|undefined{
  if(!elevation||r.geometry!=='e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2'||
    r.contact!=='ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236'||
    r.ledger!=='c34051d3e21b8530bbac3f4b5b95ffaa3a8a84df154f982924827d70c584a7d2')return
  const tread=elevation.owner('architecture-entry-1-859509434')
  const detail=elevation.component(host+'.detail')
  if(tread?.id!==host+'.entry-1'||tread.source!=='ground'||tread.added!==10||tread.faces!==10||
     detail?.source!=='walls'||detail.faces!==1124||detail.matched!==174||detail.added||
     ![162,163,164,165,166,167].every(i=>elevation.component(page,fragment+i)===detail))
    throw Error('Changed Taishan 20 entrance owner')
  return {site:'taishan20-former-steps',asset:'wsp.walls',sha256:r.geometry,fallback:false,
    grid:[],physical:[],render:[{page,chunk:41,fragment,faces:180,drop:[[162,6]],lower:[]}]}
}

export function verifyTaishanRemnant(v:Int16Array){
  // Apply after structural grading. Each upright must still be the exact
  // two directed triangles, including both grades of its exposed end.
  let at=162*9
  for(const [x,z,u,w,low,high] of [
    [-10000,-2186,-9944,1950,-3849,-3169],
    [-10300,-2182,-10228,3114,-3629,-3229],
    [-10668,-2176,-10592,3780,-3769,-3469]
  ]){
    for(const p of [x,low,z,u,low,w,u,high,w,x,low,z,u,high,w,x,high,z])
      if(v[at++]!==p)throw Error('Changed Taishan 20 entrance remnant')
  }
}
