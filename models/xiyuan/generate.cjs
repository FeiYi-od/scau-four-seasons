// SPDX-License-Identifier: MIT
// Generate independent metric meshes using prepared V11 material inputs.
const fs=require('fs'),vm=require('vm'),path=require('path');
if (!process.argv.includes('--v11')) throw Error('Use --v11');
const v11=process.argv.includes('--v11');
const instances=[];
function fixture(kind,pt,x=0,y=0,z=0,...args){
 const p=pt(x,y,z),q=pt(x+1,y,z),r=pt(x,y+1,z);
 const a=q[0]-p[0],b=q[1]-p[1],side=Math.sign(a*(r[1]-p[1])-b*(r[0]-p[0]));
 if(!side||!p.every(Number.isFinite))throw Error('Invalid fixture '+kind);
 instances.push([kind,p,Math.atan2(b,a),side,...args]);
}
const detail=v11||process.argv.includes('--detail');
const dir=path.join(__dirname,'cache',v11?'v11':detail?'detail':'');
fs.mkdirSync(dir,{recursive:true});
const read=k=>fs.readFileSync(path.join(__dirname,k),'utf8');
const src=['plan.js','landscape.js','lakeside.js','architecture.js','upper.js','interior.js',...(detail?['detail.js']:[])].map(read).join('\n');
const tags={floor:[],building:[]};
const mark=(key,i,name)=>tags[key].push([i/30,name]);
const {room,roof,data,DX,DY,survey,plan,upper,stair,wash,tower,bend,headOutline,facade}=vm.runInNewContext(src+
 ';({room:diningLevel(),roof:westCanopyMesh(1),data:buildXiyuan().data,DX,DY,survey,plan:westDiningPlan.ring.map(q=>westDiningPlan.point(...q)),upper:westHall.ring,headOutline,facade:{serviceBay:westLake.serviceBay,returns:westHall.returns,hallRoute:westHall.hallRoute,basins:Array.from({length:5},(_,i)=>stairXY(14.126,-10.313+(i-2)*.738)),awning:westHall.awning,lakeShop,posterRows,sink:porchSink,site:hillside.survey,apron:[[-10.85,5.1],[16.02,5.1],[16.02,25],[-10.85,25]].map(p=>hillside.point(p[1]-8.12,p[0]+10.88).slice(0,2)),entrance:streetDoor,glass:westDiningPlan.gateLine.map(([x,y])=>[x+DX,y+DY]),radius:westArc.radius,center:westArc.lakeCenter,circle:westArc.circle,joint:westArc.joint,edge:westArc.edge,columns:westArc.columns},wash:washBays,tower:lakeTower.flights,bend:[westArc.sample(0,80),westArc.sample(3,80)],stair:stairRuns.map(q=>[stairXY(q.u,q.v),stairXY(q.u,q.v+q.dv*3)])})',{mark,hi:v11?fixture:null,detailMode:detail,swatches:detail?JSON.parse(fs.readFileSync(path.join(dir,'palette.json'))):{},lettering:require('./relief.json')});
const save=(file,buf)=>fs.writeFileSync(path.join(dir,file),buf);
if(v11)save('instances.json',JSON.stringify(instances));
save('parts.json',JSON.stringify(tags));
save('plan.json',JSON.stringify({survey,plan,upper,stair,metrics:room.metrics,wash,tower,bend,headOutline,facade},null,2));
for(const l of room.labels){l.x+=DX;l.y+=DY;l.z+=.063}
for(const [name,buf] of [['floor',room.triangles],['building',data],['fabric',roof]]){
 for(let j=0;j<buf.length;j+=10){
   if(name==='floor'){buf[j]+=DX;buf[j+1]+=DY;buf[j+2]+=.063}
   else buf[j+6]=Math.round(buf[j+6]*255)+100;
   if(!Number.isFinite(buf[j]+buf[j+1]+buf[j+2]))throw Error(name+' '+j+' '+buf.slice(j,j+10));
 }
 save(name+'.bin',Buffer.from(buf.buffer,buf.byteOffset,buf.byteLength));
 console.log(name,buf.length/30);
}
