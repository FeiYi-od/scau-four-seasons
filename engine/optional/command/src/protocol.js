// Wire format 4. Encode only the redacted result of sim.perspective for one seat.
// A socket owns its own cache. Never share baselines across players or rooms.
const pose = ['x','z','yaw','gun','v','hp','cd','dead','flash','wait'];
const scale = [100,100,1000,1000,100,100,100,100,100,100];
const pathBit = 1 << pose.length, extraBit = pathBit << 1;
const lists = ['events','timeline','fx','damage','smokes','history','mvp','tasks','zones','score','kills','stock','stats',
  'wrecks','plans','commandLog','air','raids','sky','bursts','obstacles'];
const round = (v,s) => Math.round(v*s) || 0;
const clone = v => JSON.parse(JSON.stringify(v));
const same = (a,b) => a===b || JSON.stringify(a) === JSON.stringify(b);
const empty = o => !Object.keys(o).length;

// A path usually loses a few leading points. Logs usually gain the first
// or last entry. Keep contiguous overlap with either end, even in a full ring.
function splice(from,to) {
  let start=0, at=0, keep=0;
  const a=from.map(v=>JSON.stringify(v)), b=to.map(v=>JSON.stringify(v));
  if (a.length===b.length && a.every((v,i)=>v===b[i])) return null;
  for (let j=0;j<a.length && keep<a.length-j;j++) {
    let k=0;
    while (j+k<a.length && k<b.length && a[j+k]===b[k]) k++;
    if (k>keep) {start=j;keep=k}
  }
  for (let j=1;j<b.length && keep<b.length-j;j++) {
    let k=0;
    while (k<a.length && j+k<b.length && a[k]===b[j+k]) k++;
    if (k>keep) {start=0;at=j;keep=k}
  }
  // A changed cell in a fixed-size list, for example tasks[23].
  if (a.length===b.length) {
    const edits=[];
    b.forEach((v,i)=>{if (v!==a[i]) edits.push(i,to[i])});
    if (edits.length/2 <= b.length-keep) return [-1,...edits];
  }
  if (!keep) return [0,to];
  return [keep,start,to.slice(0,at),to.slice(at+keep)];
}
function patch(from,op) {
  const [n,j,head,tail]=op;
  if (!n) return j;
  if (n===-1) {
    const out=from.slice();
    for (let i=1;i<op.length;i+=2) out[op[i]]=op[i+1];
    return out;
  }
  return head.concat(from.slice(j,j+n),tail);
}
function unit(raw) {
  if (raw.hidden) {
    const {i,t,k,slot,group}=raw;
    return {hidden:true,other:{i,t,k,slot,group,hidden:true,dead:1}};
  }
  const {path,...other}=raw;
  const q=pose.map((key,j)=>{
    const v=other[key];
    delete other[key];
    return Number.isFinite(v)?round(v,scale[j]):null;
  });
  const route=path?.map(([x,z])=>[round(x,100),round(z,100)]);
  return {q,route,other};
}
function expand(u) {
  const out={...u.other};
  if (u.hidden) return out;
  u.q.forEach((v,j)=>{if (v!==null) out[pose[j]]=v/scale[j]});
  if (u.route) out.path=u.route.map(([x,z])=>[x/100,z/100]);
  return out;
}
function unitDiff(i,a,b) {
  // Replacement is mandatory at sight transitions. A patch to a previously
  // visible enemy would otherwise keep its last coordinates in the client.
  if (!a || a.hidden!==b.hidden || a.other.i!==b.other.i ||
      (a.hidden&&!same(a.other,b.other)) || !!a.route!==!!b.route) return [i,0,b];
  if (a.hidden) return;
  const row=[i,0];
  b.q.forEach((v,j)=>{if(v!==a.q[j]){row[1]|=1<<j;row.push(v)}});
  if (b.route) {
    const op=splice(a.route,b.route);
    if (op) {row[1]|=pathBit;row.push(op)}
  }
  if (!same(a.other,b.other)) {
    row[1]|=extraBit;
    row.push(diff(a.other,b.other,false));
  }
  return row[1]?row:null;
}
function applyUnit(cache,[i,mask,...values]) {
  if (!mask) {cache[i]=values[0];return}
  const u=cache[i];
  let k=0;
  for (let j=0;j<pose.length;j++) if (mask & (1<<j)) u.q[j]=values[k++];
  if (mask & pathBit) u.route=patch(u.route,values[k++]);
  if (mask & extraBit) apply(u.other,values[k++]);
}
function compact(frame) {
  // The simulation mutates paths and events in place. Retain an immutable
  // value snapshot, not a pointer to the last simulation tick.
  const {s,...meta}=frame;
  const {u,...rest}=s;
  return clone({meta,rest,units:u.map(unit)});
}
function diff(from,to,arrays) {
  const values={}, removed=[], ops=[];
  for (const key of Object.keys(from)) if (!(key in to)) removed.push(key);
  for (const [key,v] of Object.entries(to)) {
    const i=arrays ? lists.indexOf(key) : -1;
    if (i>=0 && Array.isArray(v) && Array.isArray(from[key])) {
      const op=splice(from[key],v);
      if (op) ops.push([i,op]);
    } else if (!same(v,from[key])) values[key]=v;
  }
  return empty(values)&&!removed.length&&!ops.length ? undefined :
    [values,removed.length?removed:0,...ops];
}
function apply(target,d) {
  if (!d) return;
  const [values,removed,...ops]=d;
  Object.assign(target,values);
  if (removed) for (const key of removed) delete target[key];
  for (const [i,op] of ops) target[lists[i]]=patch(target[lists[i]],op);
}

