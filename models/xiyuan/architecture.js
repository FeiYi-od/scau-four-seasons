// SPDX-License-Identifier: MIT
function xiyuanGeometry(base){
  const out=[];
  function tri(a,b,c,col,k=0){
    const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2],l=c[0]-a[0],m=c[1]-a[1],o=c[2]-a[2];
    const x=v*o-w*m,y=w*l-u*o,z=u*m-v*l,h=Math.hypot(x,y,z);
    if(h<1e-7)return;
    for(const q of [a,b,c])out.push(q[0],q[1],q[2]+base,(col>>16)/255,(col>>8&255)/255,(col&255)/255,k/255,x/h,y/h,z/h);
  }
  function face(a,b,c,d,col,k){tri(a,b,c,col,k);tri(a,c,d,col,k)}
  function frame(pt){
    function box(u,v,z,w,d,h,col,k=0,angle=0){
      const cs=Math.cos(angle),sn=Math.sin(angle);
      const corner=(r,s)=>pt(u+cs*w*r-sn*d*s,v+sn*w*r+cs*d*s,z);
      const a=corner(-.5,.5),b=corner(.5,.5),c=corner(.5,-.5),e=corner(-.5,-.5);
      const dz=pt(u,v,z+h)[2]-a[2];
      const top=p=>[p[0],p[1],p[2]+dz],A=top(a),B=top(b),C=top(c),E=top(e);
      face(a,b,B,A,col,k);face(b,c,C,B,col,k);face(c,e,E,C,col,k);face(e,a,A,E,col,k);
      face(A,B,C,E,col,k);face(e,c,b,a,col,k);
    }
    function lathe(u,v,profile,col,k=0,s=16){
      function point(j,[z,r]){const a=j*2*Math.PI/s;return pt(u+Math.cos(a)*r,v-Math.sin(a)*r,z)}
      for(let j=0;j<s;j++)for(let n=1;n<profile.length;n++){
        const a=profile[n-1],b=profile[n];
        face(point(j,a),point(j+1,a),point(j+1,b),point(j,b),col,k);
      }
    }
    function panel(l,r,v,z,h,c,k=0){face(pt(l,v,z),pt(r,v,z),pt(r,v,z+h),pt(l,v,z+h),c,k)}
    return {box,panel,lathe};
  }
  return {out,face,tri,frame};
}

