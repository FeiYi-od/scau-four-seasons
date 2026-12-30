// Offline only. Run with Node.js from a folder containing the pinned dev tools.
// No texture files, models or executable EZ-Tree code are copied into the game.
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {writeFileSync,readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
const output=process.argv[2];
if(!output)throw Error('Usage: node bakeGroves.mjs output/groveData.js');
const modules=createRequire(resolve('package.json'));
const dir=dirname(modules.resolve('@dgreenheck/ez-tree'));
const pkg=JSON.parse(readFileSync(resolve(dir,'../package.json'),'utf8'));
if(pkg.version!=='1.1.0')throw Error('Expected @dgreenheck/ez-tree@1.1.0');
const T=await import(pathToFileURL(resolve(dirname(modules.resolve('three')),'three.module.js')));
// The library preloads images on import. In this private bake process only,
// return empty placeholders, restoring the loader even if an import throws.
const load=T.TextureLoader.prototype.load;
let Tree;
try{
 T.TextureLoader.prototype.load=()=>new T.Texture();
 ({Tree}=await import(pathToFileURL(resolve(dir,'ez-tree.es.js'))));
}finally{T.TextureLoader.prototype.load=load}
const shapes=[
 // Family, seed, forks, trunk, arm, twig, angle, width, spray, floor, height, spread
 ['broad',5241,9,6.10,2.66,1.31,56,.190,1.73,4.03,11.25,4.72],
 ['banyan',6189,10,5.85,3.08,1.26,63,.214,1.78,3.55,10.37,5.18],
 ['flower',2493,8,5.98,2.52,1.42,56,.184,1.81,3.87,10.74,4.44]
];
function growth([name,seed,forks,h,arm,twig,angle,rad,fan,floor,top,spread]){
 const tree=new Tree(),layout=[];
 const record=tree.generateBranch.bind(tree);
 tree.generateBranch=b=>{layout.push([b.segmentCount,b.sectionCount]);record(b)};
 tree.loadFromJson({seed,bark:{textured:false},branch:{
   levels:2,children:{0:forks,1:3},radius:{0:rad,1:.648,2:.515},
   length:{0:h,1:arm,2:twig},angle:{1:angle,2:49},start:{1:.45,2:.26},
   taper:{0:.52,1:.68,2:.9},twist:{0:.07,1:.14,2:.12},
   sections:{0:8,1:3,2:2},segments:{0:9,1:4,2:3},
   gnarliness:{0:.011,1:.044,2:.064},force:{strength:.0039}},
   leaves:{size:fan,billboard:'single',angle:35,count:2,start:.29,sizeVariance:.225}});
 const wood=tree.branchesMesh.geometry.attributes.position;
 const leaf=tree.leavesMesh.geometry.attributes.position;
 const vector=(a,i)=>new T.Vector3().fromBufferAttribute(a,i);
 // The bottom of a generated card is its attachment point on the branch.
 // Fold around its centreline to retain volume at glancing angles.
 const shoots=[];
 for(let i=0;i<leaf.count;i+=4){
  const a=vector(leaf,i+1),b=vector(leaf,i+2);
  const start=a.clone().lerp(b,.5),side=b.clone().sub(a).multiplyScalar(.59);
  const axis=vector(leaf,i).sub(a);
  shoots.push({start,side,axis});
 }
 let minY=Math.min(...shoots.map(t=>t.start.y)),maxY=Math.max(...shoots.map(t=>t.start.y+t.axis.y));
 const trunkY=2.05;
 function align(q,blade=false){
  // Keep the lower branches and the outer arc inside the survey template.
  let r=Math.hypot(q.x,q.z);
  const max=blade?spread:spread*.79;
  if(r>max*.72){const s=max*(.72+.28*Math.tanh((r/max-.72)/.28))/r;q.x*=s;q.z*=s}
  if(q.y>trunkY){
   const crown=floor+.25;
   if(q.y<minY)q.y=trunkY+(q.y-trunkY)*(crown-trunkY)/(minY-trunkY);
   else q.y=crown+(q.y-minY)*(top-crown)/(maxY-minY);
  }
  q.y=Math.min(top,q.y);
  if(blade)q.y=Math.max(floor,q.y);
  return q
 }
 const data=[];
 const pack=p=>{for(const c of p.toArray()){
   const k=Math.round(c*2500);
   if(!Number.isSafeInteger(k)||Math.abs(k)>32767)throw Error('Out of bounds');
   data.push(k&255,k>>8&255)
 }};
 data.push(layout.length);
 let off=0;
 for(const [n,m] of layout){
   data.push(n,m);
   for(let i=0;i<=m;i++){
    for(let j=0;j<n;j++){
     let p=vector(wood,off+j);
     if(!off){let s=1.4+.31*Math.cos(4*j);p.x*=s;p.z*=s;p.y=-.185}
     pack(align(p));
    }
    off+=n+1;
   }
 }
 if(off!==wood.count)throw Error('Unexpected branch layout');
 data.push(shoots.length);
 for(const {start,side,axis} of shoots){
  const root=align(start.clone());
  const end=align(start.clone().add(axis),true);
  const centre=start.clone().lerp(start.clone().add(axis),.51);
  const light=Math.abs(side.y)/side.length();
  if(light>.71)side.y*=.78;
  const left=align(centre.clone().sub(side),true),right=align(centre.clone().add(side),true);
  pack(root);pack(end);pack(right.sub(left).multiplyScalar(.5))
 }
 console.log(name,{sections:layout.length,clusters:shoots.length,wood:wood.count,bytes:data.length,minY,maxY});
 return [name,{floor,top,spread,data:Buffer.from(data).toString('base64')}]
}
const content=Object.fromEntries(shapes.map(growth));
writeFileSync(output,'// EZ-Tree 1.1.0 offline geometry. Regenerate with bakeGroves.mjs.\nexport const templates='+JSON.stringify(content)+';\n',{flag:'wx'});
