// SPDX-License-Identifier: MIT
// Fictional training field, in metres. X east, Y up, Z south.
// All materials, field markings and scenery are generated locally. No fetches.
import * as T from 'three'
const {sin,cos,abs,PI,sqrt,floor,max,min}=Math, tau=2*PI
const {clamp,lerp}=T.MathUtils
const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)}
const V=T.Vector3
const white=0xf3f1df,gold=0xf5b83d,navy=0x243e4c
const RZ=1900, HELI=[-900,2050]
const river=x=>4410+617*sin(x*.00078+.28)+302*sin(x*.00141+.91)+69*cos(x*.0041)
const width=x=>144+42*sin(x*.00348+2.91)+33*cos(x*.0023)
function paint(w,h,cb,repeat=false){
  const c=document.createElement('canvas');c.width=w;c.height=h
  cb(c.getContext('2d',{alpha:true}),w,h)
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace
  if(repeat)tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.anisotropy=8
  return tex
}
function stipple(c,w,h,rnd,scale){
  const im=c.getImageData(0,0,w,h),data=im.data
  for(let i=0;i<data.length;i+=4){
    const n=(rnd()+rnd()-1)*scale
    data[i]+=n; data[i+1]+=n;data[i+2]+=n
  }
  c.putImageData(im,0,0)
}
function atlas(rnd){
  return paint(1024,1024,(c,w,h)=>{
    c.fillStyle='#72884d';c.fillRect(0,0,w,h)
    const palette=['#899750','#869d61','#68905d','#6d8441','#839b4c','#8f9c5c','#7b8c43',
      '#647f49','#91a75c','#799553','#88985d','#95a062','#83934c','#778e4b','#819952']
    // Irregular irrigated parcels, earth margins, rows of crops and branching roads.
    let y=0
    while(y<h){
      let z=29+floor(rnd()*58),x=0
      while(x<w){
        const size=24+floor(rnd()*93)
        c.fillStyle=palette[floor(rnd()*palette.length)];c.fillRect(x,y,size-1,z-1)
        c.fillStyle=rnd()<.5?'#35482516':'#ecd88521'
        if(rnd()<.65)for(let u=3;u<size-1;u+=3)c.fillRect(x+u,y,1,z-1)
        else for(let v=3;v<z-1;v+=3)c.fillRect(x,y+v,size-1,1)
        if(rnd()<.2){c.fillStyle='#c9bc8444';c.fillRect(x,y,size-.5,2)}
        x+=size
      }
      c.fillStyle='#394c2c3d';c.fillRect(0,y,w,2)
      y+=z
    }
    for(let j=0;j<1300;j++){
      const x=rnd()*1024,y=rnd()*1024
      c.fillStyle=['#22513365','#849f422d','#263b2850'][j%3]
      for(let k=0;k<8;k++){
        c.beginPath();c.arc(x+rnd()*27,y+rnd()*13,1+rnd()*4,0,tau);c.fill()
      }
    }
    stipple(c,w,h,rnd,14)
  },true)
}
function surface(rnd,concrete=false,grass=false){
  return paint(1024,1024,(c,w,h)=>{
    c.fillStyle=grass?'#81964f':concrete?'#989995':'#52585c';c.fillRect(0,0,w,h)
    for(let i=0;i<8;i++)for(let j=0;j<8;j++){
      c.fillStyle=grass?(i%2?'#485e2d14':'#ecfa8c0a'):'rgba(190,178,159,'+(concrete?.12:.035)*rnd()+')'
      c.fillRect(i*128,j*128,128,128)
      if(!grass){
        c.fillStyle=concrete?'#31393f69':'#10152130'
        c.fillRect(i*128,j*128,128,1.45);c.fillRect(j*128,i*128,1.2,128)
      }
    }
    for(let i=0;i<850;i++){
      const x=rnd()*w,y=rnd()*h
      c.fillStyle=i%2?'#16190e0a':'#eaddae08';c.fillRect(x,y,rnd()*68+1,rnd()*6+.5)
    }
    stipple(c,w,h,rnd,grass?31:19)
  },true)
}
function boxBatch(group,name,geometry=new T.BoxGeometry(1,1,1),mat=new T.MeshLambertMaterial()){
  const poses=[],shades=[],o=new T.Object3D()
  return {
    add(x,y,z,w,h,d,color,ry=0,rx=0,rz=0){
      o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(rx,ry,rz,'YXZ');o.updateMatrix()
      poses.push(o.matrix.clone());shades.push(new T.Color(color))
    },
    end(){
      const m=new T.InstancedMesh(geometry,mat,poses.length)
      for(let i=0;i<poses.length;i++){m.setMatrixAt(i,poses[i]);m.setColorAt(i,shades[i])}
      m.name=name;group.add(m);return m
    }
  }
}
function plain(args={}){return new T.MeshBasicMaterial({toneMapped:false,...args})}
function layer(mat,level){
  // Three's logarithmic depth shader writes gl_FragDepth, bypassing polygonOffset.
  // Give each thin paint layer a consistent priority even from several km up.
  mat.customProgramCacheKey=()=> 'apron-'+level
  mat.onBeforeCompile=shader=>{
    const tag='#include <logdepthbuf_fragment>'
    shader.fragmentShader=shader.fragmentShader.replace(tag,tag+'\n#ifdef USE_LOGDEPTHBUF\n gl_FragDepth -= '+(level*0.00000039).toFixed(9)+';\n#endif\n')
  }
  return mat
}
function plane(group,name,mat,x,y,z,w,h,angle=0){
  const m=new T.Mesh(new T.PlaneGeometry(w,h).rotateX(-PI/2),mat)
  m.rotation.y=angle;m.position.set(x,y,z);m.name=name;group.add(m)
  return m
}
function groundMesh(group,lawn,rnd){
  // A non-uniform grid keeps most vertices around the runway and the surveyed edge.
  const pos=lawn?.geometry?.attributes?.position
  const campus=(x,z)=>{
    if(!pos)return 0
    const u=clamp((x+1600)/4,0,800),v=clamp((z+1152)/4,0,496)
    const i=min(799,floor(u)),j=min(495,floor(v)),a=u-i,b=v-j,k=j*801+i
    const h=pos.getY(k),n=pos.getY(k+1),s=pos.getY(k+801),e=pos.getY(k+802)
    return a+b<1?h+a*(n-h)+b*(s-h):e+(1-a)*(s-e)+(1-b)*(n-e)
  }
  const boundary=(x,z)=>campus(x,z)*(1-ease(max(abs(x)-1600,abs(z+160)-992)/128))
  const edge=[0]
  for(const [r,step] of [[1728,64],[4928,128],[10944,384],[23104,864],[84500,2250]]){
    while(edge[edge.length-1]<r)edge.push(edge[edge.length-1]+step)
  }
  const grid=edge.slice(1).reverse().map(x=>-x).concat(edge),n=grid.length
  const color=new T.Color(),colors=[],verts=[],uvs=[],indices=[],heights=new Float32Array(n*n)
  function relief(x,z){
    const d=max(abs(x),abs(z+130)),e=ease((d-2550)/3950)
    if(e===0)return 0
    const valley=abs(x)<16800?ease((abs(z-river(x))-width(x)-min(2650,max(490,abs(x)*.156)))/1540):1
    const hills=.44*sin(x/960+sin(z/796))+.38*sin(z/1366+cos(x/1131))+.18*cos((x+z)/610)+.052*sin(x/167+z/282)
    const ridges=54+max(0,hills+.26)**2*(255+326*ease((d-6000)/9300))
    return e*valley*(ridges+46*sin(x/1536+z/766))*max(.096,ease((abs(z-RZ)-270)/1730))
  }
  function vertex(x,z,y){
    verts.push(x,y,z)
    uvs.push((x+.141*z)/2120,(z-.141*x)/2120)
    color.setRGB(.99,.995,.988).lerp(new T.Color(0x739a94),ease((y-20)/264)*.82)
    color.multiplyScalar(.93+.066*sin(x*.0096-z*.0049)+.047*cos(x*.021+z*.0037))
    colors.push(color.r,color.g,color.b)
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=grid[i],z=grid[j],k=i+j*n
    const y=heights[k]=relief(x,z)
    vertex(x,z,y)
    if(i===n-1||j===n-1||(x>=-1728&&x<1728&&z>=-1280&&z<960))continue
    indices.push(k,k+n,k+1,k+1,k+n,k+n+1)
  }
  // Four terrain strips meet every original four-metre campus boundary vertex.
  function strip(x0,z0,x1,z1,dx,dz){
    const start=verts.length/3,steps=(abs(x1-x0)+abs(z1-z0))/4
    for(let k=0;k<=4;k++)for(let j=0;j<=steps;j++){
      const x=lerp(x0,x1,j/steps)+dx*k/4,z=lerp(z0,z1,j/steps)+dz*k/4
      vertex(x,z,boundary(x,z))
      if(k===4||j===steps)continue
      const a=start+k*(steps+1)+j,b=a+steps+1
      indices.push(a,b,a+1,a+1,b,b+1)
    }
  }
  strip(-1728,-1152,1728,-1152,0,-128);strip(-1728,832,1728,832,0,128)
  strip(-1600,-1152,-1600,832,-128,0);strip(1600,-1152,1600,832,128,0)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geometry.setIndex(indices)
  const field=new T.Mesh(geometry,plain({map:atlas(rnd),vertexColors:true,side:T.DoubleSide}))
  field.name='Regional lowlands and ridges';group.add(field)
  function cell(x){
    let a=0,b=n-1
    while(b-a>1){const m=(a+b)>>1;if(grid[m]<=x)a=m;else b=m}
    return a
  }
  function ground(x,z){
    if(abs(x)<=1728&&z>=-1280&&z<=960)return boundary(x,z)
    const i=cell(x),j=cell(z),k=j*n+i
    const u=clamp((x-grid[i])/(grid[i+1]-grid[i]),0,1)
    const v=clamp((z-grid[j])/(grid[j+1]-grid[j]),0,1)
    return u+v<=1?heights[k]*(1-u-v)+u*heights[k+1]+v*heights[k+n]:
      heights[k+n+1]*(u+v-1)+(1-u)*heights[k+n]+(1-v)*heights[k+1]
  }
  ground.geometry=geometry
  return ground
}


