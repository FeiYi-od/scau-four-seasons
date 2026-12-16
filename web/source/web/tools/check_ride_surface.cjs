// SPDX-License-Identifier: MIT
// Node 18+. In source/web: node tools/check_ride_surface.cjs [web-directory] [--compare]
// Routes © OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright
// This is a consistency test on the virtual campus, not a physical road survey.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const assert = require('node:assert/strict');
const web = path.resolve(process.argv.slice(2).find(v => !v.startsWith('--')) || path.join(__dirname,'..'));
const source = id => fs.readFileSync(path.join(web,'src',id+'.js'),'utf8');
const unpack = name => Uint8Array.from(gunzipSync(fs.readFileSync(path.join(web,name)))).buffer;
const dataset = JSON.parse(gunzipSync(fs.readFileSync(path.join(__dirname,'ride-lines.json.gz'))));
const havePaving = fs.existsSync(path.join(web,'src/pavement.js'));
const files = ['decoder','nav','grade','steps','lamps','relief','detail744'];
if (havePaving) files.push('pavement');
const api = new Function(files.map(source).join('\n')+
  '\nreturn {expandCells,groundModel,readGrade,readDetails744'+(havePaving?',readPavement':'')+'}')();
const grade = api.readGrade(unpack('grade.gz'));
const land = api.groundModel(unpack('assets/campus.gz'));
grade.detail = api.readDetails744(unpack('detail744.gz'),grade);
if (havePaving) grade.pavement = api.readPavement(unpack('pavement.gz'));
const ride = new Function('grade',source('profile')+'\n'+source('ride').split('let cycle=null')[0]+'\nreturn rideTerrain')(grade);
function contact(x,y) {
  const z = ride.surface(x,y,land)+grade.rise(x,y);
  return grade.zijing(x,y)!=null ? z : grade.detail.support(x,y,z);
}

// Use the final quantized triangles, including the bridge replacement and local edits.
// Index by 4 m cells. For overlapping carriageways, retain the uppermost asphalt.
function surface(asset,id,kind) {
  const bytes = Buffer.from(api.expandCells(unpack('assets/'+asset+'.bin.gz')));
  const header = 4+bytes.readUInt32LE(0);
  const groups = JSON.parse(bytes.subarray(4,header));
  let packed = bytes.subarray(header);
  if (id==='ground') packed = grade.split(groups,packed);
  grade.elevate(id,groups,packed);
  packed = grade.detail.apply(id,groups,packed);
  const p = new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
  const grid = new Map(), key = (i,j) => i+j*4096;
  let o = 0;
  for (const g of groups) {
    const v = (i,k) => g[2+k] + p.getInt16(o+14*i+2*k,true)*g[5+k];
    for (let t=0;t<g[0];t+=3,o+=42) {
      if (p.getUint8(o+9)!==kind) continue;
      const x=v(0,0),y=v(0,1),z=v(0,2),X=v(1,0),Y=v(1,1),U=v(2,0),V=v(2,1);
      const a=X-x,b=Y-y,c=U-x,d=V-y, det=a*d-b*c;
      if (Math.abs(det)<1e-8) continue;
      const h = [x,y,z,d/det,-c/det,-b/det,a/det,v(1,2)-z,v(2,2)-z];
      for (let j=Math.floor(Math.min(y,Y,V)/4);j<=Math.floor(Math.max(y,Y,V)/4);j++)
        for (let i=Math.floor(Math.min(x,X,U)/4);i<=Math.floor(Math.max(x,X,U)/4);i++) {
          const k=key(i,j);
          if (!grid.has(k)) grid.set(k,[]);
          grid.get(k).push(h);
        }
    }
  }
  assert.equal(o,packed.length);
  return (x,y) => {
    const list=grid.get(key(Math.floor(x/4),Math.floor(y/4)));
    let z=-Infinity;
    if (list) for (const t of list) {
      const u=x-t[0],v=y-t[1],a=u*t[3]+v*t[4],b=u*t[5]+v*t[6];
      if (a>=-1e-7 && b>=-1e-7 && a+b<=1.0000001) z=Math.max(z,t[2]+a*t[7]+b*t[8]);
    }
    return z;
  };
}
const road=surface('area','ground',5);
const groups = new Map();
function record(label,id,x,y,values) {
  if (!groups.has(label)) groups.set(label,{ids:new Set(),series:{},worst:{}});
  const g=groups.get(label);
  g.ids.add(id);
  for (const [metric,value] of Object.entries(values)) {
    if (!Number.isFinite(value)) throw Error('Missing surface: '+JSON.stringify({id,x,y,metric}));
    (g.series[metric]??=[]).push(value);
    if (!(g.worst[metric]?.value>=value)) g.worst[metric]={id,x,y,value};
  }
}

