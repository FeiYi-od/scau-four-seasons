// A ground-polygon graph derived from Recast at build time. No wasm or
// async setup in the authoritative simulation. Coordinates are world metres.
import {linkSource,retiredLinks} from './walkLinks.js';
// Skip retired edges in the search itself. Previously a single stale edge
// on a 2 km path discarded the entire route at the final clearance check.
// Work on a private copy, never mutate the shared pack or another room.
function patchLinks(P,offsets,edges,stamp,hash){
 if(!P.sourceWalk||stamp!==linkSource.stamp||hash!==linkSource.hash||edges.length!==linkSource.limit)return edges;
 const raw=atob(retiredLinks),copy=edges.slice();
 let index=0,edge=0,delta=0,bits=0,n=0;
 for(let i=0;i<raw.length;i++){
  const b=raw.charCodeAt(i);
  delta|=(b&127)<<bits;
  if(b&128){bits+=7;continue}
  edge+=delta;bits=delta=0;
  if(edge<0||edge>=edges.length)return edges;
  while(index+1<offsets.length&&offsets[index+1]<=edge)index++;
  // Already visited by every traversal. Self-links preserve the offsets.
  copy[edge]=index;n++
 }
 return !bits&&n===linkSource.count?copy:edges
}
export const infantryMagic=0x57494e46;
export function groundStamp(P,source=false){
 const [x0,z0,x1,z1]=P.bounds;
 let h=5381;
 for(let z=z0;z<=z1;z+=11)for(let x=x0;x<=x1;x+=13){
  h=Math.imul(h,33)^((Math.round(100*P.height(x,z))<<1)|+(source?P.sourceWalk(x,z):P.clear(x,z,.4)));
 }
 return h;
}
export function navCheck(bytes){
 let v=0;
 for(let i=64;i<bytes.length;i++)v=Math.imul(v,31)+bytes[i]|0;
 return v;
}
// Both the baker and the runtime obey the same supercover and slope limits.
// Three chest-height probes protect against narrow contacts between samples.
export function walkSegment(P,x,z,tx,tz,r=.4){
 if(!P.segment(x,z,tx,tz,r))return false;
 const vx=tx-x,vz=tz-z,len=Math.sqrt(vx*vx+vz*vz);
 if(len<.0001)return true;
 const steps=Math.ceil(len/4),dx=vz/len*r*.84,dz=-vx/len*r*.84;
 let a=x,b=z,c=P.height(x,z)+.87;
 for(let i=1;i<=steps;i++){
  const u=x+vx*i/steps,v=z+vz*i/steps,y=P.height(u,v)+.87;
  if(P.hit(a,c,b,u,y,v)||P.hit(a+dx,c,b+dz,u+dx,y,v+dz)||P.hit(a-dx,c,b-dz,u-dx,y,v-dz))return false;
  a=u;b=v;c=y;
 }
 return true;
}

