// Hierarchical A* for the full campus. Each 16 m square may contain several
// disconnected regions. The graph records a legal crossing for every pair
// of neighbouring regions. The final route always searches the 1 m mask.
const size=16,mask=size-1,magic=0x48504131;
const thresholds=[40,140,165];
const fields=['tiles','detail','centre','group','head','to','exit','weight'];
const dx=[1,0,-1,0,1,1,-1,-1],dz=[0,1,0,-1,1,-1,1,-1];
const stamp=({w,h,H,cost,track,foot})=>{
 let value=w*65536+h;
 for(let i=0;i<H.length;i++)value=Math.imul(value^(H[i]+(cost[i]<<16)),16777619)^(track[i]<<8|foot[i]);
 return value>>>0;
};
function compile({w,h,n,H,cost,track,foot},r){
 const walking=r===40,g=walking?foot:track,rise=walking?75:38;
 const columns=Math.ceil(w/size),rows=Math.ceil(h/size);
 const dirs=dx.map((x,j)=>x+dz[j]*w),labels=new Uint32Array(n);
 const tiles=new Int32Array(columns*rows),detail=[],centre=[0];
 const queue=new Int32Array(size*size);
 // Use the very same slopes and diagonal clearance tests as the local
 // search. A valid tile centre alone says nothing about connectivity.
 for(let tz=0,tile=0;tz<h;tz+=size)for(let tx=0;tx<w;tx+=size,tile++){
  const x1=Math.min(w,tx+size),z1=Math.min(h,tz+size),first=centre.length;
  for(let z=tz;z<z1;z++)for(let x=tx;x<x1;x++){
   const seed=z*w+x;
   if(labels[seed]||g[seed]<r)continue;
   let start=0,end=1,sx=0,sz=0;
   const id=centre.length;
   queue[0]=seed;labels[seed]=id;
   while(start<end){
    const i=queue[start++],ix=i%w,iz=i/w|0;
    sx+=ix;sz+=iz;
    for(let j=0;j<8;j++){
     const k=i+dirs[j];
     if(ix+dx[j]<tx||ix+dx[j]>=x1||iz+dz[j]<tz||iz+dz[j]>=z1||labels[k]||g[k]<r)continue;
     if(j>=4&&(g[i+dx[j]]<r||g[i+dz[j]*w]<r))continue;
     if(Math.abs(H[k]-H[i])>rise*(j<4?1:1.41))continue;
     labels[k]=id;queue[end++]=k;
    }
   }
   centre.push(Math.round(sz/end)*w+Math.round(sx/end));
  }
  if(first===centre.length)continue;
  if(centre.length===first+1)tiles[tile]=first;
  else{
   tiles[tile]=-detail.length-1;
   for(let z=tz;z<tz+size;z++)for(let x=tx;x<tx+size;x++)
    detail.push(z<z1&&x<x1?labels[z*w+x]:0);
  }
 }
 const count=centre.length,group=new Uint32Array(count),head=new Uint32Array(count+1);
 for(let i=1;i<count;i++)group[i]=i;
 function root(id){
  while(id!==group[id]){group[id]=group[group[id]];id=group[id]}
  return id;
 }
 const edges=new Map();
 const distance=(a,b)=>Math.sqrt((a%w-b%w)**2+((a/w|0)-(b/w|0))**2);
 function cross(p,q,diagonal){
  const a=labels[p],b=labels[q];
  if(!a||!b||a===b||Math.abs(H[p]-H[q])>rise*(diagonal?1.41:1))return;
  if(diagonal&&(g[p+q%w-p%w]<r||g[q+p%w-q%w]<r))return;
  const id=Math.min(a,b)*count+Math.max(a,b);
  const old=edges.get(id);
  const ground=Math.max(cost[p]&63,cost[q]&63);
  const burden=9+Math.min(28,ground>>1)+(!walking&&ground>22?48:0)+(Math.min(g[p],g[q])<r+58?8:0);
  const span=distance(p,centre[a])+distance(q,centre[b])+(diagonal?1.41:1);
  const weight=Math.round(10*span*burden)+Math.abs(H[q]-H[p])*3;
  if(old&&old.weight<=weight)return;
  if(!old){
   head[a+1]++;head[b+1]++;
   const u=root(a),v=root(b);if(u!==v)group[u]=v;
  }
  edges.set(id,{a,b,p,q,weight});
 }
 // Visit only edges straddling a tile boundary, including corner crossings.
 for(let x=15;x+1<w;x+=size)for(let z=0;z<h;z++){
  const p=z*w+x;
  if(!labels[p])continue;
  cross(p,p+1,false);
  if(z)cross(p,p+1-w,true);
  if(z+1<h)cross(p,p+1+w,true);
 }
 for(let z=15;z+1<h;z+=size)for(let x=0;x<w;x++){
  const p=z*w+x;
  if(!labels[p])continue;
  cross(p,p+w,false);
  if(x&&(x&mask)!==0)cross(p,p-1+w,true);
  if(x+1<w&&(x&mask)!==mask)cross(p,p+1+w,true);
 }
 for(let i=1;i<count;i++)group[i]=root(i);
 for(let i=1;i<head.length;i++)head[i]+=head[i-1];
 const to=new Uint32Array(edges.size*2),exit=new Uint32Array(to.length),weight=new Uint32Array(to.length);
 for(let e of edges.values()){
  const a=head[e.a]++,b=head[e.b]++;
  to[a]=e.b;to[b]=e.a;exit[a]=e.p;exit[b]=e.q;
  weight[a]=weight[b]=e.weight;
 }
 head.copyWithin(1,0,head.length-1);head[0]=0;
 return {tiles,detail:new Uint32Array(detail),centre:new Uint32Array(centre),group,head,to,exit,weight};
}
// Binary sidecar. A stale or missing sidecar is safe: the exact graph can
// also be built on demand directly from the already loaded collision data.
export function bakeCampusRoutes(data){
 const graphs=thresholds.map(r=>compile(data,r));
 let length=4;
 for(let g of graphs)for(let f of fields)length+=1+g[f].length;
 const result=new Uint32Array(length);
 result.set([magic,data.w,data.h,stamp(data)]);let at=4;
 for(let g of graphs)for(let f of fields){
  const v=g[f];result[at++]=v.length;result.set(v,at);at+=v.length;
 }
 return new Uint8Array(result.buffer);
}
function load(data,bytes){
 if(bytes instanceof ArrayBuffer)bytes=new Uint8Array(bytes);
 if(!(bytes instanceof Uint8Array)||bytes.length%4||bytes.length<16)return [];
 if(bytes.byteOffset%4)bytes=new Uint8Array(bytes);
 const raw=new Uint32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
 if(raw[0]!==magic||raw[1]!==data.w||raw[2]!==data.h||raw[3]!==stamp(data))return [];
 const graphs=[];let at=4;
 for(const r of thresholds){
  const graph={};
  for(const f of fields){
   if(at>=raw.length)return [];
   const len=raw[at++];if(at+len>raw.length)return [];
   graph[f]=f==='tiles'?new Int32Array(raw.buffer,raw.byteOffset+4*at,len):raw.subarray(at,at+len);
   at+=len;
  }
  const n=graph.centre.length;
  if(graph.tiles.length!==Math.ceil(data.w/size)*Math.ceil(data.h/size)||
     graph.group.length!==n||graph.head.length!==n+1||graph.to.length!==graph.exit.length||
     graph.to.length!==graph.weight.length||graph.head[n]!==graph.to.length)return [];
  graphs.push(graph);
 }
 return at===raw.length?graphs:[];
}