// A single indexed batch for all solid markings. The footprint is independent
// of the colour map resolution even at the start of the ground roll.
function graphics(group){
  const vertices=[],colors=[],indices=[]
  function face(p,c,y=.027){
    const k=vertices.length/3,color=new T.Color(c)
    for(const [x,z] of p){vertices.push(x,y,z);colors.push(color.r,color.g,color.b)}
    for(let j=1;j<p.length-1;j++)indices.push(k,k+j,k+j+1)
  }
  function line(x,z,X,Z,w,c,y){
    const u=X-x,v=Z-z,k=.5*w/Math.hypot(u,v)
    if(!isFinite(k))return
    const a=-v*k,b=u*k
    face([[x-a,z-b],[X-a,Z-b],[X+a,Z+b],[x+a,z+b]],c,y)
  }
  function rect(x,z,w,d,c,y){line(x-w/2,z,x+w/2,z,d,c,y)}
  function arc(x,z,r,w,c,a=0,b=tau,y=.028){
    const n=Math.ceil(abs(b-a)*r/1.3)
    for(let i=0;i<n;i++){
      const p=lerp(a,b,i/n),q=lerp(a,b,(i+1)/n)
      line(x+r*cos(p),z+r*sin(p),x+r*cos(q),z+r*sin(q),w,c,y)
    }
  }
  function finish(){
    const g=new T.BufferGeometry();g.setIndex(indices)
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const m=new T.Mesh(g,layer(plain({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-3}),5))
    m.name='Runway paint and hardstand markings';group.add(m)
  }
  return {face,line,rect,arc,finish}
}
function asphalt(field,rnd,paintwork,fixtures,lights,register){
  const {rect,line,arc}=paintwork
  const pavement=surface(rnd),slab=surface(rnd,true),lawn=surface(rnd,false,true)
  function patch(name,base,x,z,w,d,repeat,y,col=0xffffff){
    const map=base.clone();map.repeat.set(w/repeat,d/repeat);map.needsUpdate=true
    const mesh=plane(field,name,layer(plain({map,color:col,polygonOffset:true,polygonOffsetFactor:-.3,polygonOffsetUnits:-1}),y<.005?1:y<.01?2:y<.015?3:4),x,y,z,w,d)
    return mesh
  }
  patch('Cut grass',lawn,0,1900,3980,738,118,.002)
  patch('West hardstand',slab,-720,2104,857,176,61,.009)
  patch('Parallel taxiway',pavement,0,1999,3248,26,60,.011,0xe2e7e5)
  patch('Runway shoulders',pavement,0,RZ,3476,73,68,.008,0xd7dce0)
  patch('Runway 09 / 27',pavement,0,RZ,3400,60,60,.015)
  for(const xx of [-1611,-1010,-340,490,1120,1611]){
    patch('Runway link',pavement,xx,1959,27,58,60,.012,0xe6e5dc)
    const side=xx>0?-1:1
    line(xx,1930,xx,1976,.34,gold)
    arc(xx+23*side,1976,23,.37,gold,side<0?0:PI/2,side<0?PI/2:PI)
    rect(xx,1954,23,.37,gold)
    rect(xx,1956,23,.37,gold)
    for(let j=-5;j<=5;j++)rect(xx+2*j,1958,1.2,.39,gold)
  }
  line(-1588,1999,1588,1999,.34,gold)
  for(const z of [1987,2011])line(-1623,z,1623,z,.27,gold)
  for(const x of [-1068,-900,-665,-482]){
    patch('Apron entry',slab,x,2014,34,17,60,.014)
    line(x,1999,x,2029,.34,gold)
  }
  for(const a of [1,-1]){
    rect(0,RZ+28.65*a,3397,.79,white)
    line(-1700,RZ+31.9*a,1700,RZ+31.9*a,.17,gold)
    for(let i=0;i<56;i++){
      const x=-1650+60*i
      if(abs(x)<1581)rect(x,RZ,32,.98,white)
      for(const d of [-1,1]){
        const p=x+d*15
        fixtures.add(p,.14,RZ+31*a,.27,.27,.27,0x647072)
        lights.add(p,.36,RZ+31*a,.29,.25,.29,abs(p)>1240?0xffbe45:0xf6ffff)
      }
    }
    for(let i=0;i<=50;i++){
      const x=-1600+i*64
      lights.add(x,.17,1999+12*a,.24,.27,.24,0x609eff)
    }
    const origin=-a*1700
    rect(origin+a*2,RZ,2.4,58,white)
    for(let j=0;j<16;j++){
      const u=j-7.5,z=RZ+u*3.28+Math.sign(u)*1.24
      rect(origin+a*22,z,32,1.92,white)
    }
    for(let k=0;k<6;k++){
      const x=origin+a*(156+k*157)
      for(const side of [1,-1]){
        if(k===1)rect(x,RZ+side*13,48,7.1,white)
        else for(let j=0;j<(k<=1?3:k<4?2:1);j++)rect(x,RZ+side*(9.4+3.52*j),25,1.9,white)
      }
    }
    // Direction is encoded in the texture orientation, not the current view.
    const designation=paint(512,512,(c,w,h)=>{
      c.fillStyle='#f4f3e5';c.font='900 310px Arial';c.textAlign='center';c.textBaseline='middle'
      c.fillText(a>0?'09':'27',w/2,h*.533)
    })
    plane(field,'Threshold designation',layer(plain({map:designation,transparent:true,alphaTest:.36,polygonOffset:true,polygonOffsetFactor:-2}),6),origin+a*71,.035,RZ,45,33,-a*PI/2)
    for(let j=0;j<5;j++){
      const x=origin-a*(6+j*6)
      line(x-2*a,RZ,x+2*a,RZ+14,.69,gold)
      line(x-2*a,RZ,x+2*a,RZ-14,.69,gold)
    }
    // Staggered approach bars. Flush lights stay below the protection strip.
    for(let j=0;j<13;j++){
      const x=origin-a*(52+j*31),n=j===6?10:2
      for(let k=-n;k<=n;k++)lights.add(x,.125,RZ+k*1.82,.47,.19,.47,0xfff3c6)
    }
    for(let j=-9;j<=9;j++){
      lights.add(origin,.22,RZ+j*3.2,.46,.32,.46,0x54f6a2)
      lights.add(origin-1.4*a,.18,RZ+j*3.2,.46,.22,.46,0xff664a)
    }
    for(let j=0;j<4;j++){
      const x=origin+321*a,z=RZ-48-j*6
      fixtures.add(x,.15,z,1.6,.28,1.16,0x626764)
      lights.add(x,.38,z,1.32,.25,.76,j<2?0xff4325:0xfff9dd)
    }
  }
  // Many fine rubber streaks, with displaced black shoulders rather than painted rectangles.
  const rubber=paint(2048,384,(c,w,h)=>{
    for(let j=0;j<650;j++){
      const x=(.025+rnd()*.573)*w,y=h/2+(j%2?1:-1)*(17+8*rnd())+(rnd()+rnd()+rnd()-1.5)*19
      const len=(.071+rnd()**2*.386)*w
      const g=c.createLinearGradient(x,0,x+len,0)
      g.addColorStop(0,'rgba(18,21,23,0)');g.addColorStop(.14,'rgba(14,18,24,.136)');g.addColorStop(1,'rgba(18,22,23,0)')
      c.fillStyle=g;c.fillRect(x,y,len,rnd()*1.59+.49)
    }
  })
  const tire=layer(plain({map:rubber,transparent:true,depthWrite:false,opacity:.78}),7)
  for(const s of [1,-1])plane(field,'Rubber deposits',tire,-s*1165,.039,RZ,853,50,s===1?0:PI)
  // Helicopter pad, guide arcs, parking rectangles and directional chevrons.
  const [hx,hz]=HELI
  rect(hx,hz,42,42,0x58696b,.022)
  rect(hx,hz,39.6,39.6,0x596360,.024)
  arc(hx,hz,16,.86,white,0,tau,.031)
  for(const dz of [-4.3,4.3])rect(hx,hz+dz,13.6,2.2,white,.034)
  rect(hx,hz,2.15,8.81,white,.034)
  for(let j=0;j<16;j++){
    const a=j*tau/16
    arc(hx,hz,18,.57,gold,a,a+.173,.032)
    lights.add(hx+19*cos(a),.074,hz+19*sin(a),.21,.109,.21,0x3eeaa0)
  }
  for(let x=-1100;x<=-353;x+=56){
    if(abs(x+900)<58)continue
    for(let s of [-1,1])line(x+s*22,2035,x+s*22,2111,.25,white)
    line(x-22,2111,x+22,2111,.28,white)
    line(x,2032,x,2091,.29,gold);rect(x,2089,12,.36,gold)
    for(let i=0;i<5;i++)rect(x,2040+i*6,.82,2.6,0x3b4447)
  }
  rect(-720,2127,840,.31,white);rect(-720,2118,840,.31,white)
  for(let i=0;i<79;i++)rect(-1121+i*10.25,2122.5,5.3,.2,white)
  for(const x of [-1460,-1080,-770,-430,0,430,770,1080,1460]){
    for(const a of [-1,1]){
      fixtures.add(x,.37,RZ+a*42,1.25,.55,.31,navy)
      fixtures.add(x,.52,RZ+a*42,1.3,.056,.35,gold)
    }
  }
}