export function encoder() {
  let previous,n=0;
  return (frame,force=false)=>{
    const now=compact(frame);
    const first=force||!previous||n%100===0||previous.units.length!==now.units.length||
      previous.meta.team!==now.meta.team||previous.meta.code!==now.meta.code||
      previous.rest.time>now.rest.time;
    let wire;
    if (first) wire={type:'full',n:++n,f:now};
    else {
      const units=[];
      now.units.forEach((u,i)=>{
        const row=unitDiff(i,previous.units[i],u);
        if (row) units.push(row);
      });
      wire={type:'delta',base:n,n:++n,m:diff(previous.meta,now.meta,false),
        d:diff(previous.rest,now.rest,true),u:units.length?units:undefined};
    }
    previous=now;
    return wire;
  };
}

export function decoder(resync) {
  let cache,n=0,stale=false,lastRequest=0;
  return m=>{
    if (m.type!=='full' && m.type!=='delta') return m;
    if (m.n<=n) return null;
    if (m.type==='full') {
      cache=structuredClone(m.f);
      stale=false;
    } else {
      if (stale||!cache||m.base!==n||m.n!==n+1) {
        // Retry if the requested keyframe also went missing. This is driven
        // by incoming frames, so there is no timer to leak after disconnect.
        const now=performance.now();
        if(!stale||now-lastRequest>=1000) {
          lastRequest=now;
          resync?.();
        }
        stale=true;cache=null;return null;
      }
      apply(cache.meta,m.m);
      apply(cache.rest,m.d);
      for (const row of m.u??[]) applyUnit(cache.units,row);
    }
    n=m.n;
    // The renderer and disconnect handler are allowed to modify their frame.
    const {meta,rest,units}=structuredClone(cache);
    return {...meta,s:{...rest,u:units.map(expand)}};
  };
}

// Send the ping after a state arrives (no timer surviving a closed socket).
// Its measured time includes event-loop scheduling on both peers.
export function roomClient(ws,onPing,onBytes) {
  const send=data=>{if(ws.readyState===1) ws.send(JSON.stringify(data))};
  const unpack=decoder(()=>send({type:'resync'}));
  const utf8=onBytes&&new TextEncoder();
  const sent=new Map();
  let last=-Infinity,id=0,lastPong=0;
  return raw=>{
    const m=typeof raw==='string'?JSON.parse(raw):JSON.parse(raw.toString());
    if (m.type==='pong') {
      if (m.id>lastPong && sent.has(m.id)) {
        lastPong=m.id;
        onPing?.(Math.max(0,Math.round(performance.now()-sent.get(m.id))));
        sent.delete(m.id);
      }
      return null;
    }
    if (m.type==='full'||m.type==='delta'||m.type==='state') {
      if (onBytes) onBytes(typeof raw==='string'?utf8.encode(raw).byteLength:raw.byteLength);
      const now=performance.now();
      if (onPing && now-last>=1500) {
        last=now; sent.set(++id,now);
        sent.delete(id-8);
        send({type:'ping',id});
      }
    }
    return unpack(m);
  };
}
