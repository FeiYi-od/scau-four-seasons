// Local finishing pass for the Wushan campus. Authored road surfaces, heights
// and paint retain their original triangles. Project into the *local* way,
// as in huashanPaving and huashanParcelWalk, never import their coordinates.
import * as T from 'three'
import {equipment} from './sim.js'
import {surfaceDetail} from './roadsPBR.js'

const headings = /*glsl*/`
uniform vec4 wsWay[4], wsRange[4], wsTrail[8], wsPrint[8];
uniform int wsUsed,wsNearby;
uniform vec4 wsHull[6],wsHeading[6];
float wsContact(vec3 p){
  float shade=0.;
  for(int i=0;i<6;i++){
    if(i>=wsNearby)break;
    vec4 hull=wsHull[i],axis=wsHeading[i];
    vec3 rel=p-hull.xyz;
    if(dot(rel.xz,rel.xz)>26.||abs(rel.y)>.95)continue;
    vec2 q=abs(vec2(dot(rel.xz,axis.xy),dot(rel.xz,vec2(-axis.y,axis.x))));
    vec2 rim=q-vec2(axis.z,hull.w);
    float edge=length(max(rim+.22,0.))-.22;
    float broad=1.-smoothstep(-.04,.98,edge);
    float contact=1.-smoothstep(-.09,.28,edge);
    float belt=(1.-smoothstep(.17,.46,abs(q.y-hull.w+.24)))*(1.-smoothstep(-.35,.12,rim.x));
    float term=.52*broad+.32*contact+.11*belt;
    shade=max(shade,term*(1.-smoothstep(.48,.95,abs(rel.y))));
  }
  return shade;
}
float wsStroke(float dist, float width, float aa) {
  return (1.-smoothstep(width,width+aa,abs(dist)))*min(1.,width*2./aa);
}
vec3 wsRoad(vec2 p){
  float err=1000.;
  vec3 result=vec3(0.);
  for(int i=0;i<4;i++){
    vec4 frame=wsWay[i];
    vec3 dims=wsRange[i].xyz;
    vec2 rel=p-frame.xy;
    float s=dot(rel,frame.zw);
    float t=dot(rel,vec2(-frame.w,frame.z));
    float past=s-clamp(s,0.,dims.x);
    float q=t*t+past*past;
    if(q<err && abs(past)<.02 && abs(t)<dims.y+1.12){
      err=q;
      result=vec3(s+dims.z,t,dims.y);
    }
  }
  return result;
}
float wsTreads(vec3 p,float aa){
  float mark=0.;
  for(int i=0;i<8;i++){
    if(i>=wsUsed)break;
    vec4 b=wsPrint[i],a=wsTrail[i];
    vec2 rel=p.xz-a.xy;
    float s=dot(rel,a.zw);
    if(s<-.06 || s>b.x+.06 || abs(p.y-b.y)>.85)continue;
    float t=abs(dot(rel,vec2(-a.w,a.z)))-1.19;
    float pad=1.-smoothstep(.245,.338+aa,abs(t));
    float ribs=abs(fract((s+b.z+abs(t)*.12)*5.)-.5);
    float join=(1.-smoothstep(.31,.44,ribs))*(1.-smoothstep(.034,.132,aa));
    mark=max(mark,b.w*pad*(.48+.52*join));
  }
  return mark;
}
`

