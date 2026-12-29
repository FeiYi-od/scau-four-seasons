// Original fictional vehicle models. Local +Z forward, world units in metres.
// Rigid parts are built once. Wheels and both track loops use one instanced batch each.
import * as T from 'three';
import {makeTrooper,releaseTrooperAssets} from './trooper.js';
import {useArmorPBR,surfaceUV,highFinish,releaseArmor} from './armorPBR.js';
const pi=Math.PI,tau=2*pi,S=[-1,1],V=T.Vector3;
const palette=[
 {base:[0x87907c,0x626f5f,0x384346,0x989780],trim:0x6e7c6c,side:0x4c5b50,bag:0x76765a,team:0x238be1,high:0x91daff},
 {base:[0xb59e79,0x967b5b,0x564b40,0xc2b79b],trim:0xa58d6d,side:0x76604d,bag:0x8b8465,team:0xe33b2d,high:0xffac85}
];
const black=0x13171a,slate=0x303638,rubber=0x26292a,grey=0x555955,metal=0x8b8e82,wire=0x615d50,
 white=0xf2ecd9,glass=0x192e37,ice=0x77c5d3,red=0xf7452a,amber=0xffac36,bulb=0xffe8a5;
const cache=new Map(),prims=new Map(),paints=[],colors=new Map();
function finishSlot(c){
 if(c===rubber||c===0x393934)return 1;
 if(c===metal||c===wire||c===0x777564)return 2;
 if(c===black||c===slate||c===grey||c===0x444542)return 3;
 if(c===glass||c===ice)return 4;
 if(c===palette[0].bag||c===palette[1].bag)return 5;
 if(c===white||c===palette[0].team||c===palette[1].team)return 6;
 if(c===bulb||c===red||c===amber)return 7;
 return 0
}
function material(team){
 if(paints[team])return paints[team];
 const n=512,rgba=new Uint8Array(n*n*4),scheme=palette[team];
 let seed=196011;
 const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 function noise(scale){
  const a=Float32Array.from({length:scale*scale},()=>rnd()-.5);
  return (x,y)=>{
   x*=scale/n;y*=scale/n;
   const ix=x|0,iy=y|0,w=(ix+1)%scale,k=((iy+1)%scale)*scale,j=iy*scale; x-=ix;y-=iy;
   return (1-y)*((1-x)*a[ix+j]+x*a[w+j])+y*((1-x)*a[ix+k]+x*a[w+k]);
  }
 }
 const large=noise(5),mid=noise(13),fine=noise(37),grain=noise(140);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const i=4*(y*n+x),qx=x&~7,qy=y&~7,f=large(qx,qy)+mid(qx,qy)*.57+fine(qx,qy)*.16;
   const k=f<-.21?2:f<.014?1:f<.252?0:3;
   const c=scheme.base[k],d=grain(x,y)*14+fine(x,y)*16+(rnd()-.5)*17+((rnd()<.008)?43:0);
   for(let j=0;j<3;j++)rgba[i+j]=((c>>>(16-8*j))&255)+d;
   rgba[i+3]=255;
 }
 // Short rain streaks and exposed flecks of primer, stable under camera movement.
 for(let j=0;j<2600;j++){
   const x=rnd()*n|0,y=rnd()*n|0,m=3+rnd()*47,sign=rnd()>.27?-1:1;
   for(let k=0;k<m;k++){
     const i=(x+((y+k)%n)*n)*4;
     for(let q=i;q<i+3;q++)rgba[q]=Math.max(0,Math.min(255,rgba[q]+sign*14*(1-k/m)));
   }
 }
 // Solid-colour hardware references this reserved texel.
 rgba.fill(255,0,8);
 const map=new T.DataTexture(rgba,n,n);map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;
 map.generateMipmaps=true;map.minFilter=T.LinearMipMapLinearFilter;map.magFilter=T.LinearFilter;map.anisotropy=4;map.needsUpdate=true;
 return paints[team]=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.695,metalness:.13});
}
const pigment=x=>{if(!colors.has(x))colors.set(x,new T.Color(x));return colors.get(x)};
const shape=(name,init)=>{if(!prims.has(name))prims.set(name,init());return prims.get(name)};
function node(parent,x=0,y=0,z=0){let o=new T.Group();o.position.set(x,y,z);parent.add(o);return o}
function bake(key,build,detailed){
 if(cache.has(key))return cache.get(key);
 const detail=detailed?surfaceUV():null;
 const pos=[],normal=[],rgb=[],uv=[],faces=[],mat=new T.Matrix4(),nm=new T.Matrix3(),v=new V(),u=new V(),q=new V(),w=new V(),e=new T.Euler(0,0,0,'YXZ');
 // Negative values indicate the basecoat with a local occlusion factor.
 function push(v,n,c,t=1){
   const x=v.x,y=v.y,z=v.z;
   pos.push(x,y,z);normal.push(n.x,n.y,n.z);
   if(c<0){
     const f=-c*t;
     rgb.push(f,f,f);
     // A dominant face projection keeps the pattern crisp across sloped plates.
     const ax=Math.abs(n.x),ay=Math.abs(n.y),az=Math.abs(n.z);
     let u,vv;
     if(ax>ay&&ax>az){u=z;vv=y+.19*x}
     else if(az>ay){u=x;vv=y+.18*z}
     else {u=z;vv=x-.19*y}
     uv.push((u+.035*vv)/3.3,(vv-.035*u)/3.3);
   }else{
     const col=pigment(c);rgb.push(col.r*t,col.g*t,col.b*t);uv.push(.5/512,.5/512);
   }
 }
 function put(geo,c,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){
   mat.makeRotationFromEuler(e.set(rx,ry,rz)).scale(v.set(sx,sy,sz)).setPosition(x,y,z);nm.getNormalMatrix(mat);
   let a=geo.attributes,b=pos.length/3;
   if(detail){
     const slot=finishSlot(c);
     if(geo.type==='BoxGeometry')detail.box(slot,sx,sy,sz);
     else detail.swatch(slot,a.position.count)
   }
   for(let i=0;i<a.position.count;i++){
     v.fromBufferAttribute(a.position,i);
     let ao=Math.max(.66,Math.min(1,.88+v.y*.24));
     push(v.applyMatrix4(mat),u.fromBufferAttribute(a.normal,i).applyNormalMatrix(nm),c,ao);
   }
   for(const i of geo.index.array)faces.push(i+b);
 }
 const box=(...args)=>put(shape('box',()=>new T.BoxGeometry()),...args);
 const cyl=(c,x,y,z,r,l,axis='y',s=12,taper=1)=>put(shape('t'+s+'-'+taper,()=>new T.CylinderGeometry(taper,1,1,s)),c,x,y,z,r,l,r,axis==='z'?pi/2:0,0,axis==='x'?pi/2:0);
 function beam(c,a,b,r,s=7){
   const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
   put(shape('b'+s,()=>new T.CylinderGeometry(1,1,1,s)),c,a[0]+dx*.5,a[1]+dy*.5,a[2]+dz*.5,r,Math.hypot(dx,dy,dz),r,Math.atan2(Math.hypot(dx,dz),dy),Math.atan2(dx,dz))
 }
 function cable(c,points,r){for(let k=1;k<points.length;k++)beam(c,points[k-1],points[k],r)}
 function panel(c,vs,ao=1){
   const a=pos.length/3;
   if(detail)detail.hull(finishSlot(c),vs);
   q.fromArray(vs[0]);w.fromArray(vs[1]).sub(q);u.fromArray(vs[2]).sub(q);w.cross(u).normalize();
   for(const p of vs)push(v.fromArray(p),w,c,ao);
   for(let i=2;i<vs.length;i++)faces.push(a,a+i-1,a+i);
 }
 // Sloped shoulders, asymmetric glacis and nonuniform corner chamfers.
 function hull(layers,x=0){
   let prev;
   for(let [y,width,len,z=0,b=.14,c=-1,f=b] of layers){
     let a=width/2,d=len/2;
     const ring=[[-a+b,-d],[-a,-d+b],[-a,d-f],[-a+f,d],[a-f,d],[a,d-f],[a,-d+b],[a-b,-d]].map(([i,j])=>[x+i,y,z+j]);
     if(!prev)panel(c,[...ring].reverse(),.48);
     else for(let i=0;i<8;i++){let j=(i+1)%8;panel(c,[prev[i],prev[j],ring[j],ring[i]],i===1||i===5?.86:1)}
     prev=ring
   }
   panel(layers.at(-1)[5]??-1,prev);
 }
 function badge(y,z,r,c){
   box(c,0,y,z,r*1.48,.016,r*.81);
   for(let s of S)box(white,s*r*.32,y+.012,z,r*.765,.008,r*.14,0,s*.56);
 }
 function optics(x,y,z,w,h){
   box(black,x,y,z,w,h,.062);
   box(glass,x,y,z+.034,w*.88,h*.75,.013);
   box(ice,x,y+h*.22,z+.043,w*.75,h*.102,.01);
   box(metal,x,y+h*.49,z+.02,w*1.1,.017,.085);
 }
 function antenna(x,y,z,l){
   cyl(black,x,y+.07,z,.049,.14);cyl(grey,x,y+.17,z,.029,.12);
   beam(slate,[x,y+.16,z],[x,y+l,z-.12],.009,5);
   beam(metal,[x,y+l-.05,z-.116],[x,y+l,z-.12],.013,5);
 }
 function pack(x,y,z,w,h,d,col){
   hull([[y-h*.5,w*.86,d*.95,z,.035,col],[y-h*.25,w,d,z,.05,col],[y+h*.31,w,d,z,.05,col],[y+h*.5,w*.81,d*.88,z,.04,col]],x);
   for(let s of S)box(slate,x+s*w*.245,y,z,.04,h+.014,d+.014);
 }
 // Number stencil, side pockets and rear identification stripe share the body batch.
 const numerals=[];
 function stencil(x,y,z,scale,col){
   box(col,x,y,z,scale*3.55,scale*2.25,.019);
   for(let i=0;i<2;i++){
     const a=x-(i-.5)*scale*1.35;
     for(let [mark,s,t] of [['a',0,1],['b',1,.5],['c',1,-.5],['d',0,-1],['e',-1,-.5],['f',-1,.5],['g',0,0]]){
       const from=faces.length;
       box(white,a-s*scale*.45,y+t*scale*.8,z-.013,scale*(s?.145:.74),scale*(s?.68:.16),.01);
       numerals.push({i,mark,from,end:faces.length})
     }
   }
 }
 build({box,cyl,hull,beam,cable,badge,stencil,optics,pack,antenna});
 const geo=new T.BufferGeometry();
 for(const [name,points,len] of [['position',pos,3],['normal',normal,3],['color',rgb,3],['uv',uv,2]])geo.setAttribute(name,new T.Float32BufferAttribute(points,len));
 detail?.attach(geo);
 if(numerals.length)geo.userData.numerals=numerals;
 geo.setIndex(faces);geo.computeBoundingSphere();cache.set(key,geo);return geo
}
// Each slot uses one small private index buffer, reusing the original hull's
// positions, normals, maps and draw call. Near LOD identifiers match the HUD.
const segments=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
function numbered(k,geometry,id){
 const marks=geometry.userData.numerals;
 if(!marks||!Number.isInteger(id)||id<1||id>99)return geometry;
 const ref=k+'#'+id;
 if(cache.has(ref))return cache.get(ref);
 const digits=[segments[Math.floor(id/10)],segments[id%10]];
 const arr=geometry.index.array,faces=new arr.constructor(arr.length);
 let read=0,write=0;
 for(const mark of marks)if(!digits[mark.i].includes(mark.mark)){
  faces.set(arr.subarray(read,mark.from),write);write+=mark.from-read;read=mark.end
 }
 faces.set(arr.subarray(read),write);write+=arr.length-read;
 const geo=new T.BufferGeometry();
 for(const [name,attr] of Object.entries(geometry.attributes))geo.setAttribute(name,attr);
 geo.setIndex(new T.BufferAttribute(faces.slice(0,write),1));
 geo.boundingSphere=geometry.boundingSphere;geo.userData.slotNumber=id;
 cache.set(ref,geo);return geo
}
function part(p,k,team,build,count=0,id){
 const detailed=useArmorPBR&&!k.includes('far');
 const geo=numbered(k,bake(k,build,detailed),id),base=material(team),m=detailed?highFinish(base):base;
 const o=count?new T.InstancedMesh(geo,m,count):new T.Mesh(geo,m);
 o.castShadow=o.receiveShadow=true;o.name=k;
 if(count)o.instanceMatrix.setUsage(T.DynamicDrawUsage);
 p.add(o);return o;
}

