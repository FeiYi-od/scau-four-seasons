// SPDX-License-Identifier: MIT
// Test the production grid against every route, front-to-back and in reverse.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const web=path.resolve(__dirname,'../../web/source/web');
const nav=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(web,'site-nav.gz'))));
const world=new Function(fs.readFileSync(path.join(web,'src/site-walk.js'),'utf8')+';return campusBuildings')()(nav);
const errors=[],report=[];
// Check the submitted navigation data against its authored inputs. The route
// loop alone follows the packed walls and spawn points, even if a layout changed.
const {isDeepStrictEqual:equal}=require('node:util');
const layouts=path.join(__dirname,'layouts');
const files=fs.readdirSync(layouts).filter(f=>f.endsWith('.json'));
const readLayout=f=>JSON.parse(fs.readFileSync(path.join(layouts,f),'utf8'));
const authored=new Map(files.map(f=>{const s=readLayout(f);return [s.id,s]}));
assert.equal(authored.size,files.length,'duplicate layout id');
assert.deepEqual([...authored.keys()].sort(),world.sites.map(s=>s.id).sort(),'layout / site-nav.gz IDs');
for(const site of world.sites){
  const layout=authored.get(site.id),{routes}=layout;
  const same=(a,b,field)=>assert(equal(a,b),site.id+' '+field+' differs from site-nav.gz (rebuild the site packs)');
  for(const k of ['name','placement','mask','terrain','spawns','existing'])same(site[k],layout[k],k);
  same(site.road?.source,layout.southRoad,'south road layout');
  if(layout.southRoad){
    const {way,segment,stations:[start,apex,end],outset}=layout.southRoad;
    const {profile,basis}=site.road;
    const {segments}=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(web,'tools/ride-lines.json.gz'))));
    const row=segments.find(r=>r[0]===way&&r[2]===segment);
    same(basis,row?.slice(3,7),'south road centreline');
    assert.equal(profile.length,2*(end-start)+1,'incomplete road');
    profile.forEach(([t,u,half,edge,z],i)=>{
      assert([t,u,half,edge,z].every(Number.isFinite)&&t===start+i*.5,'bad road station');
      assert(half>=1.75&&edge>half&&u>=0&&u<=outset,'road width or offset');
      if(t===apex)assert.equal(u,outset);
      if(t===start||t===end)assert.equal(u,0,'road does not rejoin');
      if(i)assert(Math.abs(profile[i-1][4]-z)<=.050001,'road step');
    });
  }
  same(site.walls,layout.walls.map(w=>[...w.a,...w.b,w.bottom,w.top,w.radius??0]),'walls');
  // frontage.py appends approach surfaces and cuts two holes in the forecourt.
  const xy=site.id==='xy';
  for(const k of ['floors','ramps']){
    if(xy)assert(site[k].length>layout[k].length,'missing Xiyuan approach '+k);
    else same(site[k].length,layout[k].length,k+' count');
  }
  layout.floors.forEach((f,i)=>{
    const [z,poly,holes]=site.floors[i],original=f.holes||[];
    const apron=xy&&f.id==='street.forecourt';
    if(apron)same(holes.length,original.length+2,'forecourt corners');
    same([z,poly,apron?holes.slice(0,original.length):holes],[f.z,f.poly,original],'floor '+f.id);
  });
  layout.ramps.forEach((r,i)=>same(site.ramps[i],[...r.a,...r.b,r.width],'ramp '+r.id));
  const ride={};
  for(const k of ['floors','ramps']){
    ride[k]=layout[k].flatMap((face,i)=>face.ride===true?[i]:[]);
    if(xy&&layout.floors.some(f=>f.id==='street.forecourt'&&f.ride===true))
      for(let i=layout[k].length;i<site[k].length;i++)ride[k].push(i);
  }
  same(site.ride,ride.floors.length||ride.ramps.length?ride:undefined,'ride surfaces');
  assert(Array.isArray(routes)&&routes.length,site.id+' has no routes');
  for(const r of routes)assert(Array.isArray(r.points)&&r.points.length>1&&
    r.points.every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)),site.id+' invalid route '+r.id);
  const [,,tz]=site.placement.translation;
  let legs=0,n=0,max=0,outdoor=0;
  for(const s of site.spawns){
    const [x,y,h]=site.world(s.at),q=world.step(x,y,h,h);
    if(q===false)errors.push([site.id,s.id,'blocked spawn']);
    if(q!=null&&Math.abs(q-h)>.23)errors.push([site.id,s.id,'bad landing']);
  }
  for(const route of routes)for(const dir of [1,-1])for(const tick of [.17,.061]){
    const ps=dir===1?route.points:route.points.slice().reverse();
    let prev=ps[0][2]+tz;
    for(let i=1;i<ps.length;i++){
      const a=ps[i-1],b=ps[i];
      const steps=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/tick)||1;
      let failed=false;
      for(let j=0;j<=steps;j++){
        const p=a.map((v,k)=>v+(b[k]-v)*j/steps),[x,y,target]=site.world(p);
        const z=world.step(x,y,prev,target);
        if(z===false||z!=null&&Math.abs(z-target)>.226){
          errors.push([site.id,route.id,dir,tick,i,p.map(c=>+c.toFixed(3)),(prev-tz).toFixed(3),z===false?'blocked':(z-tz).toFixed(3)]);
          failed=true;break;
        }
        if(z==null)outdoor++;
        const current=z??target;
        max=Math.max(max,Math.abs(current-prev));prev=current;n++;
      }
      if(failed)break;
    }
    legs++;
  }
  report.push({site:site.id,legs,samples:n,maxStep:+max.toFixed(3),outdoor});
}
console.log(report);
if(errors.length)console.error(errors.slice(0,12));
assert.equal(errors.length,0);
