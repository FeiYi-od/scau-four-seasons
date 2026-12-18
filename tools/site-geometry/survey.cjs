// SPDX-License-Identifier: MIT
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const web=path.resolve(__dirname,'../../web/source/web');
const out=path.resolve(process.argv[2]);fs.mkdirSync(out,{recursive:true});
const bounds=[[-1130,340,-985,429],[-1230,391,-1084,534],[-770,33,-587,159]];
function exportGeometry(id,gs,p){
 const by=[];
 const b=Buffer.from(p.buffer,p.byteOffset,p.length);
 let n=0;
 for(const g of gs){
   const [count,,X,Y,Z,sx,sy,sz,cx,cy,cz,r]=g;
   if(bounds.some(([l,t,h,k])=>cx+r>=l&&cy+r>=t&&cx-r<=h&&cy-r<=k)){
     for(let offset=n*42;offset<(n+count/3)*42;offset+=42){
       const tri=[];
       for(let a=offset;a<offset+42;a+=14)
         tri.push(X+sx*b.readInt16LE(a),Y+sy*b.readInt16LE(a+2),Z+sz*b.readInt16LE(a+4));
       const minX=Math.min(tri[0],tri[3],tri[6]),maxX=Math.max(tri[0],tri[3],tri[6]);
       const minY=Math.min(tri[1],tri[4],tri[7]),maxY=Math.max(tri[1],tri[4],tri[7]);
       if(bounds.some(([l,t,h,k])=>maxX>=l&&maxY>=t&&minX<=h&&minY<=k))
         by.push(offset/42,...tri,...b.subarray(offset+6,offset+10),b[offset+13]);
     }
   }
   n+=count/3;
 }
 assert.equal(n*42,p.length);
 console.log(id,n,by.length/15);
 fs.writeFileSync(path.join(out,id+'.bin'),Buffer.from(Float32Array.from(by).buffer));
 fs.writeFileSync(path.join(out,id+'.count'),String(n));
}
const read=f=>fs.readFileSync(path.join(web,f));
const src=f=>read('src/'+f+'.js').toString('utf8');
const unpack=f=>Uint8Array.from(zlib.gunzipSync(read(f))).buffer;
const {expandCells,readGrade,readDetails744,readPavement,groundModel}=new Function(['decoder','nav','grade','steps','lamps','relief','detail744','pavement'].map(src).join('\n')+'\nreturn {expandCells,readGrade,readDetails744,readPavement,groundModel}')();
const grade=readGrade(unpack('grade.gz')),land=groundModel(unpack('assets/campus.gz'));
const detail=grade.detail=readDetails744(unpack('detail744.gz'),grade);
grade.pavement=readPavement(unpack('pavement.gz'));
// Run with node tools/check_contacts.cjs. Feed the runtime collision builder
// the same corrected coordinates and rack/visitor exclusions as the renderer.
const {campusContacts,installFrontage,retiredFaces,visitorFaces,compactCampusFaces,rideTerrain,gatePlanters,gateStones}=new Function('grade',
 ['facades78','bridges','contact','tower','profile','gate','planters'].map(src).join('\n')+'\n'+src('ride').split('let cycle=null')[0]+
 '\nreturn {campusContacts,installFrontage,retiredFaces,visitorFaces,compactCampusFaces,rideTerrain,gatePlanters,gateStones}')(grade);
const con=campusContacts(grade,land);
const ground=(x,y)=>grade.zijing(x,y)??con.surface(x,y,grade.detail.support(x,y,rideTerrain.surface(x,y,land)+grade.rise(x,y)));
for(const id of ['ground','built','fine','walls','life','urban','urban_near','streets','districts']){
 const name=({ground:'area',built:'sites',fine:'details'})[id]||id;
 const district=new Function(src('gl').split('function districtBuffer(raw){').length===2?'function districtBuffer(raw){'+src('gl').split('function districtBuffer(raw){')[1].split('function districtObstacle')[0]+';return districtBuffer':"throw Error('districtBuffer missing')")();
 const bytes=Buffer.from(id==='districts'?district(unpack('districts.gz')):expandCells(unpack('assets/'+name+'.bin.gz'))),end=4+bytes.readUInt32LE(0);
 const gs=JSON.parse(bytes.subarray(4,end));let p=bytes.subarray(end);
 if(id==='life'){
  const len=p.length;
  p=compactCampusFaces(gs,p,retiredFaces);
  assert.equal(visitorFaces.reduce((n,f)=>n+f[1],0),566342);
  assert.equal((len-p.length)/42,retiredFaces.reduce((n,f)=>n+f[1],0))
 }
 if(id==='ground')p=grade.split(gs,p);
 if(id==='fine')p=gatePlanters(gs,gateStones(gs,p));
 if(id!=='districts'){grade.elevate(id,gs,p);p=detail.apply(id,gs,p)}
 p=installFrontage(id,gs,p);exportGeometry(id,gs,p);con.bake(id,gs,p)
}

for(const [j,[l,t,h,k]] of bounds.entries()){
 const ps=[];
 for(let x=l;x<=h;x+=.5)for(let y=t;y<=k;y+=.5)ps.push(x,y,ground(x,y));
 fs.writeFileSync(path.join(out,'heights-'+j+'.bin'),Buffer.from(Float32Array.from(ps).buffer));
}
