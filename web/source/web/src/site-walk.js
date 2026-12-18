// SPDX-License-Identifier: MIT
// Authored walk surfaces are local metres with campus Z up. Keep ramps separate
// from floors. A stair can cross another stair directly above the same XY.
function campusBuildings({sites,cuts}) {
  const slack=.001, cellSize=4;
  function inside(x,y,poly) {
    let hit=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const [a,b]=poly[j],[c,d]=poly[i],dx=c-a,dy=d-b;
      if(Math.abs(dx*(y-b)-dy*(x-a))<=slack*Math.hypot(dx,dy)
        &&x>=Math.min(a,c)-slack&&x<=Math.max(a,c)+slack
        &&y>=Math.min(b,d)-slack&&y<=Math.max(b,d)+slack)return true;
      if((d>y)!==(b>y)&&x<a+(y-b)*dx/dy)hit=!hit;
    }
    return hit;
  }
  const key=(x,y)=>Math.floor(x/cellSize)*65536+Math.floor(y/cellSize);
  for(const site of sites) {
    const {scale,angle,translation:[tx,ty,tz]}=site.placement;
    const c=Math.cos(angle),s=Math.sin(angle),grid=new Map();
    site.world=([x,y,z])=>[tx+scale*(x*c-y*s),ty+scale*(x*s+y*c),tz+z];
    site.local=(x,y)=>[((x-tx)*c+(y-ty)*s)/scale,((y-ty)*c-(x-tx)*s)/scale];
    // Keep the authored geometry shared by pedestrians and wheels. A surface
    // can be walkable without granting vehicle access (stairs, thresholds).
    if(site.ride){
      site.rideFaces=new Set();
      for(const kind of ['floors','ramps'])for(const index of site.ride[kind])
        site.rideFaces.add(site[kind][index]);
    }
    const extent=[Infinity,Infinity,-Infinity,-Infinity];
    function add(type,data,points,pad) {
      let a=Infinity,b=Infinity,d=-Infinity,e=-Infinity;
      for(const [x,y] of points){
        a=Math.min(a,x-pad); b=Math.min(b,y-pad);
        d=Math.max(d,x+pad); e=Math.max(e,y+pad);
      }
      extent[0]=Math.min(extent[0],a);extent[1]=Math.min(extent[1],b);
      extent[2]=Math.max(extent[2],d);extent[3]=Math.max(extent[3],e);
      for(let i=Math.floor(a/cellSize);i<=Math.floor(d/cellSize);i++)
        for(let j=Math.floor(b/cellSize);j<=Math.floor(e/cellSize);j++){
          const k=i*65536+j;
          if(!grid.has(k))grid.set(k,{floors:[],ramps:[],walls:[],mask:[],terrain:[]});
          grid.get(k)[type].push(data);
        }
    }
    for(const type of ['mask','terrain'])
      for(const p of site[type])add(type,p,p,.5);
    for(const f of site.floors)add('floors',f,f[1],.002);
    for(const r of site.ramps)add('ramps',r,[[r[0],r[1]],[r[3],r[4]]],r[6]/2+.002);
    for(const w of site.walls)add('walls',w,[[w[0],w[1]],[w[2],w[3]]],w[6]+.56);
    const [a,b,d,e]=extent;
    site.center=site.world([(a+d)/2,(b+e)/2,4]);
    site.radius=scale*Math.hypot(d-a,e-b)/2+1;
    // The two neighbouring halls partly share a visibility sphere. Use the
    // oriented bounds for streaming, with the sphere as a cheap rejection.
    site.distance=([x,y,z])=>{
      const [u,v]=site.local(x,y);
      return Math.hypot(scale*Math.max(0,a-u,u-d),scale*Math.max(0,b-v,v-e),
                        Math.max(0,z-tz-30,tz-z-9));
    };
    site.grid=grid;
  }
  function locate(x,y){
    for(const site of sites) {
      const [cx,cy]=site.center;
      if(Math.abs(x-cx)>site.radius||Math.abs(y-cy)>site.radius)continue;
      const [u,v]=site.local(x,y),bucket=site.grid.get(key(u,v));
      if(bucket)return {site,bucket,u,v};
    }
    return null;
  }
  const inArea=(q,k)=>q.bucket[k].some(p=>inside(q.u,q.v,p));
  function height(q,previous,wheels=false){
    const {site,bucket,u,v}=q,offset=site.placement.translation[2],last=previous-offset;
    let best=null;
    function consider(z){
      if(!wheels&&(z<last-.3805||z>last+.3205))return;
      if(best==null||Math.abs(z-last)<Math.abs(best-last)||Math.abs(z-last)===Math.abs(best-last)&&z>best)best=z;
    }
    for(const ramp of bucket.ramps) {
      if(wheels&&!site.rideFaces.has(ramp))continue;
      const [x,y,z,a,b,h,w]=ramp;
      const dx=a-x,dy=b-y,len=dx*dx+dy*dy,t=((u-x)*dx+(v-y)*dy)/len;
      if(t>=-.0001&&t<=1.0001&&Math.abs((u-x)*dy-(v-y)*dx)<=(w*.5+slack)*Math.sqrt(len))
        consider(z+(h-z)*t);
    }
    if(best!=null)return best+offset;
    for(const floor of bucket.floors) {
      if(wheels&&!site.rideFaces.has(floor))continue;
      const [z,p,holes]=floor;
      if((wheels||z>=last-.3805&&z<=last+.3205)&&inside(u,v,p)&&!holes.some(h=>inside(u,v,h)))consider(z);
    }
    return best==null?null:best+offset;
  }
  function wall(q,feet,r=.225,h=1.75){
    const {site,bucket,u,v}=q,z=feet-site.placement.translation[2];
    for(const [x,y,a,b,lo,hi,thickness] of bucket.walls){
      if(z+.24>=hi||z+h<=lo)continue;
      const dx=a-x,dy=b-y,t=Math.max(0,Math.min(1,((u-x)*dx+(v-y)*dy)/(dx*dx+dy*dy||1)));
      const l=u-x-t*dx,m=v-y-t*dy;
      if(l*l+m*m<(thickness+r/site.placement.scale)**2)return true;
    }
    return false;
  }
  // null defers to campus contact. false blocks an edge, never a rejected
  // target height. The caller commits a floor only after the whole step succeeds.
  function step(x,y,previous,road,r=.225) {
    const q=locate(x,y);
    if(!q)return null;
    const z=height(q,previous);
    if(z==null) {
      if(inArea(q,'terrain')||wall(q,previous,r))return false;
      if(Math.abs(road-previous)>.38)return false;
      return null;
    }
    return wall(q,z,r)?false:z;
  }
  // One exterior riding level per XY. Sample it even if the old height map
  // is far below the replacement paving. Real walls still stop a vehicle.
  function deck(q){
    return q?.site.rideFaces?height(q,q.site.placement.translation[2],true):null;
  }
  // Road stations share the same linear planes as the rendered strips.
  // Sample the original centreline grade, not the hill under the new curve.
  const roads=sites.filter(s=>s.road).map(s=>s.road);
  function rideHeight(x,y){
    for(const {basis:[ox,oy,dx,dy],profile} of roads){
      const u=x-ox,v=y-oy,along=u*dx+v*dy,side=u*dy-v*dx;
      const a=profile[0][0],b=profile.at(-1)[0];
      if(along<a-slack||along>b+slack)continue;
      const t=Math.max(a,Math.min(b,along));
      const i=Math.min(profile.length-2,Math.floor((t-a)*(profile.length-1)/(b-a)));
      const p=profile[i],q=profile[i+1],f=(t-p[0])/(q[0]-p[0]);
      const at=k=>p[k]+f*(q[k]-p[k]);
      if(Math.abs(side-at(1))<=at(3)+slack)return at(4);
    }
    return deck(locate(x,y));
  }
  function walkEntry(x,y,from,r=.224){
    const q=locate(x,y);
    if(!q?.site.rideFaces||deck(q)!=null)return false;
    const z=height(q,from);
    return z!=null&&!wall(q,z,r,2.12);
  }
  function vehicle(x,y,road,r=.27){
    const q=locate(x,y);
    if(!q)return false;
    const z=deck(q);
    if(z!=null)return wall(q,z,r,2.12);
    return inArea(q,'terrain')||wall(q,road,r,2.12)||height(q,road)!=null;
  }
  function tree(x,y) {
    const q=locate(x,y);
    return !!q&&(inArea(q,'mask')||inArea(q,'terrain'));
  }
  function retire(id,packed) {
    const entry=cuts[id];
    if(!entry)return;
    const [count,ranges]=entry;
    if(packed.length!==42*count)throw Error('R78 mesh changed: '+id);
    // Retain absolute face IDs used by bike pickup and the clock.
    for(const [first,n] of ranges)packed.fill(0,first*42,(first+n)*42);
  }
  function ground(x,y,z) {
    const q=locate(x,y);return q?height(q,z):null;
  }
  function obstruction(x,y,z,r){
    const q=locate(x,y);return q&&wall(q,z,r);
  }
  function across(x,y,z,b,floor,r=.35){
    const n=Math.ceil(Math.hypot(x-b.x,y-b.y)/.12);
    for(let j=0;j<n;j++){
      const t=j/n;
      if(obstruction(x+(b.x-x)*t,y+(b.y-y)*t,z+(floor-z)*t,r))return true;
    }
    return false;
  }
  return {sites,ground,step,vehicle,rideHeight,walkEntry,tree,retire,across};
}