// Frozen v1.2.4 sample windows. The +/-0.44 m corridor was clear at all 17
// cross-sections spanning 1.6 m. Outside the bridge, ordinary lanes hit both
// R74.4 drive triangles and web asphalt. Hall plaza is a separate contact-only
// control: its paving and ornaments are not ordinary asphalt. Never reselect
// samples after an edit. Index pairs are inclusive centre positions at 0.1 m.
assert.equal(dataset.step,.1);
const fw=.51072, rw=.52934; // 小蓝 axle offsets, in metres
for (const [id,name,segment,x,y,dx,dy,spans] of dataset.segments) {
  const bridge=id===188244779||id===853584765;
  for (const [lo,hi] of spans) {
    const heights=[],mesh=[];
    for (let j=lo-5;j<=hi+5;j++) {
      const X=x+j*.1*dx, Y=y+j*.1*dy;
      heights.push(contact(X,Y));
      if (id!=='hall') mesh.push(road(X,Y));
    }
    for (let j=lo;j<=hi;j++) {
      const X=x+j*.1*dx, Y=y+j*.1*dy, k=j-lo+5;
      // Midpoint vs a one-metre chord, removing constant elevation and linear slope.
      const residual = z => Math.abs(z[k]-(z[k-5]+z[k+5])*.5)*1000;
      const wheel = s => contact(X+dx*s,Y+dy*s);
      const pitch = d => Math.atan2(wheel(d+fw)-wheel(d-rw),fw+rw)*180/Math.PI;
      const values = {contactMm:residual(heights), pitchChangeDeg:Math.abs(pitch(.2)-pitch(0)),
        gradePct:100*Math.abs(heights[k+5]-heights[k-5])};
      if (id!=='hall') {
        values.meshMm=residual(mesh);
        values.contactGapMm=1000*Math.abs(heights[k]-mesh[k]);
      }
      const tag = id==='hall'?'hallPlaza':bridge?(X>=313&&X<=553?'bridgeDeck':'approaches'):'roads';
      record(tag,id,X,Y,values);
      if (id===859118661) record('hallStreet',id,X,Y,values);
      if (name.includes('华山路')) record('huashan',id,X,Y,values);
      if (name.includes('鄱阳路')) record('poyang',id,X,Y,values);
    }
  }
}
const stats={};
for (const [tag,g] of groups) {
  const out=stats[tag]={samples:g.series.contactMm.length,roads:g.ids.size};
  for (const [key,values] of Object.entries(g.series)) {
    values.sort((a,b)=>a-b);
    const q=f=>values[Math.floor((values.length-1)*f)];
    out[key]={p50:q(.5),p95:q(.95),p99:q(.99),max:g.worst[key]};
  }
}
console.log(JSON.stringify(stats,(k,v)=>typeof v==='number'?+v.toFixed(4):v,2));
assert.equal(stats.roads.samples,371679);
assert.equal(stats.roads.roads,346);
assert.equal(stats.bridgeDeck.samples,4800);
assert.equal(stats.hallPlaza.samples,517);
assert(stats.bridgeDeck.contactGapMm.max.value<10,'Bridge deck gap exceeds 10 mm');
if (process.argv.includes('--compare')) {
  // Fixed pre-edit p99 ceilings allow comparison with the preceding build.
  // Also guard the new profile independently, so slipping most of the way
  // back to that baseline cannot pass on the same set of routes.
  if (havePaving) {
    for (const [k,limit] of Object.entries({meshMm:2.6,contactMm:1,contactGapMm:9,pitchChangeDeg:.09}))
      assert(stats.roads[k].p99<=limit,'Paved road regression: '+k);
    assert(stats.roads.contactGapMm.max.value<55,'Local gap exceeds 55 mm');
  }
  const previous={meshMm:16.07,contactMm:22.81,contactGapMm:216.60,pitchChangeDeg:1.73};
  for (const [k,limit] of Object.entries(previous))
    assert(stats.roads[k].p99<=limit,'Road regression: '+k);
}
