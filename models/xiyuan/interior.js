// SPDX-License-Identifier: MIT
function diningLevel(){
    const premium=typeof hi==='function',worldSeat=(x,y,z)=>[x+DX,y+DY,z+.063];
 const height=4.68,width=110,depth=102,site='西园二楼',labels=[];
  let use, clock, seed=731+site.length;
  const rnd=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const white=0xf3f2eb, paper=0xfff5de, brass=0xc59950, frame=0x414a48, dark=0x293a3a;
  const timber=0xac7446, oak=0xd7af7e, green=0x25664e, stone=0xbcb7a6, steel=0xaab4b6;
  const pine=0x295849, blue=0x326689;
  const inks=[0xa94533,0x294a62,0x86a59b,0xd8ba77,0x873e3e,0x4d7667,0x537ca0,0xdfded1,0x715148];
  const TAU=2*Math.PI;
  const tint=(c,f)=> (Math.min(255,Math.round((c>>16)*f))<<16) |
    (Math.min(255,Math.round(((c>>8)&255)*f))<<8) | Math.min(255,Math.round((c&255)*f));
  const sub=(a,b)=>a.map((x,i)=>x-b[i]);
  const cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=v=>{const len=Math.hypot(...v)||1;return v.map(x=>x/len)};
  let data=new Float32Array(262144), n=0;
  function face(a,b,c,d,col,kind=0) {
    const N=norm(cross3(sub(b,a),sub(c,a)));
    if(n+60>data.length){let larger=new Float32Array(data.length*2);larger.set(data);data=larger}
    for(const p of d?[a,b,c,a,c,d]:[a,b,c]){
      data[n++]=p[0]; data[n++]=p[1]; data[n++]=p[2];
      data[n++]=col>>16; data[n++]=(col>>8)&255; data[n++]=col&255;
      data[n++]=kind; data[n++]=N[0]; data[n++]=N[1]; data[n++]=N[2];
    }
  }
  // Centre x/y, lower face z. Slightly occlude undersides and recessed faces.
  function box(x,y,z,w,d,h,c,k=0) {
    const x0=x-w/2, x1=x+w/2, y0=y-d/2, y1=y+d/2;
    const a=[x0,y0,z],b=[x1,y0,z],e=[x1,y1,z],f=[x0,y1,z];
    const A=[x0,y0,z+h],B=[x1,y0,z+h],E=[x1,y1,z+h],F=[x0,y1,z+h];
    face(A,B,E,F,c,k);face(a,f,e,b,k===12?c:tint(c,.83),k);
    face(a,b,B,A,c,k);face(b,e,E,B,c,k);face(e,f,F,E,c,k);face(f,a,A,F,c,k);
  }
  function disk(x,y,z,r,c,k=0,s=16){
    let last=[x+r,y,z];
    for(let j=1;j<=s;j++){let p=[x+r*Math.cos(TAU*j/s),y+r*Math.sin(TAU*j/s),z];face([x,y,z],last,p,null,c,k);last=p}
  }
  function tube(A,B,r,c,r2=r,k=0,s=8){
    const dir=norm(sub(B,A)),u=norm(cross3(dir,Math.abs(dir[2])<.8?[0,0,1]:[1,0,0])),v=cross3(dir,u);
    const polar=(p,R,t)=>p.map((a,i)=>a+R*(u[i]*Math.cos(t)+v[i]*Math.sin(t)));
    let a=polar(A,r,0),b=polar(B,r2,0);
    for(let j=1;j<=s;j++){
      const t=TAU*j/s,m=polar(A,r,t),q=polar(B,r2,t);
      face(a,m,q,b,c,k);face(A,m,a,null,c,k);face(B,b,q,null,c,k);a=m;b=q;
    }
  }
  function sign(text,x,y,z,w,h,c,color='#fff6df',side=-1){
    box(x,y,z-h/2,w,.054,h,c);
    labels.push({text,x,y:y+side*.034,z,width:w*.91,height:h*.76,color,normal:[0,side,0]});
  }
  function sheet(x,y,z,w,d,c,k=0){
    face([x-w/2,y-d/2,z],[x+w/2,y-d/2,z],[x+w/2,y+d/2,z],[x-w/2,y+d/2,z],c,k);
  }
  function plant(x,y,h,r=.23){
    const pot=pick([0xba7550,0xe2d0b7,0x748f84]),top=h*.31;
    tube([x,y,0],[x,y,top],r*.74,pot,r,0,12);
    tube([x,y,top*.87],[x,y,top],r*1.05,tint(pot,.86),r*1.05,0,12);
    disk(x,y,top+.002,r*.92,0x544839);
    for(let i=0;i<22;i++){
      const a=i*2.4,dx=Math.cos(a),dy=Math.sin(a),l=h*(.11+.21*rnd()),b=top+h*(.12+.44*rnd());
      const P=[x,y,top],Q=[x+dx*l*.56,y+dy*l*.56,b],T=[x+dx*l,y+dy*l,b+h*(.18-.3*rnd())];
      const S=[Q[0]-dy*r*.23,Q[1]+dx*r*.23,b-.05*h],U=[Q[0]+dy*r*.23,Q[1]-dx*r*.23,b-.05*h];
      const c=pick([0x438450,0x607d36,0x699148,0x355f3e]);
      face(P,U,Q,null,c);face(Q,U,T,null,c);face(P,Q,S,null,tint(c,1.19));face(Q,T,S,null,tint(c,1.19));
    }
  }
  // Recessed windows with a small exterior garden for parallax. Avoid a flat photo backdrop.
  function meal(x,y,z){
    box(x,y,z,.445,.308,.022,0xe6ded0);
    disk(x-.1,y,z+.025,.114,white);
    for(let i=0;i<8;i++){
      const a=TAU*i/8;
      tube([x-.1+.055*Math.cos(a),y+.054*Math.sin(a),z+.027],
           [x-.1+.055*Math.cos(a),y+.054*Math.sin(a),z+.065],.042,i%2?0x78964a:0xda8029,.015,0,6);
    }
    tube([x+.11,y,z+.026],[x+.11,y,z+.104],.054,0xeeeeea,.074,0,10);
    disk(x+.11,y,z+.105,.067,0xfff0ca);
  }
  function westDining(){
    const mint=0x93cbd2,claret=0x763e40,red=0xbf3a33,trim=0x728284,ice=0xe1e7de;
    const steelBox=(x,y,z,w,d,h,c=steel)=>box(x,y,z,w,d,h,c,2);
    const label=(text,x,y,z,width,height,color,normal=[0,-1,0])=>labels.push({text,x,y,z,width,height,color,normal});
    const rod=(p,q,r,c=trim,n=6)=>tube(p,q,r,c,r,2,n);
    const beamLight=(x,y,z,w,d,c=0xe8f3ff)=>box(x,y,z,w,d,.024,c,12);
    const decal=(print,x,y,z,width,height,normal=[0,-1,0])=>labels.push({print,x,y,z,width,height,normal});
    const plan=westDiningPlan;
    const {ring,windows:modules,corner,shop:shopXY,len}=plan;

    // Place each group with a rigid transform, including its text, lights,
    // surface normals and labels.
    const group=()=>[n,labels.length];
    function place([start,l],x,y,c=1,s=0,ox=0,oy=0,scale=1){
      const map=(u,v)=>[x+c*(u-ox)-s*(v-oy)*scale,y+s*(u-ox)+c*(v-oy)*scale];
      for(let i=start;i<n;i+=10){
        const u=data[i]-ox,v=(data[i+1]-oy)*scale,a=data[i+7],h=data[i+8]/scale;
        data[i]=x+c*u-s*v;data[i+1]=y+s*u+c*v;
        const norm=scale===1?1:Math.hypot(a,h,data[i+9])||1;
        data[i+7]=(c*a-s*h)/norm;data[i+8]=(s*a+c*h)/norm;data[i+9]/=norm;
      }
      for(const t of labels.slice(l)){
        [t.x,t.y]=map(t.x,t.y);const [a,h]=t.normal;t.normal=[a*c-h*s,a*s+h*c,0];
      }
    }
    function slab(poly,z,col){
      const pts=poly.map(([x,y])=>[x,y,z]);
      const det=(p,q,t)=>(q[0]-p[0])*(t[1]-p[1])-(q[1]-p[1])*(t[0]-p[0]);
      while(pts.length>2){
        const m=pts.length;
        let found=false;
        for(let i=0;i<m;i++){
          const a=pts[(i+m-1)%m],b=pts[i],c=pts[(i+1)%m];
          if(det(a,b,c)<1e-7||pts.some(p=>p!==a&&p!==b&&p!==c&&det(a,b,p)>=0&&det(b,c,p)>=0&&det(c,a,p)>=0))continue;
          face(a,b,c,null,col);pts.splice(i,1);found=true;break;
        }
        if(!found)throw Error('西园二楼楼板轮廓相交');
      }
    }
    function strip(a,b,d,h,z,col,k=0){
      const len=Math.hypot(b[0]-a[0],b[1]-a[1]),tag=group();
      box(len/2,0,z,len+.004,d,h,col,k);
      place(tag,...a,(b[0]-a[0])/len,(b[1]-a[1])/len);
    }
    mark("floor",n,"地面与顶板");
  slab(ring,0,0xd7c7ab);slab(ring,height,0xf5f4eb);
    const fit=diningFit, {cross,main,piers,module:unit}=fit;
    // Red-brown tile inlays. Stop and restart at the cross joint.
    const band=(l,r,b,t)=>sheet((l+r)/2,(b+t)/2,.002,r-l,t-b,0xb68472);
    band(-28.12,fit.door[0]-.37,main-.6,main+.6);
    for(const x of [cross,18]){
      band(x-.6,x+.6,3.78,main-.6);
      band(x-.6,x+.6,main+.6,x===cross?31.3:32.08);
    }
    band(-36.75,cross-.6,24.78,25.38);
    band(cross+.6,10.2,24.78,25.38);
    mark("floor",n,"二层转角");
  // The shared outer window mullions and doors are built with the shell.
    // Only the service-side partition and interior fittings live here.
    const rear=[...ring.slice(-2),ring[0]];
    for(let i=1;i<rear.length;i++){
      strip(rear[i-1],rear[i],.083,4.7,0,ice);
      strip(rear[i-1],rear[i],.114,.16,.004,claret);
    }
    for(let j=0;j<plan.arc.length-1;j++){
      const a=plan.arc[j],b=plan.arc[j+1];
      for(const z of (j<36?[.174,1.423,2.645,3.94]:[.014,1.986,2.578,3.94]))strip(a,b,.15,.042,z,trim,2);
      steelBox(...a,.19,.084,.09,3.77);
    }
    mark("floor",n,"立柱与吊顶");
  // Set out both the soffit and the column jackets from the counter face.
    const drop=fit.soffit,gridEdge=fit.front;
    for(const [x,y] of piers){
      const onGrid=y>24&&x<10,top=onGrid?3.48:4.68;
      rod([x,y,.02],[x,y,top],.348,0xc5c8c6,40);
      for(const [z,h,r,c] of [[0,.223,.37,claret],[.223,.026,.373,trim],[1.37,.012,.352,trim],
        [2.74,.012,.352,trim],...(onGrid?[[3.39,.066,.372,trim]]:[[3.91,.385,.369,0x19624d],[4.295,.385,.382,ice]])])
        rod([x,y,z],[x,y,z+h],r,c,40);
      for(let j=0;j<6;j++){
        const a=Math.PI*j/3;
        steelBox(x+.348*Math.cos(a),y+.348*Math.sin(a),.246,.009,.009,top-.28,0x727f7e);
      }
    }
    function beamSpan(y){
      const xs=[];
      for(let j=0;j<ring.length;j++){
        const [a,b]=ring[j],[c,d]=ring[(j+1)%ring.length];
        if((b<=y)!==(d<=y))xs.push(a+(c-a)*(y-b)/(d-b));
      }
      return [y,Math.min(...xs)+.6,Math.max(...xs)-.6];
    }
    const spans=[6.42,12.98,19.45,25.94,32.45,40.42,47,55,63,71,79,87,93].map(beamSpan);
    for(const [y,a,b] of spans){
      box((a+b)/2,y,4.25,b-a,.368,.43,white);
      rod([a,y+.336,4.128],[b,y+.336,4.128],.056,0x9c3936,10);
      for(let j=a+1;j<b;j+=3.66)box(j,y+.339,4.104,.053,.043,.571,trim);
    }
    function fan(x,y){
      const col=0x42736a;
      rod([x,y,3.43],[x,y,height],.021,col);
      rod([x,y,3.39],[x,y,3.504],.128,col,14);
      rod([x,y,3.375],[x,y,3.396],.092,steel,12);
      for(let i=0;i<3;i++){
        const a=i*TAU/3+x*y,c=Math.cos(a),s=Math.sin(a);
        const v=(r,d)=>[x+r*c-d*s,y+r*s+d*c,3.453+d*.17];
        face(v(.087,-.038),v(.815,-.088),v(.836,.069),v(.093,.054),col,2);
      }
    }
    // Terminate suspended lights at the actual curved window and the grid.
    const edgeAt=x=>Math.min(...plan.arc.slice(1).flatMap(([u,v],i)=>{
      const [a,b]=plan.arc[i];
      return (a<=x&&x<u)?[b+(v-b)*(x-a)/(u-a)]:[];
    }));
    for(let x=-34.5;x<36;x+=5){
      const lo=x< -32?24.4:x< -17.8?17.65:edgeAt(x)+.48;
      const hi=x<8?gridEdge-.18:x<17?27.18: x<26?31:27.56;
      if(hi-lo<1.55)continue;
      steelBox(x,(lo+hi)/2,3.736,.089,hi-lo,.084,0x747d80);
      const N=Math.floor((hi-lo)/2.42)||1;
      for(let j=0;j<N;j++){
        const y=lo+(j+.5)*(hi-lo)/N;
        rod([x,y,3.72],[x,y,height],.011);
        steelBox(x,y,3.686,.157,1.34,.052,trim);
        for(const s of [-1,1])beamLight(x+s*.043,y,3.668,.032,1.26);
      }
    }
    for(let x=-27;x<=33;x+=5)for(const y of [5.82,10.9,16.37,22.21,27.73]){
      if(y>25&&x<17||x< -17.8&&y<18||y<edgeAt(x)+1||!routeInside(x+1,y-1,ring))continue;
      fan(x,y);
      const v=y+1.39;
      if((x+12)%15===0&&v<25){
        steelBox(x,v,3.94,1.073,1.073,.368,frame);
        box(x,v,3.888,1.135,1.135,.063,white);
        box(x,v,3.877,.94,.94,.018,dark);
        for(let k=-4;k<=4;k++)box(x,v+k*.095,3.87,.76,.057,.022,ice);
      }else{
        rod([x,v,4.24],[x,v,height],.013);
        tube([x,v,4.065],[x,v,4.238],.159,trim,.053,2,12);
        disk(x,v,4.061,.153,0xfff6db,12);
      }
    }
    // Moulded two-seat units share a U-shaped tubular foot. The long
    // tables run across the line of sight from the aisle to the exit.
    const seatingRows=[];
    function seating(x,y,count,kind){
      if(![-1,1].every(u=>[-1,1].every(v=>routeInside(x+u*1.06,y+v*(count*unit/2+.06),ring))))return;
      const length=count*unit;
      if(piers.some(([a,b])=>Math.abs(x-a)<1.31&&Math.abs(y-b)<length/2+.44))throw Error('Pier in seat '+x+','+y);
      seatingRows.push({x,y,count,kind,length});
      for(let j=0;j<count;j++){
        const b=y+(j-(count-1)/2)*unit;
        if(premium){hi('row'+kind,worldSeat,x,b,0,unit);continue}
        box(x,b,.714,.742,unit-.008,.038,kind===1?0xd2d5c8:0x8abdc6,3);
        box(x,b,.752,.735,unit-.012,.006,kind===1?0xc7cbbc:0x95c8cf,3);
        box(x,b,.704,.731,unit-.017,.012,0x79a9a9);
        box(x,b,.651,.42,unit-.075,.052,trim);
        box(x,b,.759,.095,.163,.002,ice);
        for(let k=0;k<4;k++)box(x+.01*k,b,.761,.005,.133,.001,0x71837b);
        for(const s of [-1,1]){
          const a=x+s*(kind===2?.669:.625);
          if(kind!==2){
            rod([x-s*.165,b,.687],[a,b,.286],.038,trim);
            rod([a,b-.359,.287],[a,b+.359,.287],.023,trim);
          }
          for(const d of [-1,1]){
            if(kind!==2){
              const bend=angle=>[a,b+d*(.359+.071*Math.sin(angle)),.211+.076*Math.cos(angle)];
              for(let u=0;u<3;u++)rod(bend(u*Math.PI/6),bend((u+1)*Math.PI/6),.023);
              rod([a,b+d*.43,.211],[a,b+d*.43,.022],.023);
              rod([a,b+d*.43,.022],[a,b+d*.43,.003],.035,dark);
            }else{
              steelBox(x+.237*s,b+.543*d,.012,.04,.044,.691,trim);
            }
            const t=b+d*(kind===2?unit/4:.296);
            if(kind===2){
              for(const m of [-1,1])for(const p of [-1,1])
                box(a+m*.185,t+p*.196,.012,.027,.026,m===s?.836:.416,0xb4b2a5,2);
              box(a,t,.429,.413,.426,.041,0xd4c4a1);
              for(let k=0;k<3;k++)box(a+.182*s,t,.535+.133*k,.025,.391,.061,0xa6a59f,2);
              continue;
            }
            rod([a,t,.291],[a,t,.417],.042);
            const col=kind===1?0xc26723:0xe9d3b1;
            const seat=(i,r,h=0)=>{
              const th=i*TAU/16,u=Math.cos(th),v=Math.sin(th);
              const back=Math.max(0,u);
              return [a+s*(u*.221*r+.024*h*back),t+.211*v*r,.412+.019*r*r+h*(.016+.23*Math.pow(back,.85))];
            };
            for(let k=0;k<16;k++){
              face([a,t,.418],seat(k,1),seat(k+1,1),null,col,2);
              face(seat(k,1),seat(k,1,1),seat(k+1,1,1),seat(k+1,1),col,2);
              face(seat(k,1,1),seat(k,1.067,1),seat(k+1,1.067,1),seat(k+1,1,1),col,2);
              face(seat(k,1.067,1),seat(k,.945),seat(k+1,.945),seat(k+1,1.067,1),col,2);
            }
          }
        }
        if(rnd()<.026)meal(x,b-.283,.759);
      }
    }
    mark("floor",n,"连排桌椅");
    // Surveyed zones. Each entry is a complete run, not a clipped floor grid.
    const top=main-fit.aisle/2, bottom=main+fit.aisle/2;
    const runs=(centres,edge,count,kind,sign=-1)=>{
      for(const x of centres)seating(x,edge+sign*count*unit/2,count,kind);
    };
    runs([-22.03,-19.68],19.97,1,2);
    runs([-15.75,-13.25,-10.75,-8.25,-5.75,-3.25,-.75],top,5,2);
    runs([4.25,6.75,9.25,11.75,14.25,16.75,19.25,21.75,24.25],top,5,0);
    runs([26.53,28.58,30.61],top,5,0);
    // The dish cart occupies the bay against the inset windows.

    // This bay is reserved for the L-shaped dish return and the bin trolley.
    // The marked strip follows the piers from the balcony doors to the cross aisle.
    mark('floor',n,'柱列旁 · 分体桌椅与连体桌椅');
    runs([-23.58,-20.49,-17.96],bottom,2,2,1);
    runs([-15.54,-13.33,-10.62,-8.19,-5.77,-3.32],bottom,2,0,1);
    runs([4.32,6.64,9.62,12.12,14.62,19.62,22.12,24.62],bottom,3,0,1);
    runs([26.65,29.58],bottom,2,0,1);
    // Orange shells face each other one full aisle back from the single seats.
    mark('floor',n,'弧窗内侧 · 橙椅和分体桌组');
    runs([-13.25],12.07,1,2);
    runs([-10.75],12.07,2,2);
    runs([-8.25],12.07,3,2);
    runs([-5.75,-3.25,-.75],12.07,4,2);
    runs([4.25,6.75,9.25,11.75,14.25],12.07,5,1);
    runs([16.75,19.25],12.07,4,1);
    runs([21.75],12.07,3,1);
    runs([24.25,26.75,29.25],12.07,4,0);
    runs([31.16],13.35,4,0);
    runs([34.25],13.35,3,0);
    const roundX=-28.86,roundTables=[[roundX,18.89]];
    // Centres and footprints are also used by the cut plan and validation.
    const beds=[[-27.33,21.86,.41,9.24],[-28.93,20.45,2.79,.375],[-29.52,26.28,3.97,.4]];
    const booths=[18.49,20.69,22.89];
    const endTables=[[-29.04,22.37,1.45,.78],[-29.39,24.57,1.52,.77],[-31.11,25.64,1.67,.69]];
    const endWall={wall:-32.46,piers:[23.46,26.29,31.31],booths,beds,endTables};
    mark('floor',n,'二楼最里 · 圆桌与木椅');
    function chair(x,y,a,color,style='ladder'){
      if(premium){
        hi(style==='carved'?'carved':style==='wood'?'looseOak':'loose',
          (u,v,z)=>worldSeat(x+u*Math.cos(a)-v*Math.sin(a),y+u*Math.sin(a)+v*Math.cos(a),z));
        return;
      }
      const tag=group(),wood=style==='wood'||style==='carved',carved=style==='carved';
      const frameColor=wood?color:style==='iron'?0x353736:0x9c9a91;
      for(const k of [-1,1])for(const v of [-1,1]){
        const top=[.167*k,.166*v,.438];
        rod([.193*k,.19*v,.004],top,wood?.024:.016,frameColor,8);
        if(v>0)rod(top,[.184*k,.216,carved?.959:.817],.019,frameColor);
      }
      box(0,0,.427,.422,.421,.039,wood?0xdfb470:color);
      if(wood){
        for(let i=-3;i<=3;i++)
          rod([i*.045,.166,.442],[i*.049,.219-.006*i*i,carved?.931:.791],carved?.018:.013,color);
        for(let i=-4;i<4;i++)
          rod([i*.051,.225-.004*i*i,(carved?.962:.795)-.002*i*i],[(i+1)*.051,.225-.004*(i+1)**2,(carved?.962:.795)-.002*(i+1)**2],carved?.043:.034,color,9);
        if(carved){
          box(0,.188,.513,.331,.065,.398,0x6e3525);
          box(0,.143,.549,.264,.036,.325,0xb48156);
          for(let j=-2;j<=2;j++)rod([j*.038,.178,.955],[j*.038,.234,.955],.044-.007*Math.abs(j),0x7e3e29);
        }
      }else for(const z of [.588,.709,.796])box(0,.192,z,.401,.036,.057,frameColor);
      place(tag,x,y,Math.cos(a),Math.sin(a));
    }
    for(const [x,y] of roundTables){
      rod([x,y,.017],[x,y,.051],.365,frame,28);
      rod([x,y,.051],[x,y,.717],.081,trim,16);
      rod([x,y,.715],[x,y,.748],.795,0xb7a590,48);
      rod([x,y,.748],[x,y,.761],.788,0xe9deca,48);
      disk(x,y,.762,.788,0xf1e9da,3,48);
      for(let j=0;j<6;j++){
        const a=j*TAU/6;
        chair(x+1.036*Math.cos(a),y+1.036*Math.sin(a),a-Math.PI/2,0x663420,'carved');
      }
    }
    {
      mark('floor',n,'二楼最里 · 转角花槽与散座');
      // The long planter returns at the window end. A shorter divider
      // separates the round table from the loose square-table group.
      const savedSeed=seed;
      for(const [x,y,w,d] of beds){
        const g=group(),L=Math.max(w,d),W=Math.min(w,d),panels=Math.ceil(L/1.8);
        box(0,0,.003,L-.042,W-.042,.078,timber,55);
        for(let i=0;i<panels;i++){
          const u=L*((i+.5)/panels-.5),size=L/panels-.008;
          box(u,0,.078,size,W,.664,oak,58);
          box(u,0,.742,size,W+.008,.145,white);
        }
        box(0,0,.887,L-.02,W-.04,.008,dark,55);
        for(let u=-L/2+.09;u<L/2;u+=.113){
          const v=(rnd()-.5)*.16;
          for(let i=0;i<12;i++){
            const a=i*2.4+rnd()*.6,dx=Math.cos(a),dy=Math.sin(a);
            const r=.09+.114*rnd(),h=.066+.131*rnd(),b=.026+.026*rnd();
            const p=[u,v,.896],tip=[u+r*dx,v+r*dy,.882+h*.74];
            const q=[u+r*.51*dx,v+r*.51*dy,.896+h];
            for(const s of [-b,b]){
              const lip=[q[0]-s*dy,q[1]+s*dx,q[2]-.037];
              const col=i%3?0x396131:0x86934b;
              face(p,q,lip,null,col,i%4?56:58);
              face(lip,q,tip,null,col,i%3?55:56);
            }
          }
          if(u+L*.5<.18||rnd()<.048){
            rod([u,v,.89],[u+.036,v,1.16],.006,green);
            for(let i=0;i<5;i++)rod([u+.035,v,1.14],[u+.042+.046*Math.cos(i*1.25),v+.06*Math.sin(i*1.25),1.194],.029,red);
          }
        }
        place(g,x,y,w>d?1:0,w>d?0:1);
      }
      seed=savedSeed;
      const cafeTable=(x,y,w,d)=>{
        box(x,y,.716,w,d,.048,mint,58);
        box(x,y,.676,w-.13,d-.114,.04,trim,2);
        for(const s of [-1,1]){
          const a=x+s*(w/2-.138);
          rod([a,y,.081],[a,y,.68],.031);
          for(const k of [-1,1]){
            rod([a,y,.186],[a,y+k*.298,.045],.023);
            rod([a,y+k*.298,.013],[a,y+k*.298,.056],.033,dark);
          }
        }
      };
      for(const [i,[x,y,w,d]] of endTables.entries()){
        cafeTable(x,y,w,d);
        for(const dx of [-.349,.349])for(const s of [-1,1]){
          if(i===2&&s===1)continue;
          chair(x+dx,y+.603*s,s>0?0:Math.PI,trim);
        }
      }
      // Paired, buttoned bench backs are perpendicular to the blank wall.
      mark('floor',n,'二楼最里 · 靠墙软包卡座');
      for(const y of booths){
        const x=-31.535;
        if(premium){hi('padded',worldSeat,x,y);continue}
        cafeTable(x,y,1.247,.763);
        for(const s of [-1,1]){
          const v=y+s*.812;
          box(x,v,.045,1.274,.564,.342,oak,58);
          box(x,v-s*.042,.387,1.274,.483,.082,0xbba27c);
          box(x,v+s*.239,.046,1.279,.114,1.014,oak,58);
          box(x,v+s*.158,.463,1.246,.093,.57,0xc5af8c);
          for(let j=-3;j<=3;j++)for(const z of [.592,.755,.912]){
            const a=x+.16*j;
            rod([a,v+s*.113,z],[a,v+s*.099,z],.018,timber);
          }
        }
      }
      mark('floor',n,'二楼最里 · 高窗、方柱与挂钟');
      const {wall:X,piers:P}=endWall;
      const col=[.476,.634,.435];
      for(let i=0;i<P.length;i++){
        const y=P[i],w=col[i];
        box(X+.083,y,.003,.524,w,4.65,ice,58);
        for(const z of [.09,1.52,2.965,3.239,3.54]){
          box(X+.086,y,z,.531,w+.009,.015,frame,56);
        }
        if(i===P.length-1)continue;
        const lo=y+w/2,hi=P[i+1]-col[i+1]/2,span=hi-lo,count=i?8:4;
        box(X,(lo+hi)/2,3.693,.225,span,.981,white);
        box(X,(lo+hi)/2,0,.24,span,.117,stone);
        const levels=[.116,1.989,2.573,3.151,3.69];
        for(let j=0;j<=count;j++){
          const v=lo+j*span/count;
          box(X+.069,v,.108,.086,.045,3.612,steel,58);
          if(j===count)continue;
          for(let l=1;l<levels.length;l++){
            const z=levels[l-1];
            box(X+.019,v+span/count/2,z,.018,span/count-.036,levels[l]-z,0x657b80,59);
          }
        }
        for(const z of levels)box(X+.075,(lo+hi)/2,z,.089,span,.047,steel,58);
        if(!i)for(const d of [-1,1]){
          const v=(lo+hi)/2+d*.058;
          box(X+.144,v,1.03,.067,.044,.274,steel,2);
          box(X+.132,v+d*.495,1.236,.019,.956,.03,green,56);
        }
      }
      // The clock is on the pier between the glazed bays, just below the grid.
      const clockX=X+.445,clockY=P[1],clockZ=2.395;
      rod([clockX-.11,clockY,clockZ],[clockX,clockY,clockZ],.188,dark,36);
      rod([clockX,clockY,clockZ],[clockX+.014,clockY,clockZ],.16,white,36);
      for(let j=0;j<12;j++){
        const tick=r=>[clockX+.024,clockY+r*Math.sin(j*TAU/12),clockZ+r*Math.cos(j*TAU/12)];
        rod(tick(.122),tick(.15),.007,dark);
        if(j===2||j===11)rod(tick(0),tick(j===2?.114:.086),.009,dark);
      }
      box(clockX-.092,clockY,1.18,.05,.403,.59,trim,56);
      box(clockX-.061,clockY,1.212,.018,.348,.521,white);
      box(X+.51,29.26,.002,.713,1.892,1.727,steel,56);
      for(const k of [-1,1]){
        box(X+.883,29.26+k*.455,.08,.043,.902,1.57,steel,58);
        box(X+.936,29.26+k*.097,.682,.063,.023,.525,frame,55);
      }
      // Exposed conduit runs over the booths before turning to the soffit.
      mark('floor',n,'二楼最里 · 明管、吊灯与吊顶空调');
      const wallFace=X+.057;
      for(const [y,bot] of [[18.86,1.69],[21.18,1.218],[22.62,2.314]]){
        rod([wallFace,y,bot],[wallFace,y,4.24],.014,white);
        box(wallFace+.013,y,bot,.037,.18,.09,ice,58);
      }
      box(wallFace+.028,18.86,1.04,.04,.54,.634,trim,56);
      box(wallFace+.073,18.86,1.753,.092,.314,.152,white);
      for(const s of [-1,1])rod([wallFace+.079,18.86+s*.11,1.931],[wallFace+.158,18.86+s*.11,1.931],.053,trim);
      for(let i=0;i<3;i++){
        const y=22.24+i*.088,z=4.395-i*.071;
        const path=[[-26,y,z],[-30.82,y,z],[-31.45,y+.12,z],[-31.94,y+.38,z-.16],[-32.09,23.39,z-.39],[-32.04,24.84,z-.64]];
        for(let j=1;j<path.length;j++)rod(path[j-1],path[j],.039,ice,10);
      }
      const ax=-28.44,ay=24.09;
      box(ax,ay,3.649,.981,1.684,.367,frame,55);
      box(ax,ay,3.578,1.087,1.844,.073,white);
      box(ax,ay,3.571,.956,1.694,.012,frame,55);
      box(ax,ay,3.56,.615,1.292,.037,stone,58);
      for(const s of [-1,1]){
        for(let i=0;i<2;i++)box(ax+s*(.359+i*.067),ay,3.551,.027,1.419,.027,white);
        for(const k of [-1,1])rod([ax+s*.431,ay+k*.747,3.976],[ax+s*.431,ay+k*.747,4.68],.012,trim);
      }
      rod([-29.52,22.41,3.988],[-29.52,22.41,4.68],.018,trim);
      tube([-29.52,22.41,3.881],[-29.52,22.41,4.065],.137,steel,.044,2,20);
      disk(-29.52,22.41,3.877,.13,white,12,20);
      fan(-27.6,25.02);
    }
    mark("floor",n,"弧窗 · 方桌与分体靠背椅");
    let windowSeats=0;
    const windowPoints=[],windowRuns=[],windowPiers=[];
    {
    const P=(t,d,z=0)=>[...plan.local(...westArc.windowPoint(t,d)),z];
    // Leave the cross-aisle open right up to the curved glass and
    // keep the window pair out of the four-seat table behind the bins.
    const free=(x,y,R)=>Math.abs(x-cross)>fit.crossWidth/2+R &&
      !(x+DX>49.97 && y+DY>6.75-R) && seatingRows.every(row=>
      Math.hypot(Math.max(0,Math.abs(x-row.x)-.91),Math.max(0,Math.abs(y-row.y)-row.length/2))>R)
      &&piers.every(([a,b])=>Math.hypot(a-x,b-y)>R+.36);
    for(const t of [.091,.258,.42,.58,.736,.885]){
      const [x,y]=P(t,.438);
      if(!free(x,y,.47))continue;
      windowPiers.push([x,y]);
      rod([x,y,0],[x,y,4.49],.346,0xb6baba,24);
      for(const z of [.144,1.464,2.878,4.33])rod([x,y,z],[x,y,z+.021],.355,trim,24);
      rod([x,y,4.328],[x,y,4.67],.371,0xe8e3d9,24);
      rod([x,y,.706],[x,y,.788],.372,ice,28);
      rod([x,y,.012],[x,y,.146],.364,claret,28);
      if(t>.62){
        steelBox(x+.038,y+.35,1.893,.185,.09,.091,ice);
        for(const s of [-1,1])rod([x+.038+s*.058,y+.385,1.99],[x+.038+s*.076,y+.428,2.027],.035,trim,12);
      }
    }
    for(const [first,last] of [[.024,.261],[.263,.641],[.642,.887]]){
      const receipt=[];
      let prev=P(first,.735),at=1.21;
      for(let i=1;i<=180;i++){
        const t=first+(last-first)*i/180,mid=P(t,.735),dx=mid[0]-prev[0],dy=mid[1]-prev[1];
        at-=Math.hypot(dx,dy);prev=mid;
        if(at>0)continue;
        const [x,y]=mid,A=Math.atan2(dy,dx),c=Math.cos(A),s=Math.sin(A);
        const side=[-.615,.615].map(k=>[x+c*k,y+s*k]);
        if(!free(x,y,.979)||side.some(p=>!free(...p,.758))||windowPiers.some(([a,b])=>Math.hypot(x-a,y-b)<1.34))continue;
        const top=group();
        box(0,0,.718,.806,1.15,.048,0xe6e3da,3);
        box(0,0,.027,.507,.544,.036,0x34332f);
        rod([0,0,.055],[0,0,.72],.061,0x353632);
        place(top,x,y,c,s);receipt.push([x,y]);
        for(const [j,[u,v]] of side.entries()){
          chair(u,v,A+(j?-1:1)*Math.PI/2,t<.21||t>.836?0xcc912f:0xbd874c,t<.21||t>.836?'iron':'wood');
          windowSeats++;windowPoints.push([u,v]);
        }
        at=2.15;
      }
      windowRuns.push(receipt);
    }
    }
    // Interior face of the street entrance. Real aluminium rails, a clear
    // transom and red oval signs above the opening rather than a blank panel.
    mark('floor',n,'正门内侧 · 玻璃门框与导视');
    const gateAt=u=>plan.local(...streetDoor.point(u,-.063));
    for(let i=-16;i<14;i++){
      const a=gateAt(i*.57),b=gateAt((i+1)*.57);
      for(const h of [2.60,3.095,3.539])strip(a,b,.071,.051,h,trim,2);
      if(i*.57>=streetDoor.l-.001&&i*.57<streetDoor.r-.001){
        if(i%2===0)steelBox(...a,2.6,.08,.056,.53);
      }else{
        if(i%2===0)steelBox(...a,.004,.08,.071,3.11);
        for(const h of [.052,1.016])strip(a,b,.079,.055,h,trim,2);
      }
    }
    for(const u of streetDoor.directions){
      const [x,y]=gateAt(u);
      tube([x-.104,y,2.86],[x-.075,y,2.86],.205,red,.205,0,24);
      label(u<xiyuanGate.door?'入口':'出口',x-.111,y,2.86,.339,.16,'#fff5de',[-1,0,0]);
    }
    mark("floor",n,"西端至小卖部 · 连续打菜窗口");
    const Y=29.24;
    const bars=[['潮汕自助炒粉王',3],['三鲜',3],['特色小炒',3],['汤粉面',3],['rice',2],['手工水饺',2],['大众菜',3],['small',4],['自选轻食',3],['canton',2],['yue',2],['spicy',2],['湘川小炒',2],['家常小炒',2],['老火靓汤',2],['sugar',2],['roast',4],['lu',2]];
    const cuisine={rice:'五谷鱼粉',small:'精品小份菜',canton:'经典粤菜',yue:'粤菜',spicy:'湘菜',sugar:'广式糖水',roast:'广式烧腊',lu:'潮汕卤味'};
    const bays=bars.reduce((n,[,s])=>n+s,0);
    const stallSigns=[];
    let id=0;
    for(const [index,[board,size]] of bars.entries()){
      const start=group(),m=modules[index],w=m.w,bay=w/size,windowW=bay,x=0;
      const name=cuisine[board]||board;
      stallSigns.push({name,size,w,bay,center:[m.x+w*m.c/2,m.y+w*m.s/2]});
      box(x,Y+1.895,.005,w+.028,.162,height,0x98a298);
      box(x,Y+.507,.013,w,1.054,.805,0xe5dace,40);
      box(x,Y-.021,.021,w,.056,.12,0x8d7861);
      steelBox(x,Y+.299,.818,w,.983,.072,0x62544b);
      steelBox(x,Y-.19,.862,w,.024,.026,trim);
      for(const z of [1.28,1.839,2.276,3.207])steelBox(x,Y,z,w,.085,.036,trim);
      box(x,Y+.519,2.258,w,.733,2.403,white);
      // A stepped grid ceiling follows the bends rather than bridging the shop.
      box(x,Y-drop/2,3.612,w,drop,.96,0x857864);
      // Three runs of warm recessed spots. The split cassette sits flush.
      for(let k=0;k<size;k++)for(const r of [.55,2.45,5.34]){
        const a=x-w/2+(k+.5)*bay;
        box(a,Y-r,3.446,.15,.15,.042,0x806342);
        disk(a,Y-r,3.439,.063,0xffda83,12);
      }
      if(index<10&&index%2===0){
        const v=Y-3.35;
        box(x,v,3.393,1.031,1.031,.09,0xe9e3d5);
        for(const s of [-1,1]){
          box(x+s*.413,v,3.387,.047,.76,.008,0x453d36);
          box(x,v+s*.413,3.387,.76,.047,.008,0x453d36);
        }
        for(let q=-9;q<=9;q++)box(x,v+.031*q,3.389,.596,.018,.008,0xb0a99b);
      }
      for(let j=0;j<size*9;j++)box(x-w/2+j*bay/9,Y-drop/2,3.458,.013,drop,.137,j<3?pine:0xd6c6a6);
      for(let j=0;j<=36;j++)box(x,Y-drop+j*drop/36,3.454,w,.013,.136,0xd7c9b1);
      box(x,Y-drop,3.421,w,.13,.066,pine);
      box(x,Y-drop,3.486,w,.136,.684,trim);
      decal('hills',x,Y-drop-.073,3.826,w,.675);
      for(let j=0;j<size;j++){
        const a=x-w/2+(j+.5)*bay;
        for(const y of [Y-1.49,Y-4.15]){
          if(j%2)beamLight(a,y,3.405,.819,.554,0xeaf4f6);
          else{disk(a,y,3.426,.113,trim);disk(a,y,3.415,.087,0xffdc9a,12)}
        }
      }
      // A continuous aluminium frame sits under the ceiling. Each graphic
      // uses its own source aspect ratio, with margins inside the frame.
      steelBox(x,Y-.01,2.296,w,.254,.976,frame);
      box(x,Y-.146,2.334,w-.042,.029,.899,0xeaf3f2,12);
      if(index<2){
        const front=(u,v,z)=>[u,Y-.165-v,z];
        const relief=(a,b,c,d,col,k)=>face(a,b,c,d===a?null:d,col,k);
        if(index===0){
          signRelief(relief,front,'潮汕',-1.183,0,2.819,.765,.315,60);
          signRelief(relief,front,'自助',-1.183,0,2.457,.765,.315,60);
          signRelief(relief,front,'炒粉王',.117,0,2.481,1.733,.603,60);
          tube([1.286,Y-.168,2.798],[1.286,Y-.191,2.798],.249,stone,.249,56,28);
        }else signRelief(relief,front,'三鲜',-1.02,0,2.484,1.153,.579,60);
      }else if(cuisine[board]){
        const ratio={rice:4.09,small:5.78,canton:3.49,yue:2.145,spicy:1.843,sugar:2.362,roast:2.362,lu:2.442}[board];
        const W=Math.min(w-.082,ratio*.884);
        decal(board,x,Y-.169,2.784,W,W/ratio);
      }else{
        const tw=Math.min(w-.25,.478*name.length);
        label(name,x,Y-.171,2.774,tw,tw/name.length,'#465a56');
      }
      steelBox(x,Y-.071,2.241,w,.372,.067,frame);
      beamLight(x,Y-.188,2.226,w-.19,.079,0xffdfa4);
      steelBox(-w/2,Y-.01,.883,.099,.197,1.361,steel);
      for(let j=0;j<size;j++,id++){
        const u=-w/2+(j+.5)*bay,number=bays-id;
        steelBox(u-windowW/2,Y+.032,.885,.047,.092,1.362,ice);
        box(u,Y+.099,1.839,bay-.056,.075,.393,0xffdfae,12);
        const print=board==='small'?(j%2?'pork':'chicken'):/canton|yue/.test(board)?'local':board==='rice'?'menu':null;
        if(print)decal(print,u,Y+.045,2.036,bay-.071,.382);
        else label(name,u,Y+.044,2.034,Math.min(bay-.122,.247*name.length),Math.min((bay-.122)/name.length,.247),'#983119');
        for(const s of [-1,1]){
          steelBox(u+s*bay*.242,Y+1.224,1.194,bay*.471,.054,.49,s>0?0x7b857d:0x6e7977);
          steelBox(u+s*bay*.235,Y+.651,1.181,bay*.435,.392,.049);
        }
        const numX=u-bay*.5+.139;
        steelBox(numX,Y+.018,1.64,.024,.036,.207);
        tube([numX,Y-.009,1.644],[numX,Y-.048,1.644],.105,0x9e3424,.105,0,24);
        label(String(number),numX,Y-.056,1.644,number>9?.176:.097,.12,'#ffda77');
        if(premium){
          const serv=(r,s,z)=>worldSeat(m.x+m.c*(r-x+m.w/2)+m.s*s,m.y+m.s*(r-x+m.w/2)-m.c*s,z);
          for(let t=-1;t<=1;t++)hi('pan',serv,u+t*bay*.287,-.238,.891,(number+t+1)%5);
          hi('till',serv,u+bay/2-.149,.048,.889);
          hi('prep',serv,u,-1.07,.89,number%2);
          continue;
        }
        for(let t=-1;t<=1;t++){
          const a=u+t*bay*.287;
          steelBox(a,Y+.238,.891,.288,.394,.057,ice);
          box(a,Y+.238,.948,.258,.366,.019,pick([0x784731,0x49954e,0xaf561b,0xc49b3f,0x7d9437]));
          for(let k=0;k<8;k++)box(a+(rnd()-.5)*.197,Y+.21+(rnd()-.5)*.283,.959,.055,.047,.05,pick([0x6e8444,0xce733e,0xe5c487]));
        }
        tube([u,Y+1.12,.89],[u,Y+1.12,1.19],.157,steel,.186,2,12);
        const a=u+bay/2-.149;
        steelBox(a,Y-.048,.889,.058,.061,.151);
        box(a,Y-.028,1.017,.179,.111,.159,frame);
        box(a,Y-.093,1.046,.138,.021,.087,0x417872,12);
      }
      place(start,m.x,m.y,m.c,m.s,x-m.w/2,Y);
      // Mitred tile joint on the public side of each change in direction.
      const next=index+1<bars.length?modules[index+1]:null;
      if(!next)continue;
      // Fan out the dropped grid through the angles between counter bays.
      const a0=Math.atan2(m.s,m.c),a1=Math.atan2(next.s,next.c);
      if(a1-a0>.001){
        const point=(a,r,z)=>[next.x+r*Math.sin(a),next.y-r*Math.cos(a),z];
        const count=Math.ceil((a1-a0)*drop/.16);
        for(let j=0;j<count;j++){
          const a=a0+(a1-a0)*j/count,b=a0+(a1-a0)*(j+1)/count;
          face(point(a,0,3.61),point(a,drop,3.61),point(b,drop,3.61),null,0x887962);
          face(point(a,1.2,3.46),point(a,drop,3.46),point(a,drop,3.61),point(a,1.2,3.61),0xdacbb0);
          if(j%8===3)disk(...point(a,4.43,3.422),.079,0xffe898,12);
        }
        for(let k=1;k<=36;k++){
          const r=drop*k/36;
          for(let j=0;j<3;j++){
            const a=a0+(a1-a0)*j/3,b=a0+(a1-a0)*(j+1)/3;
            face(point(a,r,3.455),point(b,r,3.455),point(b,r,3.61),point(a,r,3.61),0xd8c8ab);
          }
        }
        const ang=(a0+a1)/2,c=Math.cos(ang),s=Math.sin(ang);
        const w=2*drop*Math.sin((a1-a0)/2),d=drop*Math.cos((a1-a0)/2);
        const [x,y]=point(ang,d,0);
        const joint=group();
        box(0,0,3.421,w,.13,.066,pine);
        box(0,0,3.486,w,.136,.684,trim);
        decal('hills',0,-.073,3.826,w,.675);
        place(joint,x,y,c,s);
      }
      if(a1>a0+.001)for(const [z,h,t] of [[.01,.81,.064],[.818,.072,.193],[2.292,.979,.081]])
        rod([next.x,next.y,z],[next.x,next.y,z+h],t,z<.8?ice:trim,12);
    }
    mark("floor",n,"小卖部与寄存柜");
  // A short return at the end of the counters, then the kiosk wraps
    // the rounded shoulder of the entrance. Its glass front faces diagonally
    // into the room. The grill and the tray cart stand in front of this line.
    const [cx,cy]=corner;
    const [rx,ry]=plan.barEnd;
    const cs=(rx-cx)/(len*plan.scale),sn=(ry-cy)/(len*plan.scale);
    // A separate angled wall links the numbered windows to the shop return.
    const [endX]=plan.lockerStart,[lastX,wallY]=plan.line.at(-1);
    const backY=plan.endY,wall=plan.store,locker=plan.lockerStart;
    const rearWidth=Math.hypot(wall[1][0]-endX,wall[1][1]-locker[1]);
    const ac=(wall[1][0]-endX)/rearWidth,as=(wall[1][1]-locker[1])/rearWidth;
    const lockerPoint=(x,y)=>[endX+(x-endX)*ac-(y-backY)*as,locker[1]+(x-endX)*as+(y-backY)*ac];
    strip([lastX,wallY],locker,.19,4.67,0,ice);
    const last=modules.at(-1);
    strip([lastX-1.88*last.s,wallY+1.88*last.c],locker,.19,4.67,0,ice);
    const returnGroup=group();
    strip([endX-.16,backY],[endX+rearWidth,backY],.17,4.65,0,ice);
    strip([endX-.16,backY],[endX+rearWidth,backY],.18,.15,0,claret);
    const mid=(endX+cx)/2;
    box(mid,backY-.16,2.13,cx-endX,.24,.07,trim,2);
    box(mid,backY-.14,3.23,cx-endX,.19,.09,trim,2);
    const wallPrint=(name,x,z,w,h)=>{
      steelBox(x,backY-.184,z-h/2,w+.062,.073,h+.06);
      decal(name,x,backY-.226,z,w,h);
    };
    wallPrint('drink',endX+2.04,2.707,1.927,.841);
    wallPrint('drink',endX+4.58,2.707,1.893,.841);
    wallPrint('juice',endX+6.23,2.707,2.061,.841);
    wallPrint('milk',endX+7.87,1.379,1.461,1.226);
    steelBox(endX+.98,backY-.132,0,1.55,.091,2.264,trim);
    box(endX+.98,backY-.18,.03,1.45,.049,2.118,0x555d5e);
    for(let j=0;j<16;j++)steelBox(endX+.295+j*.091,backY-.219,.052,.079,.029,2.089,j%2?0xa2a6a2:0x747d7e);
    steelBox(endX+.98,backY-.25,2.119,1.465,.104,.104);
    box(endX+1.869,backY-.34,.03,.643,.468,.54,0x902923);
    // Silver jacket and dark red tiled plinth, directly to the left of the lockers.
    const pier=endX+3.052;
    rod([pier,backY-1.54,.015],[pier,backY-1.54,3.59],.349,0xc2c6c3,36);
    for(const h of [.163,1.726,2.892])rod([pier,backY-1.54,h],[pier,backY-1.54,h+.015],.352,trim,36);
    rod([pier,backY-1.54,0],[pier,backY-1.54,.16],.363,0x6b3026,28);
    const lx=endX+4.875,ly=backY-.549;
    for(const s of [-1,1]){
      const u=lx+s*.507;
      box(u,ly,.057,.998,.673,1.965,0xb54039);
      box(u,ly-.36,1.921,.986,.073,.112,0xfdf4df,12);
      for(const dx of [-.397,.397])steelBox(u+dx,ly,0,.059,.548,.081);
      for(let i=-1;i<=1;i++)for(let j=0;j<7;j++){
        const a=u+.312*i,b=.126+.253*j;
        box(a,ly-.351,b,.304,.039,.242,0xefe7d8);
        box(a,ly-.379,b+.023,.237,.025,.19,0x952d28);
        steelBox(a+.134,ly-.397,b+.084,.016,.014,.029);
      }
    }
    box(lx+.496,ly-.411,1.465,.24,.035,.171,0x73b6e5,12);
    box(lx,ly,2.018,2.064,.746,.065,0xfdf9ee);
    steelBox(lx+1.68,backY-.438,.015,.892,.49,2.09,0xb5b5ab);
    for(const k of [-1,1])steelBox(lx+1.68+k*.04,backY-.7,.97,.021,.043,.247,0x575a53);
    // A wall-mounted monitor and the two low work tables in the return.
    box(cx-1.063,backY-.176,2.314,1.33,.11,.788,0x202429);
    for(let i=0;i<3;i++)for(let j=0;j<2;j++)decal('glass',cx-1.063+.413*(i-1),backY-.244,2.706+.352*(j-.5),.398,.342);
    const tables=[backY-4.43,backY-2.43];
    // Blue scale and folding trestle at the end of the bench row.
    box(cx+.612,backY-2.89,.766,.805,1.33,.052,0x795136);
    for(const i of [-1,1])for(const j of [-1,1])
      rod([cx+.612+i*.267,backY-2.89+j*.589,.01],[cx+.612+i*.267,backY-2.89-j*.416,.772],.023);
    box(cx+.612,backY-2.87,.824,.462,.39,.122,0x2994cf);
    steelBox(cx+.612,backY-2.87,.946,.518,.416,.024);
    for(const y of tables){
      box(cx-1.16,y,.704,2.24,.704,.062,0x9c622f);
      for(const dx of [-2.18,-.13])for(const d of [-.272,.272])box(cx+dx,y+d,.015,.059,.062,.69,0x925a26);
      for(const s of [-1,1]){
        const v=y+s*.606;
        box(cx-1.16,v,.391,2.14,.385,.07,0x428425);
        box(cx-1.16,v,.313,1.94,.062,.078,0x3c7226);
        for(const dx of [-2.11,-.21]){
          box(cx+dx,v,.01,.054,.349,.397,0x396e28);
          for(const k of [-1,1])box(cx+dx,v+k*.132,0,.068,.077,.019,0x30312a);
        }
      }
    }
    const soffit=4.99;
    box(mid,backY-soffit/2,3.598,cx-endX,soffit,1.06,0xaea289);
    for(let j=0;j<32;j++)box(mid,backY-.156*j,3.464,cx-endX,.014,.142,j===19||j===20?pine:0xdccfb9);
    for(let x=endX;x<cx;x+=.16)box(x,backY-soffit/2,3.469,.013,soffit,.14,0xdaccb1);
    for(let y=backY-.65;y>backY-soffit;y-=1.22){
      beamLight(mid-1.76,y,3.439,.649,.511);
      for(const i of [.28,1.58,3.517])disk(mid+i,y,3.441,.074,0xffda80,12);
    }
    place(returnGroup,endX,locker[1],ac,as,endX,backY);
    // Fill only the little triangle above the glass, not its view.
    const near=lockerPoint(cx,backY-soffit),far=lockerPoint(cx,backY);
    const seam=(x,y)=>[x,y,3.598];
    face(seam(...near),seam(cx,cy),seam(...wall[1]),seam(...far),0xaea289);
    for(let j=1;j<=30;j++){
      const r=j/31,A=lockerPoint(cx,backY-soffit*(1-r));
      const B=shopXY(0,plan.depth*r);
      rod([...A,3.52],[...B,3.52],.018,0xd9cab0);
    }
    slab([...wall].reverse(),3.33,0xc0c0ba);
    for(let x=cx+1.05;x<37;x+=1.74)for(let y=30.74+plan.retreat;y<backY;y+=1.875){
      if([[0,0],[1,1],[1,-1],[-1,1],[-1,-1]].every(([u,v])=>routeInside(x+.337*u,y+.337*v,wall))){
        beamLight(x,y,3.282,.597,.6);
        steelBox(x,y,3.303,.652,.654,.022,trim);
      }
    }
    for(let i=2;i<wall.length;i++){
      strip(wall[i-1],wall[i],.124,4.63,0,0xd8d4c6);
      strip(wall[i-1],wall[i],.154,.154,0,claret);
    }
    const front=group();
    const normal=[-1,0,0],shop=(key,x,y,z,w,h)=>decal(key,x,y,z,w,h,normal);
    const lettering=(text,x,y,z,w,h,c)=>label(text,x,y,z,w,h,c,normal);
    // Metres in shop frame: +x looks into the shop, +y points left towards the lockers.
    // Glass is queued separately so the till, coolers and the view out have real parallax.
    const {depth,grillEnd}=plan,end=grillEnd+len,panes=[];
    const pane=(x,a,b,z,h,d=0)=>{
      const vertex=(u,t)=>[x+d*u,a+(b-a)*u,z+h*t];
      const toHall=([x,y,z])=>[...shopXY(end-y,x-23.34),z];
      panes.push([vertex(0,0),vertex(1,0),vertex(1,1),vertex(0,1)].map(toHall));
    };
    const doorA=26.31,doorB=29.48;
    const xs=plan.shopFront,head=2.19;
    // Side glazing, at right angles to the storefront. The register and
    // the inside face of the return are separated by one counter length.
    const segments=Math.ceil(depth/1.65),span=depth/segments;
    for(let j=0;j<segments;j++){
      const x=xs+j*span,mid=x+span*.5;
      pane(x,end,end,.071,3.236,span);
      for(const n of [.047,span-.047])steelBox(x+n,end,.053,.011,.063,3.241,0x414949);
      for(const t of [.071,1.076,2.182,3.308])steelBox(mid,end,t,span-.074,.069,.009,0x424c4b);
      steelBox(x,end,0,.063,.084,3.373);
      for(const z of [.029,1.03,head,3.331])steelBox(mid,end,z,span,.084,.041);
      for(const [z,c] of [[1.166,red],[1.123,0xfdda39],[1.08,0x5eac42]])box(mid,end,z,span,.052,.029,c);
      box(mid,end,3.35,span,.113,1.305,ice);
    }
    steelBox(xs+depth,end,0,.065,.088,3.379);
    const posts=[grillEnd,16.36,18.28,20.18,22.19,24.23,doorA,27.88,doorB,30.641,end];
    for(let j=1;j<posts.length;j++){
      const a=posts[j-1],b=posts[j],y=(a+b)/2,w=b-a;
      const gap=a>=doorA&&b<=doorB;
      box(xs+.05,y,3.39,.118,w,1.27,0xd6d8d5);
      for(const z of [head,3.331])steelBox(xs,y,z,.122,w,.068);
      steelBox(xs,a,gap&&a!==doorA?head:0,.095,.053,gap&&a!==doorA?1.16:3.37);
      pane(xs,a,b,head+.032,1.129);
      if(gap)continue;
      pane(xs,a,b,.071,head-.067);
      for(const z of [.028,1.037])steelBox(xs,y,z,.098,w,.048);
      for(const [z,c] of [[1.166,red],[1.123,0xfdda39],[1.08,0x5eac42]])box(xs-.012,y,z,.066,w,.029,c);
      for(const h of [.077,2.168])steelBox(xs,y,h,.059,w,.009,0x3f4546);
      if(a>=doorB){
        shop('paint',xs-.026,y,.545,w-.054,.969);
        continue;
      }
      box(xs,y,.053,.039,w-.045,.98,0x573c34);
      shop(j%2?'paint':'till',xs-.026,y,.545,w-.054,.969);
      decal('soda',xs+.026,y,.535,w-.065,.928,[1,0,0]);
      if(j<5||j>10)shop(j%2?'soda':'drink',xs+.037,y,1.591,w-.072,.79);
    }
    // A propped open, outward swinging glazed leaf with its own rails, print and pull.
    const leafX=22.08,leafY=doorB-.43;
    for(const z of [.026,1.029,2.114])
      rod([xs,doorB,z],[leafX,leafY,z],.028,steel);
    for(const [x,y] of [[xs,doorB],[leafX,leafY]])steelBox(x,y,.02,.052,.053,2.118);
    pane(xs,doorB,leafY,.031,2.081,leafX-xs);
    for(const [z,c] of [[1.166,red],[1.123,0xfdda39],[1.08,0x5eac42]])rod([xs,doorB,z],[leafX,leafY,z],.014,c);
    rod([leafX+.104,leafY-.038,.83],[leafX+.104,leafY-.038,1.26],.02);
    steelBox(23.414,27.91,.006,.178,3.15,.01);
    lettering('小卖部',23.231,27.69,2.708,2.62,.728,'#ffd761');
    lettering('小卖部',23.222,27.69,2.708,2.414,.621,'#c2322e');
    // One bank along the back plus a short return. The pointed end
    // beyond the jog is for stock placed directly on the floor.
    const fridges=[],caseBounds=[];
    for(const [k,first,last,number] of [[1,.16,1.07,8],[2,.17,.12,2]]){
      const [X,Y]=wall[k],[B,D]=wall[k+1];
      const l=Math.hypot(B-X,D-Y),dx=(B-X)/l,dy=(D-Y)/l;
      const nx=sn*dy+cs*dx,ny=cs*dy-sn*dx;
      const width=(l-first-last)/number;
      for(let j=0;j<number;j++){
        const along=first+width*(j+.5);
        const a=X+along*dx,b=Y+along*dy;
        const u=xs-sn*(a-rx)+cs*(b-ry),v=grillEnd-cs*(a-rx)-sn*(b-ry);
        fridges.push([u-nx*.88,v-ny*.88,nx,ny,width]);
        caseBounds.push([a+dy*.468,b-dx*.468,dx,dy,width*.5+.285]);
      }
    }
    for(const [i,[u,v,nx,ny,width]] of fridges.entries()){
      const unit=group(),x=0,y=0;
      const c=[0xab1721,0x37745e,0xe9e6cf,0xb21623,0xab1721,red,0x8c2222,0xd1ae32,0x30644a,red][i];
      box(x+.464,y,.074,.489,1.008,2.014,c);
      steelBox(x+.36,y,.019,.688,.932,.065,dark);
      box(x+.231,y,.184,.044,.949,1.717,0x526368,2);
      for(const s of [-1,1])steelBox(x+.105,y+s*.476,.173,.269,.046,1.728,ice);
      box(x+.084,y,1.862,.267,.985,.216,c);
      box(x+.083,y,.05,.262,.986,.132,c);
      // Revolved front stock, with independently coloured caps, foils and labels.
      const pop=[[0x532c25,0xdb3022,0xbc2113],[0xc79c24,0x417b36,0x9aad38],[0xa7c9d2,0x188bc3,0xebf4ee],
        [0xac5334,0xffb432,0xd86222],[0xa7c8cd,0xe0edfb,0xcc302b],[0xf4e5b8,0x3b6659,0x237462],
        [0x6c3118,0xf06024,0xc63015],[0x452b21,0x253f85,0xf9f3e2],[0x619663,0xa9c934,0x30674b]];
      for(let level=0;level<5;level++){
        const base=.205+.333*level;
        const family=(i*3+level*7+Math.floor(rnd()*3))%pop.length;
        for(let k=0;k<8;k++){
          if(rnd()<.038)continue;
          const [body,wrap,cap]=pop[(family+(k>=5&&i%2?1:0))%pop.length];
          const a=y+(k-3.5)*.105,h=level===4?.233:.254+.034*rnd(),r=.044+rnd()*.004;
          const section=(l,u,R,S,col)=>{
            const at=(j,z,r)=>[x+.072+Math.cos(j*TAU/7)*r,a+Math.sin(j*TAU/7)*r,base+z*h];
            for(let j=0;j<7;j++)face(at(j,l,R),at(j+1,l,R),at(j+1,u,S),at(j,u,S),col,2);
          };
          section(.014,.22,r*.918,r,body);
          section(.22,.665,r,r,wrap);
          section(.665,.773,r,r*.96,body);
          section(.773,.91,r*.96,.024,body);
          section(.91,.998,.026,.026,cap);
          disk(x+.072,a,base+h,.026,cap,2,7);
          for(let line=0;line<2;line++)
            box(x+.072-r,a,base+h*(.37+.135*line),.01,.039+.017*line,.016,line?white:0xf1d269);
        }
        steelBox(x+.059,y,base-.019,.239,.92,.018,0xe6eddf);
        for(const s of [-1,1])box(x-.067,y+s*.209,base-.013,.014,.086,.027,0xffea9a);
      }
      const corner=(t,z)=>[u-nx*.041-ny*t,v-ny*.041+nx*t,z];
      const A=corner(-width*.46,0),B=corner(width*.46,0);
      pane(A[0],A[1],B[1],.182,1.679,B[0]-A[0]);
      for(const s of [-1,1]){
        box(x-.086,y+s*.457,.195,.035,.024,1.675,0xdffaff,12);
        steelBox(x-.063,y+s*.488,.15,.066,.031,1.917,ice);
      }
      for(const z of [.191,.518,.85,1.182,1.514,1.854])steelBox(x-.064,y,z,.05,.931,.015,ice);
      box(x-.102,y+.356,.827,.053,.025,.416,trim,2);
      for(let j=-5;j<=5;j++)box(x-.028,y+j*.073,.091,.015,.014,.068,dark);
      if([0,3,4,5,6,9].includes(i)){
        shop('chill',-.059,0,1.971,.975,.195);
        shop('ribbon',-.059,0,.118,.974,.122);
      }else lettering(['汽水','果汁','冷饮','矿泉水','茶饮'][i%5],x-.062,y,1.998,.87,.144,'#fff1ce');
      if(i<8&&i%2===0)shop(i%4?'soda':'refresh',.627,-.5,2.708,1.997,1.147);
      // Scale the cabinet width only, keeping the 72.8 cm depth and 2.09 m height.
      for(let q=unit[0];q<n;q+=10)data[q+1]*=(width-.012)/1.008;
      for(let q=unit[1];q<labels.length;q++)labels[q].width*=(width-.012)/1.008;
      place(unit,u,v,nx,ny);
    }
    // Positive local y is the visitor's left on entering. The till is
    // perpendicular to the front glass and the cashier stands behind it.
    const cash=plan.register;
    const {x:tx,y:ty,dx:tw,dy:td}=cash;
    // Steel perimeter, plinth, receipt printer and cable grommet.
    for(const k of [-1,1])steelBox(tx,ty+k*.336,.857,tw,.02,.026);
    for(const z of [.246,.536,.829]){
      box(tx,ty+.337,z-.163,tw-.123,.021,.176,0x6d4733);
      steelBox(tx,ty+.357,z-.08,.152,.012,.025,steel);
    }
    disk(tx+.174,ty+.244,.929,.043,frame);
    box(tx-.084,ty+.173,.935,.178,.166,.133,frame);
    box(tx-.084,ty+.173,1.07,.124,.021,.033,paper);
    for(let j=0;j<7;j++){
      const a=.22*Math.sin(j*.47);
      rod([tx+.214,ty+.182+a*.37,1.09-j*.023],[tx+.214,ty+.182+.081*Math.sin((j+1)*.47),1.09-(j+1)*.023],.005,dark);
    }
    box(tx,ty,.035,tw,td,.833,0x996033);
    steelBox(tx,ty,.871,tw+.074,td+.071,.056,frame);
    steelBox(tx,ty,.012,tw-.023,td-.034,.068,trim);
    shop('till',tx-tw*.5-.009,ty,.46,td,.815);
    decal('till',tx,ty-td*.5-.008,.469,tw-.055,.798);
    for(const x of [tx-tw/2+.023,tx+tw/2-.023])steelBox(x,ty-.351,.071,.026,.03,.8);
    box(tx+.269,ty,.934,.384,.242,.053,dark);
    box(tx+.269,ty+.054,.987,.065,.053,.158,trim);
    box(tx+.269,ty+.054,1.054,.362,.058,.208,dark);
    box(tx+.269,ty+.09,1.071,.326,.012,.178,0x88bec9,2);
    box(tx+.269,ty-.191,1,.164,.087,.107,frame);
    box(tx+.269,ty-.243,1.018,.144,.023,.084,0x436170);
    for(let i=0;i<6;i++){
      const x=tx-.724+i*.097;
      box(x,ty-.115,.929,.086,.138,.143,pick(inks));
      box(x,ty-.186,.998,.072,.01,.033,ice);
      box(x,ty-.186,.966,.052,.011,.009,brass);
    }
    for(let j=0;j<5;j++)box(tx-.537+.003*j,ty+.166,.929+j*.006,.384,.206,.005,white);
    for(let j=0;j<6;j++)box(tx-.538,ty+.098+j*.023,.959,.262,.002,.001,0x868785);
    for(const s of [-1,1]){
      box(tx+.268,ty+s*.086,1.07,.328,.005,.174,0x19272b);
      for(let j=0;j<4;j++)box(tx+.259,ty+s*.091,1.094+j*.039,.244,.004,.013,0x88d1ae,12);
    }
    mark("floor",n,"货架");
  // Gondolas are on the shop side of the partition behind the barbecue.
    for(const [x,y,w,d] of plan.shelves){
      const wide=w>d,L=wide?w:d;
      for(const s of [-1,1])steelBox(x+(wide?s*(L/2-.018):0),y+(wide?0:s*(L/2-.018)),.016,.036,.035,1.787,ice);
      for(const z of [.115,.456,.797,1.138,1.479]){
        steelBox(x,y,z,w,d,.038);
        const lip=wide?d:w;
        for(const side of [-1,1]){
          box(x+(wide?0:side*(lip*.49)),y+(wide?side*(lip*.49):0),z,wide?L:.028,wide?.028:L,.049,0x983523);
          for(let i=.097;i<L-.064;i+=.169){
            const a=x+(wide?i-L/2:side*lip*.233),b=y+(wide?side*lip*.233:i-L/2);
            const row=Math.round((z-.115)/.341),slot=Math.floor(i/.169),brand=Math.floor(slot/3)+row+(wide?1:0);
            const col=[0xc43620,0xedba28,0x438958,0x327ea3,0xf1dca6,0xac3036,0x553927,0xeb6b27][(brand+Math.round(y)+8+side)%8];
            const h=.182+.051*(brand%2)+.016*rnd();
            const pack=(r,u,v,dx,dy,dz,c)=>box(a+(wide?u:r*side),b+(wide?side*r:u),z+.036+v,wide?dy:dx,wide?dx:dy,dz,c);
            if(slot%3===1){
              pack(lip*.292,0,-.036,.007,.118,.047,0xefddab);
              pack(lip*.292+.005,.008,-.019,.003,.068,.009,0x983523);
            }
            if(row===1||row===3&&brand%2===1){
              // Tapered noodle bowls with rolled lids and a printed stripe.
              const layers=row===1?2:1;
              for(let l=0;l<layers;l++){
                const base=z+.039+l*.133;
                const wrap=(u,v,R,r,c)=>tube([a,b,base+u],[a,b,base+v],R,c,r,0,9);
                wrap(0,.115,.049,.076,col);
                wrap(.043,.066,.060,.065,0xffefc6);
                wrap(.115,.13,.08,.08,0xf4dfb3);
                disk(a,b,base+.131,.067,col,0,10);
              }
            }else if(row===0){
              pack(0,0,.005,.166,.151,h,col);
              pack(.085,0,h*.56,.005,.143,.055,0xffeac6);
              pack(.089,0,h*.635,.005,.079,.016,col);
              pack(.084,0,h*.24,.006,.096,.017,0xf4cf62);
            }else{
              // A pouch has a gusseted foot, a broad shoulder and a narrow sealed edge.
              const bands=[[.003,.047,.062],[.035,.074,.07],[h*.76,.066,.077],[h,.009,.076]];
              const corners=([v,r,l])=>{
                const [u,t]=wide?[l,r]:[r,l];
                return [[-u,-t],[u,-t],[u,t],[-u,t]].map(([dx,dy])=>[a+dx,b+dy,z+.036+v]);
              };
              for(let k=1;k<bands.length;k++){
                const lo=corners(bands[k-1]),hi=corners(bands[k]);
                for(let j=0;j<4;j++)face(lo[j],lo[(j+1)%4],hi[(j+1)%4],hi[j],col);
              }
              pack(0,0,h,.017,.155,.014,0xf5ddab);
              pack(.069,0,h*.47,.008,.119,h*.23,0xffeac6);
              for(const k of [-1,1])pack(.074,.021*k,h*.53,.005,.031,h*.08,col);
              pack(.075,0,h*.22,.004,.088,.013,0xf4cf62);
            }
          }
        }
      }
    }
    mark("floor",n,"整箱堆货");
  // Cases sit directly on the floor in the last bay. No wall or doorway.
    for(const [j,[x,y,w,d,layers,type]] of plan.stock.entries()){
      const h=type===2?.274:type===1?.263:.32;
      for(let k=0;k<layers;k++){
        const a=x+.005*Math.sin(j+5*k),b=y+.007*Math.cos(j+7*k),z=.013+h*k;
        if(!type){
          const kraft=[0xbf8957,0xba8753,0xc79866,0xcd9d67,0xb8814d][(k+3*j)%5];
          const ink=j%3===0?0x713629:0x523d31;
          box(a,b,z,w,d,h-.004,kraft);
          box(a,b,z+h-.004,.061,d,.002,0xd9b17c);
          box(a,b,z+h-.002,.003,d,.001,0x9c764b);
          for(const s of [-1,1]){
            const v=b+s*(d/2+.001);
            box(a,v,z+h-.086,.062,.002,.083,0xd0a577);
            box(a-w*.249,v,z+.08,.147,.003,.087,0xe7e2cf);
            for(let i=-3;i<=3;i++)box(a-w*.25+i*.014,v+.002*s,z+.105,i%2?.004:.008,.002,.039,ink);
            box(a+w*.282,v,z+.109,.078,.003,.021,ink);
            box(a+s*(w/2+.001),b,z+.095,.003,d*.695,.023,ink);
            box(a+s*(w/2+.001),b,z+.131,.003,d*.695,.008,ink);
          }
        }else if(type===1){
          // Six by four mineral water multipacks, foil labels and blue caps.
          box(a,b,z,w,d,.184,0x98c5ce,2);
          box(a,b,z+.063,w+.002,d+.002,.08,0x237baa,2);
          for(const t of [.064,.119])box(a,b,z+t,w+.004,d+.004,.008,ice);
          for(let i=0;i<4;i++)for(let l=0;l<6;l++){
            const px=a+w*((i+.5)/4-.5),py=b+d*((l+.5)/6-.5);
            tube([px,py,z+.183],[px,py,z+.234],.045,0xc3dce0,.018,2,6);
            rod([px,py,z+.233],[px,py,z+.257],.019,0x1363a0);
          }
        }else{
          const c=k%3===0?0x882727:0xbd3521;
          box(a,b,z,w,d,h-.006,c);
          for(const t of [.005,h-.04])box(a,b,z+t,w+.014,d+.014,.028,c,2);
          for(const s of [-1,1]){
            box(a,b+s*d*.5,z+.172,.16,.01,.047,0x4d251c);
            box(a+s*w*.5,b,z+.172,.01,.16,.047,0x4d251c);
            for(let l=-3;l<=3;l++)box(a+s*w*.5,b+l*d*.12,z+.052,.014,.024,.094,0x862619);
          }
        }
      }
    }
    const cart=(x,y,length,across=false)=>{
      const bar=(u,v,z,w,d,h,c)=>across?steelBox(x+u,y+v,z,w,d,h,c):steelBox(x+v,y+u,z,d,w,h,c);
      for(const z of [.101,.48,.863])bar(0,0,z,length,.552,.034,trim);
      for(const s of [-1,1])for(const t of [-1,1]){
        const a=(length/2-.035)*s;
        bar(a,t*.24,.046,.029,.032,1.04,steel);
        bar(a,t*.24,.009,.094,.055,.094,frame);
      }
      for(const s of [-1,1])bar(0,.24*s,1.079,length,.024,.024,trim);
    };

    mark("floor",n,"茶饮机与置物柜");
    const teaService=group();
  // The orange self-service tea cabinet and the open wooden cubbies are OUTSIDE.
    box(22.909,25.313,.065,.791,1.626,2.764,0xb05623);
    box(22.909,25.313,2.246,.81,1.663,.671,0xf6811e,12);
    steelBox(23.316,25.313,2.246,.006,1.663,.672,0x9c6542);
    for(const y of [24.53,26.09])steelBox(23.321,y,2.26,.009,.027,.647,0xb58b6d);
    shop('kiosk',22.487,25.313,2.585,1.659,.665);
    lettering('每日鲜制   24h   自助取饮',22.488,25.313,2.158,1.534,.143,'#fff1cd');
    shop('iceFront',22.49,25.313,1.166,1.566,1.799);
    for(const s of [-1,0,1]){
      steelBox(22.466,25.313+s*.79,.25,.085,.043,1.827,white);
      if(s)box(22.392,25.313+s*.711,1.344,.086,.129,.326,dark);
    }
    for(let j=0;j<5;j++)beamLight(22.44,25.313,.327+.328*j,.038,1.504);
    lettering('来一杯 · 陈皮茶饮',22.488,25.313,.176,1.37,.116,'#ffe5c2');
    box(22.91,23.88,.019,.772,1.194,2.086,0xad7338);
    shop('teabox',22.505,23.88,1.205,1.152,1.718);
    for(const s of [-1,0,1])box(22.5,23.88+s*.574,.648,.092,.041,1.195,0xab713f);
    for(const z of [.631,1.204,1.826])box(22.5,23.88,z,.124,1.174,.028,0xb78351);
    box(22.529,23.88,.021,.039,1.173,.604,0x9c3325);
    shop('price',23.209,23.062,2.793,2.281,1.324);
    cart(21.863,22.718,1.41);
    rod([21.885,22.694,.902],[21.885,22.694,1.542],.212,steel,24);
    rod([21.885,22.694,1.54],[21.885,22.694,1.583],.22,ice,24);
    rod([21.689,22.694,.983],[21.568,22.694,.983],.027);
    box(21.66,22.694,1.176,.02,.349,.133,0xc1cc91);
    lettering('免费茶水',21.642,22.694,1.245,.403,.105,'#273519');
    for(const d of [-1,1])for(const t of [-1,1])box(21.24+d*.155,21.78+t*.146,.02,.043,.044,.414,0x70a2a1);
    box(21.24,21.78,.429,.374,.363,.058,0x75b5b1);
    place(teaService,0,-1.49);
    mark("floor",n,"烧烤档");
  // Warming cabinet, duct, tea urn, till, stacked trays and free-standing tables.
    const gx=22.762,gy=15.52;
    steelBox(gx,gy,.038,.826,1.61,.834,0x889294);
    for(let i=0;i<5;i++)steelBox(gx-.422,gy,.182+.06*i,.025,1.31,.023,0x454f52);
    const tableX=21.445,display=group();
    for(const [y,w,wood] of [[20.914,1.575,0],[19.162,1.91,1],[17.276,1.8,0]]){
      box(tableX,y,.809,.784,w,.069,wood?0x714024:0x8bb6c5);
      for(const s of [-1,1])for(const t of [-1,1]){
        const X=tableX+s*.277,Y=y+t*(w/2-.113);
        rod([X,Y,.024],[wood?X:X-.555*s,Y,.812],.022,wood?0x654537:trim);
        steelBox(X,Y,.003,.076,.063,.019,dark);
      }
    }
    shop('snack',tableX-.403,19.168,.506,1.87,.529);
    const warmer=group();
    for(const z of [.887,1.213,1.554])steelBox(21.952,20.92,z,.64,1.36,.052);
    for(const sign of [-1,1])steelBox(21.956,20.92+sign*.657,.881,.63,.047,.71);

    for(const z of [.954,1.282]){
      beamLight(21.79,20.92,z+.235,.274,1.27,0xff9231);
      for(let j=0;j<4;j++){
        const y=20.455+.31*j;
        steelBox(21.911,y,z-.017,.45,.294,.03,trim);
        for(let k=0;k<4;k++)tube([21.774+.086*k,y-.105,z+.04],[21.774+.086*k,y+.105,z+.04],.034,k%2?0xa5421f:0xc27537,.036,0,9);
      }
    }
    place(warmer,tableX,20.92,1,0,21.94,20.92);
    // The two food cases and trestles move together towards the freezer.
    const slide=2.20;
    pane(tableX-.316,20.28-slide,21.56-slide,.906,.643);
    for(const y of [19.17,18.86])for(let j=0;j<6;j++)
      rod([tableX,y,.91+.019*j],[tableX,y,.924+.019*j],.114,steel,20);
    place(display,0,-slide);
    steelBox(gx,gy,.874,.724,1.46,.194,0x475155);
    steelBox(gx-.365,gy,.91,.048,1.455,.126);
    for(const s of [-1,1])steelBox(gx,gy+s*.71,1.034,.73,.041,.087);
    for(let i=-2;i<=2;i++)rod([gx-.419,gy+i*.261,.974],[gx-.381,gy+i*.261,.974],.033,dark,16);
    steelBox(gx,gy,1.067,.644,1.361,.022,0x251c1a);
    for(let j=-3;j<=3;j++)rod([gx+j*.097,gy-.675,1.096],[gx+j*.097,gy+.675,1.096],.009,trim,8);
    for(let j=-6;j<=6;j++){
      const v=gy+j*.102;
      rod([gx-.49,v,1.147],[gx+.284,v,1.147],.008,0xe4bc80);
      for(let k=-2;k<=2;k++)box(gx+k*.094,v,1.105,.085,.076,.083,[0x9e481c,0xc47832,0x733e24,0xc18d3a][(j+k+8)%4]);
    }
    for(const s of [-1,1])steelBox(gx+.322,gy+s*.637,.904,.038,.04,.988);
    steelBox(gx,gy,1.806,.94,1.65,.115);
    steelBox(gx,gy,1.798,.82,1.58,.009,0x3d4649);
    for(let j=-16;j<=16;j++)steelBox(gx,gy+j*.044,1.789,.74,.013,.012);
    beamLight(gx-.385,gy,1.784,.044,1.44,0xffe5b0);
    for(const s of [-1,1]){
      face([gx+s*.47,gy-.825,1.92],[gx+s*.47,gy+.825,1.92],[gx+s*.205,gy+.297,2.114],[gx+s*.205,gy-.297,2.114],steel,2);
      face([gx-.47,gy+s*.825,1.92],[gx+.47,gy+s*.825,1.92],[gx+.205,gy+s*.297,2.114],[gx-.205,gy+s*.297,2.114],steel,2);
    }
    steelBox(gx,gy,2.11,.42,.61,.026);
    steelBox(gx-.48,gy,1.808,.026,1.632,.104,0x903027);
    lettering('烧 烤',gx-.497,gy,1.86,.36,.088,'#ffeac6');
    rod([gx,gy,2.12],[gx,gy,2.17],.177,trim,32);
    const displayTop=group();
    steelBox(tableX,19.79,.886,.213,.31,.203,dark);
    box(tableX-.112,19.79,.913,.032,.264,.114,0x354c57,12);
    for(let i=0;i<4;i++){
      const x=tableX+i*.035,z=.884+i*.214;
      steelBox(x,17.28,z,.683-i*.07,1.62,.041);
      if(i<3)for(let j=-2;j<=2;j++){
        steelBox(x,17.28+j*.314,z+.043,.393,.298,.056,0x697577);
        box(x,17.28+j*.314,z+.096,.361,.284,.013,[0xb2703a,0x7c3e26,0x9c5829][i]);
      }
    }
    for(const y of [16.484,18.078]){
      rod([tableX-.32,y,.884],[tableX-.12,y,1.546],.018);
      rod([tableX+.314,y,.884],[tableX+.314,y,1.546],.018);
    }
    const glassHot=[[tableX-.32,16.484,.904],[tableX-.32,18.078,.904],[tableX-.12,18.078,1.54],[tableX-.12,16.484,1.54]];
    panes.push(glassHot.map(([x,y,z])=>[...shopXY(end-y+slide,x-xs),z]));
    for(const [x,y] of [[22.05,16.263],[22.06,19.838]]){
      rod([x,y,.427],[x,y,.472],.182,0x212323,24);
      for(const i of [-1,1])for(const j of [-1,1])rod([x+i*.135,y+j*.135,0],[x+i*.089,y+j*.089,.433],.013,dark);
    }
    place(displayTop,0,-slide);
    place(front,rx,ry,-sn,cs,xs,grillEnd,plan.scale);
    // Route from the hood through an insert in the fixed pane, in hall coordinates.
    const localGate=(u,d=0)=>plan.local(...streetDoor.point(u,d));
    const root=shopXY(end-gy,gx-xs),port=localGate(outlet.u),tip=localGate(outlet.u,outlet.projection);
    const dz=outlet.z-.063;
    const outside=tip.map((x,i)=>(x-port[i])/outlet.projection);
    const start=runToPort(-.672),D=Math.hypot(...sub(start,root));
    const dir=start.map((x,i)=>(x-root[i])/D);
    function runToPort(t){return port.map((x,i)=>x+t*outside[i])}
    const run=(t,z=dz)=>[root[0]+t*dir[0],root[1]+t*dir[1],z];
    const pipe=[run(0,2.139)],elbow=dz-2.139;
    for(let j=1;j<=12;j++){
      const a=j*TAU/48;
      pipe.push(run(elbow*(1-Math.cos(a)),2.139+elbow*Math.sin(a)));
    }
    // A horizontal sweep turns normal to the pane before crossing the frame.
    const bendIn=run(D-.372),bendOut=runToPort(-.30);
    for(let j=0;j<=12;j++){
      const t=j/12,s=1-t;
      pipe.push([...bendOut.map((x,i)=>s*s*bendIn[i]+2*s*t*start[i]+t*t*x),dz]);
    }
    pipe.push([...tip,dz]);
    mark('floor',n,'烧烤档 · 通往室外的烟管');
    const ringPoint=(j,k)=>{
      const a=Math.min(12,j)*TAU/48,phi=k*TAU/32,co=outlet.r*Math.cos(phi),si=outlet.r*Math.sin(phi);
      const [x,y,z]=pipe[j],axis=j<=13?dir:j>=25?outside:norm(sub(pipe[j+1],pipe[j-1]));
      return [x-axis[1]*co+axis[0]*Math.cos(a)*si,y+axis[0]*co+axis[1]*Math.cos(a)*si,z-Math.sin(a)*si];
    };
    for(let j=1;j<pipe.length;j++)for(let k=0;k<32;k++)
      face(ringPoint(j-1,k),ringPoint(j,k),ringPoint(j,k+1),ringPoint(j-1,k+1),0xa8b1b5,2);
    for(let j=1;j<pipe.length;j++){
      const a=pipe[j-1],b=pipe[j],L=Math.hypot(...sub(b,a));
      const p=u=>a.map((v,k)=>v+(b[k]-v)*u/L);
      for(let u=.022;u+.012<L;u+=.046)rod(p(u),p(u+.012),.149,0x889498,24);
    }
    const vent=group(),[vx,vy]=tip;
    const tail=q=>[.258*Math.sin(q),0,dz-.258*(1-Math.cos(q))];
    for(let j=0;j<16;j++){
      const a=tail(TAU*j/64),b=tail(TAU*(j+1)/64);
      rod(a,b,.145,j%2?steel:0x879498,28);
    }
    rod([.258,0,dz-.248],[.258,0,dz-.621],.143,steel,32);
    for(let i=0;i<9;i++)rod([.258,0,dz-.253-.044*i],[.258,0,dz-.267-.044*i],.151,trim,32);
    rod([.258,0,dz-.622],[.258,0,dz-.628],.13,dark,28);
    place(vent,vx,vy,...outside);
    // Cabinet back follows the chord just inside the fixed glazing.
    mark('floor',n,'正门边 · 平卧冰柜和立式冷柜');
    const {u,width:w,depth:d}=coldBay;
    const P=localGate(u),F=localGate(u+.1),s=Math.hypot(...sub(F,P));
    const offset=t=>P.map((p,i)=>p+(F[i]-p)*t/s);
    const A=offset(-w/2),B=offset(w/2);
    const angle=Math.atan2(A[0]-B[0],B[1]-A[1]),ca=Math.cos(angle),sa=Math.sin(angle);
    const cx0=(A[0]+B[0])/2-ca*(d/2+.107),cy0=(A[1]+B[1])/2-sa*(d/2+.107);
    const coldCase=group();
    // Low white chest on the door side. Its two lids slide past each other.
    box(0,-.405,.042,d,1.356,.796,white);
    for(const z of [.138,.692])box(-.398,-.405,z,.024,1.349,.024,0x5a9cb5);
    for(const s of [-1,1]){
      const y=-.405+s*.33;
      box(0,y,.836,.706,.639,.026,0x839fa5,15);
      for(const v of [-1,1])steelBox(v*.364,y,.834,.039,.664,.047,ice);
      for(const v of [-1,1])steelBox(0,y+v*.323,.834,.724,.031,.049,ice);
      steelBox(-.258,y,.869,.056,.191,.033,white);
    }
    box(.036,.731,.051,.687,.841,1.984,white);
    box(-.313,.731,.209,.038,.744,1.575,0x425458);
    for(let i=0;i<5;i++)steelBox(-.362,.731,.225+.314*i,.09,.761,.031,ice);
    for(const z of [.18,1.76])box(-.389,.731,z,.045,.81,.045,white);
    for(const j of [-1,1])box(-.389,.731+j*.39,.192,.045,.041,1.588,white);
    box(-.401,.731,.232,.009,.741,1.506,0x99c0c4,15);
    box(-.41,.731,1.808,.073,.858,.227,red);
    lettering('冷 饮',-.453,.731,1.919,.565,.161,'#fffbe8');
    place(coldCase,cx0,cy0,ca,sa);
    const barbecue={root,port,tip,pipe,grill:[gx,gy],freezer:[cx0,cy0,angle,w,d],jamb:localGate(xiyuanGate.door+xiyuanGate.half)};
    mark('floor',n,'门廊 · 餐牌与餐盘回收');
    // Each mobile board stands beside the clear opening, seen from the street.
    for(const [i,title] of ['早稻石磨肠粉','三鲜粉','烧烤','自助炒粉','三汁焖锅','五谷鱼粉'].entries()){
      const g=group(),{x,y,c,s}=posterRows[i];
      for(const s of [-1,1]){
        for(const v of [-1,1]){
          rod([s*.386,v*.312,.068],[s*.386,v*.033,1.332],.021,trim);
          rod([s*.39,v*.312,.058],[s*.375,v*.312,.058],.059,dark,12);
        }
      }
      box(0,-.19,.21,.816,.061,1.109,i%3===2?0x222a2b:paper);
      label(title,0,-.224,1.136,.736,.151,i%3===2?'#ffe5a8':'#98281f');
      decal(['local','chicken','set','menu','food','chicken'][i],0,-.226,.679,.778,.628);
      // Feet rest on the forecourt tiles, 56 mm below the dining floor.
      for(let k=g[0]+2;k<n;k+=10)data[k]-=.056;
      for(const label of labels.slice(g[1]))label.z-=.056;
      place(g,...plan.local(x,y),c,s);
    }
    // In the left-hand bay the broad face crosses the window mullions.
    // The short arm goes towards the lake. A separate two-tier trolley
    // sits in the elbow, with a clear passage between the cart and seats.
    const returns=group(),az=8.45*Math.PI/180;
    const [returnX,returnY]=plan.local(streetDoor.X-4.13,14.83);
    for(const [x,y,w,d] of [[0,0,2.79,.702],[1.045,1.831,.7,2.94]]){
      steelBox(x,y,.035,w,d,.838);
      steelBox(x,y,.875,w+.028,d+.024,.045,ice);
      for(const t of [-1,1]){
        steelBox(x,y+t*d*.492,.915,w,.021,.051);
        steelBox(x+t*w*.492,y,.915,.021,d,.051);
        const a=w>d?x+t*.683:x,b=w>d?y:y+t*.7;
        steelBox(a,b,.921,w>d?1.26:.544,w>d?.533:1.285,.019,0x485455);
        steelBox(a,b,.94,w>d?1.18:.482,w>d?.482:1.18,.014,trim);
      }
      if(w>d){
        box(0,-.357,.092,2.64,.021,.724,0x81a3ae);
        label('珍惜粮食   以俭养德',0,-.37,.475,2.27,.235,'#263e47');
      }else{
        box(1.401,y,.092,.017,2.74,.724,0x81a3ae);
        label('珍惜粮食   以俭养德',1.414,y,.475,2.28,.23,'#263e47',[1,0,0]);
      }
    }
    // Open tubs, with folded lips, on a wheeled steel frame.
    for(const h of [.115,.69])steelBox(1.755,.278,h,.708,1.218,.043,trim);
    for(const i of [-1,1])for(const j of [-1,1]){
      const x=1.755+i*.324,y=.278+j*.578;
      steelBox(x,y,.066,.03,.03,.69);
      rod([x-.025,y,.053],[x+.025,y,.053],.052,dark,10);
    }
    for(const [x,y,z,w,d,h] of [[1.752,.557,.734,.62,.61,.39],[1.59,-.062,.734,.29,.488,.164],[1.922,-.062,.734,.29,.488,.164],[1.752,.371,.165,.598,.622,.394]]){
      const plastic=0x2858ae;
      box(x,y,z,w,d,.024,plastic);
      for(const a of [-1,1]){
        box(x+a*(w/2-.012),y,z,.024,d,h,plastic);
        box(x,y+a*(d/2-.012),z,w,.024,h,plastic);
        box(x+a*w/2,y,z+h,.032,d+.032,.022,plastic);
        box(x,y+a*d/2,z+h,w+.032,.032,.022,plastic);
      }
    }
    for(let i=0;i<3;i++){
      // Turn the bins along the short return, clear of the inset glass.
      const x=2.098,y=3.14+i*.64;
      box(x,y,.092,.57,.592,.806,green);
      box(x,y,.899,.61,.624,.068,0x367657);
      for(const t of [-1,1])rod([x+t*.25,y+.202,.091],[x+t*.29,y+.202,.091],.091,dark,12);
    }
    for(const [x,y] of [[-1.734,-.018],[1.04,3.61]]){
      rod([x,y,.028],[x,y,.607],.227,ice,18);
      rod([x,y,.533],[x,y,.618],.241,dark,18);
    }
    place(returns,returnX,returnY,-Math.cos(az),-Math.sin(az));
    const trayOrigin=plan.point(returnX,returnY);
    const routeX=streetDoor.X-3.85;
    const leftAisle=[[routeX,streetDoor.aisleY],[52.25,streetDoor.aisleY],[52.25,11.16],[52.25,8.15]];
    const rightAisle=[[routeX,streetDoor.aisleY],[routeX,22.48],[48.5,26.2],[40.6,31.44]];
    // Small table and ladder-back chairs in the gap past the recycling bins.
    const nook=group();
    box(0,0,.714,1.21,.734,.048,mint);
    for(const a of [-.43,.43]){
      rod([a,0,.715],[a,0,.323],.039,trim);
      for(const b of [-.28,.28])rod([a,0,.323],[a,b,0],.031,trim);
    }
    for(const dx of [-.31,.31])for(const side of [-1,1])
      chair(dx,side*.605,side===1?0:Math.PI,0xcfa33e,'iron');
    // Inside the revised bow, beside the last run of window seats.
    place(nook,...plan.local(50.96,7.91),1,0);

    // Round clock and AED on the entrance mullions.
    const [tx0,ty0]=plan.local(...streetDoor.point(-9.76,-.091));
    const clockGroup=group();
    tube([0,0,2.158],[0,-.076,2.158],.243,frame,.243,2,32);
    tube([0,-.079,2.158],[0,-.089,2.158],.222,white,.222,0,32);
    for(let i=0;i<12;i++)box(.186*Math.cos(i*TAU/12),-.093,2.158+.186*Math.sin(i*TAU/12),.016,.012,.021,dark);
    rod([0,-.106,2.158],[.11,-.106,2.224],.009,dark);
    rod([0,-.106,2.158],[-.037,-.106,2.332],.006,dark);
    place(clockGroup,tx0,ty0,Math.sin(westArc.phi(-9.76)),-Math.cos(westArc.phi(-9.76)));
    const [aidX,aidY]=plan.local(...streetDoor.point(streetDoor.r+.374,.152));
    box(aidX,aidY,1.302,.227,.359,.458,0xedb327);
    label('AED',aidX+.116,aidY,1.555,.296,.12,'#9c2121',[1,0,0]);
    mark('floor',n,'湖侧主入口与茶餐厅灯箱');
    const firstSign=(text,x,y,z,w,h,ink,normal=[0,-1,0])=>label(text,x-DX,y-DY,z-.063,w,h,ink,normal);
    // The bronze 西园 on the fascia is already modelled in architecture.js.
    // Only the two recessed tea restaurant signs need flat lettering.
    for(const t of [.25,.45]){
      const [x,y]=westArc.point(t,2.762),[a,b]=westArc.point(t,3.762);
      firstSign('西 园 一 楼 茶 餐 厅',x,y,-1.518,4.99,.544,'#912e28',[x-a,y-b,0]);
    }
    firstSign('餐具回收',.675,9.949,-4.226,1.46,.336,'#fff7dd');
    mark("floor",n,"阳台入口");
    const galleryDetails=group();
    // The end wall is occupied by upholstered seats, not a row of trolleys.
    box(-12.3,washBays[1].right+.064,.017,.12,.135,3.62,white);
    for(const [i,x] of [-6.82,-1.49].entries()){
      tube([x,lakeGallery.back-.05,2.718],[x,lakeGallery.back-.105,2.718],.223,red,.223,0,32);
      label('入口',x,lakeGallery.back-.137,2.718,.42,.207,'#fffde3');
      label('出口',x,lakeGallery.back-.04,2.718,.42,.207,'#fffde3',[0,1,0]);
    }
    for(const [i,text] of ['营业时间','早餐 06:30–08:30','午餐 11:00–13:00','晚餐 17:00–19:00'].entries()){
      label(text,-6.82,lakeGallery.back-.152,1.769-i*.123,.78,i?.086:.164,'#ad3032');
    }
    place(galleryDetails,-DX,-DY);
    mark("floor",n,"后场与临街外廊");
  // Finish the rear service passage along the ten recessed street bays.
    // Unsurveyed area behind the photographed counter. Expose only the estimated frame.
    mark('floor',n,'二层后场 · 推定结构');
    for(let x=-32;x<35;x+=10)for(let y=47;y<96;y+=8){
      if(y===47&&x>=8&&x<=18)continue;
      if(![-1,1].every(i=>[-1,1].every(j=>routeInside(x+i*1.25,y+j*1.25,ring))))continue;
      box(x,y,0,.54,.54,4.68,ice);
      box(x,y,0,.56,.56,.32,claret);
      box(x,y,4.21,.79,.79,.47,ice);
    }
    mark('floor',n,'二层后场与外廊');
    const back=[[lakeTower.edge(34.59+DY)-DX,34.59],[-18.95,34.59],[-5.49,36.07],[5.28,plan.kitchenY],[wall[1][0],plan.kitchenY],wall[1]];
    for(let i=1;i<back.length;i++){
      const a=back[i-1],b=back[i];
      strip(a,b,.153,4.67,0,0xe6e0d3);
      strip(a,b,.2,.15,0,claret);
    }
    for(let j=0;j<10;j++){
      const t=12.55+westBay*(j+.5);
      const [x,y]=plan.local(...roadWall.point(t,-4.9));
      beamLight(x,y,4.61,1.17,.245);
    }
    const glassStart=n/10;
    mark("floor",n,"玻璃隔断");
  for(const quad of panes)face(...quad,0xa8c0c2,15);

 return {trayOrigin,leftAisle,rightAisle,sideDoor:westArc.sidePlan,angles:[plan.shopDeg,plan.lockerDeg],lockerStart:locker,lockerEnd:wall[1],lockers:[-1,1].map(i=>lockerPoint(lx+i*.507,ly)),benches:tables.map(y=>lockerPoint(cx-1.16,y)),barbecue,seatingRows,roundTables,endWall,windowSeats,windowPoints,windowRuns,stallSigns,fit,piers,origin:[DX,DY],line:plan.line,store:plan.store,stock:plan.stock,register:plan.register};
 }
 const metrics=westDining();
 return {triangles:data.subarray(0,n),labels,metrics};
}