function terminal(group,b,lights,register,random){
  const box=(...args)=>b.add(...args)
  const zinc=0x849899, trim=0x405761, stn=0xd2d6c9, orange=0xd5743f
  // Shallow gables, sliding doors, clerestory windows, floor lines and service vehicles.
  for(const [i,x] of [-1080,-996,-786,-530,-425].entries()){
    const z=2155
    register(x,z,36,26,18)
    box(x,6.3,z,65,12.6,44,i%2?0xc1c6bd:0xaab9b7)
    box(x,1.38,z,65.4,2.76,44.4,trim)
    for(let s of [-1,1]){
      box(x+s*16.6,14.2,z,33.8,.69,46.4,zinc,0,0,-s*.102)
      box(x+s*32,6.28,z,1.7,12.66,45,trim)
      box(x+s*24,5.54,z-22.5,7.26,10.34,.85,stn)
      box(x+s*24,7.74,z-23,6.92,1.66,.21,navy)
      for(let j=0;j<16;j++)box(x+s*16.6,14.67,z-22+j*2.9,33.7,.17,.19,stn,0,0,-s*.102)
    }
    box(x,13.09,z,40,1.7,44,zinc)
    box(x,14.53,z,18,1.51,44,trim)
    box(x,15.94,z,1,.57,46.7,stn)
    box(x,5.59,z-22.24,40,11.18,.57,navy)
    for(let j=-5;j<=5;j++){
      if(abs(j)<3 && i%2)continue
      box(x+j*3.51,5.55,z-22.62,3.43,11.11,.26,i%2?0x6b8182:0x9fafb0)
      box(x+j*3.51,7.41,z-22.84,3.15,1.51,.23,0x375869)
    }
    box(x,11.83,z-22.69,64,1.22,.82,trim)
    box(x,12.11,z-23.12,64,.24,.14,orange)
    const badge=paint(256,128,(c,w,h)=>{
      c.fillStyle='#283d46';c.fillRect(0,0,w,h)
      c.fillStyle='#ede4c2';c.font='bold 91px Arial';c.textAlign='center';c.fillText('0'+(i+1),w*.5,98)
    })
    const tag=new T.Mesh(new T.PlaneGeometry(6,3),plain({map:badge}))
    tag.position.set(x-28.7,8,z-23.12);tag.rotation.y=PI;group.add(tag)
    for(let k=0;k<3;k++){
      const xx=x-14+k*13,zz=z-26.5
      box(xx,1,zz,5,2,2.42,k===1?orange:0xb8bda4)
      box(xx+1.3,2.1,zz,1.84,.99,2.23,trim)
      for(const dx of [-1.69,1.65])box(xx+dx,.48,zz,.9,.98,2.62,0x323a42)
    }
  }
  const x=-651,z=2154
  register(x,z,39,28,51)
  box(x,4.41,z,69,8.82,37,stn)
  for(const y of [2.9,6.66]){
    box(x,y,z,69.55,2.1,37.61,0x2b5669)
    for(let j=-7;j<=7;j++)box(x+j*4.44,y,z-18.97,.51,2.38,.43,stn)
  }
  box(x,9.02,z,71,.616,38.71,trim)
  box(x,23,z,8,28,9,0xbec8c4)
  box(x,22,z-4.621,3,27,.4,0x44616f)
  for(let i=0;i<7;i++)box(x,11+i*3.38,z,8.5,.147,9.46,stn)
  box(x,33.71,z,12,3.5,11,trim)
  box(x,35.72,z,18,.61,16,stn)
  box(x,38.32,z,15,4.98,13,0x2a5965)
  for(let j=-3;j<=3;j++)box(x+j*2.362,38.3,z-6.6,.19,5.01,.32,trim)
  box(x,41.13,z,17.41,.69,15.66,trim)
  box(x,41.66,z,17.25,.414,15.43,orange)
  box(x,43.06,z,8.43,2.619,6.2,stn)
  for(const k of [-1,1])box(x+5*k,45,z,.197,7,.197,trim)
  lights.add(x+5,48.7,z,.43,.59,.43,0xff532a)
  const dish=new T.Mesh(new T.BoxGeometry(6.2,.98,1.01),new T.MeshLambertMaterial({color:0xecc76a}))
  box(x,45.6,z,.27,4.3,.27,trim);dish.position.set(x,47.5,z);group.add(dish)
  for(const tx of [-1127,-940,-835,-731,-588,-472,-343]){
    register(tx,2117,2.5,2.5,20)
    box(tx,.68,2117,2,1.36,2,trim);box(tx,9.41,2117,.28,18.8,.28,zinc)
    box(tx,18.55,2117,5,.26,.81,trim)
    for(let j=-2;j<=2;j++)lights.add(tx+j,18.65,2116.54,.91,.669,.402,0xffe5ab)
  }
  // Wind indicator and painted segmented mast.
  const socks=[]
  for(const [xx,zz] of [[-947,2067],[1329,2078],[-1407,1714]]){
    register(xx,zz,4,4,9)
    for(let i=0;i<8;i++)box(xx,.54+i*1.08,zz,.14,1.08,.14,i%2?white:orange)
    const sock=new T.Group();sock.position.set(xx,8.27,zz)
    for(let j=0;j<6;j++){
      const m=new T.Mesh(new T.CylinderGeometry(.495-.052*(j+1),.495-.052*j,.764,14,1,true),new T.MeshLambertMaterial({color:j%2?0xf8f5eb:0xeb6133,side:T.DoubleSide}))
      m.rotation.z=-1.613-j*.024
      m.position.set(.682+.75*j,-.032*j-.01*j*j,0);sock.add(m)
    }
    socks.push(sock);group.add(sock)
  }
  return t=>{
    dish.rotation.y=t*.667
    socks.forEach((m,j)=>{m.rotation.y=-.267+sin(t*.85+j)*.087;m.rotation.z=.069*sin(t*1.42+j)-.084})
  }
}

