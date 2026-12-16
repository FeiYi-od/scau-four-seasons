// SPDX-License-Identifier: MIT
// All spans count triangles in the original decoded R69 layers. The build
// verifies their SHA-256 before loading these ranges. Do not reindex urban_near.
// life.bin.gz: 34 legacy R28 bikes occupy the same bays as the new R57 fleet.
// Matched by all three vertices and material against finish_raw.npz.
const oldCycleFaces=[[108568,5799],[117267,5798],[273817,2897],[566425,2897],[622405,11596],[645971,5797],[654666,5798],[683224,5798],[691922,5798],[803983,11595],[818477,2899],[995623,2899],[1001422,8570],[1010150,127],[1013019,2898],[1035406,5800],[1070502,5798],[1079200,5796]];
// R28 static figures only, identified by quantized face correspondence with
// finish_raw.npz and the four extra copies on the administration steps.
// Compact these in the same pass as old bicycles to preserve all other IDs.
const visitorFaces=[[5304,11798],[67272,41296],[215212,17698],[276714,153384],[431997,29498],[462111,47197],[537745,23597],[569322,29497],[637173,5900],[671426,11798],[704814,11798],[721391,82592],[830792,5900],[934840,11798],[948428,47195],[1017707,17699],[1050069,17697]];
const retiredFaces=oldCycleFaces.concat(visitorFaces).sort((a,b)=>a[0]-b[0]);
// urban.bin.gz: exact R60 hands in south, east, north, west order (hour, minute).
const clockFaces=[[359174,610],[359784,611],[361240,610],[361850,611],[363307,610],[363917,611],[357107,610],[357717,611]];

// Compact the original 14-byte records in place. Cell origins and extents
// stay conservative. Ranges crossing cell boundaries remove just the overlap.
function compactCampusFaces(groups,packed,ranges){
  let last=0;
  for(const [first,n] of ranges){
    if(first<last||n<=0||(first+n)*42>packed.length)throw Error('Invalid campus triangle span');
    last=first+n;
  }
  let end=0,src=0,dst=0;
  for(const cell of groups){
    const start=end;
    end+=cell[0]/3;
    for(const [first,n] of ranges){
      if(first>=end)break;
      cell[0]-=3*Math.max(0,Math.min(end,first+n)-Math.max(start,first));
    }
  }
  if(end*42!==packed.length)throw Error('Wrong campus cell table');
  for(const [first,n] of ranges){
    if(src!==dst)packed.copyWithin(dst*42,src*42,first*42);
    dst+=first-src;
    src=first+n;
  }
  packed.copyWithin(dst*42,src*42);
  return packed.subarray(0,(dst+end-src)*42);
}

function installCampusClock(gl,meshes,groups,packed,grade){
  // One compact draw instead of eight object draws. Sample R74 at the spindle
  // once. Height-adjusted vertices arrive in this function already displaced.
  const center=[674.88,-551.95,40.83372497558594+grade.rise(674.88,-551.95)];
  const g=groups[62];
  if(!g||packed.length!==595780*42)return;
  const count=clockFaces.reduce((s,p)=>s+p[1],0)*3;
  const src=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
  const buf=new Uint8Array(count*14),dst=new DataView(buf.buffer);
  const local=new Float32Array(count*4);
  const axes=[[1,0],[0,1],[-1,0],[0,-1]];
  let j=0;
  for(let i=0;i<8;i++){
    const [start,n]=clockFaces[i],[ux,uy]=axes[i>>1];
    for(let o=start*42;o<(start+n)*42;o+=14,j++){
      if(src.getUint32(o+6,true)!==0x00212017)return;
      const x=src.getInt16(o,true)*g[5]+g[2]-center[0];
      const y=src.getInt16(o+2,true)*g[6]+g[3]-center[1];
      const z=src.getInt16(o+4,true)*g[7]+g[4]-center[2];
      const u=ux*x+uy*y,depth=uy*x-ux*y;
      if(depth<2.96||depth>3.04||u*u+z*z>1.1)return;
      // Depth does not change as the hands turn. Use 0.1 mm local precision.
      dst.setInt16(j*14+(ux?2:0),Math.round(depth*10000*(ux?-ux:uy)),true);
      dst.setUint32(j*14+6,src.getUint32(o+6,true),true);
      dst.setUint32(j*14+10,src.getUint32(o+10,true),true);
      local[j*4]=u;local[j*4+1]=z;
      local[j*4+2]=ux*src.getInt8(o+10)+uy*src.getInt8(o+11);
      local[j*4+3]=src.getInt8(o+12);
    }
  }
  const vao=gl.createVertexArray(),vbo=gl.createBuffer();
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
  gl.bufferData(gl.ARRAY_BUFFER,buf.byteLength,gl.DYNAMIC_DRAW);
  for(const [a,size,t,offset] of [[0,3,gl.SHORT,0],[1,4,gl.UNSIGNED_BYTE,6],[2,3,gl.BYTE,10]]){
    gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,size,t,a>0,14,offset);
  }
  gl.bindVertexArray(null);
  const cell={n:count,first:0,origin:center,unit:[.0001,.0001,.0001],center,r:3.4};
  meshes.push({id:'taishanClock',level:1,vao,cells:[cell]});
  let last;
  return function updateCampusClock(minutes,eye){
    const tick=Math.round(minutes*4);
    if(tick===last)return;
    if(last!==undefined && Math.hypot(eye[0]-center[0],eye[1]-center[1],eye[2]-center[2])>500)return;
    last=tick;
    // Blender snapshot at 14:12. Rotate from that pose on every update so
    // clock scrubbing and midnight rollover never accumulate drift.
    let vertex=0;
    for(let i=0;i<8;i++){
      const [ux,uy]=axes[i>>1],sign=ux||uy;
      const rad=(tick*.25-852)*2*Math.PI/(i%2?60:720),c=Math.cos(rad),s=Math.sin(rad);
      const end=vertex+clockFaces[i][1]*3;
      for(;vertex<end;vertex++){
        const a=vertex*4,b=vertex*14;
        const u=local[a],z=local[a+1],nu=local[a+2],nz=local[a+3];
        dst.setInt16(b+(ux?0:2),Math.round((c*u+s*z)*10000*sign),true);
        dst.setInt16(b+4,Math.round((c*z-s*u)*10000),true);
        dst.setInt8(b+(ux?10:11),Math.round((c*nu+s*nz)*sign));
        dst.setInt8(b+12,Math.round(c*nz-s*nu));
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,buf);
  };
}