function buildXiyuan(){
  const plan=xiyuanPlan,base=0;
  const ivory=0xf2eee4,rose=0xd68f80,peach=0xeabbad,stone=0x9b9890,
        bronze=0x50473e,metal=0x9badae,glass=0x354950,gold=0xf0c269;
  const {out,face,tri,frame}=xiyuanGeometry(base);
  const gate=xiyuanGate;
  const upper=westHall.ring.map(([x,y])=>westHall.point(x,y));
  // Both roofs have re-entrant corners. Clip ears instead of fanning
  // across open air over the stairs or the lake court.
  function roof(ring,z,color,k=0){
    const points=ring.map(([x,y])=>[x,y,z]);
    const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    while(points.length>2){
      const n=points.length;
      let found=false;
      for(let j=0;j<n;j++){
        const a=points[(j+n-1)%n],b=points[j],c=points[(j+1)%n];
        if(cross(a,b,c)<1e-6||points.some(p=>p!==a&&p!==b&&p!==c&&
          cross(a,b,p)>=0&&cross(b,c,p)>=0&&cross(c,a,p)>=0))continue;
        tri(a,b,c,color,k);
        points.splice(j,1);found=true;break;
      }
      if(!found)throw Error('Xiyuan roof outline '+JSON.stringify(points.slice(-6)));
    }
  }
  const slab=[...plan.slice(2,4),...westArc.edge,
    stairFrame.heel,stairFrame.backLeft,
    stairXY(9.82,-12.46),stairXY(stairFrame.right,-12.46),...plan.slice(13),westHall.point(lakeTower.edge(lakeDoor),lakeDoor)];
  // Lower level. Only the entrance, tower and gallery are fitted out from photographs.
  // The buried perimeter and structural bays are deliberately kept as a separable shell.
  mark('building',out.length,'湖侧层 · 推定结构');
  const arcFront=westArc.sample(0,80);
  const throat=Array.from({length:31},(_,i)=>streetDoor.point(-9.12+.57*i,-.16).slice(0,2));
  const street=[...throat,stairFrame.jamb,survey.D,survey.roadStart,survey.E];
  const lowPlan=[[lakeTower.edge(19.56),19.56],[-10.35,19.56],[-10.35,lakeEdge],[2,lakeEdge],...arcFront,...street,...plan.slice(14)];
  const quad=(a,b,h,k,c)=>face([...a,h],[...b,h],[...b,k],[...a,k],c);
  roof(lowPlan,-5.03,0xb4ab9e,43);
  roof(lowPlan,-5.27,0x92887c);
  for(let i=0;i<lowPlan.length;i++)quad(lowPlan[i],lowPlan[(i+1)%lowPlan.length],-5.27,-5.03,stone);
  const lowerInner=[[lakeTower.edge(19.56),19.56],[-10.35,19.56],[-10.35,lakeDoor],[2.08,lakeDoor],...westArc.sample(3,80),...street.slice(1),...plan.slice(14)];
  roof(lowerInner,-4.7,0xd5c6ac,43);
  roof(lowerInner,-.26,ivory);
  const core=frame(westHall.point);
  for(let x=-12;x<60;x+=10)for(const y of [7,15.78,23,31,39,47,55,63,71,79,87]){
    if(![-1,1].every(i=>[-1,1].every(j=>routeInside(x+i,y+j,lowerInner))))continue;
    if(y<30){
      // In the lower hall the piers meet the furniture margins. No pier at the
      // turn into the shop aisle or within the booth backs.
      if(x===48&&y===7||y===15.78&&x<38||y===7&&x===28||y===23&&(x===8||x===28||x===38))continue;
      core.lathe(x,y,[[-4.7,.338],[-.64,.338],[-.36,.392],[-.25,.392]],0xc6beb4,45,32);
      for(const h of [-4.27,-3.29,-2.31,-1.33])core.lathe(x,y,[[h,.341],[h+.018,.341]],0x4d4c48,45,32);
      core.box(x,y-.339,-4.58,.048,.022,3.19,0x345456,45);
    }else core.box(x,y,-4.7,.54,.54,4.44,ivory,40);
  }
  for(let i=1;i<street.length;i++)quad(street[i-1],street[i],-5.06,-.04,0xb4ab9e);
  mark('building',out.length,'一楼餐厅 · 开放座区');
  lowerDining({frame,face,tri,out,base},lowerInner);
  mark('building',out.length,'沿街基座与入口');
  const toe=[[-2.575,0],[-2.575,3.28],[2.575,3.28],[2.575,0]].map(p=>stairFrame.face(...p).slice(0,2));
  roof(toe,-.027,0xcfbfab,43);
  for(let i=0;i<3;i++)quad(toe[i],toe[i+1],-5.08,-.027,0xb7ab97);
  frame(stairFrame.point).box(12.3,(stairFrame.frontV-10.7)/2,-5.08,5.2,10.7+stairFrame.frontV,5.04,0xafa695);
  frame(roadWall.point).box((roadWall.length-3.513)/2,-1.67,-5.03,roadWall.length+3.513,3.36,4.71,0xa99f93);
  // Three flared flights, two landings. Cheeks, rail and planting use
  // the same sections as the tread edges, with constant wall thickness.
  mark('building',out.length,'湖侧室外大台阶');
  {
    const F=hillside.stepPoint,W=hillside.headWidth;
    const f=frame(F),stone=0xdad6c6,metal=0xa5b5b6;
    const edge=(v0,v1,z0,z1,s)=>{
      const rail=(d,v,z)=>hillside.railPoint(s,d,v,z);
      const n=Math.ceil((v1-v0)/.33-1e-6),posts=Math.ceil((v1-v0)/1.02);
      for(let i=0;i<n;i++){
        const p=(d,h,j)=>rail(d,v0+(v1-v0)*j/n,h+(z1-z0)*j/n+z0);
        const panel=(a,b,l,r)=>face(p(a,l,i),p(b,r,i),p(b,r,i+1),p(a,l,i+1),metal,45);
        for(const d of [-.164,.164])
          face(rail(d,v0+(v1-v0)*i/n,-5.264),rail(d,v0+(v1-v0)*(i+1)/n,-5.264),p(d,.245,i+1),p(d,.245,i),stone,40);
        face(p(-.164,.245,i),p(.164,.245,i),p(.164,.245,i+1),p(-.164,.245,i+1),stone,40);
        if(s<0)for(const h of [.46,.775,.977]){
          for(const d of [-.027,.027])panel(d,d,h,h+.047);
          panel(-.027,.027,h+.047,h+.047);
        }
      }
      if(s<0)for(let k=0;k<posts;k++)frame(rail).box(0,v0+(v1-v0)*k/posts,z0+(z1-z0)*k/posts+.24,.042,.045,.756,metal,45);
      if(Math.abs(v1)<.001||Math.abs(v0+14.89)<.001){
        const v=v0< -14?v0:v1,h=(v===v0?z0:z1)+.245;
        face(rail(-.164,v,-5.264),rail(.164,v,-5.264),rail(.164,v,h),rail(-.164,v,h),stone,40);
        if(s<0&&v===v1)frame(rail).box(0,v,h-.005,.042,.045,.756,metal,45);
      }
    };
    let v=-14.89;
    for(let n=0;n<3;n++){
      const a=-5+5*n/3,b=a+5/3;
      for(let i=0;i<11;i++){
        const h=a+5*(i+1)/33;
        f.box(0,v+.165,-5.263,W,.33,h+5.263,stone,40);
        f.box(0,v+.018,h-.022,W,.037,.024,0x837c6f,45);
        // Dark joints at the tile risers and continuing back along the tread.
        for(let j=-39;j<=39;j++){
          const x=j*W/80,g=.0034;
          face(F(x-g,v-.001,h-5/33),F(x+g,v-.001,h-5/33),F(x+g,v-.001,h-.02),F(x-g,v-.001,h-.02),0x675f52);
          face(F(x-g,v+.036,h+.0014),F(x+g,v+.036,h+.0014),F(x+g,v+.33,h+.0014),F(x-g,v+.33,h+.0014),0x8c8679);
        }
        for(const q of [.114,.222,.324])face(F(-W/2,v+q,h+.001),F(W/2,v+q,h+.001),F(W/2,v+q+.005,h+.001),F(-W/2,v+q+.005,h+.001),0x918779);
        v+=.33;
      }
      for(const s of [-1,1])edge(v-3.63,v,a,b,s);
      if(n<2){
        for(let j=0;j<7;j++)f.box(0,v+(2*j+1)/7,-5.263,W,2/7,5.263+b,stone,40);
        for(const s of [-1,1])edge(v,v+2,b,b,s);
        v+=2;
      }
    }

    buildHillside({frame,face,tri,out});
  }
  mark("building",out.length,"露台楼板");
  roof(slab,xiyuanStorey,0xc3ac96);
  // A single lower roof is exposed between the two different outlines.
  mark('building',out.length,'二层屋面 · 三楼退台');
  roof(westHall.lowerRoof,5.011,0xb3b1ac,56);
  mark("building",out.length,"屋面");
  roof(upper,10.13,0x86827e,47);
  buildRoofPlant({frame,face,out});
  roof(upper,9.91,0xf4f0e1,43);
  // The finish layer must leave the same air space above BOTH flights.
  mark("building",out.length,"三层地坪");
  roof([...upper.slice(0,4),...stairCut,...upper.slice(4)],5.03,0xe3ded2,43);
  const timber=[[-10.2,lakeEdge],westArc.corner,...Array.from({length:38},(_,j)=>westArc.point(.032+j*.019,.82).slice(0,2)),[55,16.7],[57.8,27.6],westHall.ring[4],westHall.ring[3],westHall.ring[2],westHall.ring[1],[-10.2,upperDoor]];
  // The covered terrace has grey tiles with a cool reflection from the green canopy.
  const deckTile=typeof hi==='function'?0xa0aba9:0xe2b771;
  roof(timber.map(([x,y])=>westHall.point(x,y)),5.04,deckTile,43);
  // Both steps turn around the lower colonnade. Keep the landing level
  // even where the bare ground starts climbing towards the far end.
  mark("building",out.length,"湖侧台阶");
  for(const [index,ring] of lakeSteps.tiers.entries()){
    const z=(index+1)*lakeSteps.rise-xiyuanStorey-(index?.004:0);
    roof(ring,z,index?0xbab6ae:0xaaa199,index?43:0);
    for(let i=0;i<ring.length;i++){
      if(i===2||i===3||i===4)continue;
      const [x,y]=ring[i],[X,Y]=ring[(i+1)%ring.length];
      const riser=(lo,hi,color)=>face([x,y,lo],[X,Y,lo],[X,Y,hi],[x,y,hi],color);
      riser(z-lakeSteps.rise-.01,z-.035,0x8c8982);
      riser(z-.035,z,0xede7d9);
    }
  }
  mark("building",out.length,"湖侧门面");
  buildLakeCourt({frame,tri,face,out,base});
  mark("building",out.length,"弧窗楼梯与盥洗间");
  buildLakeTower({frame,face,out,base});
  mark("building",out.length,"三层餐厅");
  buildUpperHall({frame,face,tri,out,base});
  mark("building",out.length,"临街折返梯");
  buildWestStairs({frame,face,out,base});
  mark("building",out.length,"临街柱廊");
  buildWestArcade({frame,face,out,base});
  // u points right along the facade, v towards the observer.
  mark("building",out.length,"外围护");
  for(const contour of [plan,upper])for(let i=0;i<contour.length;i++){
    const [x,y]=contour[i],[X,Y]=contour[(i+1)%contour.length],len=Math.hypot(X-x,Y-y);
    mark("building",out.length,contour===upper?"顶层外围护":"下层外围护");
    const high=contour===upper,entry=!high&&i===gate.edge;
    const dx=(X-x)/len,dy=(Y-y)/len;
    const pt=entry?gate.point:(u,v,z)=>[(x+X)/2+dx*u+dy*v,(y+Y)/2+dy*u-dx*v,z];
    const {box,panel,lathe}=frame(pt);
    const L=len/2;
    // A closed footing under the lower storeys on the falling south bank.
    const top=high?10.13:xiyuanStorey;
    if(high?i<=1:i<=5||i>=7&&i<=12)continue;
    if(high&&i===5){
      // The street return belongs to the solid tower up to the road wing.
      box(0,-.13,5.02,len,.26,5.11,rose,40);
      for(const [z,h] of [[5.02,.2],[8.1,1.47]])box(0,.006,z,len,.012,h,ivory,40);
      continue;
    }
    if(high&&i===3){
      const u=stairExit-(stairFrame.frontV-12.46)*.5;
      box(0,-.14,8.05,len,.28,2.08,ivory,40);
      box(0,0,9.34,len,.21,.63,rose,40);
      box(0,0,10.1,len,.46,.65,ivory,40);
      for(const [l,r] of [[-L,u-1.1],[u+1.1,L]]){
        box((l+r)/2,-.14,5,r-l,.28,3.08,ivory,40);
        // The return has a solid tiled wall with exposed water lines.
      }
      box(u,-.147,7.555,2.2,.13,.6,0x22303a,6);
      for(const s of [-1,1]){
        box(u+s*1.08,.026,5.04,.12,.23,2.98,metal);
        box(u+s*1.52,-.037,5.104,.87,.061,2.414,0x364853,6);
        box(u+s*.958,.054,6.05,.043,.081,.65,ivory);
      }
      box(u,0,7.54,2.22,.12,.11,metal);
      box(u,.144,5,2.29,.51,.068,stone);
      westSign(out,pt,base,u,.035,7.61,2.84,.433,3);
      continue;
    }
    if(high&&i===2){
      // From the stair landing the first opening on the left leads
      // straight into the hall. Leave the centre open down to the floor.
      const h=westHall.sideEntry.half,track=0x38443f;
      box(0,-.12,8.16,len,.26,1.97,ivory,40);
      box(0,0,9.33,len,.31,.68,rose,40);
      box(0,.05,9.95,len+.06,.43,.13,ivory);
      box(0,0,10.13,len+.05,.40,.66,ivory,40);
      box(0,0,10.79,len+.15,.49,.09,stone);
      box(0,0,8.08,len,.24,.14,track);
      box(0,0,7.66,len,.15,.083,bronze);
      box(0,0,7.712,h*2,.07,.358,0x70868b,6);
      box(0,0,5.01,h*2,.56,.048,metal);
      for(const s of [-1,1]){
        const l=h+1.27,r=L-.22;
        box(s*(L-.12),0,5,.28,.38,4.28,peach,40);
        // Sidelights, then the two glass leaves slid back on their runners.
        box(s*(l+r)/2,-.11,5,r-l,.23,.76,ivory,40);
        box(s*(l+r)/2,0,5.74,r-l+.08,.35,.1,ivory);
        for(let j=0;j<2;j++){
          box(s*(l+(j+.5)*(r-l)/2),0,5.83,(r-l)/2,.08,2.25,0x496273,6);
          box(s*(l+j*(r-l)/2),0,5.78,.066,.135,2.34,track);
        }
        box(s*(h+.64),0,5.053,1.28,.105,3.04,0x364e56,6);
        for(const u of [h,h+1.28])box(s*u,0,5.045,.086,.183,3.107,track);
        for(const z of [5.07,6.05,7.64])box(s*(h+.64),0,z,1.26,.142,.075,metal);
        for(const d of [-1,1]){
          box(s*(h+.136),d*.189,5.89,.049,.05,.75,ivory);
          for(const z of [5.94,6.55])box(s*(h+.136),d*.122,z,.049,.154,.052,metal);
        }
      }
      box(0,.061,8.19,1.47,.16,.118,metal);
      box(0,.15,8.219,1.36,.037,.064,0xfffae7,39);
      continue;
    }
    // The stair frame origin is not roadStart. Convert the sill endpoints
    // to road stations before clipping the street cladding.
    const station=t=>roadWall.local(...stairXY(stairFrame.right,-10.313+t))[0];
    const sill=[station(1.87),station(-1.87)];
    const openBay=j=>high&&i===6&&j<2;
    // Inward-facing casings on the full-height street wing.
    if(high&&i!==4){
      const n=Math.max(2,Math.round(len/4.55)),w=len/n;
      box(0,-.07,5.03,len,.12,.25,bronze);
      for(let j=0;j<n;j++){
        const u=-L+(j+.5)*w;
        if(openBay(j))continue;
        box(u,-.066,5.92,w-.69,.127,3.12,metal);
        for(let t=0;t<4;t++)
          box(u+(t-1.5)*(w-.76)/4,-.143,5.99,(w-.76)/4-.05,.055,2.99,0x78989d,6);
        box(u,-.18,8.18,w-.74,.087,.06,metal);
        box(u,-.17,5.82,w-.55,.43,.13,ivory);
      }
    }
    // The full stair frontage and vestibule are built in buildWestStairs.
    if(high&&i===4)continue;
    if(!entry){
      if(!high)panel(-L,L,0,-5.27,.50,stone);
      if(high&&i===6){
        const w=len/Math.round(len/4.55);
        panel(-L,L,0,5,.96,ivory,40);
        panel(-L,L,0,9.04,1.09,ivory,40);
        panel(-L,-L+sill[0],0,5.96,3.08,ivory,40);
        panel(-L+sill[1],L,0,5.96,3.08,ivory,40);
      }else if(!high&&i===contour.length-1){
        // Line up the open rail behind the wash trough on both floors
        // Different jamb stations on each storey, seen looking out to the west.
        const station=y=>L-y*len/survey.B[1];
        for(const [i,q] of washBays.entries()){
          const a=station(q.right+.035),b=station(q.left-.035),z=i?0:-4.77;
          panel(-L,a,0,z,i?5:4.77,ivory,40);
          panel(b,L,0,z,i?5:4.77,ivory,40);
          panel(a,b,0,z,.58,ivory,40);
        }
      }else panel(-L,L,0,high?5:-4.77,high?5.13:9.77,ivory,40);
      {
        box(0,0,top,len+.07,.32,.64,high?ivory:rose,40);
        box(0,.02,top+.64,len+.21,.45,.09,high?stone:ivory);
        if(!high&&i<=5){
          box(0,.21,top+.94,len,.043,.054,metal);
          const count=Math.ceil(len/2.4);
          for(let j=0;j<count;j++)box(-L+j*len/count,.21,top+.71,.04,.04,.24,metal);
        }
      }
      for(let storey=high?1:-1;storey<(high?2:1);storey++){
        const z=storey*xiyuanStorey,n=Math.max(2,Math.round(len/4.55)),w=len/n;
        box(0,.03,z+4.33,len+.09,.22,.68,rose,40);
        box(0,.09,z+4.23,len+.14,.43,.13,ivory);
        box(0,.11,z+4.95,len+.15,.45,.105,ivory);
        for(let j=0;j<n;j++){
          const u=-L+(j+.5)*w;
          if(!high&&i===contour.length-1&&Math.abs((L-u)*survey.B[1]/len-washBays[storey+1].center)<4+w/2)continue;
          if(openBay(j))continue;
          const lo=z+(storey?.88:.31),h=z+4.19-lo;
          {
            const span=w-(storey?.74:.37);
            box(u,.05,lo,span,.14,h,bronze);
            const pane=(span-.12)/4;
            for(let a=0;a<4;a++){
              const mid=u+(a-1.5)*pane;
              panel(mid-pane/2+.024,mid+pane/2-.024,.126,lo+.067,h-.13,
                [0x516775,0x708387,0x879596,0x5e7079][(a*3+j+storey+4)%4],6);
            }
            box(u,.138,z+3.14,span,.07,.057,metal);
            box(u,.09,lo-.1,span+.21,.42,.123,ivory);
          }
          box(u-w/2,.034,z,.27,.34,4.32,peach,40);
        }
      }
      continue;
    }
    mark("building",out.length,"二层门廊");
    const G=streetDoor,portal=frame(G.jamb);
    // Pave through to the circular track. Use the same short chords on
    // the apron, the border and the transom so the joins cannot reverse.
    const world=frame((x,y,z)=>[x,y,z]);
    const segment=(a,b,width,height,z,c,k=0)=>{
      const dx=b[0]-a[0],dy=b[1]-a[1];
      world.box((a[0]+b[0])/2,(a[1]+b[1])/2,z,Math.hypot(dx,dy),width,height,c,k,Math.atan2(dy,dx));
    };
    const landing=(u,d,z)=>G.point(u,d,z);
    for(let i=-21;i<14;i++){
      const a=i*.57,b=a+.57;
      for(const [u,v,z,h,c,k] of [[-.06,2.71,.057,.057,0xe0cba7,43],[2.71,2.916,.057,.057,0xb07d71,43],
          [2.916,3.016,.057,.004,0x985b50,0],[3.016,5.19,.004,.004,0xd0c6ae,50]]){
        face(landing(a,u,z),landing(a,v,h),landing(b,v,h),landing(b,u,z),c,k);
      }
      face(landing(a,5.19,.004),landing(a,5.19,-.26),landing(b,5.19,-.26),landing(b,5.19,.004),ivory);
    }
    const back=hillside.stepPoint(-hillside.headWidth/2,0),guardCorner=G.point(-10.88,2.305);
    const P=(q,z)=>[q[0],q[1],z];
    // Sweep the platform edge from the end pier to the new top post.
    const cheek=westArc.point(.925,.10),site=hillside.point;
    const pivot=site(hillside.head[0][0],0),apronCorner=site(-8.14,0);
    const c1=[cheek[0]+1.58,cheek[1]-1.67],c2=site(hillside.head[0][0]+.73,hillside.head[0][1]+2.02);
    const seam=t=>cheek.slice(0,2).map((x,j)=>x*(1-t)**3+3*t*(1-t)**2*c1[j]+3*t*t*(1-t)*c2[j]+t**3*back[j]);
    const paving=q=>P(q,-.003);
    tri(paving(pivot),paving(apronCorner),paving(cheek),0xd8cebc,50);
    quad(apronCorner.slice(0,2),cheek.slice(0,2),-5.004,-.003,ivory);
    for(let i=0;i<36;i++){
      const a=seam(i/36),b=seam((i+1)/36);
      tri(paving(pivot),paving(a),paving(b),0xd8cebc,50);
      quad(a,b,-5.004,-.003,ivory);
    }
    function guard(a,b){
      const n=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/1.35);
      segment(a,b,.177,.116,.048,ivory,40);
      for(const z of [.257,.533,.798,1.031])segment(a,b,.047,.043,z,metal,45);
      for(let i=0;i<=n;i++)world.lathe(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,[[.15,.027],[1.063,.027]],metal,45,12);
    }
    // Return at the hinge, leaving both glass leaves clear of the rail.
    const railEnd=stairFrame.arrival(-2.79,1.43);
    const postReturn=G.point(G.post[0]+.34,G.post[1]);
    guard(postReturn,G.point(6.14,3.42));
    guard(G.point(6.14,3.42),railEnd);
    guard(railEnd,stairFrame.heel);
    const last=G.point(7.98),bed=G.point(7.98,3.016);
    const jamb=stairFrame.jamb,heel=stairFrame.heel;
    face(P(last,.057),P(bed,.057),P(jamb,.057),P(heel,.057),0xe0cba7,43);
    tri(P(bed,.004),P(G.point(7.98,5.19),.004),P(jamb,.004),0xd0c6ae,50);
    const inset=frame((u,d,z)=>G.point(u,d-.218,z));
    function glass(l,r,d,z,h,col,k=0){
      const p=(u,v)=>G.point(u,d-.218,v);
      face(p(l,z),p(r,z),p(r,z+h),p(l,z+h),col,k);
    }
    const arc=(u,d,z)=>westArc.rim(u,3.12-d,z);
    const rimFrame=frame(arc);
    for(let i=-16;i<14;i++){
      const a=i*.57,b=a+.57;
      const entrance=a>=gate.door-gate.half-.001&&b<=gate.door+gate.half+.001;
      glass(a,b,.21,-1.1,1.132,0x1f333b);
      if(a<G.l-.001){
        glass(a,b,.218,.031,4.007,0x83a5a8,49);
        for(const z of [.062,2.047,2.64,3.989])glass(a,b,.28,z,.047,metal,45);
        inset.box(a,.264,.041,.029,.076,3.981,0x242d32,45);
        if(i%2===1){
          for(const z of [2.11,2.568])glass(a,b,.294,z,.039,0x293337,45);
        }
      }else{
      glass(a,b,.21,3.19,.42,0xcac9bf,40);
      glass(a,b,.21,3.61,.431,0x60767b,49);
      glass(a,b,.21,4.041,.84,0xc3beb4);
      if(i%2===0)inset.box(a,.244,3.61,.055,.07,.446,metal);
      if(!entrance){
        if(a>=outlet.u-.571 && b<=outlet.u+.571){
          // Top-hung pane, propped open over the corrugated exhaust hose.
          glass(a,b,.218,.032,2.078,0x779198,49);
          glass(a,b,.218,2.68,.51,0x779198,49);
          const flap=(u,t)=>G.point(u,.43*t,2.68-.394*t);
          face(flap(a,0),flap(b,0),flap(b,1),flap(a,1),0x8da7ac,49);
          for(const u of [a,b])if(Math.abs(u-outlet.u)>.2)
            face(flap(u-.023,0),flap(u+.023,0),flap(u+.023,1),flap(u-.023,1),metal,45);
          for(const h of [2.09,2.668])glass(a,b,.236,h,.032,metal,45);
          inset.box((a+b)/2,.648,2.261,b-a,.058,.06,metal,45);
        }else glass(a,b,.218,.032,3.158,0x779198,49);
        for(const h of [.079,1.05,2.69,3.155])glass(a,b,.252,h,.046,a<1.15?ivory:metal,45);
        if(i%2===0)inset.box(a,.286,.02,.075,.086,3.21,metal);
      }
      }
    }
    // The entrance is inset by a varying distance under the curved slab.
    for(let j=0;j<westArc.streetN;j++){
      const a=westArc.end+(westArc.meeting-westArc.end)*j/westArc.streetN;
      const b=westArc.end+(westArc.meeting-westArc.end)*(j+1)/westArc.streetN;
      face(G.point(a,-.26,4.03),arc(a,3.155,4.03),arc(b,3.155,4.03),G.point(b,-.26,4.03),0xe2dbce);
    }
    // Last fixed bay and its short return end at the side of the tower.
    const end=G.point(7.98),corner=heel.map((v,i)=>(v+end[i])*.5);
    for(const [a,b] of [[end,corner],[corner,heel]]){
      segment(a,b,.076,3.968,.057,0x455453,49);
      for(const z of [.07,1.05,2.69,3.155,3.971])segment(a,b,.103,.053,z,metal,45);
    }
    for(const p of [end,corner,heel])world.box(p[0],p[1],.057,.093,.093,3.972,metal);
    // Chord only short spans, including the previously straight door head.
    const bend=(u,v,z,w,d,h,c,k=0)=>{
      const n=Math.ceil(w/.30);
      for(let j=0;j<n;j++)portal.box(u+w*((j+.5)/n-.5),v,z,w/n,d,h,c,k);
    };
    for(const x of [G.l,gate.door,G.r]){
      portal.box(x,0,.04,.112,.183,3.212,ivory,40);
      portal.box(x,.094,.07,.06,.015,2.586,metal,45);
    }
    for(let i=0;i<14;i++)glass(G.l+i*.57,G.l+(i+1)*.57,.218,2.72,.46,0xdfddd2,40);
    for(const h of [2.68,3.155])bend(gate.door,0,h,gate.half*2,.152,.066,ivory,45);
    for(let i=1;i<8;i++)portal.box(G.l+i*gate.half/4,0,2.72,.055,.104,.45,ivory,45);
    bend(gate.door,.128,3.213,8.14,.181,.793,0x362e25);
    if(typeof detailMode==="undefined"||!detailMode)signRelief(face,G.jamb,"西园二楼食堂",gate.door,.222,3.35,5.17,.545,55);
    westSign(out,G.jamb,base,gate.door,.225,3.232,7.986,.756,25);
    // Both pairs fold out at ninety degrees. Equal leaves stack at each jamb.
    for(const u of G.directions)for(const sign of [-1,1]){
      const hinge=u+sign*(gate.half/2-.099);
      for(let j=0;j<2;j++){
        const x=hinge-sign*j*.065;
        for(const s of [.008,.946])portal.box(x,s,.075,.051,.061,2.589,ivory,45);
        for(const z of [.079,1.05,2.607])portal.box(x,.477,z,.055,.928,.057,ivory,45);
        face(G.jamb(x,.036,.129),G.jamb(x,.916,.129),G.jamb(x,.916,2.619),G.jamb(x,.036,2.619),0x95babf,49);
        if(j){
          for(const h of [.834,1.382])portal.box(x-sign*.052,.14,h,.113,.027,.026,metal,45);
          portal.box(x-sign*.108,.14,.82,.03,.035,.59,metal,45);
        }
      }
      for(const h of [.328,2.353])portal.box(hinge-sign*.032,.971,h,.109,.035,.099,metal,45);
    }
    bend(gate.door,0,.061,gate.half*2,.356,.009,stone);
    for(const off of [-3.9,-1.95,0,1.95,3.9]){
      const x=G.signU+off;
      rimFrame.lathe(x,1.587,[[3.974,.101],[4.023,.101]],metal,45,14);
      rimFrame.lathe(x,1.587,[[3.973,0],[3.973,.082]],0xfff5c9,39,14);
    }
    // Both tiled columns stop exactly at the underside, inside the lip.
    const rhs=G.pillars[1];
    const pillar=(p,h)=>{
      world.lathe(...p,[[.057,.385],[h,.385]],rose,40,48);
      for(const z of [.78,2.85,3.29])
        world.lathe(...p,[[z,.386],[z+.012,.423],[z+.102,.423],[z+.114,.386]],ivory,40,48);
    };
    pillar(rhs,4.03);
    world.lathe(...rhs,[[.001,.41],[.057,.41],[.057,.383]],stone,45,48);
    portal.box(G.post[0],G.post[1]+.484,1.101,.397,.199,.55,0x15533f);
    portal.box(G.post[0],G.post[1]+.592,1.475,.31,.018,.037,0x1a2623);
    portal.box(G.post[0],G.post[1]+.592,1.18,.231,.018,.166,ivory);
    for(let j=-5;j<=5;j++){
      const u=-1.75+j*1.65;
      rimFrame.box(u,2.95,5.83,.045,.045,.192,metal);
      rimFrame.box(u,2.972,5.956,.242,.084,.163,0x283436);
      rimFrame.box(u,3.018,5.976,.192,.012,.108,ivory);
      const wire=a=>arc(u+(a-.5)*1.65,3.126,4.002-.222*Math.sin(a*Math.PI));
      for(let i=0;i<10;i++){
        const p=wire(i/10),q=wire((i+1)/10);
        const top=([x,y,z])=>[x,y,z+.017];
        face(p,q,top(q),top(p),ivory);
      }
    }
    mark("building",out.length,"临街正门 · 圆柱与径向洗手池");
    const {point:tap,len:sinkLength,taps,column,pipe}=porchSink;
    const groundFrame=frame((x,y,z)=>[x,y,z]);
    pillar(column,4.03);
    world.lathe(...column,[[.001,.41],[.057,.41],[.057,.383]],stone,45,48);
    groundFrame.lathe(...pipe,[[.006,.057],[3.537,.057]],ivory,0,16);
    for(const h of [.27,.48,1.05,3.48])groundFrame.lathe(...pipe,[[h,.065],[h+.048,.065]],ivory,0,16);
    const trough=frame(tap);
    // Back edge abuts the column. Drain and elbow lead to the downpipe.
    const [px,py]=tap(0,0),[qx,qy]=tap(1,0);
    const tie=(pipe[0]-px)*(qx-px)+(pipe[1]-py)*(qy-py);
    const side=(pipe[0]-px)*(qy-py)-(pipe[1]-py)*(qx-px);
    tube3(face,tap,[tie,side,3.499],[tie+.38,side+.186,3.964],.06,ivory,0,16);
    tube3(face,tap,[tie+.38,side+.186,3.938],[tie+.38,side+.186,4.022],.061,ivory,0,16);
    tube3(face,tap,[tie,side,.12],[tie-.318,side,.057],.06,ivory,0,16);
    tube3(face,tap,[tie,side,.328],[-sinkLength*.41,side,.328],.039,ivory,0,10);
    tube3(face,tap,[-sinkLength*.41,side,.328],[-sinkLength*.41,.284,.328],.039,ivory,0,10);
    stainlessTrough({frame,base,out},tap,sinkLength,taps);
    // Glazing-side brace, low stretcher and a separate arched spout at each tap.
    trough.box(0,.513,.311,sinkLength-.11,.041,.046,0x627076,45);
    for(let j=0;j<taps;j++){
      const x=((j+.5)/taps-.5)*sinkLength;
      trough.lathe(x,.193,[[1.068,.012],[1.134,.012],[1.145,.024],[1.164,.019],[1.164,0]],metal,45,12);
      trough.box(x,.279,1.097,.036,.19,.035,metal,45);
      trough.lathe(x,.364,[[1.04,.021],[1.113,.018]],metal,45,12);
    }
    guard(guardCorner,westArc.point(.925,.10));
    for(let i=0;i<12;i++)guard(seam(i/12),seam((i+1)/12));
    // Tie into the front quadrant so the rail clears the downpipe.
    guard(guardCorner,G.point(G.leftPost[0]-.31,G.leftPost[1]+.135));
    // A matching tiled jamb isolates the right leaf from the cold cabinets.
    portal.box(G.r+.237,-.052,.057,.38,.327,3.937,0xe4ded1,40);
    // A tiled pier terminates the glazing beside the left door leaf.
    portal.box(G.l-.223,-.06,.014,.389,.342,3.708,0xe4ded1,40);
    portal.box(G.l-.229,.121,1.895,.376,.019,.272,0x225c52);
    portal.box(G.l-.229,.121,1.374,.321,.019,.452,ivory);
    for(let i=0;i<5;i++)portal.box(G.l-.229,.134,1.432+i*.068,.251,.008,.012,0x89392b);
    mark("building",out.length,"门厅窗框与招牌");
    board(out,G.jamb,G.l-.223,.143,1.849,.374,.349,art.hygiene);
    board(out,G.jamb,G.l-.223,.143,1.345,.374,.398,art.prices);
    board(out,G.point,G.l-.568,.11,1.416,.414,.476,art.warning);
    // Terrace greenery between the square openings, as in the entrance photo.
    function shrub(u,v,z,scale){
      portal.lathe(u,v,[[z,.23*scale],[z+.39*scale,.34*scale]],0x926354,0,10);
      portal.lathe(u,v,[[z+.39*scale,.047*scale],[z+.81*scale,.035*scale]],0x694733,0,7);
      for(let j=0;j<11;j++){
        const a=j*2.3999,dr=j*.044*scale,h=z+(.87+.26*Math.cos(a*3))*scale;
        portal.lathe(u+dr*Math.cos(a),v+dr*Math.sin(a),
          [[h-.29*scale,0],[h-.14*scale,.235*scale],[h+.076*scale,.28*scale],[h+.31*scale,0]],
          [0x537242,0x6e8d4b,0x365637,0x496733][j%4],0,6);
      }
      for(let j=0;j<115;j++){
        const a=j*2.4,c=Math.cos(a),s=Math.sin(a),h=(j/115-.5)*1.09;
        const r=(.53+.068*Math.sin(j*29))*Math.sqrt(1-3.24*h*h),x=u+r*c*scale,y=v+r*s*scale;
        const leaf=(i,t,k)=>G.point(x+(i*c-t*s)*scale,y+(i*s+t*c)*scale,z+(.88+h+k)*scale);
        face(leaf(-.13,0,-.061),leaf(0,.084,.045),leaf(.11,0,.044+h*.15),leaf(0,-.084,.045),
          [0x527739,0x466832,0x6d933a,0x5f813b,0x88a64e,0x416635][j%6]);
      }
    }
    shrub(3.64,1.42,.057,1.06);
    mark("building",out.length,"西园 · 外檐立体字");
    // Extruded strokes in the tiled sign band, with a separate bronze backing.
    function stroke(u,z,a,b,thick=.087,lower=false){
      const h=Math.hypot(a-u,b-z),du=(b-z)*thick/(2*h),dz=(u-a)*thick/(2*h);
      const p=[[u+du,z+dz],[a+du,b+dz],[a-du,b-dz],[u-du,z-dz]];
      const layer=v=>p.map(([x,y])=>lower?
        westArc.point(.45+x/82,-.057-(v-3.13),y-4.945):westArc.rim(G.signU+G.letterScale*x,3.112-v,y+.32));
      const A=layer(3.13),B=layer(3.212);
      face(...B,typeof detailMode!=="undefined"&&detailMode?0x70491e:gold,45);
      for(let i=0;i<4;i++){const j=(i+1)%4;face(A[i],A[j],B[j],B[i],bronze,45)}
    }
    for(const [cx,lines] of [
      [-2.46,[[0,1,1,1],[.33,.99,.33,.7],[.66,.99,.66,.69],[.33,.71,.3,.42],[.3,.42,.13,.25],[.66,.71,.66,.36],[.65,.36,.87,.36]]],
      [2.46,[[.23,.72,.77,.72],[.16,.55,.84,.55],[.389,.55,.35,.33],[.35,.33,.19,.19],[.596,.55,.596,.214],[.57,.21,.79,.21],[.79,.19,.79,.34]]]
    ]){
      const h=cx<0?.71:1;
      for(const [a,b,c,d] of [[.045,h,.045,0],[0,h,.99,h],[.95,h,.95,0],[0,.045,.99,.045],...lines]){
        stroke(cx+a-.5,3.839+b,cx+c-.5,3.839+d);
        const mid=cx*.39;
        stroke(mid+.92*(a-.5),3.915+.87*b,mid+.92*(c-.5),3.915+.87*d,.093,true);
      }
    }
  }
  if(typeof detailMode!=="undefined"&&detailMode)buildFine({frame,face,tri,out});
  // Keep transmissive panes at the end of the vertex buffer for the
  // colour pass. The offline scene consumes the identical triangles.
  mark("building",out.length,"弧形绿玻璃");
  const glassStart=out.length/10;
  const {front,radius,corner,paneEnd,levels}=lakeTower;
  const glassPoint=(i,z)=>westHall.point(...(i===33?[front-.05,paneEnd]:corner(i*Math.PI/64,radius-.05)),z+xiyuanStorey);
  for(let i=0;i<33;i++){
    const a=levels[0]+.84,b=5.06;
    face(glassPoint(i,a),glassPoint(i+1,a),glassPoint(i+1,b),glassPoint(i,b),0x07957f,46);
  }
  return {data:new Float32Array(out),glassStart,center:[20,43,base+3],r:72};
}