function surroundings(group,ground,b,rnd,register){
  const windows=paint(256,256,(c,w,h)=>{
    c.fillStyle='#fafaf8';c.fillRect(0,0,w,h)
    for(let y=5;y<h;y+=25){
      c.fillStyle='#d6dbd8';c.fillRect(0,y,w,2)
      for(let x=5;x<w-16;x+=25){
        c.fillStyle=(x+y)%3?'#91a8b4':'#b5cad0'
        c.fillRect(x,y+5,17,13)
        c.fillStyle='#708792';c.fillRect(x,y+4,17,3)
      }
    }
    c.fillStyle='#f7f8f5';c.fillRect(0,0,14,14)
  })
  const facade=new T.BoxGeometry()
  for(let i=0;i<facade.attributes.normal.count;i++){
    if(abs(facade.attributes.normal.getY(i))>.91)facade.attributes.uv.setXY(i,.02,.98)
  }
  const buildings=boxBatch(group,'Urban blocks',facade,new T.MeshLambertMaterial({map:windows}))
  const streets=graphics(group)
  const verts=[],colors=[],index=[],surfaceIndex=[]
  const ribbons=[[-1.18,0x94aa66],[-1.08,0xc5b888],[-1,0x759c9b],[-.81,0x497e88],
    [-.18,0x3b7482],[.66,0x4c818a],[.974,0x649195],[1.019,0xc3bd93],[1.143,0x779652]]
  for(let i=0;i<=800;i++){
    const x=-15100+i*37.75
    for(let j=0;j<ribbons.length;j++){
      const [p,c]=ribbons[j],z=river(x)+width(x)*p,k=verts.length/3
      const col=new T.Color(c).multiplyScalar(.97+.057*sin(x*.03+j))
      verts.push(x,.078,z);colors.push(col.r,col.g,col.b)
      if(i&&j){
        index.push(k-ribbons.length-1,k-1,k,k-ribbons.length-1,k,k-ribbons.length)
        if(j>=3&&j<=6)surfaceIndex.push(k-ribbons.length-1,k-1,k,k-ribbons.length-1,k,k-ribbons.length)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setIndex(index)
  const water=new T.Mesh(geometry,layer(plain({vertexColors:true,side:T.DoubleSide}),2))
  water.name='Southern river';group.add(water)
  // Low-rise clusters and a few glass towers grouped along streets.
  for(const [x,z,n,h] of [[-894,1243,6,29],[355,1157,8,37],[1157,1294,6,27],[-2041,91,8,61],
       [2216,-515,8,81],[995,-1924,8,86],[-1484,-1879,8,53],[664,2960,9,76],
       [1819,3120,5,43],[-1452,2880,6,35],[-2482,3034,7,92],[3164,557,10,136],
       [4352,3269,7,72],[-4696,-1334,8,117],[2043,6080,8,54]]){
    const flat=abs(x)<1580&&z>1024&&z<1450
    if(flat){
      for(let i=-n;i<n;i++)streets.rect(x+64*i+38,z+7,7.2,554,0x929587,.035)
      for(let j=-3;j<=4;j++)streets.rect(x+5,z+j*62-25,n*128+55,7.2,0x82887c,.035)
    }
    for(let i=-n;i<=n;i++)for(let j=-4;j<=4;j++){
      if(rnd()<.364)continue
      const dx=x+64*i+12*rnd(),dz=z+j*62+rnd()*13
      if(abs(dz-river(dx))<width(dx)+84 || (abs(dx)<1752&&dz<979&&dz>-1299))continue
      const w=19+rnd()*25,d=17+20*rnd(),a=h*(.21+.79*rnd())*(1-.35*abs(i/n))
      const level=ground(dx,dz)
      const tone=[0xb4bbb9,0xb6ae9d,0x7895a1,0x90a6af,0xc7c3af,0x8b9d9e][floor(rnd()*6)]
      buildings.add(dx,level+a*.5-1,dz,w,a+2,d,tone)
      if(flat)streets.rect(dx-a*.19,dz-a*.15,w+a*.42,d+a*.34,0x5e7253,.032)
      if(a>40){
        b.add(dx,level+a+1.35,dz,w*.55,2.7,d*.74,0x98a6a4)
        b.add(dx,level+a*.72,dz,w+.7,1.71,d+.7,0x536e79)
        b.add(dx,level+a*.22,dz,w+.7,1.16,d+.7,0x536e79)
      }
      register(dx,dz,w*.51,d*.51,a+3)
    }
  }
  streets.finish();buildings.end()
  for(const x of [-1400,1077]){
    const z=river(x),length=2.77*width(x)
    b.add(x,6.6,z,27,2.4,length,0x737e7b)
    register(x,z,14,.5*length,8)
    for(let i=-3;i<=3;i++)b.add(x,2.99,z+i*length*.146,19,5.98,4.2,0x9fa19c)
    for(const s of [-1,1]){
      b.add(x+12*s,8,z,.65,1.23,length,0xdacba3)
      b.add(x,3.707,z+s*(length*.5+56),27,1.41,114,0x737e7b,0,s*.062)
    }
  }
  const trees=boxBatch(group,'Avenue crowns',new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial({flatShading:true}))
  const colorset=[0x476c39,0x617834,0x477247,0x315c3c,0x4d7441,0x658743,0x658f4c,0x6d8a4d]
  function tree(x,z,k){
    const y=ground(x,z),r=3.17*k
    const near=abs(x)<2220&&abs(z-1465)<1470
    trees.add(x,y+(near?5.94:3.92)*k,z,r,near?4.07*k:5.18*k,.94*r,colorset[floor(rnd()*colorset.length)],rnd()*4,.13,.1)
    if(near)b.add(x,y+2.19*k,z,.501*k,4.61*k,.521*k,0x59493b)
    register(x,z,r,r,10*k)
  }
  for(const z of [1531,1545,2288,2310]){
    for(let i=-1870;i<1871;i+=8.2)if(rnd()>.124)tree(i+3*rnd(),z+6*rnd(),.76+rnd()*.89)
  }
  for(let j=0;j<179;j++){
    const x=(rnd()-.5)*10155,z=rnd()*8243-4095
    if((abs(x)<1789&&abs(z+155)<1226)||abs(z-1900)<615||abs(river(x)-z)<width(x)+157)continue
    for(let i=0;i<21;i++){
      const px=x+174*(rnd()-.5),pz=z+124*(rnd()-.5)
      tree(px,pz,.76+rnd()*1.47)
    }
  }
  trees.end()
  return {points:geometry.attributes.position.array,indices:new Uint16Array(surfaceIndex)}
}

export function addAirfield(school){
  let seed=0x58ac032
  function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const campus=school.children.find(o=>o.geometry?.parameters?.width===3200&&o.geometry?.parameters?.height===1984)
  const group=new T.Group(),local=new T.Group(),scenery=new T.Group()
  group.name='Wushan training field';local.name='Airport';scenery.name='Regional scenery'
  group.add(local,scenery);school.add(group)
  const ground=groundMesh(group,campus,rnd)
  const grid=new Map(),key=(x,z)=>x*8192+z
  function register(x,z,dx,dz,height){
    const record={x,z,dx,dz,height}
    for(let i=floor((x-dx)/96);i<=floor((x+dx)/96);i++)for(let j=floor((z-dz)/96);j<=floor((z+dz)/96);j++){
      const k=key(i,j)
      if(!grid.has(k))grid.set(k,[])
      grid.get(k).push(record)
    }
  }
  function obstacle(x,z,r=0){
    let h=0
    for(let i=floor((x-r)/96);i<=floor((x+r)/96);i++)for(let j=floor((z-r)/96);j<=floor((z+r)/96);j++){
      const records=grid.get(key(i,j))
      if(records)for(const o of records)if(abs(x-o.x)<=o.dx+r&&abs(z-o.z)<=o.dz+r)h=max(h,o.height)
    }
    return h
  }
  function safe(x,z,r=8){
    if(abs(x)>80000||abs(z)>80000)return false
    if(abs(x)<1600+r&&z>-1152-r&&z<832+r)return false
    if(abs(x)<15100+r&&abs(z-river(x))<width(x)*1.13+r*2)return false
    if(obstacle(x,z,r)>0)return false
    const h=ground(x,z)
    for(const d of [-r,r])if(abs(h-ground(x+d,z))>.079*r||abs(h-ground(x,z+d))>.079*r)return false
    return true
  }
  const blocks=boxBatch(local,'Facilities and fixtures'),paintwork=graphics(local)
  const lights=boxBatch(local,'Runway and apron lamps',new T.OctahedronGeometry(1),plain())
  asphalt(local,rnd,paintwork,blocks,lights,register)
  const animate=terminal(local,blocks,lights,register,rnd)
  paintwork.finish();lights.end();blocks.end()
  const city=boxBatch(scenery,'Development and avenues')
  const water=surroundings(scenery,ground,city,rnd,register);city.end()
  const receiver=plane(group,'Aircraft shadow',layer(new T.ShadowMaterial({opacity:.34,depthWrite:false,transparent:true}),8),0,.051,RZ,41,41)
  receiver.receiveShadow=true;receiver.renderOrder=3
  function update(pos,time=0){
    const d=max(abs(pos.x),abs(pos.z-RZ))
    local.visible=d<14000;scenery.visible=d<21200
    if(local.visible)animate(time)
    receiver.visible=pos.y<24 && d<1980 && abs(pos.z-RZ)<352
    if(receiver.visible)receiver.position.set(pos.x,.052,pos.z)
  }
  // Detailed contact uses the actual instanced geometry, including sloped
  // hangar roofs, trucks, floodlight poles, treetops and bridge piers.
  const solids=[]
  group.traverse(m=>{
    if(m.isInstancedMesh||m.geometry?.type==='CylinderGeometry'||m.geometry?.type==='BoxGeometry')solids.push(m)
  })
  const isWater=(x,z)=>abs(x)<15100&&abs(z-river(x))<width(x)
  return {ground,safe,obstacle,update,solids,isWater,water}
}
