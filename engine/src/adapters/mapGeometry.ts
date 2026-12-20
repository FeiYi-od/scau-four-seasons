// SPDX-License-Identifier: MIT
// Authoring only. Read the nominated export; never attach probes to a World.
import {z} from 'zod'
import {PackSchema,type WorldDef} from '../content/schema'
import {surfaceFor} from '../content/surface'
import {geometrySection} from './mapGeometrySection'
import {GeometryPlacements} from './mapGeometryPlacement'
import {SpatialPages} from './mapGeometryPages'

const point=PackSchema.shape.entities.element.shape.p
const metre=z.number().min(-100000).max(100000)
const ordinal=z.number().int().nonnegative().max(6_000_000)
const contact=z.string().regex(/^surface\.[a-z0-9_-]+\.-?\d+\.-?\d+$/).max(160)
const tile=z.object({
  page:z.string().regex(/^[0-9a-f]{16}$/),chunk:ordinal,sourceFace:ordinal,
  child:ordinal.optional(),level:ordinal.optional(),x:metre.optional(),z:metre.optional(),fragment:ordinal.optional(),
  revision:z.string().max(96).optional(),sourceCorners:z.tuple([ordinal,ordinal,ordinal]).optional(),
  triangle:z.tuple([point,point,point]).optional()
})
const fields={schema:z.literal(1),limit:z.number().int().min(1).max(40).optional()}
export const mapGeometryRequest=z.union([
  z.strictObject({...fields,xz:z.tuple([metre,metre])}),
  z.strictObject({...fields,point}),
  z.strictObject({...fields,hit:z.object({point,tile})}),
  z.strictObject({...fields,face:tile}),
  z.strictObject({...fields,contact:z.union([
    z.strictObject({id:contact,sourceFace:ordinal}),z.strictObject({id:contact,activeFace:ordinal})
  ])})
])
export type GeometryTile=z.infer<typeof tile>
export type GeometryQuery=z.infer<typeof mapGeometryRequest>

/** Keep the input on the compiled world's revision. A point from a newer
 * survey asks what is HERE in THIS export, never whether a model matches. */
export function geometryReader(def:WorldDef,root='.'){
  const atlas=def.atlas,surface=surfaceFor(def)
  const pages=atlas&&new SpatialPages(atlas,root),placements=surface&&new GeometryPlacements(surface,atlas,root)
  return (input:unknown)=>{
    const query=mapGeometryRequest.parse(input)
    if(!atlas||!pages||!placements)return {available:false as const,reason:'no-spatial-archive'}
    return {available:true as const,atlas:{source:atlas.source,geometry:atlas.geometry.sha256,
      contact:atlas.contact.sha256,layers:atlas.layers?.map(f=>f.sha256)},...geometrySection(def,pages,placements,query)}
  }
}

export function mapGeometry(def:WorldDef,input:unknown,root='.'){
  return geometryReader(def,root)(input)
}
export function geometryAt(def:WorldDef,xz:[number,number],root='.'){
  return mapGeometry(def,{schema:1,xz},root)
}
