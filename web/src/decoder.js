// SPDX-License-Identifier: MIT
// WebGL cells. Input is the ArrayBuffer returned by the gzip stream.
// Restore the original JSON and 14-byte vertex records without requantizing.
function expandCells(bytes){
  const b=new Uint8Array(bytes), src=new DataView(bytes);
  const h=4+src.getUint32(0,true);
  const cells=JSON.parse(new TextDecoder().decode(b.subarray(4,h)));
  let n=0;
  for(const c of cells)n+=c[0];
  const fresh=src.getUint32(h,true), longs=src.getUint32(h+4,true), runs=src.getUint32(h+8,true);
  const spans=src.getUint32(h+12,true), table=h+16;
  const refs=table+44*spans, ext=refs+n, xyz=ext+4*longs, norms=xyz+6*fresh;
  const runAt=norms+n, paintAt=runAt+4*runs, numTri=n/3;
  if(paintAt+4*runs!==b.length || n%3 || fresh>n || longs>n)
    throw Error('Invalid cell stream length');
  const data=new ArrayBuffer(h+14*n), out=new Uint8Array(data), view=new DataView(data);
  out.set(b.subarray(0,h));
  function word(start,stride){
    return (b[start]|b[start+stride]<<8|b[start+stride*2]<<16|b[start+stride*3]<<24)>>>0;
  }
  function diff(i){
    const d=b[i]|b[i+fresh]<<8;
    return (d>>>1)^-(d&1);
  }
  // A span stores [begin, end, source] in triangles, then eight signed 16.16
  // coefficients for the position transform and normal rotation.
  // The colour field holds temporary reference distances until pass two.
  let cursor=table, begin=spans?src.getUint32(table,true):n;
  let end=0,gap=0,c=0,d=0,f=0,tx=0,ty=0,tz=0;
  let next=0,far=0,x=0,y=0,z=0;
  for(let i=0,p=h;i<n;i++,p+=14){
    if(i===begin*3){
      end=src.getUint32(cursor+4,true)*3;
      gap=i-src.getUint32(cursor+8,true)*3;
      if(gap<=0 || end>n || end<=i || end-i>gap)throw Error('Invalid span');
      c=src.getInt32(cursor+12,true);d=src.getInt32(cursor+16,true);
      f=src.getInt32(cursor+20,true);tx=src.getInt32(cursor+24,true);
      ty=src.getInt32(cursor+28,true);tz=src.getInt32(cursor+32,true);
      cursor+=44;
      begin=cursor<refs?src.getUint32(cursor,true):n;
    }
    let off=b[refs+i];
    if(off===0){
      if(i<end){
        const q=p-gap*14;
        const a=view.getInt16(q,true),v=view.getInt16(q+2,true),w=view.getInt16(q+4,true);
        x=(a*c-v*d+tx+32768)>>16;
        y=(a*d+v*c+ty+32768)>>16;
        z=(w*f+tz+32768)>>16;
      }
      const j=xyz+next++;
      x+=diff(j);
      y+=diff(j+fresh*2);
      z+=diff(j+fresh*4);
      view.setInt16(p,x,true);view.setInt16(p+2,y,true);view.setInt16(p+4,z,true);
    }else{
      if(off===255)off=word(ext+far++,longs);
      if(i<end)off=off===1?view.getUint32(p-gap*14+6,true):off-1;
      if(off>i || off===0)throw Error('Invalid cell reference');
      if(spans)view.setUint32(p+6,off,true);
      const s=p-off*14;
      view.setUint32(p,view.getUint32(s,true),true);
      view.setUint16(p+4,view.getUint16(s+4,true),true);
    }
  }
  if(next!==fresh || far!==longs || cursor!==refs)throw Error('Invalid cell counts');
  cursor=table;
  begin=spans?src.getUint32(table,true):n;
  let stop=0,rc=0,rd=0;
  let run=0,remain=0,paint=0,t=0;
  for(const c of cells){
    const scale=Math.max(c[5],c[6],c[7])<.0001?1e7:1e3;
    const dx=Math.round(c[5]*scale),dy=Math.round(c[6]*scale),dz=Math.round(c[7]*scale);
    const end=t+c[0]/3;
    for(;t<end;t++){
      if(remain===0){
        remain=word(runAt+run,runs);paint=word(paintAt+run,runs);run++;
      }
      remain--;
      const p=h+42*t;
      let px,py,pz;
      if(t===begin){
        stop=src.getUint32(cursor+4,true);
        gap=(t-src.getUint32(cursor+8,true))*42;
        rc=src.getInt32(cursor+36,true);rd=src.getInt32(cursor+40,true);
        cursor+=44;
        begin=cursor<refs?src.getUint32(cursor,true):n;
      }
      if(t<stop){
        const q=p-gap+10;
        const a=view.getInt8(q),v=view.getInt8(q+1);
        px=(a*rc-v*rd+32768)>>16;
        py=(a*rd+v*rc+32768)>>16;
        pz=view.getInt8(q+2);
      }else{
        const x0=view.getInt16(p,true),y0=view.getInt16(p+2,true),z0=view.getInt16(p+4,true);
        const ax=(view.getInt16(p+14,true)-x0)*dx, ay=(view.getInt16(p+16,true)-y0)*dy, az=(view.getInt16(p+18,true)-z0)*dz;
        const bx=(view.getInt16(p+28,true)-x0)*dx, by=(view.getInt16(p+30,true)-y0)*dy, bz=(view.getInt16(p+32,true)-z0)*dz;
        const nx=ay*bz-az*by, ny=az*bx-ax*bz, nz=ax*by-ay*bx;
        const inv=127/Math.sqrt(Math.max(1,nx*nx+ny*ny+nz*nz));
        px=Math.floor(nx*inv+.5);py=Math.floor(ny*inv+.5);pz=Math.floor(nz*inv+.5);
      }
      const x1=(px+b[norms+t])&255;
      const y1=(py+b[norms+t+numTri])&255;
      const z1=(pz+b[norms+t+numTri*2])&255;
      const normal=x1|(y1<<8)|(z1<<16);
      for(let j=p;j<p+42;j+=14){
        view.setUint32(j+6,paint,true);view.setUint32(j+10,normal,true);
      }
    }
  }
  if(remain || run!==runs)throw Error('Invalid colour runs');
  return data;
}

if(typeof module!=='undefined')module.exports={expandCells};
