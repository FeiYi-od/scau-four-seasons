// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {loadSources} from '../../src/content/load'
import {priorJiaosan} from '../../src/content/districtRevision'
import type {Pack} from '../../src/content/schema'

// Real published simulation immediately before LS-027. The removed
// predecessor layer is supplied by each historical atlas fixture.
export const beforeArt='5929d25abc816a3d94b20406a5d61c9b39fe432388a1fc78418dbabf5a0d73d7'
export const beforeRelief='d9d95c55b42964ad2d440b2eabb057e72a4d8f4489c63d8019f50066ed96ac47'
// Last campus simulation with the two north teaching-hall route fixes
// but without the five new site models, contacts and arrivals.
export const beforeFive='7b5273b54cb47df028a8797a706c917e67925c75cc8f7c5d9b56ddf9e2020428'
export const buildingParents=[
  '0ddbcfc4e0cf0b9ab89f85beb98f1e15e4f5e630ac8933e417ad5c5fd29efbad',
  '7c0157538c6269b850f4c02459ceac2e802d2cb0892c6bb61b5f778b53830b89',
  '58a678f7264b63d18aec40e70b174d6825996985b0323719264b583a4ba2d72a',
  '2ad5948aeeedb24da1aece6d09ba6e9cf0d0a5035bedd436d43bf0d3714da971',
  'dc820f7f6a6342d9aefc870d46e0aaf2903a2b7218119ee2484fdd20cb1f9683',
  '34da64d51f20a3eeb35f6c3ad5c92df42699c42a8cc15f4dae1726eb7f12d456',
  '8bbf9a6d0869131101baed133010d30173a64445ed5bfbf353384b1b130ddea7'
]

export function beforeArtSources(){
  const inputs=loadSources('campus'),source=inputs.find(r=>r.atlas)!
  // Remove post-release road corrections as well as the district packets.
  const aisle=source.upgrades!.find(g=>g.district?.entrance)!.district!.aisle!
  for(const pack of inputs)for(const e of (pack.data as Pack).entities??[]){
    if(!e.id.startsWith('fleet.street.'))continue
    for(const v of e.ride?.access?.trail??[]){
      const old=aisle.find(([x,z,,h])=>v[0]===x&&v[2]===z&&v[1]===h)
      if(old)v[1]=old[2]
    }
  }
  const packs=new Set(['campus.art24','campus.five'])
  const world=source.data as Pack
  for(const rule of [...source.upgrades!].reverse()){
    const entrance=rule.district?.entrance
    if(entrance?.site==='js')Object.assign(world,priorJiaosan({entities:world.entities,paths:world.paths!},entrance))
  }
  const plot=world.entities.find(e=>e.id==='campus.plot.613986253')!.plot!
  assert.equal(plot.entries.length,4)
  for(const r of source.upgrades!)
    if(r.district?.asset==='buildings'||r.district?.fixturesOnly)packs.add(r.district.pack)
  const retired=new Set(inputs.filter(r=>packs.has((r.data as Pack).id))
    .flatMap(r=>(r.data as Pack).entities.map(e=>e.id)))
  for(const e of world.entities)if(e.plot)e.plot.entries=e.plot.entries.filter(id=>!retired.has(id))
  world.requires=world.requires!.filter(k=>!packs.has(k))
  return inputs.filter(r=>!packs.has((r.data as Pack).id))
}
