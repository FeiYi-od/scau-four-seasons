// SPDX-License-Identifier: MIT
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {surfaceFor} from '../../../src/content/surface.ts'
import {bakeCampusRoutes} from '../src/campusRoute.js'
import {hostStamp} from '../src/terrainRevision.js'
import {installInfantry} from '../src/infantry.js'
import {placements} from './placements.mjs'
import {survey} from './surface.mjs'
import {exerciseScenery} from './scenery.mjs'
import {bakeInfantry} from './bakeInfantry.mjs'
import {packCampus} from './packCampus.mjs'
import {artwork} from './plate.mjs'

const sha=(...data)=>{
 const h=createHash('sha256')
 for(const b of data)h.update(b)
 return h.digest('hex')
}

// No file discovery or time-based fallback. The caller passes the very same
// compiled object that is serialized for the client. Its surface includes
// runtime mount transforms that are absent from an unmounted GLB or DEM.
export async function buildTerrain(def,aerialRef){
 const host=hostStamp(def),surface=surfaceFor(def)
 const plots=JSON.parse(readFileSync('content/campus/plots.json','utf8'))
 const {bytes,D,P,forest,refined,walls}=survey(surface,plots,def.entities)
 const {scenario,change,verified}=placements(P,D,(x,z)=>surface.isWet(x,z))
 const {image,mime,shadows,aerial}=artwork(plots,aerialRef,D,surface)
 const data=packCampus(bytes),paths=bakeCampusRoutes(D),nav=await bakeInfantry(P)
 const stats=installInfantry(P,nav).infantryStats
 if(!stats?.nodes||!stats.edges)throw Error('Command navigation did not match its own contact map')
 const scenery={...exerciseScenery(P,D,scenario),scenario}
 // Cosmetic edits may change the map tag but must not hide a compatible save.
 const gameplay=sha(data,paths,nav,JSON.stringify(forest),JSON.stringify(scenery))
 const revision=sha(host,gameplay,image,JSON.stringify(shadows))
 const tables={revision,gameplay,host,aerial,bounds:P.bounds,triangles:D.nt,...forest,...scenery,shadows}
 const report={revision,gameplay,campus:def.version,aerial,bounds:P.bounds,cells:D.n,triangles:D.nt,trees:surface.trees.length/6,
  tiles:stats.tiles,nodes:stats.nodes,edges:stats.edges,refined,walls,change,verified}
 return {data,paths,nav,image,mime,tables,report}
}

export function terrainDefine(tables,client=false){
 return {__COMMAND_TERRAIN__:JSON.stringify(client?tables:{...tables,shadows:undefined})}
}