const glow=new T.OctahedronGeometry(1), sun=new T.MeshBasicMaterial({color:0xffdf84,toneMapped:false,transparent:true,blending:T.AdditiveBlending,depthWrite:false});
let contactMat,contactPlane;
function contact(root,w,d){
 if(!contactMat){
  const data=new Uint8Array(64*64*4);
  for(let j=0;j<64;j++)for(let i=0;i<64;i++){
   const f=Math.pow(Math.abs((i-31.5)/32),4)+Math.pow(Math.abs((j-31.5)/32),4),k=(j*64+i)*4;
   data[k]=10;data[k+1]=15;data[k+2]=19;data[k+3]=Math.max(0,150*(1-Math.sqrt(f)));
  }
  const map=new T.DataTexture(data,64,64);map.magFilter=T.LinearFilter;map.minFilter=T.LinearFilter;map.needsUpdate=true;
  contactMat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  contactPlane=new T.PlaneGeometry();
 }
 const patch=new T.Mesh(contactPlane,contactMat);
 patch.rotation.x=-pi/2;patch.scale.set(w,d,1);patch.position.y=.019;root.add(patch);
}
function muzzleTip(parent,x,y,z,size){
 const muzzle=node(parent,x,y,z),spark=new T.Mesh(glow,sun);
 muzzle.add(spark);spark.position.z=size*.4;spark.visible=false;
 return {muzzle,set(flash,clock){
  spark.visible=flash>.01;
  if(spark.visible){let a=size*Math.sqrt(Math.min(1,flash));spark.scale.set(a*.31,a*.31,a*(.83+.15*Math.cos(clock*151)));spark.rotation.z=clock*21}
 }};
}

