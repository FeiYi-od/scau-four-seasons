// SPDX-License-Identifier: MIT
// R74.4 entry flights, pavement transitions, handrails and edge supports.
// Positions are millimetres relative to the centre of a culling cell.
// All elevations are absolute. Never add the general grade displacement here.
function createSteps(buffer) {
  const view=new DataView(buffer), cells=[], index=new Map(), doors=new Map(), footprints=new Map();
  // Match Blender's three aggregate finishes (tread, cast base, dark nosing).
  const rock=[[161,159,151,40],[78,80,81,42],[126,119,106,41],[81,91,92,0],
              [162,158,148,40],[153,149,138,40],[128,122,110,41],[143,148,148,0]];
  if(view.getUint32(0)!==0x53373434)throw Error('Invalid S744 steps');
  const count=view.getUint32(4,true);
  let off=8,triangles=0;
  function word(){const x=view.getInt16(off,true);off+=2;return x}
  // A small XY index stores only walkable top faces. Preserve the diagonal
  // where a sloping landing meets a footway. No sloping ramp approximation.
  function key(u,v){return u+16384*v}
  const clips=new Map();
  function register(a,b,c){
    const l=Math.min(a[0],b[0],c[0]),r=Math.max(a[0],b[0],c[0]);
    const t=Math.max(a[1],b[1],c[1]),u=Math.min(a[1],b[1],c[1]);
    const f=[a,b,c,l,r,u,t];
    for(let j=Math.floor(u/4);j<=Math.floor(t/4);j++)
      for(let i=Math.floor(l/4);i<=Math.floor(r/4);i++){
        const id=key(i,j);
        if(!clips.has(id))clips.set(id,[]);
        clips.get(id).push(f);
      }
  }
  function insert(ax,ay,az,bx,by,bz,cx,cy,cz) {
    const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay,det=dx*ey-dy*ex;
    if(det<=0)throw Error('Invalid S744 tread');
    const face=[ax,ay,az,ey/det,-ex/det,-dy/det,dx/det,bz-az,cz-az];
    const cx0=(ax+bx+cx)/3,cy0=(ay+by+cy)/3;
    const entry=key(Math.floor(cx0/8), Math.floor(cy0/8));
    if(!footprints.has(entry))footprints.set(entry,[]);
    footprints.get(entry).push([cx0,cy0,(az+bz+cz)/3]);
    const x0=Math.floor(Math.min(ax,bx,cx)*.25), x1=Math.floor(Math.max(ax,bx,cx)*.25);
    const y0=Math.floor(Math.min(ay,by,cy)*.25), y1=Math.floor(Math.max(ay,by,cy)*.25);
    for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
      const id=key(i,j);
      let bin=index.get(id);
      if(!bin)index.set(id,bin=[]);
      bin.push(face);
    }
  }
  function height(x,y) {
    const bin=index.get(key(Math.floor(x*.25),Math.floor(y*.25)));
    if(!bin)return null;
    let z=-Infinity;
    for(let i=0;i<bin.length;i++){
      const t=bin[i],a=x-t[0],b=y-t[1];
      const s=a*t[3]+b*t[4],r=a*t[5]+b*t[6];
      if(s>=-1e-7&&r>=-1e-7&&s+r<=1.0000001)
        z=Math.max(z,t[2]+s*t[7]+r*t[8]);
    }
    return z===-Infinity?null:z;
  }
  for(let c=0;c<count;c++){
    const x=word(),y=word(),z=word(),r=word(),range=word(),nb=word(),nr=word(),begin=off;
    if(r<=0||nb<0||nr<0||!range)throw Error('Invalid S744 cell');
    for(let i=0;i<nb;i++){
      const tag=word();
      if(!rock[tag])throw Error('Invalid S744 finish');
      triangles+=tag===1?2:tag===3||tag===7?12:10;
      if(tag===0||tag===4){
        const points=[];
        for(let k=0;k<4;k++)points.push([x+view.getInt16(off+4*k,true)*.001,
          y+view.getInt16(off+4*k+2,true)*.001,z+view.getInt16(off+24+2*k,true)*.001]);
        register(points[0],points[1],points[2]);register(points[0],points[2],points[3]);
      }
      if(tag===2||tag===6){
        // The same obsolete sloping plate continues inside the base walls
        // along the sides of an entrance. Include wall centres in the cut.
        let ax=0,ay=0;
        for(let k=0;k<4;k++){ax+=word();ay+=word()}
        const px=x+ax*.00025,py=y+ay*.00025;
        let low=0,high=0;
        for(let k=0;k<4;k++)low+=word();
        for(let k=0;k<4;k++)high+=word();
        const entry=key(Math.floor(px/8),Math.floor(py/8));
        if(!footprints.has(entry))footprints.set(entry,[]);
        footprints.get(entry).push([px,py,z+high*.00025,z+low*.00025]);
        continue;
      }
      if(tag!==0&&tag!==4){off+=32;continue}
      const ax=x+word()*.001,ay=y+word()*.001,bx=x+word()*.001,by=y+word()*.001;
      const cx=x+word()*.001,cy=y+word()*.001,dx=x+word()*.001,dy=y+word()*.001;
      off+=8;
      const az=z+word()*.001,bz=z+word()*.001,cz=z+word()*.001,dz=z+word()*.001;
      insert(ax,ay,az,bx,by,bz,cx,cy,cz);
      insert(ax,ay,az,cx,cy,cz,dx,dy,dz);
    }
    off+=16*nr;
    triangles+=44*nr;
    cells.push([begin,x,y,z,r,range,nb,nr]);
  }
  const cardCount=view.getUint32(off,true);
  off+=4;
  for(let i=0;i<cardCount;i++){
    const door=[];
    for(let j=0;j<6;j++,off+=4)door.push(view.getFloat32(off,true));
    const id=key(Math.floor(door[0]/8),Math.floor(door[1]/8));
    if(!doors.has(id))doors.set(id,[]);
    doors.get(id).push(door);
  }
  if(off!==view.byteLength)throw Error('Incomplete S744 stream');

  // The grey area mesh also contains legacy foundation triangles. Their
  // elevation was displaced at each vertex, creating ramps right across
  // return flights. Drop only foundation triangles crossing the new stones.
  function intersects(ax,ay,bx,by,cx,cy,z){
    const x0=Math.min(ax,bx,cx)-.35,x1=Math.max(ax,bx,cx)+.35;
    const y0=Math.min(ay,by,cy)-.35,y1=Math.max(ay,by,cy)+.35;
    if(x1-x0>11||y1-y0>11)return false;
    const sign=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)<0?-1:1;
    const la=-.35*Math.hypot(bx-ax,by-ay),lb=-.35*Math.hypot(cx-bx,cy-by);
    const lc=-.35*Math.hypot(ax-cx,ay-cy);
    for(let j=Math.floor(y0/8);j<=Math.floor(y1/8);j++)
      for(let i=Math.floor(x0/8);i<=Math.floor(x1/8);i++){
        const bin=footprints.get(key(i,j));
        if(!bin)continue;
        for(const [x,y,h,low] of bin){
          if(x<x0||x>x1||y<y0||y>y1||(low==null?Math.abs(z-h)>2.8:z<low-.44||z>h+.25))continue;
          if(((bx-ax)*(y-ay)-(by-ay)*(x-ax))*sign>=la &&
             ((cx-bx)*(y-by)-(cy-by)*(x-bx))*sign>=lb &&
             ((ax-cx)*(y-cy)-(ay-cy)*(x-cx))*sign>=lc)return true;
        }
      }
    return false;
  }
  function entrance(x,y){
    const x0=Math.floor(x/8),y0=Math.floor(y/8);
    let host=null,best=18;
    for(let j=y0-1;j<=y0+1;j++)for(let i=x0-1;i<=x0+1;i++){
      const bin=doors.get(key(i,j));
      if(!bin)continue;
      for(const d of bin){
        const dx=x-d[0],dy=y-d[1],u=dx*d[2]+dy*d[3],v=dy*d[2]-dx*d[3];
        if(u< -2.67||u>1.16||Math.abs(v)>3.4)continue;
        const score=(u+.92)**2+v*v;
        if(score<best){best=score;host=d}
      }
    }
    return host;
  }
  // A doorway or a single tread is often much narrower than the old
  // pavement triangle. Intersect the *top* of each prism in the XY plane.
  // Keep the original slope and coverage outside the overlap. A piece
  // already below the stone needs no cut, including under spanning flights.
  // Retain both halves of sloped treads (they need not be coplanar).
  const trims=new Map();
  let extra=0;
  function splitFace(poly,f){
    const outside=[];
    let inside=poly;
    for(let k=0;k<3;k++){
      const a=f[k],b=f[(k+1)%3],dx=b[0]-a[0],dy=b[1]-a[1];
      const side=q=>dx*(q[1]-a[1])-dy*(q[0]-a[0]);
      const right=[],left=[];
      let p=inside[inside.length-1],u=side(p);
      for(const q of inside){
        const v=side(q);
        if((u>0&&v<0)||(u<0&&v>0)){
          const s=u/(u-v);
          const m=[p[0]+s*(q[0]-p[0]),p[1]+s*(q[1]-p[1]),p[2]+s*(q[2]-p[2])];
          right.push(m);left.push(m);
        }
        if(v>=0)left.push(q);
        if(v<=0)right.push(q);
        p=q;u=v;
      }
      if(left.length<3)return null;
      if(right.length>=3)outside.push(right);
      inside=left;
    }
    // Only cut if a portion of the old apron crosses the visible stone.
    const [a,b,c]=f,dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1];
    const det=dx*ey-dy*ex;
    if(det<=1e-10)return null;
    let drop=0;
    for(const [x,y,z] of inside){
      const i=((x-a[0])*ey-(y-a[1])*ex)/det,j=(dx*(y-a[1])-dy*(x-a[0]))/det;
      drop=Math.max(drop,z+.012-a[2]-i*(b[2]-a[2])-j*(c[2]-a[2]));
    }
    return drop?[outside,drop]:null;
  }
  function trim(src){
    const xs=src.map(p=>p[0]),ys=src.map(p=>p[1]);
    const lo=Math.min(...xs),hi=Math.max(...xs),bot=Math.min(...ys),top=Math.max(...ys);
    const mid=(src[0][2]+src[1][2]+src[2][2])/3;
    let pieces=[src],drop=0;
    for(let j=Math.floor(bot/4);j<=Math.floor(top/4);j++)
      for(let i=Math.floor(lo/4);i<=Math.floor(hi/4);i++){
        const bin=clips.get(key(i,j));
        if(!bin)continue;
        for(const f of bin){
          // One test per face, even when it straddles two broad-phase bins.
          if(f[3]>hi||f[4]<lo||f[5]>top||f[6]<bot||Math.abs(mid-f[0][2])>3||
             i!==Math.floor(Math.max(lo,f[3])/4)||j!==Math.floor(Math.max(bot,f[5])/4))continue;
          for(let k=pieces.length-1;k>=0;k--){
            const out=splitFace(pieces[k],f);
            if(out){drop=Math.max(drop,out[1]);pieces.splice(k,1,...out[0])}
          }
        }
      }
    if(pieces[0]===src)return false;
    // A millimetre grid in small cells preserves the new tread intersections
    // while the rest of the legacy paving retains its original packing.
    const x=Math.floor(lo/24)*24+12,y=Math.floor(bot/24)*24+12,z=Math.round(mid);
    const id=key(x,y);
    let cell=trims.get(id);
    if(!cell)trims.set(id,cell=[x,y,z,[]]);
    for(const piece of pieces){
      const pts=piece.map(p=>p.map((v,j)=>Math.round((v-cell[j])*1000)));
      for(let k=2;k<pts.length;k++){
        const [a,b,c]=[pts[0],pts[k-1],pts[k]];
        const d=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
        if(!d)continue;
        if(d<0)cell[3].push(a,c,b);else cell[3].push(a,b,c);
        extra++;
      }
    }
    return drop;
  }
  function fit(id,groups,packed,rise){
    if(id!=='ground'&&id!=='walls')return;
    const p=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
    let o=0;
    for(const g of groups){
      const end=o+g[0]*14;
      if(g.absolute){o=end;continue}
      const X=i=>g[2]+g[5]*p.getInt16(i,true),Y=i=>g[3]+g[6]*p.getInt16(i+2,true);
      const Z=i=>g[4]+g[7]*p.getInt16(i+4,true);
      for(;o<end;o+=42){
        if(p.getUint8(o+9)!==0)continue;
        const c=p.getUint32(o+6,false)>>>8;
        if(id==='ground'){
          if(c!==0xaeaa99)continue;
          if(!intersects(X(o),Y(o),X(o+14),Y(o+14),X(o+28),Y(o+28),
                        (Z(o)+Z(o+14)+Z(o+28))/3))continue;
          const src=[[X(o),Y(o),Z(o)],[X(o+14),Y(o+14),Z(o+14)],[X(o+28),Y(o+28),Z(o+28)]];
          const drop=trim(src);
          if(drop){
            // Keep the original triangle as bedding underneath the cut.
            // This also spans sub-mm rounding slivers at cell boundaries
            // and remains a closed surface when distant steps are culled.
            const dz=Math.ceil((drop+.02)/g[7]);
            for(let j=o;j<o+42;j+=14)p.setInt16(j+4,Math.max(-32768,p.getInt16(j+4,true)-dz),true);
          }
          continue;
        }else{
          if(c!==0xc9baa7&&c!==0x8f8679&&c!==0xdad5c8&&c!==0xe2ddd0)continue;
          const d=entrance((X(o)+X(o+14)+X(o+28))/3,(Y(o)+Y(o+14)+Y(o+28))/3);
          if(!d)continue;
          if(c===0xe2ddd0){
            // These door columns already share the surveyed building datum.
            if(!rise||g.rigidFacade?.[(o-end+g[0]*14)/42])continue;
            const z=[];
            let valid=true;
            for(let k=o;k<o+42;k+=14){
              const rel=Z(k)-rise(X(k),Y(k))-d[4];
              const v=Math.round((d[5]+rel-g[4])/g[7]);
              if(rel<-.27||rel>3.9||v< -32768||v>32767){valid=false;break}
              z.push(v);
            }
            if(valid)for(let j=0;j<3;j++)p.setInt16(o+4+j*14,z[j],true);
            continue;
          }
        }
        // Preserve the input layout and triangle order for the relief pass.
        packed.copyWithin(o+14,o,o+6);packed.copyWithin(o+28,o,o+6);
      }
    }
  }

  function append(groups,packed){
    const result=new Uint8Array(packed.byteLength+42*(triangles+extra));
    result.set(packed);
    const dst=new DataView(result.buffer);
    let cursor=packed.byteLength;
    // Shared scratch storage for a stone prism or two steel tube rings.
    const p=new Float64Array(72);
    const trig=Array.from({length:12},(_,i)=>[Math.cos(Math.PI*i/6),Math.sin(Math.PI*i/6)]);
    function triangle(i,j,k,col) {
      const a=3*i,b=3*j,c=3*k;
      const ax=p[b]-p[a],ay=p[b+1]-p[a+1],az=p[b+2]-p[a+2];
      const bx=p[c]-p[a],by=p[c+1]-p[a+1],bz=p[c+2]-p[a+2];
      const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
      const f=127/Math.sqrt(nx*nx+ny*ny+nz*nz);
      const x=Math.round(f*nx),y=Math.round(f*ny),z=Math.round(f*nz);
      if(!Number.isFinite(f))throw Error('Degenerate S744 triangle');
      for(let h=0;h<3;h++){
        const q=h===0?a:h===1?b:c;
        dst.setInt16(cursor,p[q],true);
        dst.setInt16(cursor+2,p[q+1],true);
        dst.setInt16(cursor+4,p[q+2],true);
        result[cursor+6]=col[0];result[cursor+7]=col[1];result[cursor+8]=col[2];
        result[cursor+9]=col[3];
        result[cursor+10]=x;result[cursor+11]=y;result[cursor+12]=z;
        cursor+=14;
      }
    }
    function prism(){
      const tag=word(),col=rock[tag];
      for(let j=0;j<12;j+=3){
        p[j]=p[j+12]=word(); p[j+1]=p[j+13]=word();
      }
      for(let j=2;j<24;j+=3)p[j]=word();
      triangle(4,5,6,col);triangle(4,6,7,col);
      if(tag===1)return; // recessed dark stair nosing, visible face only
      if(tag===3||tag===7){triangle(0,3,2,col);triangle(0,2,1,col)}
      for(let i=0;i<4;i++){
        const j=(i+1)%4;
        triangle(i,j,j+4,col);triangle(i,j+4,i+4,col);
      }
    }
    function tube(){
      const col=word()===3?rock[3]:rock[7],radius=word();
      const x=word(),y=word(),z=word(),X=word(),Y=word(),Z=word();
      const length=Math.hypot(X-x,Y-y,Z-z);
      const a=(X-x)/length,b=(Y-y)/length,c=(Z-z)/length;
      // Same least-aligned axis as the Blender railing generator.
      const least=Math.min(Math.abs(a),Math.abs(b),Math.abs(c));
      const i=least===Math.abs(a)?1:0,j=!i&&least===Math.abs(b)?1:0,k=1-i-j;
      const s=1/Math.hypot(b*k-c*j,c*i-a*k,a*j-b*i);
      const u=(b*k-c*j)*s,v=(c*i-a*k)*s,w=(a*j-b*i)*s;
      const U=b*w-c*v,V=c*u-a*w,W=a*v-b*u;
      for(let t=0;t<12;t++){
        const q=3*t,h=trig[t][0]*radius,l=trig[t][1]*radius;
        const dx=Math.round(h*u+l*U),dy=Math.round(h*v+l*V),dz=Math.round(h*w+l*W);
        p[q]=x+dx;p[q+1]=y+dy;p[q+2]=z+dz;
        p[q+36]=X+dx;p[q+37]=Y+dy;p[q+38]=Z+dz;
      }
      for(let a=0;a<12;a++){
        const b=(a+1)%12;
        triangle(a,b,12+b,col);triangle(a,12+b,12+a,col);
      }
      for(let a=1;a<11;a++){
        triangle(0,a+1,a,col);triangle(12,12+a,13+a,col);
      }
    }
    for(const [begin,x,y,z,r,range,nb,nr] of cells){
      off=begin;
      const start=cursor;
      for(let j=0;j<nb;j++)prism();
      for(let j=0;j<nr;j++)tube();
      const g=[(cursor-start)/14,0,x,y,z,.001,.001,.001,x,y,z,r,range];
      g.absolute=true;
      groups.push(g);
    }
    for(const [x,y,z,points] of trims.values()){
      if(!points.length)continue;
      for(let i=0;i<points.length;i+=3){
        for(let j=0;j<3;j++)p.set(points[i+j],3*j);
        triangle(0,1,2,[174,170,153,0]);
      }
      const g=[points.length,0,x,y,z,.001,.001,.001,x,y,z,48];
      g.absolute=true;groups.push(g);
    }
    trims.clear();extra=0;
    if(cursor!==result.length)throw Error('Invalid S744 count');
    return result;
  }
  return {height,append,fit};
}
