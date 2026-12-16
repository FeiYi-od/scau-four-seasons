// SPDX-License-Identifier: MIT
// Blender R74 local grid. A common vertical offset preserves authored road
// crowns and obstacles. Grade-separated spans use absolute coordinates.
function readGrade(buffer) {
  const view = new DataView(buffer);
  if (view.getUint32(0) !== 0x57533734) throw Error('Invalid WS74 header');
  const nx=view.getUint16(4,true), ny=view.getUint16(6,true);
  const x0=view.getInt16(8,true), y0=view.getInt16(10,true);
  const stride=view.getUint16(12,true), q=view.getUint16(14,true);
  const delta=new Int16Array(buffer,16,nx*ny), wet=new Int16Array(buffer,16+2*nx*ny);
  const cols=Math.ceil(nx/q);
  if (wet.length!==cols*Math.ceil(ny/q)) throw Error('Incomplete height grid');
  for(let r=0;r<ny;r++)for(let j=1,k=r*nx+1;j<nx;j++,k++)delta[k]+=delta[k-1];

  function rise(x,y) {
    const u=Math.max(0,Math.min(nx-1.00001,(x-x0)/stride));
    const v=Math.max(0,Math.min(ny-1.00001,(y0-y)/stride));
    const i=u|0,j=v|0,a=u-i,b=v-j,h=i+j*nx;
    return .01*((1-b)*((1-a)*delta[h]+a*delta[h+1])+b*((1-a)*delta[h+nx]+a*delta[h+nx+1]));
  }
  function water(x,y){
    const u=Math.max(0,Math.min(cols-1,Math.round((x-x0)/(stride*q))));
    const v=Math.max(0,Math.min(Math.ceil(ny/q)-1,Math.round((y0-y)/(stride*q))));
    return wet[u+v*cols]*.01;
  }
  function relocate(point) {point[2]+=rise(point[0],point[1])}

  // 紫荆桥. R74.3 spans 188244779 and 853584765 use absolute elevations.
  // Their grade is independent of the expressway and the embankment below.
  const south=x=>-487.355+(x-311.48)*3.566/243.518;
  const north=x=>-480.489+(x-310.948)*2.282/244.603;
  const median=x=>(south(x)+north(x))*.5;
  function smooth(t){return t*t*(3-2*t)}
  function spanHeight(x,upper){
    const u=Math.min(1,Math.max(0,upper?(x-310.948)/244.603:(x-311.48)/243.518));
    return (upper?9.298062+.185425*smooth(u):9.264850+.229576*smooth(u))
      +6.236*Math.pow(Math.sin(Math.PI*u),1.64);
  }
  function deck(x,y,upper) {
    const z=spanHeight(x,upper);
    if(x>=311.5&&x<=555)return z;
    // Ease the existing campus asphalt into the two abutments.
    const approach=rise(x,y)+(x<311.5 ? -.0625 : .03125*Math.min(1,(-y-476)*.5));
    return approach+(z-approach)*smooth(x<311.5?(x-307)/4.5:(559-x)/4);
  }
  function zijing(x,y){
    if(x<307||x>559||y<south(x)-3.32||y>north(x)+3.32)return null;
    return deck(x,y,y>=median(x));
  }
  function zijingPost(x,y){
    if(x<310.66||x>555.95||y<south(x)-3.6||y>north(x)+3.6)return false;
    return Math.abs(y-median(x))<.61||y<south(x)-2.50||y>north(x)+2.50;
  }

  // Identify the legacy R23 bridge by its footprint and section, not by
  // triangle indices. Preserve the crossing roads and flat ground underneath.
  function oldSpan(g,p,o) {
    if(g[5]!==.1||g[6]!==.1)return false;
    let lo=Infinity,hi=-Infinity,raised=false;
    for(let i=o;i<o+42;i+=14){
      const x=g[2]+g[5]*p.getInt16(i,true);
      if(x<=310.8||x>=555.7)return false;
      const y=g[3]+g[6]*p.getInt16(i+2,true);
      if(y<=south(x)-3.5||y>=north(x)+3.5)return false;
      const z=g[4]+g[7]*p.getInt16(i+4,true);
      if(z>0||z<-.14)raised=true;
      lo=Math.min(lo,y);hi=Math.max(hi,y);
    }
    return raised&&hi-lo<7;
  }

  // Same geometry and grade for both graphics presets. Sweep sections from
  // west to east. Cap only at the ends, avoiding coincident internal faces.
  function buildSpan(triangle){
    const asphalt=[121,123,119,5], concrete=[181,173,153], steel=[164,176,175];
    const line=[225,222,194], post=[131,145,145];
    function quad(a,b,c,d,m){triangle(a,b,c,m);triangle(c,d,a,m)}
    function beam(x,y,z,X,Y,Z,w,h,b,m,start=true,stop=true){
      const a=[x,y-w,z+b],b1=[x,y+w,z+b],c=[x,y+w,z+h],d=[x,y-w,z+h];
      const A=[X,Y-w,Z+b],B=[X,Y+w,Z+b],C=[X,Y+w,Z+h],D=[X,Y-w,Z+h];
      quad(d,D,C,c,m);quad(a,A,D,d,m);quad(b1,c,C,B,m);quad(a,b1,B,A,m);
      if(start)quad(a,d,c,b1,m);
      if(stop)quad(A,B,C,D,m);
    }
    function box(x,y,z,l,w,h,m){beam(x-l*.5,y,z,x+l*.5,y,z,w*.5,h,0,m)}
    const piers=[
      [368.177,392.343,417.438,439.745,462.982,487.148,512.243],
      [369.319,395.262,420.278,442.515,464.751,487.915,507.372,526.829]
    ];
    for(const upper of [false,true]){
      const center=upper?north:south;
      for(const x of piers[+upper]){
        const y=center(x),top=spanHeight(x,upper)-1.25,ground=rise(x,y)-1.8;
        box(x,y,ground,1.68,1.58,top-ground-.55,concrete);
        box(x,y,top-.67,2.04,4.46,.75,concrete);
      }
    }
    // The carriageway centrelines converge by 1.28 m. A shared median fills
    // the gap on the west and removes duplicated, intersecting rails on the east.
    const W=311.06,E=555.55,bays=96;
    const stations=[307,308,309,310];
    for(let i=0;i<=bays*2;i++)stations.push(W+(E-W)*i/(bays*2));
    stations.push(556.5,557.5,558.25,559);
    for(let i=1;i<stations.length;i++){
      const x=stations[i-1],X=stations[i],inside=x>=W&&X<=E;
      const first=x===W,last=X===E;
      function rail(y,z,Y,Z){
        beam(x,y,z,X,Y,Z,.205,.165,-.095,concrete,first,last);
        beam(x,y,z,X,Y,Z,.080,1.03,.9,steel,first,last);
        beam(x,y,z,X,Y,Z,.052,.608,.52,steel,first,last);
        if(i%2)box(first?x+.08:x,y,z+.16,.146,.146,.80,post);
        if(last)box(X-.08,Y,Z+.16,.146,.146,.80,post);
      }
      for(const upper of [false,true]){
        const center=upper?north:south,side=upper?1:-1;
        const y=center(x),Y=center(X);
        const z=deck(x,y,upper),Z=deck(X,Y,upper);
        const a=y+side*3.32,A=Y+side*3.32,b=median(x),B=median(X);
        // Paint is part of the road mesh so the stripe never flickers at range.
        function paving(l,r,L,R,m){
          const p=[x,l,deck(x,l,upper)],q=[X,L,deck(X,L,upper)];
          const u=[X,R,deck(X,R,upper)],v=[x,r,deck(x,r,upper)];
          if(upper)quad(p,q,u,v,m);else quad(v,u,q,p,m);
        }
        if(inside){
          const l=y+side*2.71,r=y+side*2.81,L=Y+side*2.71,R=Y+side*2.81;
          paving(b,l,B,L,asphalt);paving(l,r,L,R,line);paving(r,a,R,A,asphalt);
          rail(y+side*3.115,z,Y+side*3.115,Z);
        }else {
          // Sample the crossfall at the junction instead of interpolating
          // across the full width of each approach in one triangle.
          const dy=(a-b)/12,dY=(A-B)/12;
          for(let j=0;j<12;j++)paving(b+j*dy,b+(j+1)*dy,B+j*dY,B+(j+1)*dY,asphalt);
        }
        const base=z-1.25,Base=Z-1.25;
        const p=[x,a,base],q=[X,A,Base],u=[x,b,base],v=[X,B,Base];
        const edge=[x,a,deck(x,a,upper)],Edge=[X,A,deck(X,A,upper)];
        if(upper){quad(u,p,q,v,concrete);quad(edge,Edge,q,p,concrete)}
        else{quad(v,q,p,u,concrete);quad(p,q,Edge,edge,concrete)}
        if(i===1)quad(u,p,edge,[x,b,deck(x,b,upper)],concrete);
        if(i===stations.length-1)quad(q,v,[X,B,deck(X,B,upper)],Edge,concrete);
      }
      const m=median(x),M=median(X);
      quad([x,m,deck(x,m,true)-1.25],[X,M,deck(X,M,true)-1.25],
           [X,M,deck(X,M,false)-1.25],[x,m,deck(x,m,false)-1.25],concrete);
      if(!inside)quad([x,m,deck(x,m,true)],[X,M,deck(X,M,true)],
                      [X,M,deck(X,M,false)],[x,m,deck(x,m,false)],asphalt);
      if(inside)rail(median(x),Math.max(spanHeight(x,true),spanHeight(x,false)),
                      median(X),Math.max(spanHeight(X,true),spanHeight(X,false)));
    }
  }

  // Split campus paving/ground edges before displacement. Long source triangles
  // otherwise bridge over the new low points. Use the same bisection for all
  // triangles sharing an edge, and retain the original 14-byte vertex format.
  function split(groups, packed) {
    const src=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
    let data=new Uint8Array(packed.length*4), out=new DataView(data.buffer),offset=0,end=0;
    let removed=0;
    function reserve(){
      if(end+42>data.length){
        const next=new Uint8Array(Math.max(data.length*2,end+42));next.set(data);data=next;out=new DataView(data.buffer)
      }
    }
    for(const g of groups){
      const nearSpan=Math.abs(g[8]-433)<=128+g[11]&&Math.abs(g[9]+482)<=10+g[11];
      const start=end,limit=offset+14*g[0], dx=g[5],dy=g[6];
      let color,normal;
      function point(x,y,z) {
        out.setInt16(end,x,true);out.setInt16(end+2,y,true);out.setInt16(end+4,z,true);
        out.setUint32(end+6,color,true);out.setUint32(end+10,normal,true);end+=14;
      }
      function dist(a,b){
        const x=(a[0]-b[0])*dx,y=(a[1]-b[1])*dy;return x*x+y*y;
      }
      function divide(a,b,c,depth){
        const ab=dist(a,b),bc=dist(b,c),ca=dist(c,a),longest=Math.max(ab,bc,ca);
        if(depth<11 && longest>36 && longest<22500){
          if(bc>ab&&bc>=ca){const t=a;a=b;b=c;c=t}
          else if(ca>ab&&ca>bc){const t=c;c=b;b=a;a=t}
          const m=[Math.round((a[0]+b[0])*.5),Math.round((a[1]+b[1])*.5),Math.round((a[2]+b[2])*.5)];
          divide(a,m,c,depth+1);divide(m,b,c,depth+1);return;
        }
        reserve();
        point(a[0],a[1],a[2]);point(b[0],b[1],b[2]);point(c[0],c[1],c[2]);
      }
      function pt(o){return [src.getInt16(o,true),src.getInt16(o+2,true),src.getInt16(o+4,true)]}
      for(;offset<limit;offset+=42){
        const kind=src.getUint8(offset+9);
        if(nearSpan&&(kind===0||kind===5)&&oldSpan(g,src,offset)){removed++;continue}
        color=src.getUint32(offset+6,true);normal=src.getUint32(offset+10,true);
        const ground=(kind===0||kind===4||kind===5||kind===7||kind===8||kind===9)
          && Math.abs(src.getInt8(offset+12))>75 && Math.abs(g[8])<1660 && Math.abs(g[9])<1190;
        divide(pt(offset),pt(offset+14),pt(offset+28),ground?0:11);
      }
      g[0]=(end-start)/14;
    }
    if(removed){
      const g=[0,0,433,-482,10,.004,.0004,.0004,433,-482,10,128],start=end;
      buildSpan((a,b,c,m)=>{
        reserve();
        const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2];
        const U=c[0]-a[0],V=c[1]-a[1],W=c[2]-a[2];
        const nx=v*W-w*V,ny=w*U-u*W,nz=u*V-v*U,inv=127/Math.hypot(nx,ny,nz);
        if(!Number.isFinite(inv))return;
        for(const pt of [a,b,c]){
          for(let k=0;k<3;k++)out.setInt16(end+2*k,Math.round((pt[k]-g[k+2])/g[k+5]),true);
          data[end+6]=m[0];data[end+7]=m[1];data[end+8]=m[2];data[end+9]=m[3]||0;
          out.setInt8(end+10,Math.round(nx*inv));out.setInt8(end+11,Math.round(ny*inv));
          out.setInt8(end+12,Math.round(nz*inv));end+=14;
        }
      });
      g[0]=(end-start)/14;g.absolute=true;groups.push(g);
    }
    return data.subarray(0,end);
  }
  function elevate(id,groups,packed) {
    const p=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
    let first=0;
    for(const g of groups) {
      const end=first+g[0]*14, dx=g[5],dy=g[6],dz=g[7], ox=g[2],oy=g[3],oz=g[4];
      if(g.absolute){first=end;continue}
      const westLamp=id==='urban_near'&&Math.abs(ox-315.578)<.01&&Math.abs(oy+500.835)<.01;
      const heights=new Float32Array(g[0]);
      let lo=Infinity,hi=-Infinity;
      for(let o=first,j=0;o<end;o+=14,j++){
        const x=ox+p.getInt16(o,true)*dx,y=oy+p.getInt16(o+2,true)*dy;
        const aquatic=id==='pond'||id==='shore'||(id==='ground'&&p.getUint8(o+9)===3);
        let z=oz+p.getInt16(o+4,true)*dz+(aquatic?water(x,y):rise(x,y));
        // Move the west abutment lamp out of the travel lane onto the median.
        if(westLamp&&x>314.55&&x<315.8&&y>-485.7&&y<-485.3){
          const cy=median(315.66);
          p.setInt16(o+2,Math.round((y+485.45+cy-oy)/dy),true);
          z+=spanHeight(315.66,true)+.165-rise(x,y);
        }
        heights[j]=z;lo=Math.min(lo,z);hi=Math.max(hi,z);
      }
      const mid=(lo+hi)*.5,step=Math.max(.0001,(hi-lo)/65530);
      g[4]=mid;g[7]=step;
      g[10]=mid;g[11]+=Math.max(0,(hi-lo)*.5);
      for(let o=first,j=0;o<end;o+=14,j++)p.setInt16(o+4,Math.round((heights[j]-mid)/step),true);
      if(id==='ground'||id==='streets'){
        for(let o=first,j=0;o<end;o+=42,j+=3){
          const kind=p.getUint8(o+9);
          if(kind===3||Math.abs(p.getInt8(o+12))<75)continue;
          const ax=(p.getInt16(o+14,true)-p.getInt16(o,true))*dx;
          const ay=(p.getInt16(o+16,true)-p.getInt16(o+2,true))*dy;
          const az=heights[j+1]-heights[j];
          const bx=(p.getInt16(o+28,true)-p.getInt16(o,true))*dx;
          const by=(p.getInt16(o+30,true)-p.getInt16(o+2,true))*dy;
          const bz=heights[j+2]-heights[j];
          const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
          if(Math.abs(nz)<.0001)continue;
          const inv=(nz*p.getInt8(o+12)<0?-127:127)/Math.hypot(nx,ny,nz);
          for(let k=o;k<o+42;k+=14){
            p.setInt8(k+10,Math.round(nx*inv));p.setInt8(k+11,Math.round(ny*inv));p.setInt8(k+12,Math.round(nz*inv));
          }
        }
      }
      first=end;
    }
    if(first!==packed.length)throw Error('Bad terrain cell size');
  }
  return {rise,water,elevate,split,relocate,zijing,zijingPost};
}
