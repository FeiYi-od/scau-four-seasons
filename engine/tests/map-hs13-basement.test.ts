// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {traverse} from '../scripts/inspection/entries/replay'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

test('Huashan 13 / both basement entries stay open without a drop beneath the court',async()=>{
  await ready()
  const w=new World(compile(loadSources('campus'),'campus'),true)
  try{
    // Both stair lobbies and the open west gallery must work both ways.
    const through=(from:Vec,to:Vec,kind='hs17-floor',via:Vec[]=[])=>{
      const run=traverse(w,from,to,true,via)
      assert.equal(run.stage,'complete',from+' to '+to)
      assert.equal(run.air,0)
      assert.deepEqual(run.blockedBy,[])
      assert(run.landing?.support?.startsWith('surface.'+kind+'.'))
      assert(run.frames!.every(f=>f.p[1]>.5))
    }
    through([-1079,.66,-388.9],[-1079,.95,-394])
    through([-1049.86,.66,-391.2],[-1049.86,.95,-404.48])
    through([-1103,.66,-400.45],[-1103,.66,-392.8])
    through([-1076.84,.66,-391.2],[-1076.84,.95,-401.68])
    // Exercise the floor below each flight and the steps above it.
    through([-1078.9,.66,-391.2],[-1078.9,.95,-395.88],'huashan-13-slab')
    through([-1048.2,.95,-404.48],[-1048.2,.95,-402],'huashan-13-slab')
    through([-1047.8,.66,-391.2],[-1047.8,4.12,-404.48])
    through([-1078.7,.95,-404.47],[-1078.9,4.12,-393.22],'hs17-floor',[
      [-1078.89,.95,-403.54],[-1079.63,.95,-402.47],[-1079.14,1.31,-401.61]
    ])
    // Point feet can stand still in cracks a capsule strides across.
    for(const [x,z] of [[-1049.4,-392.23086],[-1047.9,-392.23486],[-1075.6659,-393.6259],[-1053.26875,-401.41208]]){
      const levels=w.physics.stream!.data.levels(x,z)
      assert(levels.some(l=>Math.abs(l.y-.94)<.02),'slab support at '+[x,z])
    }

    // The sides of the lobbies open onto the B1 slab. Do not hide a
    // missing floor by closing them.
    for(const [x,dx] of [[-1078.9,-3.5],[-1076.9,3.5],[-1049.85,-3.5]])
      through([x,.95,-393.4],[x+dx,.93,-393.4],'huashan-13-slab')
    through([-1097,.93,-393],[-1097,.93,-396.5],'huashan-13-slab')

    const wall=(from:Vec,to:Vec,kind='huashan-13-wall')=>{
      const run=traverse(w,from,to,true),label=from+' to '+to
      assert.equal(run.error,'blocked',label)
      assert(run.blockedBy.some(b=>b.id.startsWith('surface.'+kind+'.')),label)
      assert(run.ticks>0&&run.end.grounded,label)
      assert.equal(run.air,0,label)
      assert(run.frames!.every(f=>f.p[1]>.5),label)
      return run.end.p
    }
    for(const x of [-1082.06,-1081]){
      const [,y,z]=wall([x,.66,-388.9],[x,.95,-394])
      assert(y>.9&&z> -392&&z< -391.6,'stop on the sill outside the closed doors')
    }
    wall([-1102.4,.66,-398.4],[-1098.9,.93,-398.4])
    wall([-1047.9,.95,-393.4],[-1044.4,.95,-393.4],'hsreal-1113-gallery-wall')
    const rear=wall([-1055,.95,-402.05],[-1055,.93,-398.55],'hs17-wall')
    assert(rear[2]> -401.8&&rear[2]< -401.5,'keep the rear cycle gallery clear')
    wall([-1052,.95,-402.65],[-1052,.93,-398.55])
  }finally{w.dispose()}
})
