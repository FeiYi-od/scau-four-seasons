// SPDX-License-Identifier: MIT
// R74.4 model/pads.csv and moves.json. One global delta per parcel, in metres.
// Triangle membership was matched to the original wall generation, plus its
// roof and vents. Runs are [first, endExclusive, parcel] in a decoded cell.
// The short checksum rejects changed geometry instead of moving other faces.
const rigidFacadeRise=[
  2.964787017179, // chashan-north · 8c70f840-59f0-46bb-a9aa-939b605e7554
  -2.668187736494, // huashan-wood · 371878330
  -1.991411270491, // huashan-teach1 · 614119192
  -3.315360260010, // huashan-teach2 · 362332924
];
const rigidFacadeCells={
  "walls:-1163.57104":[8799,144.97556,806051110,[0,48,3,56,176,3,188,743,3,755,1575,3,1581,1615,3,1619,1647,3,1649,2933,3]],
  "walls:-1159.6272":[6354,194.349,1090797189,[0,16,1,16,17,3,17,20,1,20,35,3,35,62,1,62,314,3,314,480,1,480,496,3,496,504,1,504,840,3,840,1063,1,1063,1071,3,1071,1087,1,1087,1099,3,1099,1113,1,1113,1129,3,1129,1139,1,1139,1153,3,1153,1157,1,1157,1179,3,1179,1190,1,1190,1350,3,1350,1398,1,1398,1438,3,1438,1450,1,1450,1570,3,1570,1606,1,1606,1626,3,1626,1635,1,1635,1643,3,1643,1645,1,1645,1653,3,1653,1655,1,1655,1663,3,1663,1665,1,1665,1705,3,1705,1716,1,1716,1952,3,1952,2118,1]],
  "walls:-1165.88257":[2829,241.07651,1601283033,[0,1,1,3,12,1,85,165,1,231,235,1,259,397,1,440,444,1,460,468,1,475,479,1,490,492,1,534,582,1,632,644,1,684,720,1,750,760,1,769,770,1,804,812,1,834,914,1]],
  "walls:-1150.71558":[8277,151.10431,1116845701,[0,2759,3]],
  "walls:-1150.01611":[7008,190.2511,511656441,[0,16,1,16,17,3,17,18,1,18,19,3,19,20,1,22,23,1,23,38,3,38,47,1,47,62,3,62,71,1,79,88,1,88,160,3,160,210,1,210,378,3,378,490,1,538,570,1,594,598,3,598,600,1,600,616,3,616,624,1,632,636,1,640,732,3,732,811,1,811,1031,3,1031,1155,1,1203,1259,1,1283,1305,3,1305,1313,1,1323,1325,3,1325,1327,1,1327,1339,3,1339,1343,1,1349,1351,1,1353,1361,3,1361,1371,1,1375,1377,1,1379,1381,3,1381,1385,1,1385,1393,3,1393,1395,1,1401,1403,1,1405,1411,3,1411,1414,1,1414,1428,3,1428,1442,1,1454,1464,3,1464,1488,1,1488,1558,3,1558,1636,1,1636,1656,3,1656,1692,1,1692,1752,3,1752,1809,1,1809,1815,3,1815,1819,1,1825,1875,1,1875,1881,3,1881,1884,1,1884,1898,3,1898,1904,1,1910,1914,1,1918,1990,3,1990,2024,1,2024,2192,3,2192,2336,1]],
  "walls:-1140.21655":[5082,239.49951,1527757576,[0,1,1,5,14,1,70,190,1,419,429,1,439,599,1,727,735,1,745,751,1,771,777,1,825,839,1,851,899,1,947,959,1,971,1007,1,1043,1045,1,1068,1121,1,1337,1343,1,1502,1606,1]],
  "walls:-869.36523":[1755,163.558,4268598889,[0,585,2]],
  "walls:-872.86768":[5724,188.16376,2809810822,[0,1908,2]],
  "walls:-871.70544":[2586,237.4505,2230997031,[4,7,2,9,45,2,71,221,2,225,237,2,273,455,2,457,467,2,469,489,2,491,499,2,501,650,2,706,710,2,712,862,2]],
  "walls:-859.56445":[843,163.771,417302142,[0,281,2]],
  "walls:-814.8634":[8430,194.59897,2093812163,[0,2810,2]],
  "walls:-840.59802":[1887,222.071,621254723,[0,2,2,6,30,2,34,144,2,172,182,2,184,356,2,384,392,2,396,406,2,408,493,2,507,513,2,519,629,2]],
  "walls:-814.01416":[7881,187.772,3355801020,[0,2627,2]],
  "walls:-150.23001":[14109,-652.82202,403852551,[0,137,0,149,3031,0,3055,3907,0,3923,4703,0]],
  "walls:-110.2025":[9288,-655.565,1992055029,[0,16,0,28,31,0,54,120,0,550,816,0,1024,1035,0,1205,1342,0,1456,1459,0,1485,1509,0,1534,1552,0,1596,1618,0,1638,1649,0,1672,1682,0,1728,1872,0,1962,1998,0,2048,2156,0,2232,2258,0,2279,2284,0,2295,2299,0,2307,2311,0,2319,2323,0,2325,2326,0,2330,2332,0,2348,2364,0,2372,2574,0,2736,2746,0,2756,2888,0,3004,3096,0]],
  "ground:-1118.55005":[31896,133.60001,4184713354,[7982,8014,3,8014,8046,1,8463,8872,3,8872,9122,1,10004,10006,1,10008,10040,3,10040,10072,1,10072,10108,3,10108,10132,1,10180,10186,3,10186,10190,1,10206,10238,3,10238,10246,1,10259,10275,3,10275,10291,1,10466,10480,3]],
  "ground:-948.54999":[32082,135,3933544996,[8473,8489,2,9045,9235,2,10197,10213,2,10403,10423,2,10447,10451,2,10584,10598,2]],
  "ground:-946.54999":[36405,315.25,1280974855,[11111,11169,2,11645,11647,2]],
  "ground:-763.09998":[28317,134.2,3046659035,[8409,8849,2,9307,9339,2,9409,9425,2,9433,9439,2]],
  "ground:-222.60001":[26571,-584.40002,1166381601,[7695,7838,0,8748,8754,0,8762,8777,0,8795,8811,0]],
  "ground:-50":[27678,-587.40002,3175143219,[9112,9173,0,9181,9195,0,9204,9206,0,9219,9224,0]],
};
function rigidFacadeOffset(id,g,p,first){
  if(id!=='walls'&&id!=='ground')return null;
  const spec=rigidFacadeCells[id+':'+g[8]];
  if(!spec||g[0]!==spec[0]||g[9]!==spec[1])return null;
  const runs=spec[3],out=new Float32Array(g[0]/3);
  let hash=2166136261;
  for(let i=0;i<runs.length;i+=3){
    const a=runs[i],b=runs[i+1];
    for(let j=first+42*a,end=first+42*b;j<end;j++)hash=Math.imul(hash^p.getUint8(j),16777619);
    out.fill(rigidFacadeRise[runs[i+2]],a,b);
  }
  return (hash>>>0)===spec[2]?out:null;
}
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
  // Ground material boundaries share exact XYZ on the original decimetre /
  // centimetre grid, including across culling cells. A shoulder anchored to
  // only its own sample may end metres below the paving when that paving
  // moves up. Resolve common vertices *before* changing any cell's Z scale.
  // Only the original ground stream uses this datum. Never join by XY alone
  // (overpasses), or pull a separate deck / prop into a terrain adjustment.
  function groundJoins(groups,p){
    const table=new Map();
    let o=0;
    for(const g of groups){
      const end=o+g[0]*14;
      if(g.absolute||g[2]!==0||g[3]!==0||g[4]!==0||g[5]!==.1||g[6]!==.1||g[7]!==.01){o=end;continue}
      for(;o<end;o+=42){
        const col=p.getUint32(o+6,false),apron=col===0xaeaa9900;
        if(!apron&&col!==0xb5ad9900&&col!==0xaa947a00&&col!==0x797b7705)continue;
        for(let j=o;j<o+42;j+=14){
          const key=p.getUint32(j,true)*65536+p.getUint16(j+4,true);
          if(!apron||!table.has(key))table.set(key,apron?1:2);
        }
      }
    }
    return table;
  }

  function elevate(id,groups,packed) {
    const pave=this?.pavement;
    const p=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
    const joins=pave&&id==='ground'?groundJoins(groups,p):null;
    let first=0;
    for(const g of groups) {
      const end=first+g[0]*14, dx=g[5],dy=g[6],dz=g[7], ox=g[2],oy=g[3],oz=g[4];
      if(g.absolute){first=end;continue}
      const westLamp=id==='urban_near'&&Math.abs(ox-315.578)<.01&&Math.abs(oy+500.835)<.01;
      // R74.3 pad.json / place.py. Keep each building and its detail meshes
      // on one support plane. Grid offsets are only appropriate on the soil.
      const structures=(id==='urban'||id==='urban_near')&&g[8]+g[11]>625&&g[9]-g[11]<-445;
      const dormShell=(id==='walls'||id==='ground')&&Math.abs(g[8]-918)<29+g[11]&&Math.abs(g[9]+542)<15+g[11];
      const shell=rigidFacadeOffset(id,g,p,first);
      if(shell&&id==='walls')g.rigidFacade=shell;
      const heights=new Float32Array(g[0]);
      let lo=Infinity,hi=-Infinity;
      for(let o=first,j=0;o<end;o+=14,j++){
        const x=ox+p.getInt16(o,true)*dx,y=oy+p.getInt16(o+2,true)*dy;
        const aquatic=id==='pond'||id==='shore'||(id==='ground'&&p.getUint8(o+9)===3);
        const base=oz+p.getInt16(o+4,true)*dz;
        let lift=aquatic?water(x,y):rise(x,y);
        if(structures){
          if(x>625.5&&x<823.2&&y>-654&&y<-492){
            // 教四、东实及两组台阶共享地坪；路灯、标线保留道路采样。
            const rgb=p.getUint32(o+6,false)>>>8;
            if(id==='urban'||(rgb!==0x565e5f&&rgb!==0xf3f1e8&&rgb!==0xa9afad&&rgb!==0xe2dfa9))
              lift=8.10-10.24;
          }else if(x>897&&x<946&&y>-480.6&&y<-445){
            // Keep the front walk at street level outside the landing.
            const t=Math.max(0,Math.min(1,(y+477)/6));
            lift+=(-2.30-2.617705-lift)*t*t*(3-2*t);
          }
        }else if(dormShell&&x>890&&x<946&&y>-556&&y<-529){
          // 泰山七栋外墙和屋顶分别在 walls 和 ground，同一地坪。
          if(id==='walls'||base>6.5||p.getUint8(o+9)===11)lift=-2.491356-4.489610;
        }
        if(shell&&shell[(j/3)|0]){
          lift=shell[(j/3)|0];
          // 教一 west bank: the original 3 m skirt ended 31 cm above a dip.
          // Extend only the existing bottom edge; floors, doors and steps stay put.
          if(id==='ground'&&lift===Math.fround(rigidFacadeRise[2])&&Math.abs(base-8.99)<.001)lift-=1;
        }
        let z=base+lift;
        if(pave&&(id==='ground'||id==='urban_near'||id==='built')){
          const kind=p.getUint8(o+9),rgb=p.getUint32(o+6,false)>>>8;
          const hall=x>-514&&x< -468&&y> -301&&y< -231;
          if(id==='ground'){
            const soil=kind===4||kind===7||kind===8||kind===9;
            const apron=kind===0&&rgb===0xaeaa99;
            const join=(soil||apron)&&ox===0&&oy===0&&oz===0&&dx===.1&&dy===.1&&dz===.01?
              joins.get(p.getUint32(o,true)*65536+p.getUint16(o+4,true)):0;
            if(kind===5||kind===0&&(rgb===0xb5ad99||rgb===0xaa947a)||join===2)
              z=pave.surface(x,y,z);
            else if(join===1||apron){
              if(hall)z=pave.surface(x,y,z,-.035);
            }else if(soil)z=pave.surface(x,y,z,-.028,true);
          }else if(id==='urban_near'&&rgb===0xe2dfa9)z=pave.surface(x,y,z,.012);
          else if(id==='built'){
            if(rgb===0x727575)z=pave.surface(x,y,z,.007);
            if(rgb===0xcfbfac)z=pave.surface(x,y,z,.010);
            if(rgb===0x585155)z=pave.surface(x,y,z,.016+Math.min(.003,Math.max(0,base-.137)));
            if(rgb===0x8c8478)z=pave.surface(x,y,z,.020);
          }
        }
        // R60 教四东坪. Cut only turf below the 0.38 m treads, leaving
        // the carriageway and pavement on the R74.3 grade.
        if(id==='ground'&&p.getUint8(o+9)===4&&x>795&&x<814&&y>-629&&y<-544){
          const taper=Math.max(0,Math.min(1,(x-795)/2,(814-x)/2,(y+624)/2,(-550.16-y)/3));
          const gap=Math.max(0,Math.min(y+603.88,-572.28-y));
          const bed=Math.max(4.81,7.73-(x-798.06)*.378)+Math.min(1,gap/4)*Math.max(0,(806.6-x)*.59);
          z+=Math.min(0,bed-z)*smooth(taper);
        }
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