// Atlas of the planar signs, baked from the reference views.
let westPrints;
function westPrint(ctx,key,x,y,w,h){
  ctx.drawImage(westPrints,...westPrintRects[key],x,y,w,h);
}
function xiyuanSigns(g,size){
  g.save();
  g.scale(size/1024,size/1024);
  g.fillStyle='#362723';g.fillRect(0,0,1024,1024);
  g.textAlign='center';g.textBaseline='middle';
  function type(s,y,h,c){
    g.fillStyle=c;g.font='bold '+h+'px "Microsoft YaHei",sans-serif';
    g.fillText(s,512,y,969);
  }
  g.fillStyle='#f9fff7';g.fillRect(0,0,1024,285);
  g.fillStyle='#c5f250';
  for(const x of [-42,127,292]){
    g.beginPath();g.moveTo(x,0);g.lineTo(x+126,0);g.lineTo(x+224,283);g.lineTo(x+156,283);g.fill();
  }
  type('西园餐厅三楼',147,145,'#007b60');
  g.fillStyle='#e8e6dc';g.fillRect(0,310,1024,144);
  g.fillStyle='#f3dda2';g.fillRect(0,310,1024,144);type('西 园 一 楼　茶 餐 厅',385,105,'#a24438');
  g.fillStyle='#544035';g.fillRect(0,470,1024,545);
  for(let j=0;j<8;j++){
    const x=j%2?544:28,y=478+Math.floor(j/2)*95;
    g.fillStyle='#ffefdc';g.fillRect(x,y,450,77);
    g.fillStyle=['#9b3934','#48542c','#814138','#a7662d'][j%4];
    g.font='bold 56px "Microsoft YaHei",sans-serif';
    g.fillText(['蒸点','特色小炒','风味面食','烧腊饭','糖水','煲仔饭','铁板饭','鲜果茶'][j],x+225,y+39);
  }
  const labels=['湖侧楼梯','洗手池','男卫生间','女卫生间','一楼   1F','二楼   2F','三楼   3F','楼梯转角','露台入口','洗 手 台','男 厕','女 厕'];
  for(let j=0;j<labels.length;j++){
    const x=204*(j%5),y=860+54*Math.floor(j/5);
    g.fillStyle=j===3?'#983e46':j===2?'#254e7e':'#1e524f';
    if(j===1)g.fillStyle='#549fc8';
    if(j>=10)g.fillStyle='#f4ebe4';
    g.fillRect(x,y,204,54);
    g.font='bold 42px "Microsoft YaHei",sans-serif';g.fillStyle='#fff7df';
    if(j>=10)g.fillStyle='#b32d21';
    if(j===1)g.fillStyle='#17384a';
    g.fillText(labels[j],x+102,y+27,185);
  }
  g.fillStyle='#ffcb28';g.fillRect(408,968,616,56);
  g.fillStyle='#af251e';g.fillRect(408,1014,616,10);
  g.font='bold 39px KaiTi, SimSun, serif';
  g.fillText('西 园    二 楼 食 堂',605,993,365);
  g.font='bold 21px "Microsoft YaHei",sans-serif';
  g.fillText('早餐   中餐   晚餐   夜宵',895,993,226);
  if(westPrints)westPrint(g,'name',408,968,616,56);
  g.restore();
}
function westSign(out,pt,base,u,v,z,w,h,row){
  const dish=row-5,service=row-13,top=478+Math.floor(dish/2)*95;
  const start=862+54*Math.floor(service/5);
  const [a,b]=service>=0?[start,start+50]:dish>=0?[top,top+77]:[[5,282],[315,451],[478,840],[5,168],[310,450]][row];
  const p=(s,t)=>{
    const [x,y,h0]=pt(u+(s-.5)*w,v,z+t*h),[X,Y]=pt(0,1,0),[A,B]=pt(0,0,0);
    return [x,y,h0+base,.5*(row===25?(410+611*s)/1024:service>=0?(204*(service%5)+3+198*s)/1024:dish>=0?((dish%2?544:28)+450*s)/1024:.004+.992*s),(t?a:b)/2048,0,41/255,X-A,Y-B,0];
  };
  const count=row===25?28:1;
  for(let j=0;j<count;j++){
    const A=p(j/count,0),B=p((j+1)/count,0),C=p((j+1)/count,1),D=p(j/count,1);
    out.push(...A,...B,...C,...C,...D,...A);
  }
}
// One continuous band, shared by the stair bay and the recessed road arcade.
function buildWestArcade({frame,face,out}){
  const {box,lathe}=frame(roadWall.point),L=roadWall.length;
  const tile=0xf1ece3,pink=0xd68f80,steel=0x86999f;
  for(const [z,h,d,col] of [[4.08,.17,.35,steel],[4.25,.86,.33,tile],[5.11,.54,.34,pink],[5.65,.11,.45,tile]])
    box(L/2,0,z,L,d,h,col,40);
  box((L+12.55)/2,-1.39,4.09,L-12.55,3.04,.85,tile);
  box((12.55+6.213)/2,-.18,-.77,12.55-6.213,.36,5.03,tile,40);
  box(12.55,-1.49,-.57,.28,3,4.79,tile,40);
  box(L,-1.49,-.57,.28,3,4.79,tile,40);
  // Three flush clerestory lights above the street-facing stair enclosure.
  for(const t of [9.45]){
    box(t,.018,2.56,3.29,.093,1.17,steel);
    for(let j=-1;j<=1;j++)box(t+j*1.08,.077,2.62,1.026,.051,1.04,0x455e6b,6);
    box(t,.066,2.51,3.42,.23,.076,tile);
  }
  // Street photographs show flat tiled piers, tall split sashes and
  // condensers along the front. The road face is the zero offset throughout.
  mark('building',out.length,'临街 · 平墙与高窗');
  const pt=roadWall.point;
  for(let i=0;i<10;i++){
    const x=12.55+i*westBay,c=x+westBay/2,w=westBay-1.32;
    for(const d of [-1,1])box(c+d*(w/2+.33),-.15,-.65,.66,.30,4.74,tile,40);
    box(c,-.15,-.65,w,.3,1.897,tile,58);
    box(c,-.148,4.009,w,.29,.16,tile,40);
    box(c,-.012,1.209,w+.15,.234,.069,steel,45);
    for(let j=0;j<6;j++){
      const a=c+w*((j+.5)/6-.5);
      if(typeof hi==='function'){
        box(a,-.206,1.287,w/6-.042,.014,2.696,0x9a9f99,56);
        for(let j=-3;j<=3;j++)box(a+j*w/48,-.159,2.89,.013,.021,1.083,0xb0b4b2,45);
      }
      for(const [z,h] of [[1.287,1.532],[2.878,.516],[3.456,.525]])
        box(a,-.131,z,w/6-.043,.041,h,steel,49);
      box(a-w/12,-.083,1.25,.045,.085,2.791,steel,45);
    }
    box(c+w/2,-.083,1.25,.045,.085,2.791,steel,45);
    for(const z of [1.257,2.827,3.392,3.971])box(c,-.076,z,w,.123,.055,steel,45);
    box(c,-1.48,-.32,westBay,3.02,.36,0xc2b7ac);
    lathe(x+.34,.056,[[.781,.039],[5.59,.039]],tile,58,8);
    if(i%3===0)continue;
    // A grille and one or two fans sit within the projecting metal casing.
    const u=x-.17;
    for(let j=0;j<(i%3===1?2:1);j++){
      const h=.91+j*1.35;
      if(typeof hi==='function'){
        box(u,.284,h-.06,.946,.56,.061,steel,55);
        for(let n=0;n<2;n++)hi('ac',pt,u,.25,h+.057+n*.629);
        continue;
      }
      box(u,.25,h,.892,.428,1.23,tile);
      box(u,.468,h+.05,.825,.044,1.137,steel,45);
      box(u,.284,h-.06,.946,.56,.061,steel,55);
      for(const k of [-1,1]){
        const z=h+.614+.276*k;
        for(let n=0;n<20;n++){
          const ring=(i,r,d)=>pt(u+r*Math.sin(i*Math.PI/10),d,z+r*Math.cos(i*Math.PI/10));
          face(ring(n,.253,.497),ring(n+1,.253,.497),ring(n+1,0,.497),ring(n,0,.497),steel,55);
          if(n%5===0)face(ring(n,.044,.51),ring(n+1,.23,.51),ring(n+3,.19,.51),ring(n+1,.045,.51),tile,58);
        }
        for(let n=-5;n<=5;n++)box(u,.516,z+n*.045,2*Math.sqrt(.252**2-(n*.045)**2),.01,.012,steel,45);
      }
    }
  }
  // At the jamb the parking strip ends. The pedestrian edge continues
  // past it, leaving the return of the outside steps open to the plaza.
  mark('building',out.length,'场地 · 停车带、树池、盲道与车道');
  const {front,far,landing,outer,level,parking,treeRow,walk}=streetAccess;
  const start=far-.12,stop=L,span=stop-start,mid=(start+stop)/2;
  const strip=(a,b,l,r,z,c,k)=>box((a+b)/2,(l+r)/2,-.32,b-a,r-l,z+.32,c,k);
  strip(front,stop,0,parking,level,typeof hi==='function'?0xb1aba3:tile,typeof hi==='function'?56:43);
  const v11=typeof hi==='function';
  strip(front,stop,parking,walk,level,v11?0xb1aba3:steel,56);
  if(v11){
    // Raised verge past the carriageway, plus the yellow wheel line in curbside.jpg.
    strip(start,stop+3,12.74,14.52,.774,0xbebcb5,43);
    strip(start,stop+3,14.52,24.3,.634,0x647044,53);
    for(let t=front+1.12;t<stop-1;t+=5.3)hi('background',pt,t,15.97,.634);
    for(let t=front+.14;t<stop-1;t+=1.45){
      box(t+.714,parking,.781,.012,walk-parking,.003,0x888680);
    }
    for(let t=front+1.12;t<stop-1;){
      const next=t<4.31?Math.min(t+5.21,4.33):t+6.71;
      if(next>t+1.56)box((t+next)/2,treeRow,.785,next-t-1.56,.093,.006,0xe7b44e);
      t=next;
    }
  }
  strip(front,stop,walk,outer,level,tile,43);
  strip(start,front,landing,outer,level,tile,43);
  // The bottom end meets the inner kerb of the descending walk.
  // Close the return of the landing beside the last riser.
  if(landing<3.28)box(start-.021,(3.28+landing)/2,-.06,.042,3.28-landing,level+.06,tile,58);
  for(let i=0;i<8;i++){
    const t=front+.09+i*.244;
    tube3(face,pt,[front+.04,parking+t-front-.09,.952],[front+.04,parking+t-front+.154,.952],.046,i%2?steel:0xe3be55,55,10);
  }
  for(const d of [parking,parking+.976,parking+1.952])box(front+.04,d,.78,.07,.07,.18,steel,55);
  box(mid,5.914,.623,span,.172,.161,tile,58);
  box(mid,9.37,-.32,span,6.74,.963,v11?0x686965:steel,v11?51:55);
  box(mid,6.272,.643,span,.105,.009,tile);
  for(let x=start+.156;x<stop-.155;x+=.312){
    const f=Math.min(1,Math.max(0,(x-front)/3.35)),d=5.28-.40*f*f*(3-2*f);
    box(x,d,.781,.304,.321,.01,steel,45);
    for(const v of [-.105,-.035,.035,.105])box(x,d+v,.791,.276,.025,.012,tile,58);
  }
  for(let i=0;i<2;i++){
    const t=front+1.12+i*5.21;
    lathe(t,treeRow,[[.781,.58],[.793,.58],[.793,0]],0x594d3a,55,32);
  }
  for(let i=0;i<10;i++){
    const t=4.33+6.71*i;
    if(t>L-1)break;
    lathe(t,treeRow,[[.779,.68],[.79,.68],[.79,0]],v11?0x56402f:steel,55,36);
    if(v11)hi('fern',pt,t,treeRow,.791,i%3);
    if(!v11&&i<9)box(t+3.355,treeRow-.084,.783,5.18,.089,.009,tile);
    box(t,9.31,.644,2.73,.092,.011,tile);
    if(i<2)continue;
    for(let j=0;j<10;j++)tube3(face,pt,[t+j*.657,.691,.915],[t+(j+1)*.657,.691,.915],.044,v11?(j%2?0x31312c:0xe5b943):steel,j%2?55:58,10);
  }
  buildStreetParking({frame,face,out});
}
// Small silhouettes along the yellow line establish the scale of the
// parking strip. The wheel centres, rack, fork and bar share a local frame.
function buildStreetParking({frame,face,out}){
 mark('building',out.length,'临街 · 非机动车停车带');
 const dark=0x35383a,silver=0xaab1ae,paint=0xddd2bb;
 function cycle(t,d,angle,scooter,lake=false){
   const paints=lake?[0x4182a3,0x347393,0xdab24a,0x2e363a,0x8caba8,0x288fa7]:[0xe6d6bf,0xbfc4c4,0x313634,0xdedbd5,0x826195];
   const paint=typeof detailMode!=='undefined'&&detailMode?paints[Math.floor(Math.abs(Math.sin(7.26*t))*paints.length)%paints.length]:0xddd2bb;
   const c=Math.cos(angle),s=Math.sin(angle);
   const P=(x,y,z)=>lake?[t+c*x-s*y,d+s*x+c*y,z-4.991]:roadWall.point(t+c*x-s*y,d+s*x+c*y,.793+z);
   if(scooter&&typeof hi==='function'){hi(lake?'lakeBike':'bike',P);return}
   const {box}=frame(P);
   const rod=(a,b,r,col=silver,k=45)=>tube3(face,P,a,b,r,col,k,7);
   const rr=scooter?.223:.341,g=scooter?.039:.023;
   for(const dir of [-1,1]){
     const x=.531*dir;
     const tire=(i,j)=>{
       const a=i*Math.PI/14,b=j*Math.PI/3,r=rr-g+g*Math.cos(b);
       return P(x+r*Math.cos(a),g*Math.sin(b),rr+r*Math.sin(a));
     };
     for(let i=0;i<28;i++)for(let j=0;j<6;j++)
       face(tire(i,j),tire(i+1,j),tire(i+1,j+1),tire(i,j+1),dark,55);
     for(let j=0;j<12;j++){
       const a=j*Math.PI/6;
       rod([x,0,rr],[x+(rr-g)*Math.cos(a),0,rr+(rr-g)*Math.sin(a)],scooter?.009:.004);
     }
     rod([x,-.069,rr],[x,.069,rr],scooter?.095:.033,dark,55);
   }
   const fork=[.364,0,.712],hub=[-.531,0,rr],saddle=[-.205,0,.72],pedal=[-.064,0,.304];
   for(const side of [-.055,.055]){
     rod([.531,side,rr],fork,.017,dark,55);
     rod([-.531,side,rr],pedal,.015,dark,55);
   }
   rod(fork,[.292,0,1.06],.024,dark,55);
   rod([.292,-.31,1.064],[.292,.31,1.064],.017,dark,55);
   if(scooter){
     box(-.05,0,.206,.87,.309,.12,dark,55);
     box(-.358,0,.331,.525,.354,.298,paint,58);
     box(-.314,0,.625,.558,.332,.114,dark,55);
     box(.33,0,.392,.108,.327,.389,paint,58);
     box(.52,0,.844,.284,.362,.043,silver,45);
     for(const v of [-1,1]){
       box(.52,.174*v,.886,.29,.016,.141,silver,45);
       box(.52+.14*v,0,.886,.019,.357,.141,silver,45);
     }
     rod([.308,0,.987],[.392,0,.987],.069,paint,58);
     rod([-.55,0,.515],[-.636,0,.816],.02);
     box(-.64,0,.799,.064,.268,.135,paint,58);
   }else{
     for(const [a,b] of [[hub,saddle],[saddle,fork],[pedal,saddle],[pedal,fork]])
       rod(a,b,.024,dark,55);
     rod(saddle,[-.243,0,.887],.021);
     box(-.25,0,.858,.248,.139,.051,dark,55);
     rod([-.09,0,.297],[-.201,-.188,.012],.009,dark,55);
   }
 }
 for(const [i,x] of [-6.58,-5.69,-4.79,-3.85,-1.07,1.8,6.42,7.28,8.26,12.1,13.4,
   18.83,19.77,20.68,22.17,23.14,26.1,29.19,30.09,33.59,34.7,36.04,41.3,47.2,54.3,62.1].entries()){
   cycle(x,streetAccess.parking+.953+.094*Math.sin(i*1.5),-1.58+.25*Math.cos(i*.86),i%6<4);
 }
 cycle(15.57,2.33,-.22,false);
 cycle(26.85,3.12,.38,false);
 mark('building',out.length,'场地 · 湖侧两轮车');
 const kerb=frame((x,y,z)=>[x,y,z-4.99]);
 for(const [x,y,n,a] of [[-4.77,-5.53,5,1.31],[1.37,-5.97,3,1.63],[7.42,-6.28,8,1.52],[7.43,-8.34,8,-1.56],[16.49,-6.61,7,1.53],[25.55,-6.43,3,1.41],[34.32,-6.18,4,1.67],[40.47,-5.96,4,1.87],[17.36,-9.46,5,-1.46],[37.19,-9.41,12,-1.76],[47.39,-6.76,3,1.62]]){
   for(let i=0;i<n;i++)cycle(x+i*.829,y+.154*Math.sin(i+x),a+.144*Math.sin(5*i+y),i%5!==4,true);
   for(const r of [-1,1])kerb.box(x+(n-1)*.4145,y+r*1.077,.001,n*.829+.128,.046,.009,paint,57);
 }
}
function buildWestStairs({frame,face,out,base}){
  const pt=stairFrame.point,{box}=frame(pt),u=stairPortal;
  const wall=0x9a9088,stone=0xab8479,oak=0x48312d,chrome=0xb3bfc1;
  const {frontV:front,right:edgeR,recess,width,jamb,heel,backLeft}=stairFrame;
  const left=9.82,midX=(left+edgeR)/2,depth=front-stairFoot,center=(front+stairFoot)/2;
  const length=front+12.46,mid=(front-12.46)/2;
  box(edgeR-.135,mid,-.38,.27,length,5.4,0xe9e3d7,40);
  box(left+.162,mid,-.38,.324,length,5.4,0xefe9df,40);
  box(midX,-12.345,-.38,edgeR-left,.23,10.31,0xe9dfd3,40);
  box(midX,mid,7.94,edgeR-left,length,.24,0xebe5d9);
  box(midX,-10.23,-.07,edgeR-left,4.42,.065,0xb6a28e);
  box(midX,front-.11,3.34,edgeR-left,.22,4.61,0xefeae1,40);
  box(midX,center,-.29,edgeR-left,depth,.337,0xbda799);
  box(midX,center,3.12,edgeR-left,depth,.23,0xddd6c9);
  box(u,-3.84,3.088,.89,.23,.043,0xfff2d9,39);

  // Full-width stair block behind a square entrance. The masonry above
  // the lightbox rises uninterrupted past the end of the curving fascia.
  const portal=frame(stairFrame.face),half=width/2;
  const frontSlab=(z,col)=>face([...heel,z],[...jamb,z],[...survey.D,z],[...backLeft,z],col,40);
  for(const z of [.047,3.12,5.03,7.94,9.91,10.13,15.56])frontSlab(z,z===.047?0xbda799:0xe9e3d7);
  const rearWidth=Math.hypot(backLeft[0]-heel[0],backLeft[1]-heel[1]);
  // Continuous fixed strip on the street. The old opening closes flush
  // with the long wall, and the new opening is on the adjacent return.
  const entry=frame(stairFrame.arrival);
  portal.box(0,-.115,-.23,width,.23,.89,wall,40);
  for(let i=0;i<4;i++){
    const x=-half+(i+.5)*width/4;
    portal.box(x,-.091,.66,width/4,.025,3.18,0x506471,49);
  }
  for(let i=0;i<=4;i++)
    portal.box((i-2)*(width-.112)/4,-.056,.66,.112,.112,3.18,chrome,45);
  for(const z of [.66,2.69,3.155,3.779])
    portal.box(0,-.064,z,width,.128,.061,chrome,45);
  portal.box(-half+rearWidth/2,-recess+.102,-.23,rearWidth,.204,4.07,0xe9dfd3,40);
  mark('building',out.length,'三楼入口 · 梯塔分色墙面');
  const halfBay=.96,sill=10.29,cap=14.08;
  for(const [z,h,col] of [[3.84,.16,0xd68f80],[4,1.22,0xf7eee7],[5.22,2.88,0xd68f80],
    [8.1,1.47,0xf7eee7],[9.57,cap-9.57,0xd68f80],[cap,15.56-cap,0xf7eee7]]){
    const band=col===0xd68f80?58:40;
    portal.box(0,-.11,z,width,.22,h,col,band);
    // The short face above the sign looks into the plaza. Leave the
    // centre open for the deep tiled reveal and its two projecting hoods.
    if(z===9.57){
      entry.box(-.11,-.115,z,recess-.22,.23,sill-z,col,band);
      for(const s of [-1,1]){
        const end=recess/2-(s>0?.22:0);
        entry.box(s*(end+halfBay)/2,-.115,sill,end-halfBay,.23,z+h-sill,col,band);
      }
    }else entry.box(-.11,-.115,z,recess-.22,.23,h,col,band);
    portal.box(-half+.23+(rearWidth-.23)/2,-recess+.11,z,rearWidth-.23,.22,h,col,40);
  }
  mark('building',out.length,'三楼入口正上方 · 双层弧檐与凹槽');
  {
    const at=stairFrame.arrival,rose=0xcd847a,tile=0xf2efe7,shade=0x695e58;
    const depth=.34,base=sill;
    entry.box(0,-depth-.06,base,halfBay*2+.18,.12,cap-base,rose,56);
    for(const s of [-1,1])entry.box(s*(halfBay+.045),-(depth+.23)/2,base,.09,depth-.23,cap-base,rose,56);
    entry.box(0,-depth/2,base-.06,2*halfBay,depth,.075,rose,58);
    // Broad, round-ended vertical tile rib in the centre of the reveal.
    entry.box(0,-.171,base+.019,.306,.344,cap-base-.019,tile,40);
    entry.lathe(0,0,[[base+.019,0],[base+.019,.158],[cap,.158],[cap,0]],tile,40,40);
    // Sweep a stepped fascia with a recessed shadow line and a thin cap.
    // The back of each solid spans the reveal and ties into both cheeks.
    const N=64;
    for(const level of [11.82,13.89]){
      const rim=(i,r,z)=>at(r*Math.cos(i*Math.PI/N),.71*r*Math.sin(i*Math.PI/N),level+z);
      const section=[[1.18,0,tile],[1.18,.083,tile],[1.125,.083,shade],
        [1.125,.14,shade],[1.178,.14,tile],[1.178,.26,tile],
        [1.216,.26,tile],[1.216,.305,tile]];
      for(let i=0;i<N;i++){
        for(let j=1;j<section.length;j++){
          const [r,z,c]=section[j-1],[R,Z]=section[j];
          face(rim(i,r,z),rim(i+1,r,z),rim(i+1,R,Z),rim(i,R,Z),c,c===shade?55:40);
        }
        const bottom=at(0,0,level),top=at(0,0,level+.305);
        face(bottom,rim(i+1,1.18,0),rim(i,1.18,0),bottom,tile,40);
        face(top,rim(i,1.216,.305),rim(i+1,1.216,.305),top,tile,40);
      }
      entry.box(0,-depth/2,level,halfBay*2,depth,.305,tile,40);
    }
  }
  mark('building',out.length,'广场 · 三楼入口门框');
  // The structural jambs, masonry and lintel end at the same plane.
  const ink=0x272827;
  entry.box(-recess/2+.204,-.4,-.21,.408,.8,2.675,ink,45);
  entry.box(-recess/2+.429,-.315,.03,.047,.63,2.48,chrome,45);
  // Solid, dark-clad support directly under the right-hand end of the lightbox.
  const postWidth=.815,postU=(recess-postWidth)/2;
  entry.box(postU,-.372,-.21,postWidth,.866,2.675,0x232522,55);
  entry.box(postU,-.372,.049,postWidth+.034,.904,.103,0x30302f,45);
  entry.box(postU,-.391,2.377,postWidth+.027,.921,.088,0x191c1d,55);
  for(const t of [-1,1])entry.box(postU+t*(postWidth/2-.018),.066,.152,.019,.015,2.225,ink,45);
  stairArrival({frame,face,out});
  // Two level returns at opposite ends. No partition between flights.
  const rise=xiyuanStorey/30;
  const landing=(u,v,w,d,n)=>{
    box(u,v,-.31,w,d,.31+n*rise,stone);
    box(u,v,n*rise,w,d,.03,0xc4a491);
  };
  landing(u,-9.06,2*stairWidth,2.12,10);
  // This return is a thin slab over the entrance vestibule.
  const landingFace=frame((s,v,h)=>stairFrame.point(s,v-Math.max(0,s-13.85)*Math.max(0,(v+5)/1.52)*.79,h));
  landingFace.box((stairMiddle+stairReturn)/2,-4.24,3.12,2*stairWidth,1.52,20*rise-3.09,stone);
  box(midX,-10.16,4.72,edgeR-left,4.32,.304,0xc4a491,43);
  box(u,-10.224,-.07,4.55,.22,4.79,0xe6ded2,40);
  box(stairMiddle,-4.958,.04,2.165,.083,3.09,0xe3dcd5,40);
  box(stairMiddle,-8.07,5.03,2.16,.075,.81,0xe1d6c3);
  box(stairMiddle,-8.07,5.84,2.23,.104,.062,oak);
  for(const q of stairRuns){
    const p=(s,t,z)=>[q.u+q.du*t+q.dv*s,q.v+q.dv*t-q.du*s,z];
    const local=(s,t,z)=>pt(...p(s,t,z));
    const tools=frame(local);
    for(let j=0;j<q.n;j++){
      const z=rise*(q.start+j+1),t=(j+.5)*.30;
      tools.box(0,t,z-.36,q.width,.30,.36,j%2?stone:0xb68e82);
      tools.box(0,t-.123,z,q.width,.054,.013,0xdac9bf);
      for(const v of [-.138,-.125,-.112])tools.box(0,t+v,z+.013,q.width-.06,.005,.003,0x645451);
      for(const s of [-1,1])tools.box(s*(q.width*.5-.078),t,z+.002,.111,.128,.012,chrome,45);
      for(const d of [-1,1]){
        const a=d*(q.width/2-.078);
        if(j%2===0)tools.box(a,t,z,.047,.053,.91,chrome);
        const bar=(k,h)=>local(a,k*.3,(q.start+k)*rise+h);
        for(const h of [.46,.98]){
          face(bar(j,h),bar(j+1,h),bar(j+1,h+.057),bar(j,h+.057),h>.5?oak:chrome);
          const end=(k,r)=>local(a+r,k*.3,(q.start+k)*rise+h+.057);
          face(end(j,-.035),end(j,.035),end(j+1,.035),end(j+1,-.035),h>.5?oak:chrome);
        }
      }
    }
    // Soft wall lighting keeps the two turns legible under the shared roof.
    box(q.u+q.du*q.n*.15,q.v+q.dv*q.n*.15,7.40,.37,.81,.054,0xfff4ce);
  }
  box(14.635,-6.25,.02,.135,4.22,7.9,0xe6ded2,40);
  // Five bowls, exposed waste and a real opening through the road wall.
  mark("building",out.length,"三层洗手台与出口");
  const washPt=(x,y,z)=>pt(14.57-y,-10.313+x,5.03+z);
  const wash=frame(washPt),china=0xfffef7,counter=0x494747,aluminium=0x42525a;
  wash.box(0,-.187,.002,3.89,.397,1.004,0xd0cec2,40);
  wash.box(0,-.151,.953,3.84,.53,.083,0xf6f3ec);
  wash.box(0,-.18,2.768,3.84,.415,1.391,china,40);
  for(let j=0;j<5;j++)wash.box(-1.85+j*.925,-.116,1.012,.052,.164,1.803,aluminium,45);
  for(const z of [1.025,2.025,2.397,2.762])wash.box(0,-.112,z,3.748,.137,.044,aluminium,45);
  for(let j=0;j<4;j++){
    wash.box(-1.3875+j*.925,-.129,1.046,.875,.019,1.706,china,59);
    wash.box(-1.385+j*.925,-.019,1.535,.023,.048,.12,aluminium,55);
  }
  for(const s of [-1,1])wash.box(s*1.967,-.158,.03,.201,.462,4.168,china);
  wash.box(0,.03,2.863,1.46,.093,.089,china,57);
  wash.box(0,.034,.54,3.728,.168,.396,china);
  wash.box(0,.691,.661,3.69,.048,.199,counter,55);
  wash.box(0,.702,.643,3.701,.029,.019,chrome,45);
  for(const s of [-1,1])wash.box(s*1.827,.4,.662,.04,.572,.198,counter,55);
  tube3(face,washPt,[-1.88,.205,.179],[1.887,.205,.179],.057,chrome,45,12);
  wash.lathe(-1.803,.145,[[.03,.04],[2.895,.04]],china,45,10);
  wash.box(-1.866,2.61,.019,.25,.42,1.06,china);
  wash.box(-1.728,2.61,.131,.043,.392,.875,stone,45);
  wash.box(-1.886,1.466,2.079,.17,.38,.241,china,58);
  wash.box(-1.906,1.466,2.308,.05,.04,.619,chrome,45);
  for(let i=0;i<5;i++){
    const a=(i-2)*.738;
    const rim=(j,r,z)=>{
      const t=j*Math.PI/16;
      return washPt(a+.295*r*Math.cos(t),.444+.219*r*Math.sin(t),z);
    };
    // Parameterise the rectangle in four equal sides so neighbouring
    // patches meet at the exact same corners.
    const outer=j=>{
      const t=j*Math.PI/16,c=Math.cos(t),s=Math.sin(t),k=Math.max(Math.abs(c),Math.abs(s));
      return washPt(a+.369*c/k,.4175+.2975*s/k,.86);
    };
    const rings=[[1,.86],[.975,.879],[.898,.879],[.87,.863],[.822,.809],[.67,.748],[.35,.719],[0,.709]];
    for(let j=0;j<32;j++){
      face(outer(j),outer(j+1),rim(j+1,1,.86),rim(j,1,.86),counter,55);
      for(let k=1;k<rings.length;k++){
        const a=rings[k-1],b=rings[k];
        face(rim(j,...a),rim(j+1,...a),rim(j+1,...b),rim(j,...b),k>4?0xc3ccca:k>3?0xe2e6df:china);
      }
    }
    wash.lathe(a,.444,[[.712,.033],[.717,.033],[.717,0]],0x4a5558,45);
    for(let t=0;t<8;t++){
      const r=t*Math.PI/4;
      wash.lathe(a+.021*Math.cos(r),.444+.021*Math.sin(r),[[.717,.004],[.719,.004],[.719,0]],0x1f2729,45,6);
    }
    wash.lathe(a,.183,[[.858,.041],[.878,.036],[.888,.022],[1.039,.022],[1.052,0]],0x677780,45);
    wash.box(a,.259,1.005,.044,.191,.034,chrome,45);
    wash.lathe(a,.339,[[.966,.018],[.977,.021],[.995,.021]],0xa4acae,45,12);
    wash.lathe(a,.183,[[1.057,.009],[1.062,.009],[1.062,0]],0x4e7ba6,45,10);
    wash.box(a,.34,.978,.042,.038,.052,0x657077,45);
    wash.box(a,.204,1.044,.036,.105,.016,chrome,45);
    wash.lathe(a,.444,[[.187,.04],[.243,.04],[.243,.029],[.663,.029],[.665,.052],[.707,.052]],0xb2baba,45,12);
    wash.box(a,.331,.198,.068,.256,.068,0xb4bebb,45);
  }
  for(const a of [-.94,.45]){
    wash.lathe(a,.176,[[.86,.049],[1.019,.049],[1.055,.024],[1.081,.022]],china,58);
    wash.box(a,.201,1.073,.036,.082,.017,chrome,45);
  }
  for(const a of [11.23,13.39])box(a,-11.14,7.893,1.03,.19,.055,0xfff4ce,39);
  for(const [x,y,z,dir] of [[stairWest,-10.08,10*rise+1.45,1],[stairMiddle,-3.62,20*rise+1.44,-1],[stairReturn,-12.19,6.52,-1]]){
    const panelPt=(s,d,h)=>pt(x+s,y+(y===-3.62?-1:1)*d,z+h);
    const panel=frame(panelPt);
    panel.box(0,0,-.33,1.56,.09,.66,0x245b50);
    panel.box(-.11*dir,.057,-.042,.85,.026,.084,0xf8e8bd);
    face(panelPt(.59*dir,.072,0),panelPt(.22*dir,.072,.22),panelPt(.22*dir,.072,-.22),panelPt(.59*dir,.072,0),0xf8e8bd);
  }
  box(stairMiddle,-3.62,3.34,.066,.058,1.24,chrome);
}
// Third floor. The opaque street wing, sliding doors and open court
// use the same construction grid as the two stairs.
// The aerial photo establishes the two utility huts and the exhaust bank,
// but not the exact equipment count. Work in metres above the main slab.
function buildRoofPlant({frame,face,out}){
  mark('building',out.length,'屋面设备间与排烟管 · 估位');
  const pt=(x,y,h)=>[x,y,10.13+h],{box,lathe}=frame(pt);
  const aluminum=0xb5b7b5,dark=0x4a5256,pink=0xd39489,cream=0xe4e1d8;
  for(const [x,y,w,d,h,c] of [[-9.28,51.4,9.4,7.35,3.24,cream],[24.1,47.2,6.8,6.12,3.5,cream]]){

    box(x,y,0,w,d,h,c,40);
    box(x,y,h-.64,w+.1,d+.12,.45,cream,40);
    box(x,y,h,w+.38,d+.38,.21,cream);
    box(x,y,h+.21,w-.42,d-.42,.035,0x84817e);
    for(const s of [-1,1])box(x,y+s*d/2,h+.21,w+.31,.18,.18,cream);
    for(const s of [-1,1])box(x+s*w/2,y,h+.21,.18,d,.18,cream);
    box(x-w/2-.045,y-.94,.06,.14,1.43,2.33,aluminum,45);
    box(x-w/2-.125,y-.94,.16,.026,1.22,2.22,dark);
    for(let i=0;i<14;i++)box(x-w/2-.16,y-.94,.22+i*.14,.052,1.16,.046,0x929994,45);
    for(const s of [-1,1]){
      box(x+s*1.39,y-d/2-.031,.8,2.13,.085,1.36,dark);
      for(let i=0;i<12;i++)box(x+s*1.39,y-d/2-.095,.86+i*.106,2.16,.084,.049,aluminum,45);
    }
  }
  // The stair head shares the side walls' axes and sits inside the copings.
  mark('building',out.length,'临街楼梯间上盖');
  {
    const {l,r,back,front,high}=roofHead,u=(l+r)/2,v=(back+front)/2,w=r-l,d=front-back;
    const {box:b}=frame((x,y,h)=>stairFrame.point(x,y,10.13+h));
    b(u,v,0,w,d,high,pink,40);
    // The mast seen left of the tower is supported by the main roof,
    // clear of the open terrace and of the stair-head coping.
    const x=l-3.88,y=back-1.89;
    const aerial=frame(stairFrame.point);
    const brace=(a,b,r)=>tube3(face,stairFrame.point,a,b,r,aluminum,45,10);
    // Slender support rails and two vertically spaced antenna groups.
    for(const z of [11.02,13.26,15.24,17.51,20.14])
      brace([x-.26,y+.116,z],[x,y,z],.023);
    for(const s of [-1,1]){
      brace([x+s*.47,y,16.66],[x+s*.47,y,19.41],.02);
      for(const z of [17.32,18.79])brace([x,y,z],[x+s*.47,y,z],.018);
    }
    aerial.box(x,y,10.13,.804,.804,.264,cream,40);
    aerial.lathe(x,y,[[10.39,.249],[10.51,.249],[10.52,.09],[20.94,.068],[20.95,.043],[21.38,.034],[21.38,0]],aluminum,45,20);
    for(let j=0;j<3;j++){
      const a=j*2*Math.PI/3,c=Math.cos(a),s=Math.sin(a);
      const pt=(r,z)=>[x+r*c,y+r*s,z];
      brace(pt(.084,13.97),pt(1.41,10.21),.031);
      aerial.box(...pt(1.41,10.13),.32,.32,.134,cream,40);
      for(const h of [14.6,19.32]){
        for(const z of [h+.16,h+1.07])brace(pt(.049,z),pt(.428,z),.028);
        aerial.box(...pt(.428,h),.12,.268,1.247,0xd3d5cc,58,a);
        aerial.box(...pt(.263,h+.36),.156,.216,.46,aluminum,45,a);
      }
    }
    for(let i=0;i<2;i++)brace([x-.258,y+i*.243,10.39],[x-.258,y+i*.243,20.63],.016);
    for(let i=0;i<32;i++)brace([x-.258,y,10.66+i*.318],[x-.258,y+.243,10.66+i*.318],.014);
    b(u,v,3.95,w+.033,d+.033,high-4.43,0xf1eae0,40);
    b(u,v,high-.48,w+.04,d+.04,.34,cream,40);
    b(u,v,high-.14,w+.21,d+.21,.16,0xf6f1e6);
    b(u,v,high+.017,w-.145,d-.145,.047,0x888380,47);
    for(const s of [-1,1]){
      b(u+s*(w/2-.055),v,high,.15,d,.25,cream,40);
      b(u,v+s*(d/2-.055),high,w,.15,.25,cream,40);
      b(u+s*(w/2-.055),v,high+.25,.197,d+.1,.055,aluminum,45);
      b(u,v+s*(d/2-.055),high+.25,w+.08,.194,.055,aluminum,45);
    }
    // Keep the solid pink return facing the terrace and the grille at the back.
    b(u,back-.051,1.21,1.32,.119,1.84,dark);
    for(let i=0;i<13;i++)b(u,back-.135,1.256+.137*i,1.24,.081,.039,aluminum,45);
  }
  mark('building',out.length,'主屋面风管与散热器');

  function duct(x,y,X,Y,z,w,h){
    const length=Math.hypot(X-x,Y-y),a=Math.atan2(Y-y,X-x);
    box((x+X)/2,(y+Y)/2,z,length,w,h,aluminum,45,a);
    const N=Math.ceil(length/1.44);
    for(let i=0;i<=N;i++){
      const u=x+(X-x)*i/N,v=y+(Y-y)*i/N;
      box(u,v,z-.035,.059,w+.074,h+.07,0x7e8686,45,a);
      if(i%3===0)box(u,v,0,.216,w+.26,z,0x878683,0,a);
    }
  }
  for(const [x,y,w] of [[-8,40,6.28],[5,43,9.5],[18,40.7,7.15],[29.3,39.08,5.94]]){
    box(x,y,.01,w+1.33,3.34,.245,0xb1ada4);
    box(x,y,.255,w,2.54,1.58,0x818584,45);
    for(const s of [-1,1])for(let k=0;k<9;k++)
      box(x,y+s*1.292,.45+k*.14,w-.18,.106,.053,0x424a4e,45);
    const N=Math.floor(w/2.2);
    for(let i=0;i<N;i++){
      const u=x+w*((i+.5)/N-.5);
      lathe(u,y,[[1.83,1],[2.18,.91],[2.19,.826],[2.19,0]],dark,45,24);
      for(let t=-4;t<=4;t++)box(u+.177*t,y,2.2,.037,1.65-t*t*.056,.041,aluminum,45);
    }
    duct(x,y+1.26,x,y+4.63,.71,1.39,1.08);
    box(x,y+4.6,0,1.47,1.41,1.81,aluminum,45);
    duct(x,y-1.25,x-1.12,y-5.23,.47,1.18,.94);
    box(x-1.12,y-5.34,0,1.49,1.49,1.42,aluminum,45);
    for(let j=0;j<3;j++){
      const u=x+(j-1)*1.26;
      box(u,y-7.26,.04,1.03,.63,1.19,cream);
      box(u,y-7.59,.23,.89,.043,.85,dark);
      for(let k=0;k<9;k++)box(u,y-7.62,.25+.089*k,.89,.036,.017,aluminum);
    }
  }
  duct(-4.61,51.39,4.6,51.39,.55,1.18,1.03);
  duct(4.61,51.88,4.61,47.4,.55,1.17,1.03);
  duct(17.95,45.23,20.85,45.23,.7,1.35,1.06);
  for(const [x,y] of [[-9,62],[6.24,67],[17.92,48.52],[18.56,32.34],[36.18,34.36]]){
    box(x,y,.025,1.78,2.64,.42,cream);
    box(x,y,.455,1.52,2.36,.11,dark);
    for(let i=-4;i<=4;i++)box(x,y+i*.25,.571,1.56,.071,.034,aluminum);
  }
  for(const [x,y] of [[-12,47.95],[21.55,46.73]]){
    lathe(x,y,[[3.52,.084],[7.01,.051],[7.12,0]],dark,45);
    for(const h of [5.7,6.35])box(x,y,h,.081,1.08,.064,aluminum,45);
  }
}