// Shared scratch buffers per clearance class. Only static geometry and
// topology are shared; heat is supplied by the caller for each search.
function planner(graph,{w,x0,z0}){
 const {tiles,detail,centre,group,head,to,exit,weight}=graph;
 const cols=Math.ceil(w/size),count=centre.length;
 const cost=new Int32Array(count),via=new Int32Array(count),prev=new Int32Array(count);
 const rank=new Int32Array(count),aimX=new Int32Array(count),aimZ=new Int32Array(count);
 const heap=[],key=2**Math.ceil(Math.log2(count));
 function region(k){
  const x=k%w,z=k/w|0,tile=tiles[(z>>4)*cols+(x>>4)];
  return tile>=0?tile:detail[-tile-1+(z&mask)*size+(x&mask)];
 }
 function push(k,value){
  let i=heap.length;const item=value*key+k;
  while(i){let p=(i-1)>>1;if(heap[p]<=item)break;heap[i]=heap[p];i=p}
  heap[i]=item;
 }
 function pop(){
  const id=heap[0]%key,tail=heap.pop();
  if(heap.length){
   let i=0;
   while(i*2+1<heap.length){
    let j=i*2+1;if(j+1<heap.length&&heap[j+1]<heap[j])j++;
    if(heap[j]>=tail)break;heap[i]=heap[j];i=j;
   }
   heap[i]=tail;
  }
  return id;
 }
 const connected=(a,b)=>group[region(a)]===group[region(b)];
 const guide={region,rank,aimX,aimZ,length:0};
 // A temporary obstruction may close the single baked portal chosen by
 // the coarse route. On a failed pass expose adjacent connected regions;
 // fine-grid clearance still validates each actual step and corner.
 function widen(s,t,depth){
  const ring=[];
  for(let node=t;;node=prev[node]){ring.push(node);if(node===s)break}
  let start=0;
  for(let layer=0;layer<depth;layer++){
   const end=ring.length;
   for(;start<end;start++){
    const id=ring[start];
    for(let j=head[id];j<head[id+1];j++){
     const k=to[j];if(rank[k])continue;
     rank[k]=rank[id]+layer+1;aimX[k]=aimX[id];aimZ[k]=aimZ[id];ring.push(k)
    }
   }
  }
  return ring.length
 }
 function corridor(a,b,heat,extra=0){
  const s=region(a),t=region(b);
  if(!s||!t||group[s]!==group[t])return null;
  const tx=b%w,tz=b/w|0;
  heap.length=0;cost.fill(0);cost[s]=1;push(s,1);
  while(heap.length){
   const id=pop(),c=cost[id];
   if(c<0)continue;
   if(id===t){
    rank.fill(0);let length=1;
    rank[id]=1;aimX[id]=tx;aimZ[id]=tz;
    for(let node=t;node!==s;){
     const gate=via[node];node=prev[node];
     rank[node]=++length;aimX[node]=gate%w;aimZ[node]=gate/w|0;
    }
    guide.length=extra?widen(s,t,extra):length;
    return guide;
   }
   cost[id]=-c;
   for(let j=head[id];j<head[id+1];j++){
    const k=to[j];if(cost[k]<0)continue;
    const gate=exit[j],p=centre[k];
    let next=c+weight[j];
    if(heat)next+=Math.round(60*Math.min(24,heat(gate%w+x0,(gate/w|0)+z0)));
    if(cost[k]&&cost[k]<=next)continue;
    prev[k]=id;via[k]=gate;cost[k]=next;
    const x=p%w-tx,z=(p/w|0)-tz;
    push(k,next+Math.round(205*Math.sqrt(x*x+z*z)));
   }
  }
  return null;
 }
 return {connected,corridor};
}
export function campusRoutes(data,bytes){
 const stored=load(data,bytes),plans=[];
 return function profile(r){
  // A blocked square has a half-cell edge. The next Euclidean clearances
  // after 0.70 m and 1.58 m are 1.50 m and 2.12 m respectively.
  const i=r===40?0:r===115||r===140?1:r===165?2:-1;
  if(i<0)return null;
  if(!plans[i])plans[i]=planner(stored[i]||compile(data,thresholds[i]),data);
  return plans[i];
 }
}
