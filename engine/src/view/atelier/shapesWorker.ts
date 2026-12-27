// SPDX-License-Identifier: MIT
import type {ShapeRequest} from './shapeQueue'
import type {Cage} from './cage'
import {coiffure} from './hair'
import {faceSurface,proportion} from './surface'
import {fitNeck} from './join'
import {packHead} from './shapesWire'

// This worker knows no names, network ids, textures, DOM or GPU objects.
// A single immutable cage serves the entire local cast.
let cage:Cage
self.onmessage=({data}:MessageEvent<{cage:Cage}|ShapeRequest>)=>{
  if('cage' in data){cage=data.cage;return}
  const face=faceSurface(cage,data.portrait),hair=coiffure(data.portrait,data.fine,cage)
  if(data.ring){
    const {ratio,vertical,lift}=data.placement??proportion(data.portrait)
    fitNeck(face,cage,data.ring,ratio,vertical,lift,data.placement?.rise)
  }
  const packet=packHead({face,hair})
  self.postMessage(packet.data,{transfer:packet.transfer})
}