function westCanopyHeight(y){
  return 3.22+.046*(y-westHall.shelter.front);
}
// Crossbars ride on three sloping rails. The cloth hanging between them
// forms deeper folds as the bars stack at the building end.
function westCanopyMesh(extension){
  const {rails,front,back}=westHall.shelter;
  const base=xiyuanStorey;
  const {out,face,frame}=xiyuanGeometry(base);
  const {box}=frame(westHall.point);
  const n=18,width=rails[2]-rails[0],full=(back-front)/n;
  const pitch=.103+extension*(full-.103),sag=Math.sqrt(.006+(full*full-pitch*pitch)*.236);
  for(let i=0;i<=n;i++){
    const v=back-i*pitch;
    box(rails[1],v,westCanopyHeight(v)+.018,width+.16,.059,.069,0x63736e);
    if(i===n){
      box(rails[1],v,westCanopyHeight(v)-.128,width+.18,.063,.19,0xc69260);
      box(rails[1],v,westCanopyHeight(v)-.139,width+.22,.07,.035,0x594f47);
      break;
    }
    const cloth=(x,t)=>{
      const y=v-pitch*t,f=1-Math.abs(2*t-1);
      return westHall.point(x,y,westCanopyHeight(y)+.092-sag*(f*(1.24-.24*f)));
    };
    for(let k=0;k<4;k++){
      const a=k*.25,b=a+.25;
      for(let m=0;m<2;m++){
        const l=rails[m]+.012,r=rails[m+1]-.012;
        face(cloth(l+.105,a),cloth(l+.105,b),cloth(r-.105,b),cloth(r-.105,a),k<2?0xf4e8cf:0xe6d6b8);
        for(const x of [l,r-.105])face(cloth(x,a),cloth(x,b),cloth(x+.105,b),cloth(x+.105,a),0xbe8557);
      }
    }
  }
  return new Float32Array(out);
}