// Diffuse patches, asymmetric sheen and a scattering of light aggregate.
// Grates, tar seals and the ribbed maintenance covers are shaded into the
// existing blacktop. There are no decals fighting the depth of the road.
const blacktop = /*glsl*/`
  if(d<48.){
    float aa=max(.003,pixel*.66);
    float nearRoad=1.-smoothstep(24.,48.,d);
    float flank=verge*(1.-.43*fleck.b);
    float flecks=smoothstep(.15,.39,chips.b+.27*grit.r);
    float porous=smoothstep(.1,.32,scale.g-.43*variation+.11*chips.g);
    tint*=1.+nearRoad*(.128*scale.y+.12*variation+.056*fleck.b
      +close*(.12*flecks-.095*porous+.065*grit.r)-.21*flank-.095*wear);
    tint=mix(tint,vec3(.39,.341,.265),flank*.19);
    specular+=skyTint*sky*nearRoad*(.004+.018*wear)*facing*facing;
    if(d<34.){
      vec3 lane=wsRoad(point.xz);
      float span=lane.z;
      if(span>0.&&abs(lane.y)<span+.15){
        float s=lane.x,t=lane.y;
        float visible=(1.-smoothstep(22.,34.,d))*(1.-smoothstep(.045,.17,pixel));
        float edge=span-abs(t);
        float ledge=1.-smoothstep(.03,.31,edge);
        tint*=1.-visible*ledge*(.25+.12*scale.b);
        // Irregular transverse cuts on one half of the carriageway.
        float count=floor((s+4.7)/13.27);
        float coin=seed(vec2(count,span));
        float along=mod(s+4.7,13.27)-3.6-coin*4.;
        float strip=t*((coin>.5)?-1.:1.)-span*.53;
        float crack=along-.085*strip+.112*bed.y+.146*scale.g+.055*fleck.r;
        float cut=max(abs(crack)-(.37+coin*.75),abs(strip)-(.66+coin*.72));
        float band=1.-smoothstep(-aa,aa,cut);
        float seal=wsStroke(cut,.018,aa);
        tint*=1.-visible*(band*(.127+.16*bed.x+.08*fleck.y)+.34*seal);
        float scar=wsStroke(crack-2.01+scale.x*.45+.07*fleck.r,.014,aa);
        tint*=1.-scar*(1.-smoothstep(1.,2.1,abs(strip)))*visible*.41;
        // Circular iron covers set in a saw-cut concrete collar.
        float row=floor((s-1.)/21.72);
        vec2 lid=vec2(mod(s-1.,21.72)-10.86,t-(mod(row,2.)*2.-1.)*span*.62);
        float r=length(lid);
        if(r<.72){
          float socket=1.-smoothstep(.444,.468+aa,r+.015*fleck.g);
          float rim=wsStroke(r-.373,.022,aa);
          float face=1.-smoothstep(.306,.321+aa,r);
          float slot=wsStroke(r-.32,.016,aa);
          vec2 relief=vec2(lid.x+lid.y,lid.y-lid.x)*10.4;
          float ridge=max(abs(fract(relief.x)-.5),abs(fract(relief.y)-.5));
          float hatch=smoothstep(.328,.467,ridge)*(1.-smoothstep(.015,.058,aa));
          vec3 collar=vec3(.41,.403,.378)*(.94+.16*scale.r+.16*fleck.r);
          vec3 iron=vec3(.18,.177,.161)*(.93+.96*rim+.42*hatch*face-.64*slot+.21*fleck.g);
          tint=mix(tint,mix(collar,iron,1.-smoothstep(.389,.397+aa,r)),socket*visible);
          smoothness+=.23*face*visible;
        }
        // A shallow slotted channel at the foot of the kerb.
        vec2 gate=vec2(mod(s+(t>0.?3.8:.7),14.6)-7.3,edge-.285);
        float lidEdge=max(abs(gate.x)-.465,abs(gate.y)-.197);
        if(lidEdge<.18){
          float rib=wsStroke(fract(gate.x*13.)-.5,.216,aa*13.);
          float slot=rib*(1.-smoothstep(.115,.145,abs(gate.y)));
          float border=wsStroke(lidEdge+.029,.019,aa);
          vec3 iron=vec3(.205,.199,.19)*(.94+.79*border-.84*slot+.22*fleck.g);
          tint=mix(tint,iron,visible*(1.-smoothstep(-aa,aa,lidEdge)));
        }
      }
      if(wsUsed>0)tint*=1.-.32*wsTreads(point,aa)*nearRoad*(.92+.23*fleck.r);
    }
  }
`
const slabFrame = /*glsl*/`
  vec3 kerbAxis=d<40.?wsRoad(point.xz):vec3(0.);
  float kerbOffset=abs(kerbAxis.y)-kerbAxis.z;
  bool alongWay=kerbAxis.z>0.&&kerbOffset>=-.08;
  vec2 localSlab=alongWay?vec2(kerbAxis.x,kerbOffset-.144):uv;
  vec4 slab=coursing(localSlab+fleck.xy*.0025,alongWay?vec2(.863,.375):vec2(.82,.52),.0061,pixel);
`
const footway = /*glsl*/`
  if(d<35.){
    float strength=1.-smoothstep(19.,35.,d);
    vec2 stoneIdx=floor(localSlab/(alongWay?vec2(.863,.375):vec2(.82,.52)));
    float grain=seed(stoneIdx)-.5;

    float seal=smoothstep(.028,.09,side)*(1.-smoothstep(.25,.45,side));
    float cap=smoothstep(.337,.428,side);
    tint*=1.+strength*(.114*grain+.064*scale.r+.1*fleck.b-.11*slab.y-.18*seal);
    tint=mix(tint,vec3(.635,.62,.565)+.13*grain+.074*fleck.r,
      .34*cap*strength);
    float joint=alongWay?wsStroke(kerbOffset-.144,.007,max(.004,pixel*.71)):0.;
    tint*=1.-strength*.24*joint;
  }
`
const grassy = /*glsl*/`
  if((k==4.||k==7.)&&up>.6&&d<65.){
    float fadeBed=1.-smoothstep(25.,65.,d);
    float tuftTone=smoothstep(-.15,.34,variation+scale.y*.57+fleck.b*.173);
    float litter=smoothstep(.095,.37,scale.z+.37*variation+.31*fleck.r);
    vec3 shadeLow=mix(vec3(.91,.97,.99),vec3(1.09,1.026,.88),tuftTone);
    tint*=mix(vec3(1.),shadeLow*(.96+.115*scale.g+.064*fleck.r),fadeBed);
    tint=mix(tint,vec3(.452,.407,.249),litter*fadeBed*.21);
    if(wsUsed>0&&d<34.)tint*=1.-.34*wsTreads(point,max(.003,pixel*.66))*(1.-smoothstep(18.,34.,d));
  }
`

