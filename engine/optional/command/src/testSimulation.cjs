// SPDX-License-Identifier: MIT
// Tests exercise the same input streams as engine13.worker.js.
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {unpackCampus}=require('./campusCodec.js')
const {physics}=require('./physical.js')
const {installInfantry}=require('./infantry.js')
const {exercise}=require('./sim.js')
const read=name=>new Uint8Array(readFileSync(join(__dirname,'../assets',name)))
const terrain=physics(unpackCampus(read('campus.dat')),read('path.bin'))
installInfantry(terrain,read('foot-campus.bin'))
module.exports=exercise(terrain)
