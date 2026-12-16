// node check_rigid.cjs /path/to/source/web /path/to/grade742.gz [candidate.js]
const fs=require("node:fs"),zlib=require("node:zlib"),path=require('node:path'),crypto=require("node:crypto");
const web=process.argv[2],prior=process.argv[3],next=process.argv[4]||path.join(web,'src','grade.js');
const bytes=file=>{const b=zlib.gunzipSync(fs.readFileSync(file));return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};
const sha=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const fn=(file,name)=>new Function(fs.readFileSync(file,'utf8')+'\nreturn '+name)();
const decode=fn(path.join(web,'src','decoder.js'),'expandCells');
const base=path.join(__dirname,'grade.before.js'),latest=path.join(web,'grade.gz');
const cases={R742:fn(base,'readGrade')(bytes(prior)),R743:fn(base,'readGrade')(bytes(latest)),fixed:fn(next,'readGrade')(bytes(latest))};
// Four R76-compatible facades have exact membership and their own reference
// pads. Keep the old controls; additionally verify every registered triangle.
const facadeOffset=fn(next,'typeof rigidFacadeOffset==="function"?rigidFacadeOffset:null');
const surveyed=new Map([[2.964787017179,6286],[-2.668187736494,3200],[-1.991411270491,10286],[-3.315360260010,8661]].map(([d,n])=>[Math.fround(d),n]));
const markers={
 urban:[812.21406,-637.89102,37.587,801.94306,-652.64502],
 walls:[891.23905,-553.03105,17.32,944.54005,-552.67105],
 urban_near:[897.9051,-446.281,9.1,898.0161,-455.726]
};
const review={units:'metres',sha256:{prevGrid:sha(prior),newGrid:sha(latest),base:sha(base),candidate:sha(next)},checks:{},edges:{},targets:{}};
const lamps=[0x565e5f,0xf3f1e8,0xa9afad,0xe2dfa9];
let fail=false;
for(const id of ['urban','urban_near','walls','ground']){
 const filename=path.join(web,'assets',(id==='ground'?'area':id)+'.bin.gz');
 const b=Buffer.from(decode(bytes(filename))),start=4+b.readUInt32LE(0);
 const groups=JSON.parse(b.subarray(4,start)),packed=b.subarray(start);
 const raw=id==='ground'?Buffer.from(cases.R743.split(groups,packed)):packed;
 const variants=Object.values(cases).map(g=>{let cells=structuredClone(groups),out=Buffer.from(raw);g.elevate(id,cells,out);return {cells,out}});
 let turfChanged=0,offset=0,changed=0,unwanted=0,otherError=0,xy=0,seam=0,road=0;
 const m=markers[id];
 const match=(a,b)=>Math.abs(a[0]-m[0])<.012&&Math.abs(a[1]-m[1])<.012&&Math.abs(a[2]-m[2])<.012&&Math.abs(b[0]-m[3])<.012&&Math.abs(b[1]-m[4])<.012;
 for(let k=0;k<groups.length;k++){
  const g=groups[k],end=offset+g[0]*14;
  const [p,q,r]=variants.map(a=>a.cells[k]), [u,v,w]=variants.map(a=>a.out);
  const mask=facadeOffset?.(id,g,new DataView(raw.buffer,raw.byteOffset,raw.byteLength),offset);
  for(let triIndex=0;offset<end;offset+=42,triIndex++){
    const delta=mask?.[triIndex];
    if(delta){
      if(!surveyed.has(delta))fail=true;
      surveyed.set(delta,surveyed.get(delta)-1);
    }
    const tri=[];
    for(let o=offset;o<offset+42;o+=14){
      const before=q[4]+v.readInt16LE(o+4)*q[7],after=r[4]+w.readInt16LE(o+4)*r[7];
      const x=g[2]+raw.readInt16LE(o)*g[5],y=g[3]+raw.readInt16LE(o+2)*g[6],z=g[4]+raw.readInt16LE(o+4)*g[7];
      const kind=raw[o+9],rgb=raw.readUIntBE(o+6,3),err=Math.abs(after-before);
      const body=id==='urban'||id==='urban_near';
      const teach=body&&x>625.5&&x<823.2&&y>-654&&y<-492&&(id!=='urban_near'||!lamps.includes(rgb));
      const nine=body&&x>897&&x<946&&y>-477&&y<-445;
      const seven=!body&&x>890&&x<946&&y>-556&&y<-529&&(id==='walls'||kind===11||z>6.5);
      const turf=id==='ground'&&kind===4&&x>795&&x<814&&y>-624&&y<-550.16;
      const allowed=teach||nine||seven||turf||!!delta;
      const skirt=id==='ground'&&delta===Math.fround(-1.991411270491)&&Math.abs(z-8.99)<.001;
      if(delta&&Math.abs(after-z-delta+(skirt?1:0))>.002)fail=true;
      if(turf&&err>.002){turfChanged++;if(after>before)fail=true}
      if(err>.002)changed++;
      if(!allowed){otherError=Math.max(otherError,err);if(err>.002)unwanted++}
      if(w.readInt32LE(o)!==v.readInt32LE(o))xy++;
      if(!turf&&id==='ground'&&[3,4,5,7,8,9].includes(kind)&&err>.002)road++;
      if(x>620&&x<950&&y<-439&&y>-661)tri.push([x,y,z,p[4]+u.readInt16LE(o+4)*p[7],before,after,teach&&z>11?'teaching':nine&&z>5&&y>=-471?'nine':seven?'seven':'',allowed&&!turf]);
    }
    if(tri.length!==3)continue;
    if(tri.some(a=>a[7])&&!tri.every(a=>a[7])&&!(tri.every(a=>a[0]>896&&a[1]>-482)))seam++;
    for(let j=0;j<3;j++){
      const a=tri[j],b=tri[(j+1)%3];
      if(Math.abs(a[2]-b[2])>.0001||Math.hypot(a[0]-b[0],a[1]-b[1])<=2)continue;
      const marked=m&&(match(a,b)||match(b,a));
      if(marked)review.targets[id]={a:a.slice(0,3),b:b.slice(0,3),dz:[3,4,5].map(l=>Math.abs(a[l]-b[l]))};
      if(!a[6]||a[6]!==b[6])continue;
      const key=a[6]+'_'+id;
      const stats=review.edges[key]??={horizontalTriangleEdges:0,maxDz:[0,0,0],over5cm:[0,0,0]};
      stats.horizontalTriangleEdges++;
      for(let j=0;j<3;j++){
        const dz=Math.abs(a[3+j]-b[3+j]);
        stats.maxDz[j]=Math.max(stats.maxDz[j],dz);if(dz>.05)stats.over5cm[j]++;
        if(dz>.002&&j===2)fail=true;
      }
    }
  }
 }
 review.checks[id]={vertices:raw.length/14,turfChanged,changedAbove2mm:changed,offTargetAbove2mm:unwanted,maxOffTargetDz:otherError,xyChanges:xy,groundMaterialChangesAbove2mm:road,mixedTriangles:seam};
 if(unwanted||road||xy||seam)fail=true;
}
if(facadeOffset&&[...surveyed.values()].some(left=>left!==0))fail=true;
if(!review.targets.urban||!review.targets.walls)fail=true;
console.log(JSON.stringify({...review,columns:['R742','R743','fixed'],passed:!fail},(_,v)=>typeof v==='number'?Math.round(v*1e6)/1e6:v,2));
if(fail)process.exitCode=1;
