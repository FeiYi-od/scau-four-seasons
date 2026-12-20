// SPDX-License-Identifier: GPL-3.0-only
// A fictional, level training circuit. All dimensions in metres, Three.js Y up.
import * as THREE from 'three';

export function campus(scene,boardingPositions=[26,94]) {
  const root = new THREE.Group();
  root.name = '五山 · 练习环线';
  scene.add(root);
  let state = 41971;
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const rand = (a,b) => a + (b-a)*random();
  const pick = a => a[Math.floor(random()*a.length)];
  const pi = Math.PI, tau = 2*pi, {sin, cos} = Math;
  const V = (x,y,z) => new THREE.Vector3(x,y,z);
  const white = new THREE.MeshLambertMaterial({color:0xffffff});
  const batches = new Map();
  const cube = new THREE.BoxGeometry(1,1,1);
  const taper = new THREE.CylinderGeometry(.71,1,1,7,1,true);
  const post = new THREE.CylinderGeometry(1,1,1,8,1,true);
  const crown = new THREE.IcosahedronGeometry(1,0);
  const ball = new THREE.DodecahedronGeometry(1,0);
  const qy = V(0,1,0);
  const rotation = a => new THREE.Quaternion().setFromAxisAngle(qy,a);
  function add(geo,col,p,scale,q,cast=true) {
    const key = geo.uuid + '/' + cast;
    if (!batches.has(key)) batches.set(key,{geo,cast,items:[]});
    batches.get(key).items.push([new THREE.Matrix4().compose(p,q,scale),new THREE.Color(col)]);
  }
  function box(col,x,y,z,w,h,d,a=0,cast=true) {
    add(cube,col,V(x,y,z),V(w,h,d),rotation(a),cast);
  }
  function pole(col,p1,p2,r,geo=post,cast=true) {
    const delta = p2.clone().sub(p1);
    add(geo,col,p1.clone().lerp(p2,.5),V(r,delta.length(),r),
      new THREE.Quaternion().setFromUnitVectors(qy,delta.normalize()),cast);
  }
  function blob(col,x,y,z,w,h,d,a=0,geo=crown,cast=true) {
    add(geo,col,V(x,y,z),V(w,h,d),rotation(a),cast);
  }
  function mesh(name,geometry,mat,cast=false) {
    const obj = new THREE.Mesh(geometry,mat);
    obj.name = name;
    obj.castShadow = cast;
    obj.receiveShadow = true;
    root.add(obj);
    return obj;
  }
  function shape(positions,indices,uv=null,colors=null) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    if (uv) g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    if (colors) g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }

  // The two bends have 24 m centre-line radii. t is distance around the lap.
  const arc=24*pi, lap=240+2*arc;
  function route(t,d=0) {
    t=((t%lap)+lap)%lap;
    if (t<120) return [-24-d,-60+t,-1,0];
    if (t<120+arc) {
      const a=(t-120)/24;
      return [-(24+d)*cos(a),60+(24+d)*sin(a),-cos(a),sin(a)];
    }
    if (t<240+arc) return [24+d,60-(t-120-arc),1,0];
    const a=(t-240-arc)/24;
    return [(24+d)*cos(a),-60-(24+d)*sin(a),cos(a),-sin(a)];
  }
  const cuts = [];
  for (let side=0;side<2;side++) {
    const start=side*(120+arc);
    for(let i=0;i<12;i++) cuts.push(start+i*10);
    for(let i=0;i<88;i++) cuts.push(start+120+i*arc/88);
  }
  cuts.push(lap);
  function ring(name,left,right,y0,y1,col,map=null,repeats=1) {
    const verts=[],uv=[],idx=[];
    for(const [i,t] of cuts.entries()) {
      const [x,z]=route(t,left), [u,v]=route(t,right);
      verts.push(x,y0,z,u,y1,v);
      uv.push(0,repeats*t/lap,1,repeats*t/lap);
      const n=i*2;
      if(i) idx.push(n-2,n-1,n+1,n-2,n+1,n);
    }
    const mat = new THREE.MeshLambertMaterial({color:col,map,side:y0!==y1?THREE.DoubleSide:THREE.FrontSide});
    mesh(name,shape(verts,idx,uv),mat);
  }
  // Generate repeatable texture tiles offline, with independent seeds so that
  // the geometry layout also matches in a headless non-DOM loader.
  function texture(w,h,seed,draw) {
    if (typeof document==='undefined') return null;
    const canvas=document.createElement('canvas');
    canvas.width=w; canvas.height=h;
    const c=canvas.getContext('2d');
    if(!c) return null;
    const r=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
    draw(c,w,h,r);
    const tex=new THREE.CanvasTexture(canvas);
    tex.colorSpace=THREE.SRGBColorSpace;
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    tex.anisotropy=8;
    return tex;
  }
  const asphalt=texture(512,1024,16,(c,w,h,r)=>{
    const img=c.createImageData(w,h);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const i=4*(y*w+x);
      const tone=138+(r()-.5)*21+(r()-.5)*15+2*sin(y*tau/h*3+x*.02)
          +4*cos(x/64*pi)-Math.pow(Math.abs(x/w-.5)*2,7)*17;
      img.data[i]=tone; img.data[i+1]=tone-2; img.data[i+2]=tone-5; img.data[i+3]=255;
    }
    c.putImageData(img,0,0);
    for(let i=0;i<3700;i++){
      c.fillStyle=i%2?'rgba(31,29,26,.12)':'rgba(242,236,212,.15)';
      c.fillRect(r()*w,r()*h,.8+r()*1.5,.8+r()*1.7);
    }
    // Scattered aggregate and faded wheel tracks, not black tyre streaks.
    for(const x of [42,86,181,225,287,331,426,470]){
      const g=c.createLinearGradient(x-20,0,x+20,0);
      g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.5,'rgba(23,25,26,.075)');
      g.addColorStop(1,'rgba(0,0,0,0)');
      c.fillStyle=g; c.fillRect(x-20,0,40,h);
    }
  });
  const pavers=texture(512,1024,52,(c,w,h,r)=>{
    c.fillStyle='#a28d7f'; c.fillRect(0,0,w,h);
    for(let y=0;y<h;y+=32){
      for(let x=(y%64?-32:0);x<w;x+=64){
        const a=Math.floor(r()*14);
        c.fillStyle='rgb('+(191+a)+','+(159+a)+','+(139+a)+')';
        c.fillRect(x,y,63,31);
        c.fillStyle='rgba(255,248,205,.24)'; c.fillRect(x,y,63,1);
      }
    }
  });
  const lawn=texture(256,256,96,(c,w,h,r)=>{
    c.fillStyle='#f1f5e7'; c.fillRect(0,0,w,h);
    for(let i=0;i<4000;i++){
      c.fillStyle=i%2?'rgba(253,251,206,.23)':'rgba(36,67,40,.1)';
      c.fillRect(r()*w,r()*h,1+r()*1.5,2+r()*4);
    }
  });
  const kerb=texture(32,512,44,(c,w,h,r)=>{
    c.fillStyle='#968f88';c.fillRect(0,0,w,h);
    for(let y=0;y<h;y+=128){
      const a=Math.floor(r()*9);
      c.fillStyle='rgb('+(207+a)+','+(200+a)+','+(180+a)+')';c.fillRect(1,y,w-1,126);
      c.fillStyle='#eee6d2'; c.fillRect(0,y,2,125);
    }
  });
  const grade=.115;
  ring('环道',-4.2,4.2,0,0,asphalt?0xffffff:0x898681,asphalt,24);
  ring('公园',-23.999,-6.45,grade,grade,0x96b96e,lawn,55);
  box(0x93b86b,0,.06,0,.005,.11,120,0,false);
  ring('外围草坪',8.25,240,grade,grade,0x95b66b,lawn,35);
  for(const s of [-1,1]){
    const between=(a,b)=>s>0?[a,b]:[-b,-a];
    ring('道砖',...between(4.43,s===1?8.25:6.45),grade,grade,pavers?0xffffff:0xd4b89a,pavers,s===1?52:92);
    ring('侧石',...between(4.2,4.43),grade,grade,kerb?0xffffff:0xd6cdc0,kerb,101);
    ring('立缘',s*4.2,s*4.2,-.025,grade,0xada89d,kerb,101);
    ring('路边线',...between(3.89,4.01),.009,.009,0xf7f0da);
  }
  const marking=[],markColors=[],markIndex=[];
  function stripe(a,b,left,right,color,y=.011) {
    const steps=Math.ceil(Math.abs(b-a)/.57);
    const n=marking.length/3;
    const col=new THREE.Color(color);
    for(let i=0;i<=steps;i++){
      const t=a+(b-a)*i/steps, [x,z]=route(t,left), [u,v]=route(t,right);
      marking.push(x,y,z,u,y,v); markColors.push(...col.toArray(),...col.toArray());
      const k=n+i*2;
      if(i) markIndex.push(k-2,k-1,k+1,k-2,k+1,k);
    }
  }
  for(let i=0;i<65;i++){
    const a=i*lap/65;
    const t=a%(lap/2);
    if(Math.abs(t-7)<3.2 || Math.abs(t-113)<3.2) continue;
    stripe(a,a+3.18,-.068,.068,0xf1c364);
  }
  for(const side of [0,lap/2]){
    for(const position of [7,113]){
      const t=side+position;
      for(let j=-4;j<=4;j++) stripe(t-1.45,t+1.45,j*.88-.23,j*.88+.23,0xf4edd7);
      stripe(t-3.1,t-2.82,.14,3.8,0xf4edd7);
      stripe(t+2.82,t+3.1,-3.8,-.14,0xf4edd7);
    }
    for(const position of boardingPositions){
      const t=side+position;
      for(let j=-3;j<=3;j++) stripe(t+1.8*j-.50,t+1.8*j+.50,1.38,1.5,0xf4d277);
      for(const k of [-6.5,6.38]){
        stripe(t+k,t+k+.12,1.38,3.87,0xf4d277);
        stripe(t+k+(k>0?-.81:0),t+k+(k>0?.08:.81),1.38,1.5,0xf4d277);
      }
    }
  }
  for (const side of [-1,1]){
    for(const position of boardingPositions) {
      const z=side*(60-position);
      // Warning paving is flush, not a collider or an extra kerb.
      for (let i=-19;i<=19;i++){
        box(0xe1b15f,side*28.67,grade+.0022,z+i*.33,.32,.004,.32,0,false);
        for(const d of [-.084,0,.084])
          box(0xeec578,side*28.67+d,grade+.006,z+i*.33,.039,.004,.248,0,false);
      }
    }
    // Paired directional arrows on the long straights keep the inner lane
    // visually distinct. End triangles and shaft do not overlap.
    for(const lane of [-1,1]){
      const x=side*(24+lane*2.06), dir=-side*lane, z=dir*1.9;
      const i=marking.length/3,c=new THREE.Color(0xeee9d9).toArray();
      for(const [u,d] of [[-.093,-3.7],[.093,-3.7],[.093,-1.43],[-.093,-1.43],
         [-.6,-1.82],[0,0],[.6,-1.82],[0,-1.37]]) {
        marking.push(x+u*dir,.012,z+dir*d);markColors.push(...c);
      }
      markIndex.push(i,i+2,i+1,i,i+3,i+2,i+4,i+5,i+7,i+5,i+6,i+7);
    }
  }
  mesh('标线与停车区',shape(marking,markIndex,null,markColors),new THREE.MeshLambertMaterial({vertexColors:true}));

  // Scatter soft, perforated contact shadows even when the renderer omits
  // real-time shadow mapping. Separate receivers keep shade off vertical walls.
  const shade=texture(256,256,312,(c,w,h,r)=>{
    for(let i=0;i<320;i++){
      const a=r()*tau,l=Math.sqrt(r())*102,x=128+l*cos(a),y=128+l*sin(a);
      const rad=5+r()*19;
      const grad=c.createRadialGradient(x,y,0,x,y,rad);
      grad.addColorStop(0,'rgba(24,49,49,.41)');grad.addColorStop(.75,'rgba(24,49,49,.19)');
      grad.addColorStop(1,'rgba(24,49,49,0)');
      c.fillStyle=grad;c.fillRect(x-rad,y-rad,2*rad,2*rad);
    }
  });
  const shadows=[];
  function shadow(x,y,z,u,w,a) {
    shadows.push(new THREE.Matrix4().compose(V(x,y,z),rotation(a),V(u,1,w)));
  }
  function plant(x,z,height,bloom=false,far=false) {
    const h=height,r=h*rand(.022,.033),base=grade-.01;
    const bx=x+rand(-.25,.25), bz=z+rand(-.25,.25), trunk=0x765845;
    const start=V(x,base,z);
    if (!far) pole(0xe9e6ce,start,V(x,1.38,z),r,post);
    pole(trunk,far?start:V(x,1.37,z),V(bx,.68*h,bz),r,taper);
    const foliage=bloom?[0xc77694,0xe997b1,0xf3a9bd,0xef9bb8]:
       pick([[0x3b704f,0x528854,0x69a261,0x7daf68],
             [0x426f48,0x548248,0x739f4c,0x92b760],
             [0x376c56,0x498553,0x6b9d5c,0x87b465]]);
    const startAngle=rand(0,tau);
    const count=far?3:6;
    for(let j=0;j<count;j++){
      const a=startAngle+j*2.4;
      const d=height*rand(.12,.25), tx=bx+cos(a)*d,tz=bz+sin(a)*d;
      const ty=height*(.62+.13*j/count+rand(-.03,.06));
      if(!far && j%2===0) pole(trunk,V(bx,h*(.38+.035*j),bz),V(tx,ty,tz),r*.58,taper);
      const width=height*rand(.19,.265);
      blob(foliage[Math.min(2,Math.floor(j*.49))],tx,ty,tz,width,width*rand(.65,.93),width*.92,a);
    }
    blob(foliage[3],bx,.88*h,bz,h*.26,h*.19,h*.25,startAngle,far?crown:ball);
    if(!far) {
      shadow(x,grade+.014,z,h*.72,h*.60,startAngle);
      // Y = 18 mm places the projected shade above paint but below the kerb.
      shadow(x+2.7,.018,z+2.05,h*.98,h*.79,startAngle);
    }
  }
  // Outer campus blocks. The entrance face is local +Z.
  // The facade texture is one bay with subdivided windows, brick and a sill.
  const facade=texture(384,384,872,(c,w,h,r)=>{
    c.fillStyle='#b97a62'; c.fillRect(0,0,w,h);
    for(let j=0;j<32;j++) for(let i=-1;i<12;i++){
      const a=Math.floor(r()*20);
      c.fillStyle='rgb('+(165+a)+','+(79+a)+','+(57+a)+')';
      c.fillRect(i*32+(j%2)*16,j*12,31,11);
    }
    c.fillStyle='#6f4837'; c.fillRect(66,52,252,239);
    c.fillStyle='#c8cabb'; c.fillRect(72,61,240,226);
    const grad=c.createLinearGradient(0,76,0,285);
    grad.addColorStop(0,'#274050'); grad.addColorStop(.55,'#446268'); grad.addColorStop(1,'#678a86');
    c.fillStyle=grad;
    for(let i=0;i<4;i++){
      c.fillRect(80+i*57,70,51,50); c.fillRect(80+i*57,126,51,151);
    }
    c.fillStyle='#d6cfb7'; c.fillRect(55,287,274,11);
    c.fillStyle='#824d3d'; c.fillRect(55,298,274,9);
  });
  const wall=[],wallUV=[],wallIdx=[];
  function block(x,z,a,bays,floors,depth,red=true) {
    const width=bays*3.53, H=floors*3.56, f=depth*.5, front=grade+.69;
    const at=(u,y,v)=>V(x+u*cos(a)+v*sin(a),y,z-u*sin(a)+v*cos(a));
    const fixed=(color,u,y,v,w,h,d,cast=true)=>{
      const p=at(u,y,v); box(color,p.x,p.y,p.z,w,h,d,a,cast);
    };
    const roof=pick([0x286b60,0x3f756a,0x336c62]);
    const plaster=0xe7dbc4;
    fixed(0x928e7e,0,.4,0,width+.25,.79,depth+.23);
    fixed(red?0xaa5941:0xd2c4a8,0,front+H*.5,0,width,H,depth);
    for(const [u,v,dx,dz,b] of [
      [-width*.5,f+.01,width,0,bays],[width*.5,-f-.01,-width,0,bays],
      [width*.5+.01,f,0,-depth,3],[-width*.5-.01,-f,0,depth,3]]){
      const k=wall.length/3;
      for(const [xx,yy,zz] of [[u,front,v],[u+dx,front,v+dz],[u+dx,front+H,v+dz],[u,front+H,v]])
        wall.push(...at(xx,yy,zz).toArray());
      wallUV.push(0,0,b,0,b,floors,0,floors);
      wallIdx.push(k,k+1,k+2,k,k+2,k+3);
    }
    for(let j=1;j<floors;j++){
      fixed(red?0xc48366:plaster,0,front+j*3.56,0,width+.21,.135,depth+.19);
    }
    const eave=front+H;
    fixed(plaster,0,eave,0,width+1.98,.235,depth+2.12);
    fixed(roof,0,eave+.18,0,width+2.04,.17,depth+2.21);
    fixed(roof,0,eave+2.04,0,width-depth*.66,.26,.27);
    const p=V(width+1.96,1,depth+2.08);
    const topWidth=Math.max(width-depth*.72,1.5)*.5;
    const half=p.x*.5, end=p.z*.5;
    // Four slopes, with triangles on the narrow faces and a ridge cap.
    roofTriangle(at(-half,eave+.22,end),at(half,eave+.22,end),at(topWidth,eave+2.03,0),roof);
    roofTriangle(at(-half,eave+.22,end),at(topWidth,eave+2.03,0),at(-topWidth,eave+2.03,0),roof);
    roofTriangle(at(half,eave+.22,-end),at(-half,eave+.22,-end),at(-topWidth,eave+2.03,0),roof);
    roofTriangle(at(half,eave+.22,-end),at(-topWidth,eave+2.03,0),at(topWidth,eave+2.03,0),roof);
    for(const s of [-1,1]){
      roofTriangle(at(s*half,eave+.22,s*end),at(s*half,eave+.22,-s*end),at(s*topWidth,eave+2.03,0),roof);
      for(const k of [-1,1]) pole(0x59937c,at(s*half,eave+.23,k*end),at(s*topWidth,eave+2.05,0),.092);
      fixed(0xa29b8d,s*(width/2-.32),eave/2,f+.08,.09,eave,.119);
      fixed(0x724936,s*1.17,1.72,f+.058,2.36,2.96,.1);
      fixed(0x3e5253,s*1.17,1.82,f+.13,1.96,2.57,.1);
      fixed(0xc69c6b,s*.19,1.62,f+.22,.05,.73,.07);
      fixed(0x9f4933,s*2.61,2.04,f+1.93,.38,3.8,.37);
      fixed(0xc9bfac,s*2.61,.68,f+1.93,.54,.55,.54);
    }
    fixed(plaster,0,3.98,f+1.22,6.53,.31,3.25);
    fixed(roof,0,4.19,f+1.22,6.71,.15,3.34);
    for(let j=0;j<4;j++) fixed(0xb9b3a4,0,.159+j*.155,f+1.92-j*.18,6.55,.20,4.0-j*.36);
    fixed(0xbdb6a4,0,.097,f+6.53,4.9,.055,5.74,false);
  }
  const roofPositions=[],roofColors=[],roofIndices=[];
  function roofTriangle(a,b,c,color) {
    const n=roofPositions.length/3;
    roofPositions.push(...a.toArray(),...b.toArray(),...c.toArray());
    const first=new THREE.Color(color).toArray();
    roofColors.push(...first,...first,...first);
    roofIndices.push(n,n+1,n+2);
  }
  for(const s of [-1,1]){
    for(const [z,bays,floors] of [[-56,7,3],[-20,8,4],[20,7,3],[55,8,3]]){
      block(s*47,z+rand(-1.6,1.6),-s*pi/2,bays,floors+(s<0?0:1),11.2);
    }
    block(0,s*104,s===1?pi:0,9,s===1?2:3,12);
    block(35*s,s*92,(s===1?pi:0)+.61,6,3,10.5);
    // The distant upper floors create a broken skyline behind the campus trees.
    for(let k=0;k<16;k++){
      const x=s*rand(85,145), z=k*17-127, h=rand(15,34);
      box(pick([0xc6c8c0,0xcecec2,0xa6bcbb,0xc6c5b8]),x,h*.5,z,rand(15,20),h,13,0,false);
      for(let i=0;i<6;i++) box(0x869e9b,x,h-2.7*i-1,z,20.3,1.12,13.1,0,false);
    }
  }
  if(facade) mesh('红砖与窗棂',shape(wall,wallIdx,wallUV),
      new THREE.MeshLambertMaterial({map:facade,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  mesh('绿瓦坡屋顶',shape(roofPositions,roofIndices,null,roofColors),
    new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}),true);

  // Low footbridge, a water garden and a stone coping at the lawn edge.
  const waterPositions=[0,.152,0],waterIndices=[],waterUV=[.5,.5];
  const edge=[];
  for(let i=0;i<100;i++){
    const a=i*tau/100;
    const x=12.8*cos(a)*(1+.085*sin(3*a)+.04*cos(9*a));
    const z=48*sin(a)*(1+.034*cos(6*a));
    edge.push([x,z]); waterPositions.push(x,.152,z); waterUV.push(x/12,z/8);
    waterIndices.push(0,1+(i+1)%100,i+1);
  }
  const ripple=texture(256,256,451,(c,w,h,r)=>{
    c.fillStyle='#72aeb0';c.fillRect(0,0,w,h);
    for(let j=0;j<1700;j++){
      c.fillStyle=j%3?'rgba(43,104,108,.21)':'rgba(208,243,229,.43)';
      c.fillRect(r()*w,r()*h,2+14*r(),.4+r());
    }
  });
  mesh('荷塘',shape(waterPositions,waterIndices,waterUV),new THREE.MeshPhongMaterial({
    map:ripple,color:ripple?0xffffff:0x73a5ab,specular:0x9dccc7,shininess:35
  }));
  for(let i=0;i<100;i++){
    const [x,z]=edge[i], [u,v]=edge[(i+1)%100];
    box(pick([0xaaa69a,0xbcb7a3,0xb7b1a0]),(x+u)/2,.195,(z+v)/2,
      Math.hypot(u-x,v-z)+.028,.22,.29,Math.atan2(z-v,u-x),false);
    if(i%3===0 && Math.abs(z)>3){
      for(let j=0;j<5;j++){
        const X=x*.88+rand(-.35,.35), Z=z*.9+rand(-.54,.54);
        blob(0x518963,X,.173,Z,.245,.03,.21,rand(0,pi),crown,false);
        if(j===2)blob(0xf19da9,X,.22,Z,.084,.112,.078,0,crown,false);
      }
    }
  }
  const deckHeight = u => .12+1.05*Math.cos(u*pi/34);
  for(let j=-17;j<=17;j++) {
    const h=deckHeight(j);
    box(0xcbbea5,j,h-.09,0,1.03,.24,2.63);
    if(j%2===0){
      for(const s of [-1,1]){
        box(0xd3cbb6,j,h+.33,s*1.24,.143,.85,.14);
        if(j!==16) {
          pole(0xb08560,V(j,h+.69,s*1.24),V(j+2,deckHeight(j+2)+.69,s*1.24),.06);
          pole(0xb08560,V(j,h+.38,s*1.24),V(j+2,deckHeight(j+2)+.38,s*1.24),.045);
        }
      }
      if(j%4===0) box(0x8d897a,j,h*.5,0,.42,h-.15,2.26);
    }
  }
  // Park furniture is kept outside the 13 m boarding zones.
  function bench(x,z,a){
    const at=(u,y,d)=>V(x+u*cos(a)+d*sin(a),y,z-u*sin(a)+d*cos(a));
    function slab(col,u,y,d,w,h,l) {
      const v=at(u,y,d);box(col,v.x,v.y,v.z,w,h,l,a);
    }
    for(const side of [-.75,.75]){
      slab(0x3e5250,side,.305,0,.066,.42,.53);
      slab(0x3e5250,side,.79,-.25,.066,.64,.06);
    }
    for(let j=0;j<4;j++)slab(0xab7348,0,.568,(j-1.5)*.135,1.92,.056,.119);
    for(let j=0;j<3;j++)slab(0xb3764d,0,.77+j*.133,-.22,1.92,.117,.052);
  }
  function lamp(t) {
    const [x,z,nx,nz]=route(t,5.45), p=V(x,5.87,z), q=V(x-1.22*nx,6.14,z-1.22*nz);
    pole(0x34494a,V(x,.12,z),p,.088,taper);
    pole(0x52615e,V(x,.12,z),V(x,.76,z),.148,taper);
    pole(0x34494a,p,q,.049);
    const a=Math.atan2(nx,nz);
    box(0x354f50,q.x,6.172,q.z,.353,.118,.82,a);
    box(0xfef1c3,q.x,6.097,q.z,.308,.046,.69,a,false);
  }
  for(const s of [-1,1]){
    for(const z of [-45,-23,21,47])bench(s*31.38,z,-s*pi/2);
    for(const z of [-29,29])bench(s*16.55,z,s*pi/2);
    for(let i=0;i<18;i++){
      const z=-80+i*9.4;
      plant(s*rand(57,67),z,rand(10,18),false,true);
    }
    for(let i=0;i<16;i++)plant(-65+i*8.6,s*rand(108,120),rand(12,20),false,true);
  }
  for(const k of [0,lap/2]){
    for(const t of [1,16,48,72,104,119,135,155,173,187]){
      // Keep the lamp bases outside the bus boarding areas on both straights.
      const inBay=boardingPositions.some(b=>Math.abs(t-b)<6.5);
      lamp(k+(inBay?t+(t<60?-10:10):t));
    }
    for(const t of [13,26,39,52,68,81,94,107,126,142,158,174,190]){
      const [x,z]=route(k+t,-7.81);
      plant(x,z,rand(7.8,10.7), t%2===0 && t>100);
    }
    for(let j=0;j<22;j++){
      const t=k+(j+.38)*lap/44;
      const [x,z]=route(t,11.14+rand(.15,1.6));
      plant(x,z,rand(8.1,13.2),j%7===1);
    }
    for(let i=0;i<40;i++){
      const t=k+(i+.5)*lap/80;
      if(Math.abs(t-k-60)<3) continue;

      for(let j=0;j<4;j++){
        const T=t+j*.74;
        const [u,v]=route(T,-6.94);
        blob(pick([0x6d983e,0x458251,0x689459]),u,.43,v,rand(.48,.74),rand(.39,.69),.68,rand(0,pi));
        if(j===1 && i%2===0)blob(0xcc7996,u,.84,v,.41,.21,.35,rand(0,pi),crown,false);
      }
    }
  }
  // Tall fan palms at the bends. Curved leaflets share a single geometry
  // batch, and each frond bends away from its socket.
  const frondPositions=[],frondColors=[],frondIndices=[];
  function palm(x,z,h){
    const base=V(x,grade,z), neck=V(x+rand(-.44,.44),h,z+rand(-.44,.44));
    pole(0x846f56,base,neck,.226,taper);
    for(let k=1;k<16;k++){
      const mid=base.clone().lerp(neck,k/16);
      pole(0xa39374,mid,mid.clone().add(V(0,.046,0)),.237-k*.0048);
    }
    blob(0x78803d,neck.x,h-.06,neck.z,.37,.65,.37,0,ball);
    for(let k=0;k<16;k++){
      const a=k*2.4, flat=V(cos(a),0,sin(a)), axis=V(-sin(a),0,cos(a));
      const lift=1.35+k*.152, length=3.86-k*.108, curve=3.64-k*.095;
      const leafPoint=(t,d=0,drop=0)=>neck.clone().addScaledVector(flat,t*length)
        .addScaledVector(axis,d).addScaledVector(qy,lift*t-curve*t*t-drop);
      const col=pick([0x32744a,0x629045,0x7ba34a,0x649c52,0x417e45]);
      const cream=new THREE.Color(0xb3b25f).toArray();
      const tone=new THREE.Color(col).toArray();
      for(let j=0;j<14;j++){
        const t=j/14;
        const w=.088+.53*sin(t*pi);
        for(const d of [-1,1]){
          const idx=frondPositions.length/3;
          const v=leafPoint(t+.068,d*w,.26*w);
          const tip=leafPoint(t+.119,d*w*.90,.42*w);
          frondPositions.push(...leafPoint(t).toArray(),...v.toArray(),...tip.toArray(),...leafPoint(t+1/14).toArray());
          frondColors.push(...(j<2?cream:tone),...tone,...tone,...tone);
          frondIndices.push(idx,idx+1,idx+2,idx,idx+2,idx+3);
        }
      }
    }
    shadow(x,grade+.014,z,5.8,5.8,0);
  }
  for(const side of [0,lap/2]) {
    for(const t of [124,143,154,163,176,191]) {
      const [x,z]=route(side+t,8.9);
      palm(x,z,rand(9.1,12.1));
    }
  }
  mesh('棕榈',shape(frondPositions,frondIndices,null,frondColors),
    new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}),true);
  for(const {geo,cast,items} of batches.values()) {
    const im=new THREE.InstancedMesh(geo,white,items.length);
    items.forEach(([m,c],index)=>{ im.setMatrixAt(index,m); im.setColorAt(index,c); });
    im.castShadow=cast; im.receiveShadow=true;
    im.name='校园 · '+geo.type;
    root.add(im);
  }
  if(shade) {
    const plane=new THREE.PlaneGeometry(1,1).rotateX(-pi/2);
    const mat=new THREE.MeshBasicMaterial({map:shade,transparent:true,opacity:.33,depthWrite:false});
    const sprites=new THREE.InstancedMesh(plane,mat,shadows.length);
    shadows.forEach((m,i)=>sprites.setMatrixAt(i,m));
    sprites.name='树影'; root.add(sprites);
  }
  return root;
}