// A single instanced fringe on level-0 lawn triangles. World-grid roots and
// per-cell slope are locked to the survey, even when pages arrive out of order.
// The game already carries an understorey pass outside authored building sites.
function verges(view,P,land,uniforms){
  // Current hosts already place grass using the live paving and court masks.
  // A second root pass would seed the survey lawn underneath the tennis deck.
  if(land.meadow||view.software)return ()=>{};
  const roads=land.contacts?.roads;
  if(!roads||!land.loaded||!uniforms.treeShade)return ()=>{};
  const software=view.software,limit=software?1600:3400,cell=software?.38:.30;
  const g=new T.InstancedBufferGeometry(),verts=[],ink=[],tri=[];
  // Mix clover-like leaves and a few taller bent spikes at the same root.
  for(let i=0;i<(software?10:17);i++){
    const base=verts.length/3,theta=i*2.39996,dx=Math.cos(theta),dz=Math.sin(theta);
    const len=.077+.05*Math.sin(37.2*i+.63),w=.008+.008*(.5+.5*Math.cos(i*3.901));
    const rise=.119+.079*(.5+.5*Math.cos(125.1*i)),bend=.046+.052*(.5+.5*Math.sin(i*1.996));
    const tall=i<4;
    for(const t of tall?[0,.58,1]:[0,1]){
      for(const side of t===1?[0]:[-1,1]){
        const r=len+bend*t*t;
        verts.push(r*dx-w*side*dz,t*rise,r*dz+w*side*dx);
        ink.push((i*.6137)%1,t)
      }
    }
    tri.push(base,base+1,base+2);
    if(tall)tri.push(base+2,base+1,base+3,base+2,base+3,base+4);
  }
  const roots=new T.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage);
  const slopes=new T.InstancedBufferAttribute(new Float32Array(limit*2),2).setUsage(T.DynamicDrawUsage);
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(ink,2));g.setIndex(tri);
  g.setAttribute('wsPlant',roots);g.setAttribute('wsSlope',slopes);g.instanceCount=0;
  const mat=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{
    treeShade:uniforms.treeShade,treeCentre:uniforms.treeCentre,day:uniforms.day,
    wsClock:{value:0},wsLimit:{value:software?18:23}},
    vertexShader:`
      attribute vec4 wsPlant;
      attribute vec2 wsSlope;
      uniform sampler2D treeShade;
      uniform vec3 treeCentre;
      uniform float day,wsClock,wsLimit;
      varying vec3 bladeColour;
      void main(){
        vec3 root=wsPlant.xyz;
        float seed=wsPlant.w;
        float theta=seed*6.283185;
        float c=cos(theta),s=sin(theta),d=distance(cameraPosition,root);
        float t=uv.y;
        float grow=(1.-smoothstep(wsLimit*(.57+.16*seed),wsLimit,d))*(.65+.72*seed);
        vec2 r=mat2(c,s,-s,c)*position.xz;
        vec2 bend=vec2(.036,-.017)*sin(root.x*.63-root.z*.28+wsClock*2.)*t*t;
        vec3 p=root+vec3((r+bend).x,dot(wsSlope,r)+position.y*(.73+.44*uv.x),(r+bend).y)*grow;
        p.y-=.014;
        float canopy=texture2D(treeShade,.5+(root.xz-treeCentre.xz)/160.).r;
        vec3 base=mix(vec3(.029,.078,.02),vec3(.205,.283,.052),.68*uv.x+.32*seed);
        bladeColour=base*(.42+.84*t)*(.44+.71*day)*(1.-.58*canopy);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 bladeColour;
      void main(){
        gl_FragColor=vec4(bladeColour,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(g,mat);
  mesh.name='黄河路 · 路缘草簇';mesh.frustumCulled=mesh.visible=false;view.scene.add(mesh);
  const random=i=>{i=Math.imul(i^(i>>>16),0x7feb352d);i=Math.imul(i^(i>>>15),0x846ca68b);return ((i^(i>>>16))>>>0)/4294967296};
  const used=new Set(),radius=mat.uniforms.wsLimit.value+2.5,rad2=radius*radius;
  let lastX=Infinity,lastZ=Infinity,revision=-1,cooldown=0,heading=0;
  const draw=(eye,game,dt,angle)=>{
    mat.uniforms.wsClock.value=game.s.time;
    if(eye.y-P.height(eye.x,eye.z)>mat.uniforms.wsLimit.value){
      mesh.visible=false;lastX=Infinity;return
    }
    cooldown-=dt;
    const ox=eye.x,oz=eye.z,delta=(ox-lastX)**2+(oz-lastZ)**2;
    if(delta<2.85&&Math.cos(heading-angle)>.986&&(revision===land.groundRevision||cooldown>0))return;
    heading=angle;
    const vxEye=Math.sin(angle),vzEye=Math.cos(angle);
    const stepBack=Math.max(1.1,(eye.y-P.height(ox,oz)-5)*.66);
    revision=land.groundRevision;cooldown=.47;lastX=ox;lastZ=oz;
    let total=0;
    used.clear();
    outer:for(const page of land.loaded)for(const item of page.resident||[]){
      if(item.level!==0||item.material!==0||item.box.distanceToPoint(eye)>radius+3)continue;
      const m=item.mesh,p=m.geometry.attributes.position.array,a=m.geometry.attributes.ink?.array;
      if(!(a instanceof Uint8Array))continue;
      const {x,y,z}=m.position,h=m.scale.x;
      for(let i=0,j=3;i<p.length;i+=9,j+=12){
        if(a[j]!==4&&a[j]!==7)continue;
        const ax=x+h*p[i],bx=x+h*p[i+3],cx=x+h*p[i+6];
        const left=Math.max(Math.min(ax,bx,cx),ox-radius),right=Math.min(Math.max(ax,bx,cx),ox+radius);
        if(left>right)continue;
        const az=z+h*p[i+2],bz=z+h*p[i+5],cz=z+h*p[i+8];
        const front=Math.max(Math.min(az,bz,cz),oz-radius),back=Math.min(Math.max(az,bz,cz),oz+radius);
        if(front>back)continue;
        const ux=bx-ax,uz=bz-az,vx=cx-ax,vz=cz-az,det=ux*vz-uz*vx;
        if(Math.abs(det)<.0001)continue;
        const uy=h*(p[i+4]-p[i+1]),vy=h*(p[i+7]-p[i+1]);
        const gx=(uy*vz-vy*uz)/det,gz=(ux*vy-vx*uy)/det;
        if(gx*gx+gz*gz>.35)continue;
        for(let r=Math.floor(front/cell);r<=back/cell;r++)for(let c=Math.floor(left/cell);c<=right/cell;c++){
          const id=Math.imul(r,15485863)^Math.imul(c,982451653);
          const X=(c+.05+.9*random(id))*cell,Z=(r+.05+.9*random(id^175))*cell;
          const u=X-ax,v=Z-az,b=(u*vz-v*vx)/det,f=(ux*v-uz*u)/det;
          if(b<0||f<0||b+f>1||used.has(id)||(X-ox)**2+(Z-oz)**2>rad2)continue;
          const forward=(X-ox)*vxEye+(Z-oz)*vzEye;
          const lateral=(X-ox)*vzEye-(Z-oz)*vxEye;
          if(forward< -stepBack||Math.abs(lateral)>1.19*forward+2*stepBack)continue;
          const Y=y+p[i+1]*h+u*gx+v*gz;
          if((roads.cost[roads.cell(X,Z)]&63)<27||!P.clear(X,Z,.29)||Math.abs(P.height(X,Z)-Y)>.118)continue;
          // Preserve the authored paving margin and avoid level decks.
          if(roads.nearDeck?.(X,Z)||roads.bridge?.(X,Z))continue;
          used.add(id);
          roots.setXYZW(total,X,Y,Z,random(id^78727));
          slopes.setXY(total,gx,gz);
          if(++total>=limit)break outer;
        }
      }
    }
    if(total)for(const attr of [roots,slopes]){
      attr.clearUpdateRanges();attr.addUpdateRange(0,total*attr.itemSize);attr.needsUpdate=true;
    }
    mesh.visible=total>0;g.instanceCount=total
  }
  draw.dispose=()=>{mesh.removeFromParent();g.dispose();mat.dispose()};return draw
}


// Restrict the uniform list to nearby segments. Length-wise phase is the
// distance along the original centreline so short pieces share their joints.
function wayFrames(ways,axes,dims){
  const lines=[];
  for(const [id,label,width,kind,points] of ways){
    if(width<4||width>12||!['residential','service','living_street','tertiary','secondary','primary','unclassified'].includes(kind))continue;
    let s=0;
    for(let j=1;j<points.length;j++){
      const [x,z]=points[j-1],dx=points[j][0]-x,dz=points[j][1]-z;
      const len=Math.hypot(dx,dz);
      if(len>6)lines.push({x,z,u:dx/len,v:dz/len,width,len,s,score:0});
      s+=len;
    }
  }
  let px=Infinity,pz=Infinity;
  const near=[];
  return ({x,z})=>{
    if((x-px)**2+(z-pz)**2<5)return;
    px=x;pz=z;near.length=0;
    for(const line of lines){
      const rx=x-line.x,rz=z-line.z,q=Math.min(line.len,Math.max(0,rx*line.u+rz*line.v));
      line.score=(rx-line.u*q)**2+(rz-line.v*q)**2;
      if(line.score<1450)near.push(line)
    }
    near.sort((a,b)=>a.score-b.score);
    for(let i=0;i<4;i++){
      const w=near[i];
      if(!w){dims[i].y=-1;continue}
      axes[i].set(w.x,w.z,w.u,w.v);
      dims[i].set(w.len,w.width*.5,w.s,0);
    }
  }
}
function treadHistory(P,axes,dims,count){
  const trails=[],near=[];
  return ({s,lab},eye,reset)=>{
    if(reset)for(const tr of trails)if(tr)tr.length=0;
    near.length=0;
    for(const u of s.u){
      if(!u||u.k!==1)continue;
      const tr=trails[u.i]??=[];
      if(u.hidden||u.out||u.dead||lab||!Number.isFinite(u.x)){tr.length=0;continue}
      const {x,z}=u;
      const last=tr.at(-1);
      const move=last?Math.hypot(x-last.x,z-last.z):0;
      if(move>7)tr.length=0;
      if(!tr.length||move>=3.25||move>.48&&Math.abs(Math.sin(u.yaw-last.a))>.24){
        tr.push({x,z,t:s.time,a:u.yaw,s:tr.length?last.s+move:0});
        if(tr.length>4)tr.shift()
      }
      if((eye.x-x)**2+(eye.z-z)**2<4900)near.push(u);
    }
    // Keep the original eight shader segments, ordered by camera proximity.
    near.sort((a,b)=>(eye.x-a.x)**2+(eye.z-a.z)**2-(eye.x-b.x)**2-(eye.z-b.z)**2);
    let i=0;
    for(const u of near){
      const tr=trails[u.i];
      for(let j=tr.length-1;j>=0&&i<axes.length;j--){
        const a=tr[j],b=tr[j+1]||u,dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz);
        if(L<.03||s.time-a.t>7)continue;
        axes[i].set(a.x,a.z,dx/L,dz/L);
        dims[i].set(L,P.height(a.x,a.z),a.s,Math.min(1,(7-s.time+a.t)/3)*(.5+.5*j/4));
        i++;
      }
    }
    count.value=i;
  }
}

export function dressRoads(view,P){
  const land=view.landscape,material=land?.paints?.[0];
  if(!material?.uniforms?.roadWear)return ()=>{};
  const vecs=n=>({value:Array.from({length:n},()=>new T.Vector4())});
  const vars={wsWay:vecs(4),wsRange:vecs(4),wsTrail:vecs(8),wsPrint:vecs(8),wsUsed:{value:0}};
  vars.wsNearby={value:0};vars.wsHull=vecs(6);vars.wsHeading=vecs(6);
  const mark='specular+=skyTint*gloss;',slab='smoothness=.105*close*(1.-slab.y);';
  const tile='vec4 slab=coursing(uv+fleck.xy*.0041,vec2(.82,.52),.0061,pixel);';
  if(![mark,slab,tile].every(s=>material.fragmentShader.includes(s)))return ()=>{};
  const original=material.fragmentShader,oldAsphalt=material.userData.wsAsphalt;
  Object.assign(material.uniforms,vars);
  material.fragmentShader=headings+material.fragmentShader
    .replace(mark,mark+blacktop)
    .replace('lit+=emitted;',`
      if(wsNearby>0&&up>.44&&d<56.&&(k==0.||k==4.||k==5.||k==7.||k==8.||k==9.||siteStone)){
        lit*=1.-wsContact(point)*up*(1.-smoothstep(34.,56.,d));
      }
      lit+=emitted;`)
    .replace(tile,slabFrame)
    .replace(slab,slab+footway)
    .replace('tint*=1.-.116*wetness;','tint*=1.-.116*wetness;'+grassy)
    .replace('sun*=1.-min(.91,shelter*pockets*(.17+.64*smoothstep(16.,32.,d))',
      'sun*=1.-min(.91,shelter*pockets*('+(view.software?'.64+.17':'.24+.57')+'*smoothstep(16.,32.,d))');
  const textureTick=surfaceDetail(material,mark);
  material.needsUpdate=true;
  const align=wayFrames(land.contacts?.roads?.meta?.roads||[],vars.wsWay.value,vars.wsRange.value);
  const marks=treadHistory(P,vars.wsTrail.value,vars.wsPrint.value,vars.wsUsed);
  const grass=verges(view,P,land,material.uniforms);
  const lens=new T.Vector3(),nearest=[];
  const distance=u=>(lens.x-u.x)**2+(lens.z-u.z)**2;
  const draw=(rig,game,dt,reset)=>{
    textureTick(dt);
    const eye=view.witness?.eye?lens.fromArray(view.witness.eye):lens.copy(view.camera.position);
    // The chassis footprint shades the real curved bed, including the
    // kerb. Only use the player's visible snapshot, never hidden contacts.
    let count=0;nearest.length=0;
    for(const u of game.s.u){
      if(!u||u.hidden||u.out||u.dead||u.k===2||game.lab&&u.i!==1&&u.i!==5)continue;
      if(distance(u)<=3721)nearest.push(u);
    }
    nearest.sort((a,b)=>distance(a)-distance(b));
    for(const u of nearest){
      if(count>=vars.wsHull.value.length)break;
      const m=equipment[u.k];
      if(!m)continue;
      const height=P.height(u.x,u.z);
      if(Math.abs(eye.y-height)>57)continue;
      vars.wsHull.value[count].set(u.x,height,u.z,m.r*.98);
      vars.wsHeading.value[count++].set(Math.sin(u.yaw),Math.cos(u.yaw),m.length*.48,0);
    }
    vars.wsNearby.value=count;
    align(eye);marks(game,eye,reset);grass(eye,game,dt,rig.angle??2.055);
  }

  draw.dispose=()=>{
   grass.dispose?.();textureTick.dispose?.();material.fragmentShader=original;
   for(const key of [...Object.keys(vars),'wsAsphaltMap','wsAsphaltGain'])delete material.uniforms[key];
   if(oldAsphalt===undefined)delete material.userData.wsAsphalt;else material.userData.wsAsphalt=oldAsphalt;
   material.needsUpdate=true
  };
  return draw
}