function buildUpperHall({frame,face,tri,out,base}){
  const hall=westHall,pt=(x,y,z)=>hall.point(x,y,z+xiyuanStorey);
  const {box,lathe}=frame(pt),D=upperDoor;
  const tile=0xf1ede0,rose=0xdb9586,iron=0x343b38,white=0xfffae9,walnut=0x654236;
  const wall=(l,r,z,h,c,depth=.31,offset=0,k=40)=>box((l+r)/2,D+offset,z,r-l,depth,h,c,k);
  // Flush masonry returns to the pink tower. Standing on the deck,
  // the shopfront is to the left and the lakeside parapet to the right.
  wall(hall.ring[0][0],-10.2,0,5.14,tile);
  wall(-10.2,10,3.6,1.54,tile);
  wall(hall.ring[0][0],10,4.37,.69,rose,.32,-.09);
  wall(hall.ring[0][0],10,5.06,.66,tile,.38);
  wall(hall.ring[0][0],10,5.72,.12,0xb3a99e,.48);
  wall(-10.2,10,3.61,.13,iron,.24,-.07);
  wall(-10.2,10,4.05,.058,white,.21,-.18);
  const [a,b]=hall.exits;
  for(const [l,r] of [[-10.2,a-1.32],[a+1.32,b-1.32],[b+1.32,10]]){
    // Sliding leaves stack beside the openings. The frames have depth;
    // the panes are shaded against the actual dining room behind them.
    const count=Math.ceil((r-l)/1.49);
    for(let i=0;i<=count;i++){
      const x=l+(r-l)*i/count;
      box(x,D,.04,.075,.154,3.61,iron,55);
      box(x-.022,D-.078,.04,.014,.01,3.58,0x84938e);
    }
    wall(l,r,.08,3.52,iron,.016,0,59);
    for(const z of [.08,1.17,2.91])wall(l,r,z,.054,iron,.11,0,55);
  }
  for(const x of hall.exits){
    wall(x-1.32,x+1.32,2.86,.15,iron,.23,0,0);
    wall(x-1.32,x+1.32,.05,.015,0x909898,.27,0,0);
    for(const s of [-1,1]){
      const u=x+1.47*s;
      box(u,D-.15,.06,.076,.077,2.84,0x525a5a);
      box(u,D-.26,.94,.036,.049,.67,0xddc9a2);
      for(const z of [.95,1.56])box(u,D-.196,z,.041,.14,.04,0xc8b995);
    }
  }
  for(const x of [-10.1,-2,4.75,9.9]){
    box(x,D-.09,.05,.38,.52,4.32,tile,40);
    box(x,D-.431,3.03,.53,.17,.23,0x657378);
    box(x,D-.526,3.07,.42,.039,.13,0xe8f2f1,39);
  }
  // Stone apron between the timber and the glass.
  box(-.1,D-1.1,.025,20.24,2.22,.027,0xece7d4,43);
  box(-4.16,lakeEdge,.03,12.45,.25,.95,tile,40);
  for(let i=0;i<14;i++){
    box(-5.12,lakeEdge+.21,.23+i*.132,8.2,.135,.119,i%4?0xdeaf43:0xe0b84f);
    box(-.15,lakeEdge+.21,.23+i*.132,1.69,.135,.119,0xa75a46);
  }
  for(const x of [-9.18,-5,-1,.69])box(x,lakeEdge+.15,.05,.105,.16,2.04,iron);
  box(-4.24,lakeEdge+.17,2.074,10.01,.23,.062,walnut);
  // The timber screen is backed by a low band of cladding on the lake side.
  box(-4.24,lakeEdge+.068,1.015,9.98,.119,1.057,tile,40);
  westSign(out,(u,v,z)=>pt(u,-v,z),base,-4.38,-lakeEdge+.035,1.175,4.34,.734,3);
  // Ferns and the little blue return trolley in front of the windows.
  function pot(x,y,z,w){
    lathe(x,y,[[z,.6*w],[z+.87*w,w],[z+w,.94*w],[z+w,0]],0xbda38a,0,9);
    for(let j=0;j<18;j++){
      const t=2.4*j,r=w*(1+j%4*.27),h=w*(1.7+j%5*.39);
      const leaf=(a,b,c)=>pt(x+a*Math.cos(t+b),y+a*Math.sin(t+b),z+c);
      face(leaf(0,0,w),leaf(.56*r,-.33,h),leaf(r,0,h-.38*w),leaf(.58*r,.26,h+.09*w),
        [0x417445,0x8ca448,0x547e3f,0x38643d][j%4]);
    }
  }
  for(const x of [-9.42,2.4,9.15])pot(x,D-.63,.05,.36);
  for(const s of [-1,1]){
    box(-.8+s*.302,D-.7,.29,.59,.68,.41,0x227cc4);
    box(-.8+s*.302,D-.7,.68,.61,.71,.06,0x4d9ed6);
    for(const t of [-1,1])box(-.8+s*.51,D-.7+t*.27,.055,.13,.078,.17,iron);
  }
  box(-.8,D-.7,.21,1.3,.74,.094,0x838f8d);
  box(-1.42,D-.7,.25,.062,.7,.77,0xa6b4b4);
  const enamel=0x314646,wood=[0xc58750,0xcf9255,0xb57943,0xcf9157,0xc08347];
  // Communal tables with individual slatted chairs under the folding roof.
  for(const [x,y,w] of hall.communal){
    for(let i=-2;i<=2;i++)box(x,y+i*.182,.736,w,.177,.065,wood[i+2]);
    for(const j of [-1,1])box(x,y+j*.32,.687,w-.16,.054,.087,enamel);
    for(let j=-2;j<=2;j++){
      const u=x+(w-.57)*j/4;
      box(u,y,.717,.064,.865,.052,enamel);
      box(u,y,.092,.085,.785,.057,enamel);
      for(const s of [-1,1])box(u,y+s*.321,.044,.064,.067,.687,enamel);
      if(j>-2&&j<2)box(u,y,.801,.16,.267,.102,0xede4cf);
    }
  }
  for(const [x,y,side] of hall.seats){
    for(let j=-2;j<=2;j++)box(x,y+.083*j,.445,.44,.078,.048,wood[1+(j+2)%3]);
    for(const s of [-1,1])for(const t of [-1,1])
      lathe(x+.17*s,y+.155*t,[[.493,.0065],[.495,.0065],[.495,0]],iron,45,6);
    box(x,y,.395,.396,.385,.05,enamel);
    for(const s of [-1,1]){
      const a=x+s*.174;
      box(a,y-side*.159,.043,.034,.036,.356,enamel,45);
      box(a,y+side*.204,.043,.034,.036,.91,enamel,45);
      box(a,y,.162,.032,.395,.031,enamel);
    }
    for(let j=-3;j<=3;j++)box(x+j*.052,y+side*.191,.635,.043,.035,.284,wood[2],56);
    for(const h of [.619,.918])box(x,y+side*.191,h,.445,.044,.045,enamel,45);
    for(const s of [-1,1]){
      box(x+s*.201,y,.653,.041,.446,.038,enamel,45);
      box(x+s*.201,y-side*.165,.434,.031,.032,.229,enamel,45);
    }
  }
  // Fixed parts of the folding awning. The fabric and moving bows are
  // a separate dynamic mesh so that only they change during travel.
  const {rails,front,back}=hall.shelter;
  for(const x of rails){
    for(const y of [front,back]){
      const h=westCanopyHeight(y);
      lathe(x,y,[[.04,.091],[h-.04,.091]],iron,55,12);
      box(x,y,.035,.23,.23,.169,0x69706c);
      box(x,y,h-.16,.171,.174,.184,0x465451);
    }
    for(const s of [-1,1]){
      const edge=(y,d,z)=>pt(x+d,y,westCanopyHeight(y)+z);
      const a=s*.062;
      face(edge(front,a,-.135),edge(back,a,-.135),edge(back,a,.034),edge(front,a,.034),0x72827e);
      for(const z of [-.135,.034])face(edge(front,0,z),edge(front,a,z),edge(back,a,z),edge(back,0,z),0xa8b5af);
    }
  }
  for(const y of [front,back])box(rails[1],y,westCanopyHeight(y)-.176,rails[2]-rails[0]+.18,.137,.124,0x536360);
  // Round cafe tables and open slatted chairs. A clear cross aisle
  // beside the glass connects both openings to the far parasols.
  for(const [x,y] of hall.outside){
    lathe(x,y,[[.04,.29],[.10,.29],[.132,.059],[.75,.059],[.75,.57],[.81,.57],[.81,0]],iron,0,12);
    lathe(x,y,[[.812,.54],[.812,0]],0x605d50,0,12);
    for(let j=0;j<4;j++){
      const a=Math.PI*j/2+.23*Math.sin(5*x+j*4+y),cs=Math.cos(a),sn=Math.sin(a);
      const seat=(r,s,z,w,d,h,c=iron)=>box(x+r*cs-s*sn,y+r*sn+s*cs,z,w,d,h,c,0,a);
      seat(.814,0,.472,.45,.462,.045);
      for(const s of [-.205,.205]){
        seat(.638,s,.04,.031,.031,.63);
        seat(1.014,s,.04,.032,.032,.94);
        seat(.826,s,.663,.411,.032,.033);
      }
      for(let n=0;n<4;n++)seat(1.027-.017*n,0,.746+n*.071,.031,.401,.045,0x384641);
    }
  }
  mark('building',out.length,'东端绿篷与圆形顶篷 · 照片估位');
  // Café tables share the two large shelters visible in the aerial.
  const edge=(i,k,z)=>pt(31.4+k*Math.cos(i*Math.PI/24),13.85+k*Math.sin(i*Math.PI/24),z);
  for(let i=0;i<48;i++){
    const r=7.2;
    tri(pt(31.4,13.85,4.14),edge(i,r,3.46),edge(i+1,r,3.46),i%3?0xeee3d5:0xe7d9c8);
    face(edge(i,r,3.46),edge(i+1,r,3.46),edge(i+1,r,3.284),edge(i,r,3.284),0xd2bfa6);
    if(i%6===0){
      const [u,v]=edge(i,r-.14,0);
      lathe(u,v,[[.04,.086],[3.44,.086],[3.44,0]],iron,45,10);
      face(edge(i,.1,4.1),edge(i,r,3.45),edge(i,r,3.33),edge(i,.1,3.97),iron);
    }
  }
  lathe(31.4,13.85,[[4.08,.56],[4.17,.56],[4.21,0]],tile);
  const corner=(i,j)=>pt(37.04+13.65*i,10.25+6.28*i+(12.88-6.04*i)*j,3.57+.546*Math.sin(Math.PI*j));
  for(let i=0;i<8;i++)for(let j=0;j<8;j++){
    const u=i/8,v=j/8;
    face(corner(u,v),corner(u+.125,v),corner(u+.125,v+.125),corner(u,v+.125),[0x386a55,0x3d705a,0x41735e][i%3]);
    if(j===0||j===7){
      const a=corner(u,j===0?0:1),b=corner(u+.125,j===0?0:1);
      face(a,b,[b[0],b[1],b[2]-.135],[a[0],a[1],a[2]-.135],0x315449);
    }
  }
  for(const i of [0,.5,1])for(const j of [0,1]){
    const [u,v]=corner(i,j);
    lathe(u,v,[[.045,.066],[3.57,.066],[3.57,0]],0x414e46,45,10);
  }
  const rail=0x8d9999;
  const beam=(a,b,z,d,h,color)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1];
    box((a[0]+b[0])/2,(a[1]+b[1])/2,z,Math.hypot(dx,dy)+.04,d,h,color,0,Math.atan2(dy,dx));
  };
  mark('building',out.length,'三层露台 · 转角连廊雨棚');
  for(let i=1;i<hall.awning.length;i++){
    const [a,b]=hall.awning[i-1],[c,d]=hall.awning[i];
    const node=(s,t,z)=>{
      const x=a[0]+s*(c[0]-a[0]),y=a[1]+s*(c[1]-a[1]);
      return pt(x+t*(b[0]+s*(d[0]-b[0])-x),y+t*(b[1]+s*(d[1]-b[1])-y),z);
    };
    const n=Math.ceil(Math.hypot(b[0]-d[0],b[1]-d[1])/1.16);
    for(let j=0;j<n;j++){
      const l=j/n,r=(j+1)/n;
      // The roof has arched ribs under a continuous translucent sheet.
      const h=t=>3.57-.38*t+.245*Math.sin(Math.PI*t);
      for(let m=0;m<8;m++){
        const t=m/8,u=(m+1)/8;
        face(node(l,t,h(t)),node(r,t,h(t)),node(r,u,h(u)),node(l,u,h(u)),0xe3e6d4,59);
        face(node(l,t,h(t)),node(l,u,h(u)),node(l,u,h(u)-.091),node(l,t,h(t)-.091),rail,45);
        tube3(face,(x,y,z)=>[x,y,z],node(l,t,h(t)-.081),node(l,u,h(u)-.081),.022,rail,45,5);
      }
    }
    const h=3.38+.245;
    tube3(face,(x,y,z)=>[x,y,z],node(0,.5,h),node(1,.5,h),.032,rail,45,6);
    beam(a,c,3.45,.19,.18,tile);
    beam(b,d,3.025,.19,.227,tile);
    beam(b,d,3.012,.195,.051,rail);
  }
  const [wallTip,outerTip]=hall.awning.at(-1);
  const cornerPost=hall.awning.at(-2)[1];
  const endTrim=(p,z)=>pt(p[0],p[1],z);
  face(endTrim(wallTip,3.57),endTrim(outerTip,3.19),endTrim(outerTip,3.055),endTrim(wallTip,3.435),rail);
  for(const [x,y] of [...hall.posts,cornerPost]){
    lathe(x,y,[[.04,.051],[3.18,.051]],rail,45,9);
    box(x,y,0,.22,.22,.22,0x697172);
  }
  upperDining({frame,face,tri,out},pt);
  terraceDetails({frame,face,tri,out},pt);
}

