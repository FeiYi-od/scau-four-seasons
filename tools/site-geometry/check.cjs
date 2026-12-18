// SPDX-License-Identifier: MIT
// Test the production grid against every route, front-to-back and in reverse.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const web=path.resolve(__dirname,'../../web/source/web');
const nav=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(web,'site-nav.gz'))));
const world=new Function(fs.readFileSync(path.join(web,'src/site-walk.js'),'utf8')+';return campusBuildings')()(nav);
const errors=[],report=[];
for(const site of world.sites){
  const file=path.join(__dirname,'layouts',(site.existing?'arena-outside':site.id)+'.json');
  if(!fs.existsSync(file))throw Error(file+' missing');
  const {routes}=JSON.parse(fs.readFileSync(file));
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
