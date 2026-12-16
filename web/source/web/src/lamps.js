// SPDX-License-Identifier: MIT
// R74.4. Coordinates already include the new road profile. Call once on each
// ground (after relief + steps), urban_near and streets buffer, after elevation.
function createLamps(buffer) {
  const data = new DataView(buffer);
  const count = data.getUint32(4, true);
  if (data.getUint32(0) !== 0x574c3434 || count !== 1475 || data.byteLength !== 8+16*count)
    throw Error('Invalid WL44 street lights');

  // Keep collision and draw cells separate. The small buckets are queried
  // many times per frame by wheel samples, the larger ones only at load.
  const tiles = new Map(), occupancy = new Map();
  const key = (i,j) => i+4096*j;
  function add(map, cell, lamp) {
    if (!map.has(cell)) map.set(cell, []);
    map.get(cell).push(lamp);
  }
  for (let i=0; i<count; i++) {
    const at=8+12*i;
    const x=data.getFloat32(at,true),y=data.getFloat32(at+4,true),z=data.getFloat32(at+8,true);
    if (!(Math.abs(x)<1700 && Math.abs(y)<1500 && Math.abs(z)<100)) throw Error('Lamp outside grid');
    const axis=data.getUint16(8+12*count+2*i,true)*Math.PI/32768;
    const arm=data.getUint16(8+14*count+2*i,true)*Math.PI/32768;
    const pole={x,y,z,axis,arm,ground:-Infinity};
    add(tiles,key(Math.floor(x/54),Math.floor(y/54)),pole);
    // The existing terrain check probes wheel and rider positions, so add
    // only a small clearance around the 127 mm square post here.
    for(let j=Math.floor(y-.22);j<=Math.floor(y+.22);j++)
      for(let k=Math.floor(x-.22);k<=Math.floor(x+.22);k++) add(occupancy,key(k,j),pole);
  }
  function blocked(x,y) {
    const poles=occupancy.get(key(Math.floor(x),Math.floor(y)));
    if (!poles) return false;
    for(const p of poles) if ((x-p.x)**2+(y-p.y)**2<.22*.22) return true;
    return false;
  }

  // The Web mesh retains some coarser road shoulders. Sample their actual
  // faces once, before upload. Only the web-only footing extends down to meet
  // them. Never lower a complete lamp, or affect any surface under the tyres.
  let surveyed=false;
  function survey(groups,packed) {
    const view=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
    const cells=new Array(512*384);
    for (const tile of tiles.values()) for (const p of tile) {
      p.ground=-Infinity;
      const index=256+Math.floor(p.x/8)+(192+Math.floor(p.y/8))*512;
      (cells[index]??=[]).push(p);
    }
    let o=0;
    for (const g of groups) {
      const end=o+14*g[0];
      if(g[1]) {o=end;continue}
      const x0=g[2],y0=g[3],z0=g[4],dx=g[5],dy=g[6],dz=g[7];
      for(;o<end;o+=42) {
        if (packed[o+9]===3 || Math.abs(view.getInt8(o+12))<5) continue;
        const x=x0+view.getInt16(o,true)*dx, y=y0+view.getInt16(o+2,true)*dy;
        const X=x0+view.getInt16(o+14,true)*dx, Y=y0+view.getInt16(o+16,true)*dy;
        const U=x0+view.getInt16(o+28,true)*dx, V=y0+view.getInt16(o+30,true)*dy;
        const i0=256+Math.floor(Math.min(x,X,U)/8),i1=256+Math.floor(Math.max(x,X,U)/8);
        const j0=192+Math.floor(Math.min(y,Y,V)/8),j1=192+Math.floor(Math.max(y,Y,V)/8);
        if(i1-i0>20||j1-j0>20)continue;
        for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
          const poles=cells[512*j+i];
          if(!poles)continue;
          const det=(X-x)*(V-y)-(Y-y)*(U-x);
          if(Math.abs(det)<1e-8)continue;
          for(const p of poles){
            const a=p.x-x,b=p.y-y,u=(a*(V-y)-b*(U-x))/det;
            if(u<0||u>1)continue;
            const v=(b*(X-x)-a*(Y-y))/det;
            if(v<0||u+v>1)continue;
            const z=z0+dz*((1-u-v)*view.getInt16(o+4,true)+u*view.getInt16(o+18,true)+v*view.getInt16(o+32,true));
            if(z-p.z> -3 && z-p.z<.80) p.ground=Math.max(p.ground,z-p.z);
          }
        }
      }
    }
    if(o!==packed.length)throw Error('Bad ground vertex count');
    surveyed=true;
    return packed;
  }

  // Legacy cuboids share paint with A/C units, doors and other details.
  // Classify by both material and all horizontal dimensions. XY is preserved
  // by elevation, whereas relying on Z would miss posts on sloped terrain.
  function legacy(bytes,offset,dx,dy) {
    const paint=bytes.getUint32(offset+6,false);
    let width,length;
    if (paint===0x565e5f00) width=length=.127;
    else if (paint===0xa9afad00) {width=.215; length=1.06}
    else if (paint===0xf3f1e800) {width=.293; length=.58}
    else return false;
    function sq(a,b) {
      const x=(bytes.getInt16(a,true)-bytes.getInt16(b,true))*dx;
      const y=(bytes.getInt16(a+2,true)-bytes.getInt16(b+2,true))*dy;
      return x*x+y*y;
    }
    const a=sq(offset,offset+14), b=sq(offset+14,offset+28), c=sq(offset+28,offset);
    const lo=Math.sqrt(Math.min(a,b,c)),hi=Math.sqrt(Math.max(a,b,c));
    if (lo<.003) return Math.abs(hi-width)<.003 || Math.abs(hi-length)<.003;
    return Math.abs(lo-width)<.003 && Math.abs(hi-Math.hypot(width,length))<.003;
  }

  const order=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
  function apply(id,groups,packed) {
    if (id==='ground') return survey(groups,packed);
    if (id!=='urban_near' && id!=='streets') return packed;
    const live=id==='urban_near';
    let supports=0;
    if(live)for(const tile of tiles.values())for(const p of tile){
      // A few detailed-street patches are loaded separately. Give those a
      // below-grade collar as well, without waiting for another data stream.
      const gap=Number.isFinite(p.ground)?p.ground:surveyed?-.26:.135;
      p.base=gap<.038?gap-.17:0;
      if(p.base) supports+=p.base<-.30?2:1;
    }
    const out=live?new Uint8Array(packed.length+(count*3+supports)*36*14):packed;
    if (live) out.set(packed);
    const view=new DataView(out.buffer,out.byteOffset,out.length);
    let at=0,removed=0;
    for (const g of groups) {
      const end=at+g[0]*14;
      if (g.absolute) {at=end;continue}
      for (;at<end;at+=42) {
        if (!legacy(view,at,g[5],g[6])) continue;
        // Preserve every original face ID used by parked bike lookup.
        out.fill(0,at,at+42);
        removed++;
      }
    }
    if (at!==packed.length || removed!==(live?1412:4)*36)
      throw Error('Unexpected legacy street-light layout in '+id);
    if (!live) return out;

    const vertex=new Float64Array(24);
    let ox,oy,oz,sx,sy,sz;
    function box(p,theta,width,length,dist,bottom,top,paint) {
      const u=Math.cos(theta),v=Math.sin(theta);
      for(let i=0;i<8;i++){
        const a=((i+2)&2?-1:1)*length*.5-dist;
        const b=((i^(i>>1))&1?1:-1)*width*.5;
        vertex[i*3]=Math.round((p.x-ox+a*u+b*v)/sx);
        vertex[i*3+1]=Math.round((p.y-oy+a*v-b*u)/sy);
        vertex[i*3+2]=Math.round((p.z-oz+(i<4?bottom:top))/sz);
      }
      for(let i=0;i<36;i++){
        const k=3*order[i];
        view.setInt16(at,vertex[k],true);
        view.setInt16(at+2,vertex[k+1],true);
        view.setInt16(at+4,vertex[k+2],true);
        view.setUint32(at+6,paint,false);
        if (i%6===0) {
          const face=i/6;
          const x=face===2?-u:face===3?v:face===4?u:face===5?-v:0;
          const y=face===2?-v:face===3?-u:face===4?v:face===5?u:0;
          const z=face===0?-1:face===1?1:0;
          for (let j=at+10;j<at+94;j+=14) {
            view.setInt8(j,Math.round(x*127));
            view.setInt8(j+1,Math.round(y*127));
            view.setInt8(j+2,z*127);
          }
        }
        at+=14;
      }
    }
    for (const tile of tiles.values()) {
      let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
      for (const p of tile) {
        x0=Math.min(x0,p.x-1.1); x1=Math.max(x1,p.x+1.1);
        y0=Math.min(y0,p.y-1.1); y1=Math.max(y1,p.y+1.1);
        z0=Math.min(z0,p.z+p.base); z1=Math.max(z1,p.z+6.055);
      }
      ox=(x0+x1)/2; oy=(y0+y1)/2; oz=(z0+z1)/2;
      sx=(x1-x0)/65528; sy=(y1-y0)/65528; sz=(z1-z0)/65528;
      const radius=.5*Math.hypot(x1-x0,y1-y0,z1-z0);
      const start=at;
      const cell=[0,0,ox,oy,oz,sx,sy,sz,ox,oy,oz,radius];
      cell.absolute=true;
      groups.push(cell);
      for (const p of tile) {
        box(p,p.axis,.127,.127,0,0,5.98,0x565e5f00);
        box(p,p.arm,.215,1.06,.45,5.9255,6.0545,0xa9afad00);
        box(p,p.arm,.293,.58,.76,5.865,5.941,0xf3f1e81e);
      }
      for (const p of tile) {
        if(!p.base)continue;
        const collar=p.base+.25;
        box(p,p.axis,.222,.222,0,p.base,p.base<-.30?collar:Math.max(.042,collar),0x86898200);
        if(p.base<-.30)box(p,p.axis,.127,.127,0,collar-.025,0,0x565e5f00);
      }
      cell[0]=(at-start)/14;
    }
    if(at!==out.length) throw Error('Bad street light vertex count');
    return out;
  }
  // Bottom of the LED housing. Light and geometry share the arm's azimuth,
  // setback and absolute grade, including poles on sloping road shoulders.
  const lights=[];
  for(const tile of tiles.values())for(const p of tile)
    lights.push([p.x-.76*Math.cos(p.arm),p.y-.76*Math.sin(p.arm),p.z+5.865]);
  return {apply,blocked,lights};
}
