// Compare the untouched campus raster to the full-resolution collision model.
// node bakeWalkWalls.cjs assets/campus.dat out/walkWalls.js
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {unpackCampus}=require('../src/campusCodec.js'),{unpackContact}=require('../src/contactData.js');
const {physics}=require('../src/physical.js');
const bytes=unpackCampus(fs.readFileSync(process.argv[2])),D=unpackContact(bytes);
const P=physics(bytes,null,{original:true});
const {H,foot,w,h,x0,z0,nt}=D,table=[];
let tested=0,first=0,second=0;
const probe=(x,y,z,dx,dz)=>!!P.hit(x-dx,y,z-dz,x+dx,y,z+dz)?.solid;
for(let i=0;i<foot.length;i++){
 if(foot[i]<32)continue;
 const x=x0+i%w,z=z0+(i/w|0),y=H[i]/100+.87;
 tested++;
 // Two diagonals see even an oblique wall passing through a corner.
 if(!probe(x,y,z,.5001,.5001)&&!probe(x,y,z,.5001,-.5001)&&
    !probe(x,y,z,.5001,0)&&!probe(x,y,z,0,.5001))continue;
 first++;
 // A waist-high railing already blocks the exact movement probe at .87.
 // Keep it even when the second, taller audit probe looks over it.
 if(probe(x,y+.32,z,.5001,.5001)||probe(x,y+.32,z,.5001,-.5001))second++;
 table.push(i)
}
let signature=5381;
for(let i=0;i<foot.length;i+=79)signature=(Math.imul(signature,33)^(H[i]*2+foot[i]))|0;
for(let i=0;i<D.faces.length;i+=173)signature=Math.imul(signature,33)^Math.round(D.faces[i]*100);
const ids=[];let last=0;
for(const id of table){
 let n=id-last;last=id;
 while(n>=128){ids.push(128|(n&127));n>>>=7}
 ids.push(n)
}
assert(nt&&first&&second);
const data={w,h,x0,z0,nt,signature,count:table.length};
const out='// Generated from the original two-centimetre collision model by bakeWalkWalls.cjs.\nexport const walkSource='+JSON.stringify(data)+';\nexport const crossings="'+Buffer.from(ids).toString('base64')+'";\n';
fs.writeFileSync(process.argv[3],out,{flag:'wx'});
console.log({tested,first,second,bytes:out.length,...data});