// Shared by browser and host. The original grid is the fallback for missing,
// stale or malformed data. Never install only half of a navigation graph.
export function installInfantry(P,bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<64||typeof P.segment!=='function')return P;
 const b=bytes.byteOffset?bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength):bytes.buffer;
 const [magic,version,x0,z0,x1,z1,n,e,polygons,centers,portals,shared,stamp,hash,covers,tiles]=new Int32Array(b,0,16);
 const Word=version===2?Uint32Array:Uint16Array;
 const base=64+4*Math.ceil(3*n*Word.BYTES_PER_ELEMENT/4);
 if(magic!==infantryMagic||(version!==1&&version!==2)||n<1||n>=(version===2?1048576:65535)||e<=0||e>n*80||
   bytes.length!==base+4*(n+1)+Word.BYTES_PER_ELEMENT*e||[x0,z0,x1,z1].some((x,i)=>P.bounds[i]!==x)||
   navCheck(bytes)!==hash||(groundStamp(P)!==stamp&&(!P.sourceWalk||groundStamp(P,true)!==stamp)))return P;
 // A matching original graph supplies proposals only. walkSegment still
 // checks every leg against the corrected grid and the original faces.
 const xyz=new Word(b,64,n*3),index=new Uint32Array(b,base,n+1);
 const rawAdj=new Word(b,base+index.byteLength,e);
 const adj=version===2?patchLinks(P,index,rawAdj,groundStamp(P),hash):rawAdj;
 const X=new Float64Array(n),Z=new Float64Array(n),cover=new Uint8Array(n);
 // Never pack a node ID into a fixed 16-bit field. The campus graph is
 // larger than 65,535 nodes. A flat bin list also avoids per-cell JS arrays.
 const stride=2**Math.ceil(Math.log2(n)),cell=10;
 const west=Math.floor(x0/cell),north=Math.floor(z0/cell);
 const cols=Math.floor(x1/cell)-west+1,rows=Math.floor(z1/cell)-north+1;
 const bins=new Uint32Array(rows*cols),next=new Uint32Array(n);
 if(index[0]!==0||index[n]!==e)return P;
 for(let i=0;i<n;i++){
  const x=X[i]=x0+xyz[i*3]/50,z=Z[i]=z0+xyz[i*3+1]/50;
  if(x>x1||z>z1||index[i+1]<index[i]||index[i+1]>e)return P;
  cover[i]=xyz[i*3+2]&1;
  if(index[i]===index[i+1])continue;
  const k=Math.floor(x/cell)-west+(Math.floor(z/cell)-north)*cols;
  next[i]=bins[k];bins[k]=i+1;
 }
 const costs=new Float32Array(e),labels=new Word(n),queue=new Word(n);
 let component=0;
 for(let i=0;i<n;i++){
  for(let k=index[i];k<index[i+1];k++){
   const j=adj[k];if(j>=n)return P;
   const vx=X[i]-X[j],vz=Z[i]-Z[j];
   costs[k]=Math.max(.01,Math.sqrt(vx*vx+vz*vz)*(1-.103*(cover[i]+cover[j])));
  }
 }
 for(let root=0;root<n;root++){
  if(labels[root])continue;
  let read=0,end=1;queue[0]=root;labels[root]=++component;
  while(read<end){
   const i=queue[read++];
   for(let k=index[i];k<index[i+1];k++){
    const j=adj[k];if(labels[j])continue;
    labels[j]=component;queue[end++]=j;
   }
  }
 }
 // The eastern river bends make straight-line estimates misleading.
 // One landmark at the SE end of the largest component distinguishes
 // opposite banks. Integer shortest distances use a cyclic bucket queue.
 let landmark=null;
 if(version===2&&n>30000){
  const size=new Uint32Array(component+1);
  let main=0;
  for(let i=0;i<n;i++)if(++size[labels[i]]>size[main])main=labels[i];
  let source=-1;
  for(let i=0;i<n;i++)if(labels[i]===main&&(source<0||X[i]+4*Z[i]>X[source]+4*Z[source]))source=i;
  const buckets=Array.from({length:512},()=>[]);
  const d=landmark=new Uint32Array(n).fill(0xffffffff);
  d[source]=0;buckets[0].push(source);
  for(let tick=0,count=1;count;tick++){
   const row=buckets[tick%512];
   while(row.length){
    const a=row.pop();count--;
    if(d[a]!==tick)continue;
    for(let k=index[a];k<index[a+1];k++){
     const b=adj[k],v=tick+Math.max(1,Math.min(511,Math.round(costs[k]*8)));
     if(d[b]<=v)continue;
     d[b]=v;buckets[v%512].push(b);count++;
    }
   }
  }
 }
 const stats={version,tiles:tiles||1,polygons,nodes:n,edges:e/2,centers,portals,shared,covers,components:component,
  queries:0,success:0,direct:0,graph:0,fallback:0,visited:0,coverQueries:0,coverFound:0};
 const scored=[],links=[];
 function vicinity(x,z,r,onlyCover){
  scored.length=0;
  for(let a=Math.floor((x-r)/cell);a<=Math.floor((x+r)/cell);a++)
   for(let b=Math.floor((z-r)/cell);b<=Math.floor((z+r)/cell);b++){
    if(a<west||b<north||a>=west+cols||b>=north+rows)continue;
    for(let k=bins[a-west+(b-north)*cols];k;k=next[k-1]){
     const j=k-1;
     if(onlyCover&&!cover[j])continue;
     const d=(X[j]-x)**2+(Z[j]-z)**2;
     if(d<=r*r)scored.push(Math.round(d*128)*stride+j);
    }
   }
  scored.sort((a,b)=>a-b);
 }
 function attach(x,z,r,out){
  out.length=0;vicinity(x,z,12,false);
  for(let k=0;k<Math.min(32,scored.length);k++){
   const j=scored[k]%stride;
   if(walkSegment(P,x,z,X[j],Z[j],r)){
    out.push(j);if(out.length>=4)return;
   }
  }
 }
 function footCover(x,z,radius=12,opts){
  stats.coverQueries++;
  if(!Number.isFinite(x+z+radius)||radius<=0||!P.clear(x,z,.4))return null;
  vicinity(x,z,Math.min(27,radius),true);
  let best=-1,score=Infinity;
  for(let k=0;k<Math.min(scored.length,32);k++){
   const j=scored[k]%stride,u=X[j],v=Z[j],d=Math.hypot(x-u,z-v);
   if(d>=score)break;
   const value=d+Math.min(60,Math.max(0,opts?.heat?.(u,v)||0))*.48;
   if(value>=score||!walkSegment(P,x,z,u,v))continue;
   if(opts?.from){
    const [a,b]=opts.from;
    if(!P.hit(a,P.height(a,b)+1.25,b,u,P.height(u,v)+.86,v,opts.damage)?.solid)continue;
   }
   score=value;best=j;
  }
  if(best<0)return null;
  stats.coverFound++;return [X[best],Z[best]];
 }
 // Typed workspace and epoch tags are shared across synchronous calls.
 // Heap entries compare estimated path cost first and node id second.
 const initial=[],goals=[],goal=new Uint32Array(n),seen=new Uint32Array(n),closed=new Uint32Array(n);
 const parent=new Int32Array(n),dist=new Float64Array(n),heap=[],busy=new Uint32Array(n),charges=new Float32Array(n);
 let epoch=0;
 function push(i,score){
  let k=heap.length,value=Math.round(score*4096)*stride+i;
  while(k){const p=(k-1)>>1;if(heap[p]<=value)break;heap[k]=heap[p];k=p}
  heap[k]=value;
 }
 function pop(){
  const id=heap[0]%stride,last=heap.pop();
  if(heap.length){
   let k=0;
   while(2*k+1<heap.length){
    let j=2*k+1;if(j+1<heap.length&&heap[j+1]<heap[j])j++;
    if(last<=heap[j])break;
    heap[k]=heap[j];k=j;
   }
   heap[k]=last;
  }
  return id;
 }
 function search(x,z,tx,tz,r,opts){
  if(!Number.isFinite(x+z+tx+tz)||!(r>0&&r<=.55)||!P.clear(x,z,r)||!P.clear(tx,tz,r))return null;
  const heat=opts?.heat;
  function cool(a,b,c,d){
   if(!heat)return true;
   const steps=Math.ceil(Math.hypot(c-a,d-b)/1.8);
   for(let i=1;i<steps;i++)if(heat(a+(c-a)*i/steps,b+(d-b)*i/steps)>12)return false;
   return true;
  }
  if((x-tx)**2+(z-tz)**2<=11**2&&cool(x,z,tx,tz)&&walkSegment(P,x,z,tx,tz,r)){
   stats.direct++;return [[tx,tz]];
  }
  if(++epoch>=4294967295){seen.fill(0);goal.fill(0);closed.fill(0);busy.fill(0);epoch=1}
  attach(x,z,r,initial);attach(tx,tz,r,goals);
  if(!initial.length||!goals.length)return null;
  heap.length=0;
  for(const j of goals)goal[j]=epoch;
  for(const i of initial)if(goals.some(j=>labels[i]===labels[j])){
   seen[i]=epoch;parent[i]=-1;
   dist[i]=Math.hypot(X[i]-x,Z[i]-z);
   push(i,dist[i]+Math.hypot(X[i]-tx,Z[i]-tz));
  }
  const distance=Math.hypot(tx-x,tz-z),long=distance>300;
  const bias=long?1.38:1;
  const target=long&&landmark?landmark[goals[0]]:0xffffffff;
  let budget=long?Math.min(30000,5000+Math.ceil(distance*14)):2400,found=-1;
  while(heap.length&&budget>0){
   const i=pop();if(closed[i]===epoch)continue;
   budget--;closed[i]=epoch;stats.visited++;
   if(goal[i]===epoch){found=i;break}
   for(let k=index[i];k<index[i+1];k++){
    const j=adj[k];if(closed[j]===epoch)continue;
    if(heat&&busy[j]!==epoch){
     busy[j]=epoch;charges[j]=Math.min(60,Math.max(0,heat(X[j],Z[j])||0));
    }
    const g=dist[i]+costs[k]*(1+(heat?charges[j]*.037:0));
    if(seen[j]===epoch&&dist[j]<=g)continue;
    dist[j]=g;parent[j]=i;seen[j]=epoch;
    const a=X[j]-tx,b=Z[j]-tz;
    push(j,g+bias*Math.max(Math.sqrt(a*a+b*b),target!==0xffffffff&&landmark[j]!==0xffffffff?Math.abs(landmark[j]-target)*.125:0));
   }
  }
  if(found<0)return null;
  links.length=0;
  for(let i=found;i>=0;i=parent[i])links.push(i);
  links.reverse();
  const result=[];
  let u=x,v=z;
  for(let i=0;i<=links.length;){
   let last=Math.min(i+(long?19:7),links.length);
   // Retain a few cover-side bends instead of flattening an entire block.
   for(let j=i+1;j<last;j++){
    if(cover[links[j]]&&!cover[links[j-1]]&&Math.hypot(X[links[j]]-u,Z[links[j]]-v)>(long?22:7)){last=j;break}
   }
   let valid=false;
   for(let j=last;j>=i;j-=long&&j-i>=5?Math.ceil((j-i)*.38):1){
    const a=j===links.length?tx:X[links[j]],b=j===links.length?tz:Z[links[j]];
    if((j>i&&!cool(u,v,a,b))||!walkSegment(P,u,v,a,b,r))continue;
    if((u-a)**2+(v-b)**2>1e-8)result.push([a,b]);
    u=a;v=b;i=j+1;valid=true;break;
   }
   // A vertex exactly on a cell corner can pass the baked edge in the
   // opposite direction only. Seek a nearby supported waypoint, keeping
   // both full collision tests and the exact destination.
   if(!valid&&i<links.length){
    const next=i+1<links.length?links[i+1]:-1;
    const x2=next<0?tx:X[next],z2=next<0?tz:Z[next];
    const cx=X[links[i]],cz=Z[links[i]];
    vicinity(cx,cz,7,false);
    for(let k=0;k<Math.min(20,scored.length);k++){
     const p=scored[k]%stride;
     if(!walkSegment(P,u,v,X[p],Z[p],r)||!walkSegment(P,X[p],Z[p],x2,z2,r))continue;
     if((u-X[p])**2+(v-Z[p])**2>1e-8)result.push([X[p],Z[p]]);
     u=X[p];v=Z[p];i++;valid=true;break;
    }
   }
   if(!valid||result.length>(long?320:88))return null;
  }
  stats.graph++;
  return result.length?result:[[tx,tz]];
 }
 function footRoute(x,z,tx,tz,r=.4,opts){
  stats.queries++;
  const route=search(x,z,tx,tz,r,opts);
  if(route)stats.success++;else stats.fallback++;
  return route;
 }
 return Object.assign(P,{footRoute,footCover,infantryStats:stats});
}
