// node bakePaths.cjs assets/campus.dat out/path.bin
// Write a new file so the atlas of an active match cannot be overwritten.
'use strict';
const fs=require('node:fs');
const {unpackCampus}=require('../src/campusCodec.js');
const {unpackContact}=require('../src/contactData.js');
const {bakeCampusRoutes}=require('../src/campusRoute.js');
const [source,target]=process.argv.slice(2);
if(!source||!target)throw Error('Usage: node bakePaths.cjs campus.dat path.bin');
const data=unpackContact(unpackCampus(fs.readFileSync(source)));
if(data.version!==2)throw Error('Expected campus-wide contact data');
const t=performance.now(),atlas=bakeCampusRoutes(data);
fs.writeFileSync(target,atlas,{flag:'wx'});
console.log({file:target,bytes:atlas.length,ms:Math.round(performance.now()-t)});
