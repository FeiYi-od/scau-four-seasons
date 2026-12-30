// SPDX-License-Identifier: MIT
// Compile only the fields painted on the sign. Raw survey data must never
// become JS initializers, or a dependency of an independent workshop.
import geo from '../../src/campus/terrain74/inputs/geo/base.json' with {type:'json'}
import streams from '../../src/campus/terrain74/inputs/geo/streams.json' with {type:'json'}
import plots from '../../engine/content/campus/plots.json' with {type:'json'}
import lakes from '../../engine/content/campus/hydrology.json' with {type:'json'}
import locations from '../../engine/content/campus/locations.json' with {type:'json'}
import {indexPlan} from './campusPlan.mjs'
export {planPath} from './campusPlan.mjs'

const path=({xy,holes})=>({xy,holes})
const place=({name,p})=>({name,p})
export function planAssets(){
  const {boundary,land,plazas,water,sport,context_roads,roads}=geo
  const tagged=p=>({...path(p),tags:p.tags})
  const road=p=>({...tagged(p),name:p.name,width_m:p.width_m,length_m:p.length_m})
  return {
    geo:{boundary:boundary.map(path),land:land.map(tagged),plazas:plazas.map(path),
      water:water.map(path),sport:sport.map(tagged),roads:roads.map(road),
      context_roads:context_roads.filter(r=>['广州环城高速','华南快速','五山路'].includes(r.name)).map(road)},
    plots:plots.filter(p=>p.shape?.length).map(p=>({...place(p),shape:p.shape})),
    streams:streams.map(path),lakes:lakes.map(place),rows:indexPlan(plots,locations)
  }
}
