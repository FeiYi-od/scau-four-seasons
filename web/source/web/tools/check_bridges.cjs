// SPDX-License-Identifier: MIT
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const web=path.resolve(__dirname,"..");
const read=f=>fs.readFileSync(path.join(web,f));
const src=f=>read('src/'+f+'.js').toString('utf8');
const unpack=f=>Uint8Array.from(zlib.gunzipSync(read(f))).buffer;
const {expandCells,readGrade,readDetails744,readPavement,groundModel}=new Function(['decoder','nav','grade','steps','lamps','relief','detail744','pavement'].map(src).join('\n')+'\nreturn {expandCells,readGrade,readDetails744,readPavement,groundModel}')();
const grade=readGrade(unpack('grade.gz')),land=groundModel(unpack('assets/campus.gz'));
const detail=grade.detail=readDetails744(unpack('detail744.gz'),grade);
grade.pavement=readPavement(unpack('pavement.gz'));
// Rebuild both elevated layers in memory using the actual WebGL decoder.
const {bridge,rideTerrain,gatePlanters,gateStones}=new Function('grade',
 ['bridges','tower','profile','gate','planters'].map(src).join('\n')+'\n'+src('ride').split('let cycle=null')[0]+
 '\nreturn {bridge:makeWaterDecks(),rideTerrain,gatePlanters,gateStones}')(grade);
for(const [id,name] of [['ground','area'],['fine','details']]){
 const bytes=Buffer.from(expandCells(unpack('assets/'+name+'.bin.gz'))),end=4+bytes.readUInt32LE(0);
 const gs=JSON.parse(bytes.subarray(4,end));
 let p=bytes.subarray(end);
 if(id==='ground')p=grade.split(gs,p);
 else p=gatePlanters(gs,gateStones(gs,p));
 grade.elevate(id,gs,p);
 bridge.bake(id,gs,detail.apply(id,gs,p))
}
const result=[];
for(const [name,x,y,u,v] of [['arch',-599,335.5,-547,335.5],['east',-441.65,194,-439,239],
 ['west',-1219,337,-1228,371],['south1',-386,-472,-364,-451],['south2',-350,-454,-324,-461]]){
 let prev=null,onDeck=0,maximum=0,samples=0;
 const distance=Math.hypot(u-x,v-y);
 for(let i=0;i<=distance;i+=.025){
   const X=x+(u-x)*i/distance,Y=y+(v-y)*i/distance;
   const raw=detail.support(X,Y,rideTerrain.surface(X,Y,land)+grade.rise(X,Y));
   const z=bridge.height(X,Y,raw)??raw;
   if(bridge.height(X,Y)!=null)onDeck++;
   if(prev!==null)maximum=Math.max(maximum,Math.abs(z-prev));
   prev=z;samples++;
 }
 result.push({name,samples,onDeck,maxStepMm:+(maximum*1000).toFixed(2)});
 assert(onDeck>samples*.75,name+' has missing deck faces');
 assert(maximum<.10,name+' has a sudden step over 10 cm')
}
assert(Math.abs(bridge.height(-585,335.5)-5.397)<.025);
assert.equal(bridge.height(-577,338),null);
assert.equal(bridge.height(-461,219),null);
console.log(JSON.stringify(result,null,2))