// The two lower-floor styles share a rolled rim and an exposed waste pipe.
// s runs across the taps, d towards the person washing their hands.
function stainlessTrough({frame,base,out},point,len,count){
  const {box,lathe}=frame(point),steel=0xbcc6c8,deep=0x6a7a7e,chrome=0xe4ebee;
  if(count>5)return wallBasin({frame,out},point,len,count);
  box(0,.12,.635,len,.085,.443,steel,45);
  box(0,.341,.638,len,.507,.035,deep,45);
  box(0,.607,.622,len,.042,.193,steel,45);
  box(0,.606,.794,len,.064,.036,chrome,45);
  box(0,.183,.846,len,.176,.036,chrome,45);
  for(const s of [-1,1])box(s*(len-.026)/2,.348,.635,.026,.538,.186,steel,45);
  box(0,.248,.28,len-.1,.083,.074,0xedeadf);
  for(const x of [0,-len*.46,len*.46]){
    box(x,.248,.259,.076,.086,.392,0xedeadf);
    for(const y of [.132,.555]){
      lathe(x,y,[[.015,.039],[.05,.026],[.644,.026]],deep,45,8);
      box(x,y,.035,.09,.084,.029,steel,45);
    }
    box(x,.343,.152,.04,.447,.042,deep,45);
  }
  for(let j=0;j<count;j++){
    const x=((j+.5)/count-.5)*len;
    lathe(x,.193,[[.87,.04],[.895,.024],[1.062,.023],[1.073,0]],chrome,45,10);
    lathe(x,.193,[[.877,.032],[.893,.032],[.903,.025]],chrome,45,14);
    lathe(x,.193,[[1.088,.012],[1.091,.01],[1.091,0]],0x327399,45,8);
    for(const r of [.532,.453])lathe(x,.248,[[r,.047],[r+.026,.047]],chrome,45,12);
    lathe(x,.248,[[.297,.031],[.643,.031]],0xdfddcb,0,10);
    lathe(x,.361,[[.673,.026],[.678,.026],[.678,0]],0x344647,0,8);
  }
  {
    box(.206,.187,.872,.098,.067,.156,0xacf1bb);
    box(.206,.205,1.031,.035,.085,.033,0x23733a);
    westSign(out,point,base,0,.632,.644,.34,.143,14);
  }
}

// The glass drum is the lake stair, not a solid extrusion. Dimensions
// are in metres, with the landings trimmed to the tangent of the glazing.
function buildLakeTower({frame,face,out,base}){
  const {levels,turns,flights,far,near,width,mid,doors,edge,outer,wall}=lakeTower;
  const pt=(x,y,z)=>westHall.point(x,y,z+xiyuanStorey);
  const {box,lathe}=frame(pt),pink=0xd59894,white=0xf1eee3,cream=0xe8dfcd;
  const steel=0x91a4a6,oak=0x66413a,teal=0x336761,top=5.57;
  const rect=(x0,x1,y0,y1,z,h,col,k=0)=>box((x0+x1)/2,(y0+y1)/2,z,x1-x0,y1-y0,h,col,k);
  const deck=(y0,y1,r,z,c,k)=>face(pt(edge(y0),y0,z),pt(r,y0,z),pt(r,y1,z),pt(edge(y1),y1,z),c,k);
  function guard(a,b,c,d,z){
    const len=Math.hypot(c-a,d-b),angle=Math.atan2(d-b,c-a),count=Math.ceil(len/1.18);
    for(let j=0;j<=count*6;j++){
      const t=j/(count*6),r=j%6?.012:.026;
      lathe(a+t*(c-a),b+t*(d-b),[[z+.021,r],[z+1.071,r]],steel,45,8);
    }
    for(const h of [.09,.893,1.053])box((a+c)/2,(b+d)/2,z+h,len,.064,.054,h>1?oak:steel,45,angle);
  }
  // Quarter-round INSIDE the limits of the two tile faces. Carry the
  // glazing, plinth, edge trim, landings and cap around this one curve.
  const {front,back,radius,corner,arcX,arcY,paneEnd,steps}=lakeTower;
  const glassBottom=levels[0]+.84,glassTop=top-.51, bays=8;
  const divisions=32,curve=[...Array.from({length:divisions+1},(_,i)=>corner(i*Math.PI/(2*divisions))),[front,paneEnd]];
  const rail=(a,b,offset,z,w,h,c,k=45)=>{
    const [x,y]=a,dx=b[0]-x,dy=b[1]-y,length=Math.hypot(dx,dy);
    box(x+dx*.5-dy/length*offset,y+dy*.5+dx/length*offset,z,length+.003,w,h,c,k,Math.atan2(dy,dx));
  };
  // Keep the finished face of each mullion flush with the plaster reveal.
  const boundary=(i,inset=0)=>i>divisions?[front-inset,paneEnd]:corner(i*Math.PI/(2*divisions),radius-inset);
  for(let i=0;i<=divisions;i++){
    const a=curve[i],b=curve[i+1];
    rail(a,b,.108,-10.27,.215,glassBottom+10.27,pink,40);
    rail(a,b,.104,glassTop,.205,top-glassTop,pink,40);
    for(let row=0;row<=bays;row++){
      const z=glassBottom+(glassTop-glassBottom)*row/bays;
      rail(a,b,.042,z-.024,.082,.054,0xadc9c6);
      rail(a,b,.044,z-.037,.061,.014,0x244845);
    }
    if(i%8===0)lathe(...boundary(i,.061),[[glassBottom,.033],[glassTop,.033]],0x274a4c,45,10);
  }
  // Convex landings are trimmed at the glass. In particular they never
  // project through the first row of glass in front of the half landing.
  function fan(yEnd,z,h,c,k){
    const edge=[[back+.139,.123],[arcX,.123]];
    const span=yEnd>=radius?Math.PI/2:Math.acos((radius-yEnd)/(radius-.123));
    for(let i=1;i<=divisions;i++)edge.push(corner(span*i/divisions,radius-.123));
    if(yEnd>radius)edge.push([front-.123,yEnd]);
    edge.push([back+.139,yEnd]);
    for(let i=0;i<edge.length;i++){
      const a=edge[i],b=edge[(i+1)%edge.length];
      const m=d=>pt(mid,yEnd/2,d);
      face(m(z),pt(...a,z),pt(...b,z),m(z),c,k);
      face(m(z-h),pt(...b,z-h),pt(...a,z-h),m(z-h),white);
      face(pt(...a,z-h),pt(...b,z-h),pt(...b,z),pt(...a,z),cream);
    }
  }
  fan(outer,top,.24,white,0);
  fan(near,levels[0]+.014,.27,cream,43);
  rect(back,arcX+.007,0,.21,-10.27,top+10.27,pink,40);
  // Split the west return at both landings, clear of the two troughs.
  for(const [i,bay] of washBays.entries()){
    const z=i?-5:-10.27,hi=i?0:-5;
    rect(back,back+.214,0,i?bay.left-.09:5.95,z,hi-z,pink,40);
  }
  rect(back,back+.214,0,outer,0,top,pink,40);
  // The pink cheek stops before the 1F wash area. Above, the stair landing is deeper.
  rect(front-.214,front,paneEnd-.008,6.59,-10.27,5.27,pink,40);
  rect(front-.214,front,paneEnd-.008,5.12,-5,5,pink,40);
  rect(front-.214,front,paneEnd-.008,outer,0,top,pink,40);
  for(const h of [-5.89,-1.12,2.5,4.52]){
    rect(back,arcX,-.014,.01,h,.79,white,40);
    rect(front-.012,front+.012,paneEnd,h< -5?6.59:h<0?5.12:outer,h,.79,white,40);
  }
  // The turned fascias on levels 2 and 3 are visible from the ground:
  // carry the front balcony bands around to the stair cheek.
  for(const [y,z] of [[near,-5],[outer,0]]){
    rect(front-.212,front+.035,y,lakeEdge,z-.843,1.34,white,40);
    rect(front-.214,front+.038,y,lakeEdge,z+.497,.461,pink,40);
    rect(front-.239,front+.057,y,lakeEdge,z+.958,.103,white,40);
    rect(front-.214,front+.036,y,lakeEdge,z-.869,.028,0x636969);
  }
  for(const [i,z] of levels.entries()){
    const hi=levels[i+1]??top;
    const finish=i===2?(typeof hi==='function'?0xa0aba9:0xe2b771):0xd8cdc0;
    rect(back,front,i?near:4.52,outer,z-.215,.239,cream,43);
    if(i===2){
      for(const h of [-.195,.04]){
        deck(outer,lakeEdge,-10.32,h,finish,44);
        deck(lakeEdge,upperDoor,-10.2,h,finish,43);
      }
      // Terrace end wall and timber dais. Width and offset inferred from the annotated view.
      mark("building",out.length,"露台讲台与屏幕");
  const {point,length,center,half,depth}=lakeTower.stage;
      const {box:b,lathe:round}=frame((s,d,h)=>pt(...point(s,d),h));
      for(const [a,c] of [[-.07,3.287],[5.924,length+.07]])b((a+c)/2,.12,.018,c-a,.25,5.31,cream,40);
      b(4.606,.12,.018,2.64,.25,.956,cream);
      b(4.606,.12,3.827,2.64,.25,1.5,cream);
      b(4.606,.137,.974,2.823,.372,.095,cream,45);
      b(length/2,.13,5.32,length+.22,.38,.11,white);
      // Shallow roof over the stage closes the gap to the green truss.
      rect(-16.86,-10.38,outer,upperDoor,5.014,.204,0xaaa6a0);
      b(length/2,.14,4.47,length+.01,.342,.611,pink,40);
      for(const s of [1.4,5.88,10.42,14.99]){
        b(s,3.29,4.78,.228,6.41,.232,cream);
        for(const u of [1.77,4.92])round(s,u,[[4.732,0],[4.732,.143],[4.78,.143]],0xfff2c9,39);
      }
      b(length/2,.248,.04,length,.045,.21,0x886458);
      b(center,1.486,.04,2*half,2.53,.176,0x8e523a,56);
      for(let j=0;j<23;j++)b(center,.278+.109*j,.216,2*half+.053,.106,.018,0xbc885e,56);
      b(center,.354,1.01,6.434,.192,3.448,0x19212b,60);
      b(center,.458,1.053,6.36,.025,3.369,0x23384b,55);
      for(const s of [-1,1]){
        const x=center+s*3.592;
        b(x,.716,.232,.49,.537,1.241,teal,60);
        for(let j=0;j<18;j++)b(x,.988,.297+j*.061,.421,.012,.024,steel,55);
      }
      mark("building",out.length,"塔楼收边");
  guard(front-.04,outer-.11,front-.04,lakeEdge+.05,z+.04);
    }else{
      const {left,right,center:wash,length:troughLength}=washBays[i],entries=[left-.078,right];
      const r=i===1?-12.36:-10.27,h=hi-z-.28,endX=lakeTower.doorX;
      rect(wall,front,outer,19.56,z-.207,.229,i?0xcbb595:0xaaa79f,43);
      rect(wall,front,outer,19.56,hi-.36,.152,white);
      if(!i){
        rect(front-.1,front,4.6,lakeDoor,z-.618,.622,cream,40);
        // Return both outside steps to the pink tower at the wash bay.
        rect(front,front+.412,6.59,8.401,z-.313,.309,0xbab6ae,43);
        rect(front+.412,front+.769,6.59,8.02,z-.314,.164,0xaaa199);
        rect(front+.412,front+.769,6.59,8.02,z-.182,.032,cream);
        rect(wall,front,outer,right,z-.012,.044,0xb2b0a6,43);
        rect(wall,front,4.6,outer,hi-.36,.152,white);
      }
      const bay=(s,d,k)=>pt((washBays[i].face??wall)+d,wash+s,z+k),f=frame(bay),L=troughLength;
      landingFinish({frame,face,out},bay,i,L,h);
      stainlessTrough({frame,base,out},bay,L,washBays[i].taps);
      if(i){
        rect(-14.8,-14.735,far,left-.074,z+.02,h,white);
        rect(-16.73,-14.8,far,left-.05,z-.215,.238,cream,43);
      }
      if(!i){
        const {face:X,turn:T,pass:Y,split:R}=washBays[0];
        // The front is open from the trough to the glass. The doors
        // face each other only beyond the common, recessed vestibule.
        rect(wall-.07,wall+.069,outer,R+3.93,z,h,white,40);
        rect(X-.087,X+.087,right,R,z+2.49,h-2.49,cream);
        rect(X-.087,X+.087,R,R+3.92,z,h,white,43);
        rect(X,front,R-.078,R+.078,z+3.48,h-3.48,white);
        face(pt(X,R,z+.035),pt(front,R,z+.035),pt(front,R,z+3.48),pt(X,R,z+3.48),0x93b7bd,49);
        for(let j=0;j<=4;j++)box(X+(front-X)*j/4,R,z,.062,.104,3.5,steel,45);
        for(const k of [.045,1.04,2.44,3.46])box((X+front)/2,R,z+k,front-X,.093,.057,steel,45);
        for(const dir of [-1,1]){
          const opening=dir<0?right:R;
          const wc=(u,v,k)=>pt(T+u,opening+dir*v,z+k),q=frame(wc);
          for(const side of [-1,1]){
            q.box(side*.93,0,.022,.666,.152,h-.022,white,43);
            q.box(side*.605,0,.031,.057,.187,2.311,steel,45);
          }
          q.box(0,0,2.31,1.21,.17,h-2.31,white);
          q.box(0,0,2.31,1.24,.188,.054,steel,45);
          q.box(0,3.86,.022,2.52,.132,h-.022,white,43);
          q.box(.13,2.77,.124,.057,2.14,2.02,0x77878c,56);
          for(const u of [-.53,.659]){
            q.box(u,3.38,.031,.47,.63,.336,white);
            q.box(u,3.69,.341,.47,.144,.487,white,43);
            q.lathe(u,3.29,[[.346,.182],[.419,.211],[.42,.145],[.357,.145]],white,0,18);
            q.box(u+.3,1.68,.144,.479,.061,1.99,0x77878c,56);
          }
          q.box(0,1.41,h-.125,.843,.151,.06,0xfffeef,39);
        }
        // Slim directional panels on the end wall of the passage.
        const guide=(u,v,k)=>pt(wall+.087+v,Y+u,z+k);
        for(const dir of [-1,1]){
          frame(guide).box(dir*.304,0,1.35,.56,.035,.284,cream);
          westSign(out,guide,base,dir*.304,.021,1.383,.43,.217,dir<0?23:24);
        }
      }else for(const [j,e] of entries.entries()){
        const s=j?1:-1;
        const plane=(u,d,k)=>pt(endX+s*u,e-s*d,z+k),side=frame(plane);
        // Opposing side doors. Low tiled dado, flush plaster above,
        // small signs on the nearer reveal, clear access past the jambs.
        const wallPiece=(a,b)=>{
          const u=((a+b)/2-endX)*s;
          side.box(u,0,0,b-a,.156,1.56,0xf1f0eb,43);
          side.box(u,0,1.56,b-a,.143,h-1.56,white);
          side.box(u,.082,.024,b-a,.029,.105,0x491f1e);
        };
        wallPiece(wall,endX-.815);wallPiece(endX+.815,j?-12.56:-14.745);
        side.box(0,0,2.36,1.632,.15,h-2.36,white);
        for(const a of [-1,1])side.box(.79*a,0,.025,.048,.186,2.351,cream);
        side.box(0,0,2.311,1.62,.19,.054,cream);
        side.box(.999*s,.089,1.277,.392,.031,.217,0xe4c0b6);
        westSign(out,plane,base,.999*s,.108,1.288,.368,.187,j?24:23);
        side.box(.748*s,-.664,.033,.056,1.107,2.162,0x666962);
        side.box(.704*s,-1.092,.918,.055,.041,.238,steel,45);
        if(!j){
          const depth=Math.min(3.18,e-far-.06);
          side.box(0,-depth,.021,2.01,.126,h,white,40);
          side.box(.932,-depth/2,.01,.13,depth,h,white,40);
          side.box(-.08,-depth+.321,.031,.44,.546,.334,white);
          side.lathe(-.08,-depth+.414,[[.34,.183],[.402,.217],[.419,.143],[.354,.146]],white,0,18);
          side.box(0,-1.17,h-.116,.89,.154,.058,0xfffaea,39);
          continue;
        }
        const depth=3.24;
        side.box(.882*s,-depth,.021,4.08,.158,h,white,40);
        for(const u of [-1.095,2.85])side.box(u*s,-depth/2,0,.145,depth,h,cream,40);
        for(const u of [1.205,2.693])side.box(u*s,-depth/2,.133,.052,depth-.19,2.06,0x899997);
        side.box(1.95*s,-depth+.421,.027,.47,.681,.341,white,43);
        side.box(1.95*s,-depth+.176,.328,.501,.158,.51,white);
        side.lathe(1.95*s,-depth+.496,[[.34,.182],[.402,.215],[.417,.194],[.417,.142],[.348,.142]],white,0,18);
        side.box(.351,-1.15,h-.116,.916,.189,.067,0xfffae7,39);
        if(j&&i)for(const base of [2.465,3.31]){
          side.box(.626,.384,base,1.03,.541,.763,cream);
          for(const u of [.386,.849]){
            side.box(u,.673,base+.08,.399,.019,.59,0x586263);
            for(let k=0;k<14;k++)side.box(u,.695,base+.097+.041*k,.39,.014,.009,steel);
          }
          side.box(.626,.382,base-.051,1.081,.717,.056,steel);
        }
      }
      const reveal=entries[1];
      if(i===1){
        rect(-12.62,r,reveal+3.18,reveal+3.30,z,h,white,40);
        rect(-12.45,-12.32,reveal,19.56,z,h,white,40);
        rect(-12.4,-10.30,reveal-.078,reveal+.078,z+3.45,h-3.45,white,40);
        face(pt(-12.36,reveal,z+.038),pt(-10.3,reveal,z+.038),pt(-10.3,reveal,z+3.46),pt(-12.36,reveal,z+3.46),0x93b7bd,49);
        for(const x of [-12.33,-11.34,-10.34])box(x,reveal,z,.056,.088,3.48,steel,45);
        for(const k of [.064,.993,2.733,3.407])box(-11.33,reveal,z+k,2.06,.11,.052,steel,45);
      }
      for(const d of [.11,4.59]){
        f.box(0,d,3.69,L+.18,.31,h-3.69,white);
        f.box(0,d+.162,h-.163,L+.14,.024,.024,cream);
      }
    }
    if(i===2)guard(mid-width,near,mid,near,z);
    // Recessed warm landing luminaires and dark skirting.
    rect(back+.212,back+.246,.211,i<2?washBays[i].left-.09:outer,z+.012,.145,oak);
    for(const x of [mid-1.4,mid+1.4]){
      box(x,near+.72,hi-.27,.958,.21,.046,steel,45);
      box(x,near+.72,hi-.285,.884,.169,.019,0xffedd4,39);
    }
  }
  for(const z of turns){
    fan(far,z+.017,.229,0xd6c9b4,43);
    box(back+.234,1.10,z+1.454,.06,1.39,.418,teal);
    westSign(out,(u,d,h)=>pt(back+.269+d,1.10+u,h),base,0,0,z+1.674,1.35,.38,20);
    box(mid-1.29,.25,z+2.76,.82,.12,.162,0xfff2cd,39);
    for(const x of [mid+.078,mid-.078])lathe(x,far,[[z+.016,.038],[z+1.055,.038]],steel,45,10);
    box(mid,far,z+1.014,.223,.074,.06,oak,45);
  }
  for(const {x,y,dir,lo,hi,run:flightLength} of flights){
    const run=flightLength/steps,step=(hi-lo)/steps;
    for(let j=0;j<steps;j++){
      const v=y+dir*run*(j+.5),z=lo+(j+1)*step;
      box(x,v,z-step-.155,width,run,step+.156,0x947972,43);
      box(x,v,z,width-.012,run-.004,.019,0xad9285,43);
      box(x,v-dir*(run/2-.019),z-.028,width-.005,.058,.05,0xeee2c8);
      for(const n of [.048,.067])box(x,v-dir*(run/2-n),z+.019,width-.08,.009,.005,0x675f54);
      for(const s of [-1,1]){
        const u=x+s*(width/2-.078);
        box(u,v,z,.035,.038,.89,steel,45);
        box(u,v,z+.019,.07,.072,.04,steel,45);
        for(const h of [.325,.561,.795,1.014]){
          const p=(i,d,k)=>pt(u+d,y+dir*run*i,lo+i*step+h+k);
          const col=steel;
          for(const t of [0,-.059])face(p(j,-.035,t),p(j,.035,t),p(j+1,.035,t),p(j+1,-.035,t),col,45);
          for(const d of [-.035,.035])face(p(j,d,0),p(j+1,d,0),p(j+1,d,-.059),p(j,d,-.059),col,45);
        }
      }
    }
  }
}