function runningGear(parent,kind,team){
 const tank=kind===1,long=kind===3,p=palette[team];
 const zs=tank?[-2.25,-1.5,-.75,0,.75,1.5,2.25]:long?[-2.03,-.68,.68,2.03]:[-1.41,1.41];
 const span=tank?1.275:long?1.091:.91,r=tank?.365:long?.535:.445,w=tank?.36:long?.415:.342;
 const wheels=part(parent,'axle'+kind+team,team,({cyl,box})=>{
   const hub=w/2;
   cyl(rubber,0,0,0,r*.968,w,'x',24);
   cyl(black,hub,0,0,r*.82,.026,'x',24);
   cyl(grey,hub+.018,0,0,r*(tank?.814:.62),.032,'x',20);
   cyl(p.side,hub+.041,0,0,r*(tank?.755:.56),.036,'x',20);
   cyl(black,hub+.063,0,0,r*.422,.018,'x',16);
   cyl(p.trim,hub+.075,0,0,r*.365,.035,'x',16);
   cyl(slate,hub+.109,0,0,r*.208,.063,'x',12);
   cyl(p.side,hub+.142,0,0,r*.152,.022,'x',12);
   for(let i=0;i<8;i++){
     let a=i*pi/4,y=Math.cos(a),z=Math.sin(a);
     cyl(metal,hub+.095,r*.302*y,r*.302*z,.014,.018,'x',6);
     if(tank)cyl(slate,hub+.061,r*.576*y,r*.576*z,.034,.014,'x',8);
   }
   if(!tank)for(let i=0;i<26;i++){
     let a=i*tau/26;
     box(0x393934,0,r*.954*Math.cos(a),r*.954*Math.sin(a),w*1.044,r*.088,r*.143,a,0,0);
   }
 },zs.length*2);
 const mat=new T.Matrix4(),axle=new T.Matrix4(),mirror=new T.Matrix4().makeRotationY(pi);
 let track,radius=.445,half=2.55,straight=half*2,lap=straight*2+radius*tau,count=78;
 if(tank){
   track=part(parent,'shoe',team,({box})=>{
     box(0x444542,0,0,0,.588,.081,.149);
     box(rubber,0,.051,0,.42,.041,.109);
     for(let s of S)box(0x777564,.276*s,.018,-.048,.061,.055,.077);
   },count*2);
   track.boundingSphere=new T.Sphere(new V(0,.5,0),3.72);
 }
 wheels.boundingSphere=new T.Sphere(new V(0,r,0),3.74);
 const y=tank?.47:r;
 let last,oldTurn,oldSteer,oldX,oldY,oldZ;
 return function spin(meters,turn,steer,road){
   if(meters===last&&turn===oldTurn&&steer===oldSteer&&road?.x===oldX&&road?.y===oldY&&road?.z===oldZ)return;
   last=meters;oldTurn=turn;oldSteer=steer;
   oldX=road?.x;oldY=road?.y;oldZ=road?.z;
   let i=0;
   for(let s of [1,-1]){
     const angle=(meters-s*span*turn)/r,x=span*s;
     for(let z of zs){
       const steering=tank||z<0?0:long&&z<1?steer*.46:steer;
       if(steering){
        mat.makeRotationY(steering);mat.multiply(axle.makeRotationX(angle))
       }else mat.makeRotationX(angle);
       if(s<0)mat.multiply(mirror);
       let travel=0;
       if(!tank&&road?.height){
        const floor=road.height(road.x+x*road.cs+z*road.sn,road.z+z*road.cs-x*road.sn);
        travel=Math.max(-.093,Math.min(.099,floor-road.y+.006-road.slope*z-road.side*x))
       }
       wheels.setMatrixAt(i++,mat.setPosition(x,y+travel,z))
     }
   }
   wheels.instanceMatrix.needsUpdate=true;
   if(!track)return;
   // Positive travel sends upper shoes towards +Z and bottom shoes backwards.
   // The inner and outer belts also counter-rotate during a pivot turn.
   for(const side of S){
    const shift=(((meters-side*1.272*turn)%lap)+lap)%lap,offset=side<0?0:count;
    for(let j=0;j<count;j++){
      let s=(lap*j/count+shift)%lap,a,z;
      if(s<straight){a=0;z=s-half}
      else if((s-=straight)<radius*pi){a=s/radius;z=half+radius*Math.sin(a)}
      else if((s-=radius*pi)<straight){a=pi;z=half-s}
      else{a=pi+(s-straight)/radius;z=-half+radius*Math.sin(a)}
      mat.makeRotationX(a);
      track.setMatrixAt(j+offset,mat.setPosition(side*1.272,.518+radius*Math.cos(a),z))
    }
   }
   track.instanceMatrix.needsUpdate=true
 }
}
function tankBody(p,detail){return ({hull,box,cyl,beam,cable,badge,pack,stencil,optics})=>{
 hull([[.34,2.05,5.56,-.04,.21,-.45],[.93,2.91,6.25,-.024,.22,-.66],[1.21,2.88,5.71,-.182,.15,-.95],[1.39,2.47,4.89,-.49,.12,-1]]);
 cyl(slate,0,1.407,0,1.14,.161,'y',18);
 cyl(p.side,0,1.484,0,1.07,.085,'y',18);
 for(let s of S){
   let x=s*1.27;
   box(black,x,.536,0,.484,.771,5.34);
   for(let k of S)cyl(slate,x,.516,k*2.602,.367,.497,'x',14);
   box(slate,s*1.48,.89,0,.135,.447,5.698);
   box(-.86,s*1.31,1.259,-.026,.613,.136,5.764);
   box(-.78,s*1.27,1.149,2.801,.595,.2,.56,.392);
   if(!detail){
     box(rubber,x,.445,0,.55,.84,5.25);
     box(-1,s*1.547,1,-.022,.136,.587,5.4);
     box(p.team,s*1.621,.977,1.59,.035,.42,.56);
     box(rubber,s*1.17,1.462,-2.433,.363,.195,.677);
     continue;
   }
   // Segmented skirt, hinge strips, dust flaps and local occlusion under the ledge.
   for(let j=-3;j<=3;j++){
     let z=.781*j,al=s*.086;
     box(j===2?p.team:-1.1,1.56*s,.988,z,.164,.62,.754,0,0,al);
     box(p.side,1.648*s,1.238,z,.058,.044,.692);
     box(grey,1.68*s,1.242,z,.036,.052,.27);
     box(rubber,1.599*s,.656,z,.052,.146,.725);
     box(-.93,1.265*s,1.341,z,.622,.037,.757);
     for(let k of S){
       box(slate,1.666*s,.794,z+k*.252,.024,.046,.054);
       box(metal,1.683*s,.794,z+k*.252,.016,.025,.026)
     }
     if(j===2)for(let k of S)box(white,s*1.648,.967,z+k*.125,.019,.402,.072,k*.43,0,al)
   }
   // Rear mudguards, separate recessed radiator slats and vents.
   box(rubber,x,.677,-3.052,.604,.764,.064,-.115);
   box(p.side,x,1.093,-2.973,.66,.288,.234,-.22);
   box(black,x,1.117,-3.106,.429,.145,.055);
   box(red,s*1.348,1.114,-3.141,.17,.079,.014);
   box(amber,s*1.173,1.114,-3.141,.095,.079,.014);
   box(black,s*.554,1.002,-3.122,.826,.45,.133);
   for(let j=0;j<7;j++)box(grey,s*.555,.833+j*.055,-3.195,.753,.029,.063,.38);
   for(let k of S)box(p.side,s*(.549+k*.297),1.002,-3.223,.032,.415,.026);
   box(slate,s*.512,1.382,-2.369,.91,.089,1.003);
   for(let j=0;j<12;j++)box(grey,s*.512,1.446,-2.813+.081*j,.846,.036,.042,.3);
   pack(s*1.186,1.539,-2.328,.461,.309,1.08,p.bag);
   cable(wire,[[s*1.42,1.393,-1.86],[s*1.475,1.417,-.71],[s*1.461,1.414,.54],[s*1.269,1.387,1.72]],.038);
   box(slate,s*.838,.669,-3.045,.244,.16,.2);
   cable(metal,[[s*.765,.71,-3.151],[s*.773,.558,-3.242],[s*.91,.558,-3.242],[s*.91,.707,-3.151]],.025);
   box(slate,s*1.119,1.243,2.778,.458,.205,.243,.24);
   cyl(black,s*1.118,1.236,2.921,.096,.091,'z');
   cyl(bulb,s*1.118,1.236,2.971,.067,.019,'z');
   cyl(amber,s*1.277,1.241,2.911,.039,.028,'z',8);
   beam(p.trim,[s*1.308,1.35,2.949],[s*.929,1.35,2.949],.019);
   box(-1,s*.663,1.253,2.254,.637,.085,.929,.225);
   for(let j=0;j<5;j++)box(-1,s*.657,1.392-.041*j,1.918+j*.17,.623,.05,.157,.225);
 }
 if(detail){
   box(black,0,.69,-3.057,.621,.264,.18);
   stencil(0,.697,-3.16,.108,p.team);
   cable(wire,[[-.736,.781,-3.177],[-.451,.507,-3.207],[0,.441,-3.215],[.451,.507,-3.207],[.736,.781,-3.177]],.027);
   optics(0,1.424,1.897,.482,.142);
   box(-1,0,1.415,1.681,.642,.119,.459);
   for(let s of S){
     box(p.team,.181*s,1.213,2.677,.127,.023,.457,.467);
     cable(p.side,[[s*.555,1.143,2.878],[s*.533,1.217,2.897],[s*.427,1.227,2.889],[s*.427,1.168,2.847]],.023);
     box(grey,s*.588,.978,3.039,.319,.139,.146,.262);
     cable(metal,[[s*.507,.995,3.07],[s*.528,.89,3.129],[s*.677,.89,3.129],[s*.679,.995,3.07]],.023);
   }
 }
 badge(1.494,-2.37,.517,p.team)
}}
function gunHouse(p,detail){return ({hull,box,cyl,pack,cable,optics,stencil,antenna,badge,beam})=>{
 hull([[.014,2.29,3.04,-.302,.223,-.52,.531],[.259,2.765,3.563,-.234,.218,-.81,.664],[.741,2.232,2.702,-.379,.22,-1,.487],[.777,2.062,2.55,-.381,.211,-1.18,.397]]);
 box(-.82,0,.409,-1.936,2.176,.503,.589);
 box(p.team,0,.432,-2.249,1.954,.211,.042);
 for(let s of S){
   // Angular modular cheeks and an overlapping layer of side plates.
   hull([[.081,.786,.778,.892,.146,-.71,.1],[.313,1.032,1.01,.897,.133,-.98,.255],[.682,.763,.788,.72,.106,-1.07,.153]],s*.835);
   box(-1,s*.755,.493,1.127,.669,.144,.667,.601,s*.28);
   if(!detail)continue;
   for(let j=0;j<4;j++){
     let z=.463-j*.519;
     box(slate,s*1.292,.397,z,.109,.56,.497,0,0,s*.416);
     box(-1.21,s*1.333,.43,z,.118,.508,.48,0,0,s*.416);
     box(metal,s*1.425,.346,z,.078,.041,.095,0,0,s*.42);
     if(j===2)box(p.team,s*1.392,.455,z,.026,.348,.473,0,0,s*.416);
   }
   // Stowage rails, tie-downs, hatch and periscopes.
   box(slate,s*1.032,.58,-1.677,.413,.173,.863);
   pack(s*.846,.787,-1.774,.52,.342,.684,p.bag);
   for(let h of [.606,.858]){
     cable(grey,[[s*1.1,h,-1.102],[s*1.224,h,-1.407],[s*1.224,h,-2.083],[s*1.114,h,-2.285],[s*.351,h,-2.285]],.022);
   }
   for(let z of [-1.45,-1.77,-2.048])beam(slate,[s*1.219,.532,z],[s*1.219,.897,z],.018);
   beam(grey,[s*.782,.58,-2.283],[s*.782,.907,-2.283],.023);
   for(let h of [.32,.511])box(white,s*.891,h,-2.278,.21,.05,.02);
   for(let k of S)box(grey,s*.604+k*.118,.23,-2.242,.107,.066,.06);
   cyl(slate,s*.473,.814,-.512,.323,.091,'y',18);
   cyl(p.side,s*.473,.869,-.512,.3,.062,'y',18);
   cyl(-1.09,s*.473,.913,-.512,.262,.048,'y',18);
   box(slate,s*.473,.959,-.459,.186,.041,.04);
   for(let j=0;j<3;j++){
     const a=.486+j*.524,x=.473*s+.346*s*Math.cos(a),z=-.512+.33*Math.sin(a);
     box(p.side,x,.902,z,.093,.129,.143,0,s*(pi*.5-a));
     box(glass,x,.941,z,.098,.048,.145,0,s*(pi*.5-a));
   }
   antenna(s*.934,.75,-1.206,s>0?1.93:1.466);
   optics(s*.745,.867,.421,.29,.18);
   for(let j=0;j<4;j++){
     const x=s*(1.199-j*.089),z=.454+j*.126;
     beam(slate,[x,.563,z],[x+s*.134,.825,z+.109],.065,9);
     beam(grey,[x+s*.129,.82,z+.105],[x+s*.14,.839,z+.116],.069,9);
   }
 }
 badge(.788,.233,.554,p.team);
 if(detail){
   stencil(0,.422,-2.283,.123,p.team);
   box(black,0,.287,-2.287,.544,.041,.04);
   for(let j=-5;j<=5;j++)box(grey,.09*j,.691,-1.936,.045,.023,.47);
   // Small roof-mounted optical head and secondary remote turret.
   cyl(p.side,-.47,1.047,-.523,.134,.234);
   box(-1,-.47,1.216,-.512,.382,.238,.382);
   optics(-.47,1.231,-.306,.32,.169);
   cyl(grey,.521,1.081,-.47,.095,.272);
   box(slate,.527,1.253,-.329,.167,.147,.579);
   box(p.side,.721,1.211,-.398,.192,.247,.292);
   cyl(black,.522,1.27,.285,.031,.787,'z',9);
   cyl(grey,.522,1.27,.679,.045,.086,'z',9);
 }
}}
function tubeAssembly(p,detail){return ({box,cyl})=>{
 box(-.83,0,0,.219,.652,.417,.651);
 cyl(p.side,0,0,.621,.211,.551,'z',12,.756);
 cyl(-1,0,0,1.958,.128,2.578,'z',16,.698);
 cyl(slate,0,0,3.339,.121,.315,'z',16);
 if(detail){
   for(let j=0;j<6;j++)cyl(slate,0,0,.404+j*.061,.207-j*.003,.031,'z');
   for(let z of [.877,1.203,1.488,2.121,2.978])cyl(grey,0,0,z,z<1.65?.144:.115,.038,'z');
   cyl(-.85,0,0,1.804,.173,.551,'z',16,.828);
   cyl(p.team,0,0,2.751,.113,.226,'z',14);
   cyl(white,0,0,2.902,.11,.071,'z',14);
   cyl(black,0,0,3.501,.089,.014,'z',16);
   box(slate,0,.13,3.389,.089,.114,.117);
 }
}}

