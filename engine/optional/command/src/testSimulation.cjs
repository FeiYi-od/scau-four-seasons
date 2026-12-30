// SPDX-License-Identifier: MIT
// Build with the actual world, including contact layers and fixed entities.
// Do not keep a second, frozen copy of the school just for the test suite.
const assert=require('node:assert/strict')
const {unpackCampus}=require('./campusCodec.js')
const {physics}=require('./physical.js')
const {installInfantry}=require('./infantry.js')
const {terrain}=require('./terrainRevision.js')
const {exercise}=require('./sim.js')
const {linePoints,gates}=require('./breakthrough.js')
const {layout}=require('./campusLayout.js')

exports.prepare=async()=>{
 const {compile}=await import('../../../src/content/compiler.ts')
 const {loadSources}=await import('../../../src/content/load.ts')
 const {communityInputs}=await import('../../../src/content/community.ts')
 const {buildTerrain}=await import('../tools/terrain.mjs')
 const def=compile([...loadSources('campus'),...communityInputs('..')],'campus')
 // Exercise the reduced build too. The regular build uses the checked plate.
 const {data,nav,paths,tables,report,image}=await buildTerrain(def)
 const {scenario}=tables
 Object.assign(terrain,tables)
 linePoints.splice(0,linePoints.length,...scenario.linePoints)
 gates.splice(0,gates.length,...scenario.gates)
 Object.assign(layout,scenario.layout)
 const P=installInfantry(physics(unpackCampus(data),paths),nav)
 assert.equal(P.infantryStats?.nodes,report.nodes)
 Object.assign(exports,exercise(P),{def,P,report,image})
}