function buildLakeCourt({frame,tri,face,out,base}){
  const level=base-xiyuanStorey;
  const pt=(u,v,z)=>lakeFace.point(u,v,z*(xiyuanStorey/4.22)-xiyuanStorey);
  const {box,panel,lathe}=frame(pt);
  const white=0xf1eee3,pink=0xd59894,silver=0x9dafb4,grey=0x56646b,glass=0x354b58;
  // Stainless tubes for the open web truss and the two handrails.
  function rod(a,b,r,col=grey){
    const [x,y,z]=a,[X,Y,Z]=b,l=Math.hypot(X-x,Y-y,Z-z);
    if(l<1e-6)return;
    const s=(X-x)/l,t=(Y-y)/l,w=(Z-z)/l,k=Math.hypot(s,t);
    const i=k?t/k:1,j=k?-s/k:0;
    const corner=(p,n)=>{
      const m=Math.cos(n*Math.PI/2)*r,h=Math.sin(n*Math.PI/2)*r;
      return pt(p[0]+m*i-h*w*j,p[1]+m*j+h*w*i,p[2]+h*(s*j-t*i));
    };
    for(let n=0;n<4;n++)face(corner(a,n),corner(b,n),corner(b,n+1),corner(a,n+1),col,55);
  }
  // The gallery is deeper than the arcade below it.
  let D=-lakeDoor;const E=-lakeEdge,B=4.22;
  const {lip,right,doors}=lakeGallery;
  const lower=(x,y,z)=>westHall.point(x,y,z-xiyuanStorey+lakeSteps.top);
  lakeEntrance({frame,face,tri,out,base},lower);
  // A continuous floor and parapet projecting in front of the left doors.
  const extent=right+10.32,mid=(right-10.32)/2;
  box(mid,-lip-.39,3.665,extent,.94,.555,white);
  box(mid,-lip,3.51,extent,.33,1.52,white,40);
  box(mid,-lip+.015,4.64,extent,.34,.388,pink,40);
  box(mid,-lip,5.024,extent+.02,.42,.084,white);
  box(mid,-lip+.03,3.49,extent,.35,.06,grey);
  for(const u of [-7.9,-4.57,-1.2])box(u,D-.952,3.606,.83,.32,.064,0xfffeeb,39);
  const {side,sidePlan:{span:run,sideEnd}}=westArc;
  const jambX=sideEnd[0];
  D=-lakeGallery.back;
  const edge=(a,z)=>side(a,-.051,z);
  // Clip the balcony tiles to the diagonal sill.
  face([-10.32,lip,.038],edge(0,.038),edge(run,.038),[-10.32,-D,.038],0xe3d2b5,43);
  face([-10.32,lip,-.27],edge(0,-.27),edge(run,-.27),[-10.32,-D,-.27],white);
  // Lower the complete head, including the lightbox, clear of the cross beams.
  const [a,b]=doors[0],span=b-a,center=(a+b)/2,leaf=span/8;
  {
  D-=.091; // Centre the glass on the same plane as the WC jambs.
  const head=2.48,sill=2.015,beamBottom=3.342;
  box((jambX+b)/2,D-.24,B,jambX-b,.39,3.73,white,40);
  box(center,D-.24,B+head,span,.39,3.73-head,white,40);
  box(-9.38,D-.07,B+head,1.99,.22,3.73-head,white);
  const pane=(l,r,v,z,h)=>panel(l+.022,r-.022,v,B+z,h,0x87b3be,49);
  pane(-10.28,-8.47,D+.086,.052,head-.067);
  for(const x of [-10.318,-8.415])box(x,D+.075,B,.085,.148,head,silver);
  for(const z of [.069,.93,head-.058])box(-9.38,D+.076,B+z,1.86,.104,.05,silver);
  for(let i=0;i<8;i++){
    const x=a+i*leaf;
    pane(x,x+leaf,D+.091,sill+.03,head-sill-.041);
    box(x,D+.093,B+sill,.046,.097,head-sill,silver);
    if(i===3||i===4)continue;
    pane(x,x+leaf,D+.091,.06,sill-.076);
    box(x+leaf/2,D+.112,B+.92,leaf-.045,.022,.023,0xc59462,45);
    for(const z of [.026,sill-.022])box(x+leaf/2,D+.094,B+z,leaf,.098,.046,silver);
    for(const u of [x+.015,x+leaf-.014])box(u,D+.089,B,.039,.096,sill,silver);
    if([2,5].includes(i)){
      const u=x+leaf*(i===2?.872:.128);
      for(const k of [.748,1.22])box(u,D+.162,B+k,.037,.147,.027,silver,45);
      box(u,D+.239,B+.707,.038,.048,.552,white,45);
    }
  }
  for(const z of [sill,head-.039])box(center,D+.102,B+z,span,.106,.048,silver);
  const baseSign=head+.033,signHeight=.693;
  if(baseSign+signHeight>=beamBottom)throw Error('Gallery beam clearance');
  box(center,D+.115,B+baseSign,span,.197,signHeight,0xb23322);
  westSign(out,pt,base,center,D+.22,B+baseSign+.022,span-.063,signHeight-.044,25);
  D+=.091;
  }
  for(const x of [1.21]){
    box(x,D+.415,B+.068,.562,.534,.706,0x257545);
    box(x,D+.402,B+.774,.604,.59,.073,0x3c9357);
    for(const s of [-1,1])lathe(x+.21*s,D+.42,[[B,.054],[B+.081,.054]],grey,0,8);
  }
  // Dish return along the parapet, a low trolley with blue nested tubs.
  for(const x of [-3.19,-1.784,-.378]){
    for(const z of [.18,.73])box(x,-lip-.555,B+z,1.369,.606,.04,silver);
    for(const t of [-.626,.626])for(const v of [-lip-.283,-lip-.812]){
      box(x+t,v,B+.05,.038,.041,.827,silver);
      box(x+t,v,B+.01,.09,.086,.091,grey);
    }
    for(const t of [-.31,.31]){
      const z=x< -3?.184:.078;
      box(x+t,-lip-.554,B+.776,.546,.454,z,x< -3?0x254db2:grey);
      for(const s of [-1,1])box(x+t,-lip-.554+s*.238,B+.758+z,.591,.024,.031,x< -3?0x3059ac:silver);
    }
  }
  lathe(-4.25,-lip-.552,[[B,.193],[B+.378,.237]],white);
  lathe(-4.25,-lip-.552,[[B+.26,.237],[B+.396,.251],[B+.415,.206],[B+.298,.19],[B+.298,0]],0x2d2a26);
  for(const s of [-1,1])box(-.707+s*.441,D+.43,B,.044,.041,.69,silver);
  box(-.707,D+.43,B+.68,1.142,.517,.052,0x89a7a5);
  // Straight glazing on the tangent of the smaller circle. The two
  // open sliding leaves overlap the fixed sidelights behind the handles.
  mark('building',out.length,'湖侧阳台 · 斜门');
  const c=run/2,w=lakeGallery.opening/2,l=c-w,r=c+w;
  const gate=frame(side);
  gate.box(c,-.06,2.96,run+.07,.27,1.452,white,40);
  gate.box(c,-.047,.022,2*w+.1,.36,.048,0x918a82);
  for(const [a,b] of [[0,l],[r,run]]){
    const h=(a+b)/2;
    gate.panel(a,b,-.051,.085,2.359,0x8dbacc,49);
    for(const z of [.064,1.04,2.411])gate.box(h,-.055,z,b-a,.112,.053,silver,45);
    for(const u of [a,b])gate.box(u,-.049,.034,.084,.145,2.959,silver,45);
    const sign=a?1:-1,mid=c+sign*(w+.51);
    gate.panel(mid-.49,mid+.49,.054,.102,2.28,0x9dbec7,49);
    for(const z of [.07,1.04,2.376])gate.box(mid,.055,z,1.02,.063,.056,silver,45);
    for(const q of [-.5,.5])gate.box(mid+q,.055,.068,.041,.067,2.35,silver,45);
    for(const z of [.823,1.351])gate.box(mid-sign*.413,.137,z,.032,.162,.028,silver,45);
    gate.box(mid-sign*.413,.208,.802,.034,.044,.631,silver,45);
  }
  gate.panel(0,run,-.05,2.46,.53,0x94afbd,49);
  gate.box(c,-.04,2.441,.05,.092,.57,silver);
  for(const z of [2.411,2.932])gate.box(c,-.027,z,run,.145,.07,silver);
  condenser(side,c-.501,.29,3.188,1);condenser(side,c+.501,.29,3.188,1);
  box(.563,D+.051,B+1.251,.36,.037,.65,0x5e9e53);
  box(.563,D+.08,B+1.65,.25,.018,.068,white);
  for(const x of [-7.51,-3.12,1.07]){
    box(x,(D+E)/2+.036,B+3.342,.297,E-D-.072,.441,white);
    lathe(x,(D+E)/2,[[B+3.309,0],[B+3.312,.164],[B+3.356,.179]],0xffecd5,39);
  }
  // Roof at the 3F deck and the double air conditioning rack at the bend.
  box(mid,(D+E)/2,B+3.72,extent,E-D+.24,.50,white);
  box(.46,(D+E)/2,B+3.656,1.14,.28,.075,0xfffbed,39);
  mark("building",out.length,"湖侧至楼梯塔 · 通长弧檐");
  // The canopy rounds the re-entrant corner above the splayed doorway.
  // A quadratic fillet meets the flat gallery and the small circle tangentially.
  const cut=.0375,cutX=2.18,trim=frame((x,y,z)=>[x,y,z]);
  const lipPoint=(t,depth,z)=>{
    if(t>=cut)return westArc.point(t,depth,z);
    const [ex,ey]=westArc.point(cut,depth),[ax,ay]=westArc.point(cut,depth+1);
    const startY=lakeEdge+depth,ctrl=ex+(startY-ey)*(ey-ay)/(ax-ex);
    const f=t/cut,k=1-f;
    return [k*k*cutX+2*k*f*ctrl+f*f*ex,startY*(1-f*f)+f*f*ey,z];
  };
  for(const [z,h,d,col] of [[4.02,.09,-.035,grey],[4.11,1.11,0,white],[5.22,.51,0,pink],[5.73,.117,-.052,white]]){
    trim.box((cutX-10.32)/2,lip+d+.176,z,cutX+10.32,.352,h,col,40);
  }
  for(let k=0;k<24;k++){
    const a=cut*k/24,b=cut*(k+1)/24;
    for(const [z,h,d,col] of [[4.02,.09,-.035,grey],[4.11,1.11,0,white],[5.22,.51,0,pink],[5.73,.117,-.052,white],[4.99,.856,.295,white]])
      face(lipPoint(a,d,z),lipPoint(b,d,z),lipPoint(b,d,z+h),lipPoint(a,d,z+h),col,40);
    face(lipPoint(a,-.052,5.847),lipPoint(a,.296,5.847),lipPoint(b,.296,5.847),lipPoint(b,-.052,5.847),white);
    for(const z of [4.021,5])tri([right+.39,lip+.198,z],lipPoint(a,0,z),lipPoint(b,0,z),z>4.5?0xe2b771:white);
  }
  // Sweep the complete section in one mesh from the lake to the tower.
  // No end cap or separate edge at the change in glazing or column grid.
  for(let i=Math.round(cut*westArc.lakeN);i<westArc.edge.length-1;i++){
    const p=(d,z)=>westArc.edgeAt(i,d,z),q=(d,z)=>westArc.edgeAt(i+1,d,z);
    for(const [d,z,h,col] of [[-.035,4.02,.093,grey],[0,4.11,1.11,white],[0,5.22,.51,pink],
                              [-.052,5.73,.117,white],[.295,4.98,.867,white]])
      if(typeof detailMode!=="undefined"&&detailMode&&d===0)
        face(p(d,z),q(d,z),q(d,z+h),p(d,z+h),0x75716a,62);
      else face(p(d,z),q(d,z),q(d,z+h),p(d,z+h),col,40);
    for(const [d,e,z] of [[-.052,.295,5.847],[-.052,0,5.73],[-.035,0,4.11],[-.035,.26,4.021]])
      face(p(d,z),p(e,z),q(e,z),q(d,z),white);
  }
  // Condensers share one steel rack per bank. Fan blades and wire rings
  // lie in the local vertical plane of the facade, directed away from it.
  function condenser(at,x,y,z,levels=2){
    const {box}=frame(at),H=levels*.663+.072;
    if(typeof hi==='function'){
      for(let j=0;j<levels;j++)hi('ac',at,x,y,z+.065+j*.663);
      for(const t of [-1,1]){
        box(x+t*.353,y,z-.059,.05,.665,.06,grey,45);
        box(x+t*.353,y-.301,z-.059,.054,.06,.35,grey,45);
      }
      return;
    }
    box(x,y,z,.915,.461,H,0xebeae3);
    box(x+.311,y+.236,z+H-.12,.17,.014,.065,0x4282a3);
    for(const t of [-1,1]){
      box(x+t*.353,y,z-.059,.05,.665,.06,grey,45);
      box(x+t*.353,y-.301,z-.059,.054,.06,.35,grey,45);
    }
    for(let j=0;j<levels;j++){
      const h=z+.372+j*.663;
      const circle=(a,r,d)=>at(x-.065+r*Math.cos(a),y+d,h+r*Math.sin(a));
      for(let k=0;k<24;k++){
        const a=k*Math.PI/12,b=a+Math.PI/12;
        tri(circle(a,.307,.237),circle(b,.307,.237),circle(a,0,.237),0x445154);
        for(const r of [.056,.134,.196,.252,.303])
          face(circle(a,r,.249),circle(a,r+.009,.249),circle(b,r+.009,.249),circle(b,r,.249),0xb4b9b7,45);
        if(k%6===0)face(circle(a,.034,.242),circle(a+.48,.256,.242),circle(a+1.14,.265,.242),circle(a+.85,.062,.242),0x7d8989);
      }
      box(x-.065,y+.251,h-.031,.068,.024,.063,white);
    }
  }
  // Continuous lake-to-entrance drum. The upper ribbon windows are on
  // the outside; the lower shopfront sits behind a line of round columns.
  mark("building",out.length,"曲面窗带");
  const arc=westArc.point;
  const band=(l,r,d,z,h,col,k=0)=>{
    const at=z>=4?westArc.canopy:arc;
    face(at(l,d,z),at(r,d,z),at(r,d,z+h),at(l,d,z+h),col,k);
  };
  const ledge=(l,r,d,e,z,col)=>{
    const at=z>=4?westArc.canopy:arc;
    face(at(l,d,z),at(l,e,z),at(r,e,z),at(r,d,z),col);
  };
  const count=40;
  for(let j=0;j<count;j++){
    const l=j/count,r=(j+1)/count;
    // Twelve short chords per pane also subdivide the tiled fascia and sills.
    for(let m=0;m<12;m++){
      const a=l+m/(12*count),b=a+1/(12*count);
      band(a,b,lakeRecess,-5.05,.36,0x757775);
      // The sill deck continues to the inset glazing by the entrance column.
      if(j>=36){
        const p=t=>arc(t,.008,-.013),q=t=>westArc.windowPoint(t,.028,-.013);
        if(j<38)face(arc(a,.01,.057),arc(b,.01,.057),westArc.windowPoint(b,.04,.057),westArc.windowPoint(a,.04,.057),0xe0cba7,43);
        face(p(a),p(b),q(b),q(a),0xd4c9b5,43);
        face(westArc.canopy(a,.24,4.022),westArc.canopy(b,.24,4.022),westArc.windowPoint(b,.036,4.022),westArc.windowPoint(a,.036,4.022),white);
      }
      // Keep the full colonnade at the side-door threshold level.
      for(const [d,z] of [[-.418,-4.85],[.003,-4.704]]){
        ledge(a,b,d,3.01,z,0xe0dcd2);
        band(a,b,d,z-.181,.181,0xbdbab3,40);
      }
      ledge(a,b,-.085,3,-.754,white);
      for(const [d,z,h,c] of [[-.035,-.76,.098,grey],[0,-.67,.58,white],[0,-.09,.295,pink],[.013,.1,.097,white]]){
        if(j>=36&&z+h>0){if(z<0)band(a,b,d,z,-z,c,40)}
        else band(a,b,d,z,h,c,40);
      }
    }
    for(const floor of [0,1]){
      const windowBand=(a,b,d,z,h,col,k=0)=>{
        const p=(t,q)=>floor&&j>=36?westArc.windowPoint(Math.max(westArc.pier,t),d-.051,q):arc(t,d,q);
        face(p(a,z),p(b,z),p(b,z+h),p(a,z+h),col,k);
      };
      const d=floor?.051:2.984,low=floor?.62:-4.692,high=floor?4.028:-.75;
      // Solid tiled return between the end windows and the porch.
      if(floor&&j===35){
        const [ax,ay]=arc(r,.051),[bx,by]=westArc.windowPoint(r);
        const span=Math.hypot(bx-ax,by-ay),c=(bx-ax)/span,s=(by-ay)/span;
        const reveal=frame((x,y,z)=>[ax+x*c-y*s,ay+x*s+y*c,z]);
        reveal.box(span/2,0,-.14,span+.04,.164,4.166,white,40);
        for(let i=0;i<6;i++)windowBand(l+i/240,l+(i+1)/240,d-.002,-.16,4.182,white,40);
        continue;
      }
      if(floor&&j>=36){
        windowBand(l,r,d,.024,4,0x85aaac,49);
        for(const z of [.073,2.048,2.64,3.986])windowBand(l,r,d-.047,z,.046,silver,45);
        for(const a of [l,l+.0125]){
          windowBand(a-.00032,a+.00032,d-.067,.036,3.987,0x1c3036,45);
          if(a!==l)for(const z of [2.115,2.57])windowBand(a,r,d-.061,z,.034,0x233035,45);
        }
        continue;
      }
      // The bay beside the tea room is closed. Only the shop-side door opens.
      const entry=!floor&&j>=16&&j<20;
      if(entry){
        const a=18;
        windowBand(l,r,2.956,-1.93,1.183,0xeae6dc,40);
        windowBand(l,r,2.962,-2.032,.107,silver,45);
        if(j===a-2||j===a+1){
          windowBand(l,r,d,-4.68,2.654,0x9eb3b5,49);
          for(const h of [-4.672,-3.615])windowBand(l,r,2.91,h,.067,silver,45);
          for(const t of [l,r])windowBand(t-.00063,t+.00063,2.919,-4.69,2.69,silver,45);
        }else{
          for(let i=0;i<7;i++){
            const b=l+i/280;
            windowBand(b,b+.00347,d,-2.297,.29,0xb1bbbb,49);
          }
        }
        continue;
      }
      if(!floor&&j===13)windowBand(l,r,2.934,-4.697,2.814,0x4899c3);
      const rows=floor?[low,1.485,2.71,high]:[low,-3.65,-1.86,high];
      if(floor){
        windowBand(l,r,d,.174,.45,white,40);
        windowBand(l,r,d-.028,.586,.056,silver,45);
      }
      // The wide structural bays hold two narrower pieces of glass.
      // The opening light alternates with a fixed pane on the upper floor.
      const panes=floor&&j>=9?2:1;
      for(let sub=0;sub<panes;sub++){
        const a=l+sub*(r-l)/panes,b=l+(sub+1)*(r-l)/panes;
        if(floor&&(panes===2?sub===0:j%2===1)){
          for(const t of [a+.00051,b-.00051])windowBand(t-.0003,t+.0003,d-.055,1.49,.93,grey,45);
          for(const z of [1.51,1.88,2.38])windowBand(a,b,d-.056,z,.036,grey,45);
        }
        for(let i=1;i<4;i++){
          windowBand(a,b,d,rows[i-1],rows[i]-rows[i-1],0x749998,49);
          if(!floor&&j>=8&&j<12)continue;
          if(i===1)windowBand(a-.00041,a+.00041,d+.028,low,high-low,silver,45);
          windowBand(a,b,d-.033,rows[i]-.034,.061,silver);
        }
        if(floor||j<8||j>=12)windowBand(a-.00039,a+.00039,d-.047,low,high-low,silver);
      }
      if(!floor&&j<8){
        const s=(j+(j%2?.116:.884))/count;
        band(s-.00065,s+.00065,d-.087,-4.03,.74,white);
      }
    }
    if(j%4===2){
      const [x,y]=westArc.columns[(j-2)/4];
      const foot=-4.704;
      const pier=frame((a,b,z)=>[x+a,y+b,z]);
      pier.lathe(0,0,[[-5.07,.318],[foot+.28,.318],[foot+.39,.294],[-1.074,.294],[-.892,.366],[-.752,.367]],white,40,32);
      for(const z of [-1.29,-1.57,-4.61])pier.lathe(0,0,[[z,.294],[z,.326],[z+.066,.326],[z+.066,.294]],0xd0d4d0,45,32);
      ledge(l-.006,l+.006,1.19,1.61,-.773,0xfff7cc);
    }
  }
  // The tea room still has eight glazed leaves. All are shut, with
  // the bench backs visible through the lower part of the shopfront.
  {
    const a=arc(8/40,2.962),b=arc(12/40,2.962);
    const W=Math.hypot(b[0]-a[0],b[1]-a[1]),c=(b[0]-a[0])/W,s=(b[1]-a[1])/W;
    const P=(u,v,z)=>[a[0]+u*c+v*s,a[1]+u*s-v*c,z-4.7];
    const door=frame(P);
    door.box(W/2,.105,2.691,W+.178,.255,.646,white,58);
    signRelief(face,P,'西园一楼',W/2-.827,.237,2.817,2.165,.376,55);
    signRelief(face,P,'茶餐厅',W/2+1.101,.237,2.817,1.621,.376,55);
    for(const x of [0,W])door.box(x,.066,.012,.155,.186,3.33,white,58);
    for(const h of [.014,.919,2.134,2.649])door.box(W/2,.075,h,W,.134,.056,silver,45);
    for(let j=1;j<8;j++){
      const mid=j*W/8;
      door.box(mid,.075,.012,.061,.134,2.66,silver,45);
      if(j%2)for(const dir of [-1,1]){
        const x=mid+dir*.073;
        door.box(x,.218,.774,.029,.03,.441,silver,45);
        for(const z of [.795,1.18])door.box(x,.136,z,.026,.165,.025,silver,45);
      }
    }
  }
  // Deepened white sign belt below the rose sill.
  for(let j=0;j<480;j++){
    const a=j/480,b=(j+1)/480;
    band(a,b,-.018,-1.111,1.021,white,40);
    ledge(a,b,-.018,.266,-1.111,white);
  }
  // Each condenser and its brackets share the local window tangent.
  for(const [t,n,h] of [[.078,3,-.756],[.242,4,4.044],[.36,3,-.756],[.55,2,-.756],[.63,4,-.756],[.58,3,4.044],[.796,5,4.044]]){
    const p=arc(t),q=arc(t+.0001),stride=.000106/Math.hypot(q[0]-p[0],q[1]-p[1]);
    for(let i=0;i<n;i++){
      const at=t+(i-(n-1)/2)*stride;
      const [x,y]=arc(at),[X,Y]=arc(at,1),c=Y-y,s=x-X;
      const axes=(u,v,z)=>[x+c*u+s*v,y+s*u-c*v,z];
      condenser(axes,0,.322,h);
      frame(axes).box(0,.347,h-.099,1.056,.751,.067,grey,45);
    }
  }

  for(const [z,h,col] of [[-.76,.76,white]])
    face(side(0,0,z),side(0,-.305,z),side(0,-.305,z+h),side(0,0,z+h),col,40);
  // Close the jamb and the underside where the main door recess begins.
  for(const [z,h,c] of [[-5,4.25,white],[-.75,.75,white]]){
    const end=t=>streetDoor.point(westArc.end,-.16,t);
    if(z===-.75){
      const glass=t=>westArc.windowPoint(1,0,t);
      face(end(z),glass(z),glass(z+h),end(z+h),silver);
    }else face(end(z),arc(1,0,z),arc(1,0,z+h),end(z+h),c,40);
  }
  // Aqua canopy and exposed triangular bracing over the open court.
  mark("building",out.length,"钢桁架与雨棚");
  // The two ends of the southern eave coincide with survey.A and survey.C.
  const glassTop=(a,b)=>[a,b,12.91-.012*(a+10)];
  const node=(a,b)=>[a,b,glassTop(a,b)[2]-.78];
  const rows=Math.ceil(upperDoor/1.8),pitch=upperDoor/rows;
  for(let i=0;i<11;i++)for(let j=0;j<rows;j++){
    const a=-10.42+(22.74/11)*i,b=-upperDoor+pitch*j;
    const A=glassTop(a,b),B=glassTop(a+(22.74/11),b),C=glassTop(a+(22.74/11),b+pitch),D=glassTop(a,b+pitch);
    const E=node(a+(22.74/22),b+pitch/2);
    face(pt(...A),pt(...B),pt(...C),pt(...D),[0x53907a,0x669e84,0x79a68c,0x689780][(i*7+j*11)%4],42);
    rod(A,B,.053);rod(A,D,.047);
    if(i===10)rod(B,C,.054);
    if(j===rows-1)rod(C,D,.054);
    for(const p of [A,B,C,D])rod(p,E,.034);
    if(i)rod(node(a-(22.74/22),b+pitch/2),E,.044);
    if(j)rod(node(a+(22.74/22),b-pitch/2),E,.038);
  }
  // Dark shade net, laid on top of the steel grid. The edge is drawn
  // back on one side; the mint panels remain visible from underneath.
  mark('building',out.length,'屋顶遮阳网与收边');
  const net=(s,t)=>{
    const x=-10.38+22.31*s;
    const y=-(8.67+.18*Math.sin(s*5.7)+t*(upperDoor-9.25-6.71*Math.sin(Math.pow(s,.69)*1.79)));
    return pt(x,y,glassTop(x,y)[2]+.18+.062*Math.cos(12*s)*Math.cos(9*t)+.036*Math.sin(s*30+t*5));
  };
  for(let i=0;i<32;i++)for(let j=0;j<16;j++){
    const a=i/32,b=j/16;
    face(net(a,b),net(a+1/32,b),net(a+1/32,b+1/16),net(a,b+1/16),[0x22232a,0x262832,0x262732,0x21232c][j>>2],48);
  }
  for(let j=0;j<=4;j++)for(let k=0;k<32;k++){
    const p=net(k/32,j/4),q=net((k+1)/32,j/4);
    face(p,q,[q[0],q[1]+.046,q[2]+.011],[p[0],p[1]+.046,p[2]+.011],0x474953);
  }
  for(const x of [-10.42,12.32]){
    for(let j=0;j<rows;j++){
      const y=-(j+.5)*pitch,h=glassTop(x,y)[2];
      box(x,y,h-1.01,.147,pitch,.993,j%3?0xb9bcb6:0xabb3af,45);
      box(x,y+.5*pitch,h-1.04,.2,.06,1.07,grey);
    }
    box(x,-upperDoor/2,glassTop(x,0)[2],.24,upperDoor,.092,white);
  }
  for(const x of [-10.27,10.22])for(const y of [1.1-upperDoor,-8.38]){
    const h=glassTop(x,y)[2];
    lathe(x,y,[[8.46,.153],[h-.84,.156],[h-.82,.27],[h-.79,0]],grey,45);
  }
  // Set the foot behind the parapet; terminate at a lower truss node.
  const [px,py,head]=node(-10.42+9.5*(22.74/11),-upperDoor+(rows-3.5)*pitch);
  lathe(px,py,[[8.44,.32],[8.83,.32],[8.91,.255],[head-.23,.255],
    [head-.16,.275],[head,.275],[head,0]],0xe3e0d9,40);
  for(const [z,h] of [[8.78,.73],[head-.55,.22]])lathe(px,py,[[z,.274],[z+h,.274]],0x457da2);
}