function wheelsBody(p,large,detail){return ({box,cyl,hull,pack,stencil,antenna,cable,beam,badge,optics})=>{
 const r=large?.535:.445,ax=large?[-2.03,-.68,.68,2.03]:[-1.41,1.41],span=large?1.091:.91;
 const rear=large?-2.82:-1.97,front=large?2.85:2.17,h=large?1.91:1.774;
 hull(large?
 [[.39,1.46,4.902,-.11,.22,-.48],[1.052,2.141,5.786,.033,.26,-.78],[1.24,2.515,5.758,.032,.156,-.95],[1.904,2.158,4.269,-.472,.15,-1,.386]]:
 [[.35,1.28,3.75,.014,.167,-.47],[.819,1.77,4.159,.079,.186,-.8],[1.133,2.163,4.194,.075,.192,-.97],[1.32,1.845,3.811,-.067,.174,-1.08]]);
 if(!large)hull([[1.221,1.934,2.688,-.294,.09,-.76],[1.788,1.625,2.161,-.394,.086,-1],[1.809,1.545,2.119,-.394,.059,-1.11]]);
 for(let s of S){
   let x=s*span;
   for(let z of ax){
     if(!detail){
       cyl(rubber,x,r,z,r,.399,'x',10);
       cyl(grey,x+s*.211,r,z,r*.56,.088,'x',8);continue;
     }
     box(slate,x,r*.96,z,.34,.448,.727);
     box(-.86,x+s*.035,2*r+.087,z,.531,.123,.826);
     for(let k of S)box(slate,x+s*.019,r*2-.024,z+k*.495,.502,.119,.382,k*.646);
     box(rubber,x,r-.017,z-.548,.408,r+.175,.066,-.12);
   }
   if(detail&&large){
     // Recovery eyes, a segmented lower nose and a narrow vehicle access step.
     box(slate,x*.873,.917,front-.063,.212,.14,.157,-.438);
     cable(metal,[[s*.907,.944,front-.018],[s*.907,.813,front+.024],[s*1.012,.813,front+.024],[s*1.012,.944,front-.018]],.023);
     box(-1,s*.403,1.264,front-.033,.774,.069,.169,.139);
     for(let i=-2;i<3;i++)box(p.trim,s*.414+i*.138,1.264,front+.059,.068,.04,.028);
     box(slate,s*1.041,.537,.011,.266,.073,.316);
     for(let k of S)beam(grey,[s*.976,.775,k*.107],[s*1.114,.52,k*.107],.024);
   }
   box(black,x*.881,1.033,rear,.305,.251,.135);
   box(red,x*.881,1.083,rear-.072,.224,.077,.022);
   box(amber,x*.881,.991,rear-.072,.121,.053,.017);
   box(p.side,x*.916,.818,rear+.04,.329,.16,.27,-.06);
   box(-1,x,1.186,front-.109,.618,.163,.364,.235);
   box(black,x*.876,1.108,front-.014,.405,.198,.14);
   cyl(bulb,x*.85,1.113,front+.059,.074,.035,'z');
   box(amber,x,1.12,front+.054,.052,.077,.022);
   if(large){
     for(let j=0;j<6;j++){
       const z=-2.204+j*.722;
       box(slate,s*1.175,1.494,z,.16,.57,.704,0,0,s*.283);
       box(j===3?p.team:-1.08,s*1.259,1.497,z,.085,.519,.686,0,0,s*.283);
       if(detail){
         for(let k of S)box(grey,1.349*s,1.329,z+k*.214,.029,.047,.047);
         box(p.side,1.203*s,1.813,z,.098,.05,.586);
         if(j===3)box(white,s*1.307,1.493,z,.028,.425,.096,.412,0,s*.283);
       }
     }
     if(detail){
       pack(s*.849,2.032,-1.718,.369,.278,1.197,p.bag);
       optics(s*.546,1.977,1.302,.372,.153);
       antenna(s*.86,1.824,-2.308,1.316);
       for(let j=0;j<4;j++)box(grey,s*.838,1.492+.096*j,rear+.048+j*.006,.287,.051,.09);
     }
   }else{
     // Recessed armoured window surrounds, wipers, mirrors and side doors.
     box(black,s*.412,1.522,.92,.793,.54,.059,-.56);
     box(glass,s*.412,1.532,.955,.702,.424,.018,-.56);
     box(ice,s*.412,1.661,.877,.667,.023,.016,-.56);
     box(p.team,s*1.038,1.157,.04,.11,.168,1.408);box(white,s*1.097,1.157,.384,.016,.162,.076,.267);
     if(detail){
       for(let j=0;j<2;j++){
         let z=.431-j*.964;
         box(-1.12,s*1.017,1.034,z,.131,.571,.905);
         box(black,s*.941,1.495,z,.106,.452,.829,0,0,s*.244);
         box(glass,s*1.004,1.497,z,.039,.334,.696,0,0,s*.244);
         box(ice,s*1.002,1.603,z,.022,.019,.658,0,0,s*.244);
         box(slate,s*1.09,1.066,z-.252,.068,.053,.145);
         for(let k of S)box(slate,s*1.099,1.079+k*.139,z+.355,.051,.061,.142);
       }
       box(slate,s*1.026,.655,0,.269,.112,1.528);box(black,s*1.088,.992,-.055,.014,.564,.024);
       beam(slate,[s*.912,1.401,.651],[s*1.279,1.512,.717],.024);
       box(grey,s*1.289,1.61,.716,.083,.207,.169);
       box(glass,s*1.299,1.604,.623,.069,.172,.014);
       box(black,s*.462,1.443,1.019,.439,.019,.025,-.53,0,s*.168);
       pack(s*.695,1.52,-1.716,.382,.521,.482,p.bag);
       antenna(s*.727,1.745,-1.213,1.144);
     }
   }
 }
 if(large){
   box(-1,0,1.23,-2.814,1.285,1.285,.094,-.123);
   box(slate,0,1.20,-2.861,1.095,1.137,.077,-.124);
   box(-1,0,1.202,-2.896,.988,1.041,.059,-.124);
   box(slate,0,1.484,-2.922,.565,.268,.09);
   box(glass,0,1.494,-2.97,.435,.174,.022);
   stencil(0,1.095,-2.967,.117,p.team);
   box(black,0,1.919,-1.724,1.077,.09,.91);
   if(detail){
     for(let j=0;j<10;j++)box(grey,0,1.98,-2.12+j*.085,.969,.039,.049,.284);
     for(let k of S){
       cable(metal,[[k*.39,.846,-2.995],[k*.396,.856,-3.063],[k*.396,1.406,-3.029],[k*.396,1.398,-2.948]],.017);
       box(p.trim,k*.398,.621,-2.991,.194,.078,.072);
     }
     for(let j=0;j<6;j++)box(p.side,.47,1.429+j*.061,2.565-j*.117,.678,.051,.079,.487);
     for(let k of S){
       box(-1.13,-.449,.179*k+1.561,2.328-.349*k,.674,.098,.362,.462);
       box(grey,-.62,1.647+k*.179,2.381-.349*k,.073,.05,.061);
     }
     box(p.team,.04,1.58,2.371,.129,.035,.688,.487);
   }
   badge(1.933,-.858,.693,p.team)
 }else{
   box(black,0,1.041,2.177,1.201,.309,.091);
   box(slate,0,.774,2.202,1.744,.183,.212);
   if(detail){
     for(let j=-6;j<=6;j++)box(grey,j*.083,1.044,2.231,.031,.291,.024);
     for(let j=-3;j<=3;j++)box(slate,.056*j,1.331,1.361,.021,.028,.306);
     for(let k of S)cable(grey,[[k*.631,.825,2.292],[k*.631,1.295,2.293],[k*.298,1.295,2.286]],.028);
   }
   cyl(rubber,0,1.326,-2.018,.439,.258,'z',20);
   cyl(black,0,1.326,-2.149,.298,.026,'z',16);
   cyl(p.side,0,1.326,-2.179,.228,.051,'z',16);
   stencil(0,1.347,-2.218,.11,p.team);
   box(slate,0,.727,-2.021,1.74,.129,.191);
   badge(1.817,-1.074,.552,p.team)
 }
}}
function remoteStation(p,large,detail){return ({cyl,box,hull,optics})=>{
 cyl(slate,0,.058,0,large?.69:.412,.132,'y',14);
 if(large){
   hull([[.129,1.291,1.46,-.051,.214,-.58],[.299,1.556,1.67,-.038,.328,-1],[.669,1.098,1.119,-.14,.209,-1.144]]);
   for(let k of S){
     box(-1.13,k*.643,.431,-.107,.251,.369,.824,0,0,k*.429);
     box(p.team,k*.768,.473,-.103,.053,.244,.391,0,0,k*.429);
     box(slate,k*.378,.603,.322,.257,.232,.387);
   }
   box(p.team,0,.467,-.83,.859,.151,.062);
   cyl(-1,.212,.709,-.217,.217,.12,'y',12);
   if(detail)optics(-.318,.732,.194,.332,.22);
 }else{
   box(-1,0,.223,0,.387,.278,.432);
   box(slate,0,.404,.112,.174,.179,.742);
   box(p.team,0,.246,-.223,.338,.093,.028);
   box(p.side,.249,.393,-.091,.287,.246,.343);
   box(-1,-.23,.497,-.04,.263,.309,.395);
   if(detail)optics(-.232,.516,.168,.213,.202);
 }
}}
function vehicle(kind,team,number=kind+1){
 const tank=kind===1,large=kind===3,p=palette[team],key='V'+kind+team;
 const root=new T.Group(),body=node(root),near=node(body),far=node(body);
 root.name=['Kestrel','Citadel','','Oryx'][kind]+(team?' R':' B');
 const gear=node(root),spin=runningGear(gear,kind,team);
 const tur=node(body,0,tank?1.502:large?1.916:1.808,tank?-.046:large?.13:-.114);
 const axis=tank?.447:large?.494:.419,bore=node(tur,0,axis,tank?.931:0);
 const tube=tank?3.524:large?1.86:1.077;
 const meshes=[];
 for(let detail of [true,false]){
   let id=key+(detail?'near':'far');
   part(detail?near:far,id+'body',team,tank?tankBody(p,detail):wheelsBody(p,large,detail),0,number);
   const t=part(tur,id+'turret',team,tank?gunHouse(p,detail):remoteStation(p,large,detail),0,number);
   const b=part(bore,id+'tube',team,tank?tubeAssembly(p,detail):({cyl,box})=>{
     const r=large?.064:.034;
     cyl(slate,0,0,tube*.52,r,tube*.957,'z',12,.756);
     cyl(black,0,0,tube-.06,r*1.19,.147,'z');
     if(large)box(p.side,0,0,.635,.218,.226,.708);
     if(detail)for(let j=0;j<3;j++)cyl(grey,0,0,tube-.274+j*.051,r,.024,'z');
   });
   meshes.push([t,b]);
 }
 contact(root,tank?4.11:large?3.36:2.897,tank?7.52:large?6.96:5.221);
 const spark=muzzleTip(bore,0,0,tube,tank?1.415:large?.645:.45);
 let meters=0,turn=0,steer=0,high=true,prev,lastX=0,lastZ=0,lastYaw=0;
 const road={};
 function update(dt=0,speed=0,aimRel=0,f=0,clock=0,distance=0,spring,height){
   high=distance<(high?48:42);
   gear.visible=near.visible=meshes[0][0].visible=meshes[0][1].visible=high;
   far.visible=meshes[1][0].visible=meshes[1][1].visible=!high;
   const {x,y,z}=root.position,yaw=root.rotation.y,t=clock-prev;
   if(t>0&&t<=.36){
    const dx=x-lastX,dz=z-lastZ,da=Math.atan2(Math.sin(yaw-lastYaw),Math.cos(yaw-lastYaw));
    if(spring&&dx*dx+dz*dz<20){
     // Integrate the path actually displayed, including reversed motion.
     const heading=yaw-.5*da,d=dx*Math.sin(heading)+dz*Math.cos(heading);
     meters+=d;turn+=da;
     const desired=Math.abs(d)<t*.21?0:Math.atan((large?3.9:2.82)*da/d);
     if(!tank)steer+=(Math.max(-.48,Math.min(.48,desired))-steer)*(1-Math.exp(-t*9));
     if(Math.abs(steer)<.0001)steer=0
    }else if(!spring)meters+=speed*t
   }else if(t!==0)steer=0;
   prev=clock;lastX=x;lastZ=z;lastYaw=yaw;
   if(high){
    if(height&&!tank){
     road.sn=Math.sin(yaw);road.cs=Math.cos(yaw);road.x=x;road.y=y;road.z=z;
     road.height=height;road.slope=-Math.tan(root.rotation.x);road.side=Math.tan(root.rotation.z)
    }
    spin(meters,turn,steer,height?road:null)
   }
   const bounce=Math.min(1,Math.abs(speed)*.396);
   body.position.y=.013*bounce*Math.sin(meters*2.144)+(spring?.heave||0);
   body.rotation.x=.006*bounce*Math.sin(meters*1.789)-.012*f+(spring?spring.pitch-root.rotation.x:0);
   body.rotation.z=spring?spring.roll-root.rotation.z:0;
   tur.rotation.y=aimRel;
   bore.position.z=(tank?.931:0)-f*(tank?.208:.047);spark.set(f,clock)
 }
 update();
 return {root,muzzle:spark.muzzle,update}
}
export function makeUnit(type,team,number,member=0){return type===2?makeTrooper(team,false,(number+member)&3):vehicle(type,team,number)}
export function releaseUnitAssets(){
 releaseArmor();releaseTrooperAssets();
 for(let g of [...cache.values(),...prims.values()])g.dispose();
 cache.clear();prims.clear();colors.clear();
 for(const m of paints){m?.map?.dispose();m?.dispose()}paints.length=0;
 contactMat?.map?.dispose();contactMat?.dispose();contactPlane?.dispose();contactMat=contactPlane=undefined;
 glow.dispose();sun.dispose()
}
