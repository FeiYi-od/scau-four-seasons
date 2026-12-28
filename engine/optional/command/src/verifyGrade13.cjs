// SPDX-License-Identifier: MIT
const assert=require('node:assert/strict');
const {alignCampusGrade}=require('./campusGrade.js');
const {unpackCampus}=require('./campusCodec.js');
const {unpackContact}=require('./contactData.js');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');

// Exercise the real spawn grade and the pre-streaming state.
const bytes=unpackCampus(new Uint8Array(readFileSync(join(__dirname,'../assets/campus.dat'))));
const [,,x0,z0,x1]=new Int32Array(bytes.buffer,0,8);
const k=(-368-z0)*(x1-x0+1)-1445-x0,grid=new Int16Array(bytes.buffer,32);
assert.equal(grid[k],-638);
assert.equal(alignCampusGrade(bytes,null),0);
const sample={west:{delta:(x,z)=>x===-1445&&z===-368?2.4:0},height:()=>-3.98};
assert.equal(alignCampusGrade(bytes,sample),1);
assert.equal(grid[k],-398);
assert.equal(grid[k+1],-638);
assert.equal(alignCampusGrade(bytes,sample),0);

// Odd-width grids use unaligned face data. The same interpolated lift
// applies to contact vertices and the source ground, preserving clearance.
const mock=new Uint8Array(32+5*9+19);
new Int32Array(mock.buffer,0,8).set([0x57535048,2,-1453,-372,-1451,-370,9,1]);
new Int16Array(mock.buffer,32,9).fill(-638);
const view=new DataView(mock.buffer);
for(let i=0;i<3;i++){
 const offset=77+i*6;
 view.setInt16(offset,(-1453+1024)*50+(i===1?25:0),true);
 view.setInt16(offset+2,-538,true);
 view.setInt16(offset+4,-372*50+(i===2?25:0),true)
}
mock[mock.length-1]=0x87;
const raised={west:{delta:(x,z)=>x===-1453&&z===-372?2.4:0},height:()=>-3.98};
assert.equal(alignCampusGrade(mock,raised),1);
const ground=unpackContact(mock);
for(const [i,y] of [[1,-2.98],[4,-4.18],[7,-4.18]])assert(Math.abs(ground.faces[i]-y)<1e-5);
assert.equal(alignCampusGrade(mock,raised),0);
assert.equal(alignCampusGrade(mock,{...raised,height:()=>5.4}),0);
