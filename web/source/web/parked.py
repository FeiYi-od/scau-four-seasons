# SPDX-License-Identifier: MIT
from build import read
def add_parking(gl,bike,once):
    # Both kinds of campus shadow pass use the same per-vehicle transform.
    gl=once(gl,' const meshes=[];', ''' let stockVbo=null;
 function takeStock(record){
   if(!stockVbo)throw Error('Missing rack');
   gl.bindBuffer(gl.ARRAY_BUFFER,stockVbo);
   for(const [first,n] of record.triangles)
     gl.bufferSubData(gl.ARRAY_BUFFER,first*42,new Uint8Array(n*42));
 }
 const meshes=[];''')
    gl=once(gl,'}}else send(packed);',"}}else if(id==='urban_near')stockVbo=send(packed);else send(packed);")
    # Replace nearby baked stock with the rideable geometry. Preserve the VBO
    # and its original face IDs so mounting still removes exactly the right unit.
    gl=once(gl,' const meshes=[];', ''' const rackDetail=new Set(),meshes=[];
 const contactPoints=new Float32Array(48),contactAxes=new Float32Array(48);
 let yellowReady=false,loadingRack=false;
 function sharpRacks(eye){
   let changed=false;
   const enter=compact?6:10,leave=enter+2;
   for(const b of stock){
     const d2=(b.x-eye[0])**2+(b.y-eye[1])**2;
     const shown=rackDetail.has(b);
     let keep=!borrowed.has(b.key)&&d2<(shown?leave*leave:enter*enter);
     if(keep){
       if(b.lift===undefined){
         Object.assign(b,{speed:0,lean:0,phase:0,steer:0});
         setBikeView(b,1,true);
       }
       keep=d2+(b.lift-eye[2])**2<(shown?leave*leave:enter*enter);
     }
     if(keep&&b.model==='yellow'&&!yellowReady){
       if(!loadingRack){
         loadingRack=true;
         yellow().then(()=>request()).catch(()=>{});
       }
       keep=false;
     }
     if(shown===keep)continue;
     if(keep)rackDetail.add(b);else rackDetail.delete(b);
     changed=true;
   }
   if(!changed)return;
   const spans=[];
   for(const b of rackDetail)for(const [first,n] of b.stock.triangles)spans.push([3*first,3*(first+n)]);
   spans.sort((a,b)=>a[0]-b[0]);
   let i=0;
   for(const cell of meshes.find(m=>m.id==='urban_near').cells){
     let next=cell.first,end=cell.first+cell.n;
     while(i<spans.length&&spans[i][1]<=next)i++;
     cell.runs=null;
     if(i===spans.length||spans[i][0]>=end)continue;
     const runs=cell.runs=[];
     for(let j=i;j<spans.length&&spans[j][0]<end;j++){
       if(spans[j][0]>next)runs.push(next,spans[j][0]-next);
       next=Math.max(next,spans[j][1]);
     }
     if(next<end)runs.push(next,end-next);
   }
 }''')
    gl=once(gl,"meshes.push({vao,cells,level:-1,id:'yellow'});","meshes.push({vao,cells,level:-1,id:'yellow'});yellowReady=true;")
    gl=once(gl,'       gl.drawArrays(gl.TRIANGLES,c.first,c.n)', '''       if(pass===0&&c.runs){
         for(let i=0;i<c.runs.length;i+=2)gl.drawArrays(gl.TRIANGLES,c.runs[i],c.runs[i+1]);
       }else gl.drawArrays(gl.TRIANGLES,c.first,c.n)''')
    gl=once(gl,' return {draw,rest,yellow,land:await groundPromise};',""" const fleetData=await unpack('fleet');
 const pieces=discoveries.map(x=>({id:x.id})).concat(finds.units.filter(x=>x.plate).map(x=>({id:'tag-'+x.key,tagOf:x.key})));
 const counts=new Uint32Array(fleetData,0,pieces.length);
 let baseOffset=counts.byteLength;
 for(let i=0;i<counts.length;i++){
   const n=counts[i];
   if(!n||n%3||n>300000)throw Error('Invalid find');
   const lanes=new Uint8Array(fleetData,baseOffset,n*14);
   baseOffset+=lanes.byteLength;
   const buf=new Uint8Array(lanes.length);
   for(let a=0;a<14;a++)for(let k=0;k<n;k++)buf[k*14+a]=lanes[n*a+k];
   bikeNormals(buf);
   const vao=gl.createVertexArray();
   gl.bindVertexArray(vao);send(buf);
   for(let [a,count,t,at] of [[0,3,gl.SHORT,0],[1,4,gl.UNSIGNED_BYTE,6],[2,3,gl.BYTE,10]]){
      gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,count,t,a>0,14,at);
   }
   meshes.push({...pieces[i],vao,level:-1,cells:[{n,first:0,origin:[0,0,0],unit:[.00005,.00005,.00005]}]});
 }
 if(baseOffset!==fleetData.byteLength)throw Error('Fleet size mismatch');
 gl.bindVertexArray(null);
 return {draw,rest,yellow,takeStock,land:await groundPromise};""")
    if 'function drawing(pass)' in gl:
        gl=once(gl,'function drawing(pass){','function drawing(pass,bikeOnly=false){')
    gl=gl.replace("if(bikeOnly&&m.id!=='blue'&&m.id!=='yellow')continue;","if(bikeOnly&&m.level!==-1)continue;")
    gl=once(gl,"const vehicle=m.id==='blue'||m.id==='yellow';","const vehicle=m.level===-1;")
    first=gl.index("     const yellow=m.id==='yellow';")
    last=gl.index("     gl.bindVertexArray(m.vao)",first)
    gl=gl[:first]+"""     if(m.level===-1){
       if(pass===2)continue;
       const drawVehicle=(v,riding)=>{
         const riderOnly=m.id==='blue'&&v.model!=='blue';
         if(m.tagOf ? m.tagOf!==v.key : m.id!==v.model&&!(riderOnly&&riding&&pass!==1&&preferences.hands))return;
         if(!riding&&(!visible([v.x,v.y,v.lift+.6],1.8)||Math.hypot(v.x-eye[0],v.y-eye[1])>(compact?53:88)))return;
         // Do not overwrite camera, lighting or cascade uniforms.
         for(const [k,vv] of Object.entries(v.basis)){
           if(u[k]==null||typeof vv==='number')continue;
           if(vv.length===2)gl.uniform2fv(u[k],vv);else gl.uniform3fv(u[k],vv);
         }
         const scalar=(k,val)=>{if(u[k]!=null)gl.uniform1f(u[k],val)};
         scalar('hideHands',pass===1||!riding||!preferences.hands?1:0);
         scalar('gripRoll',riding?v.basis.gripRoll:0);
         scalar('yellowRide',v.model==='yellow'?1:0);
         scalar('yellowMesh',m.id==='yellow'?1:0);
         scalar('otherFrame',riderOnly?1:0);
         scalar('pedalFrame',v.model==='mint'?1:0);
         scalar('movingBlade',v.model===m.id&&v.model!=='yellow'&&v.model!=='blue'?1:0);
         scalar('leverPull',riding?clamp((v.pose-7)/4,0,1):0);
         scalar('speedKmh',v.speed*3.6);
         scalar('frontRoll',v.frontPhase??0);
         gl.bindVertexArray(m.vao);
         if(u.fine!=null)gl.uniform1f(u.fine,0);
         for(const c of m.cells){
            gl.uniform3fv(u.origin,c.origin);gl.uniform3fv(u.unitMetres,c.unit);
            gl.drawArrays(gl.TRIANGLES,c.first,c.n);
         }
       };
       if(pass===0&&(m.id==='blue'||m.id==='yellow'))for(const unit of rackDetail)drawVehicle(unit,false);
       if(!bikeOnly)for(const parked of parkedBikes)if(pass===1||parked.key!==cycle?.key)drawVehicle(parked,false);
       if(cycle&&(pass!==1||bikeOnly))drawVehicle(cycle,true);
       continue;
     }
     const bike=false;
"""+gl[last:]
    gl=once(gl,'if(yellowRide>.5&&yellowMesh<.5&&(kind<23.5||kind>26.5))','if(otherFrame>.5&&(kind<23.5||kind>26.5))')
    bike=once(bike,'uniform float yellowRide,yellowMesh,leverPull;', 'uniform float yellowRide,yellowMesh,leverPull,otherFrame,pedalFrame,movingBlade;')
    bike=once(bike,' if(front||abs(kind-21.)<.5){', ''' if(movingBlade>.5&&abs(kind-28.)<.25){
   vec3 pivot=vec3(.154*sign(w.x),.340,-.494);
   float pull=-sign(w.x)*.28*leverPull;
   w=pivot+twist(w-pivot,vec3(0.,0.,1.),pull);
   n=twist(n,vec3(0.,0.,1.),pull);
 }
 if(front||abs(kind-21.)<.5){''')
    bike=once(bike,'  if(yellowRide>.5)hub=', '  if(pedalFrame>.5)hub.z=-1.20463;\n  if(yellowRide>.5)hub=')
    gl=once(gl,"uniform vec3 eye,forward", "uniform vec3 lampPos,lampAxis;uniform float lampRange;uniform vec3 contactPoints[16],contactAxes[16];uniform float contactCount;\nuniform vec3 eye,forward")
    gl=once(gl," const uniforms={screen:", """ const uniforms={screen:""") if ' const uniforms={screen:' in gl else gl
    gl=once(gl,'  if(cycle){\n    updateGrip',"""  sharpRacks(eye);
  // Project a dipped beam in world space. Stop the cone at the first wall.
  uniforms.lampRange=0;
  const automatic=cycle&&(cycle.model==='blue'||cycle.model==='yellow');
  uniforms.beamPower=automatic?lightsOn:1;
  if(cycle?.lamp||automatic&&lightsOn>0){
    const b=cycle.basis;
    const h=automatic?(cycle.model==='yellow'?.79:.86):models.get(cycle.model).lamp;
    const angle=cycle.steer;
    const pos=b.bikeOrigin.map((v,i)=>v+b.bikeFront[i]*.53+b.bikeUp[i]*(h-1.52763));
    const axis=unit(b.bikeFront.map((v,i)=>v*Math.cos(angle)+b.bikeRight[i]*Math.sin(angle)-.124*b.bikeUp[i]));
    let limit=13;
    for(let d=.7;d<=12;d+=.43){
      if(!rideClear(pos[0]+axis[0]*d,pos[1]+axis[1]*d,renderer.land)){limit=d+.65;break}
    }
    uniforms.lampRange=limit;
    uniforms.lampAxis=axis;uniforms.lampPos=pos;
  }
  // Sixteen nearby tire/stand pairs fit in the WebGL2 fragment uniform
  // budget. Contacts follow ground slope and are shared by the rack and rider.
  let count=0;
  const addContact=b=>{
    if(count===16||(b.x-eye[0])**2+(b.y-eye[1])**2>144)return;
    const i=count++*3;
    contactPoints[i]=b.x;contactPoints[i+1]=b.y;contactPoints[i+2]=b.lift;
    contactAxes.set(b.basis.bikeFront,i);
  };
  if(cycle)addContact(cycle);
  for(const b of parkedBikes)if(b.key!==cycle?.key)addContact(b);
  rackDetail.forEach(addContact);
  uniforms.contactCount=count;
  if(count){
    uniforms['contactPoints[0]']=contactPoints;
    uniforms['contactAxes[0]']=contactAxes;
  }
  if(cycle){
    updateGrip""")
    gl=once(gl,' vec3 radiation=indirect+light*direct;',""" if(k==19&&dist<45.){
   vec2 st=(w.xy+vec2(w.z*.76,w.z*.42))*255.;
   float grit=noise(st)+.45*noise(st*.32);
   rgb*=1.+.16*grit*(1.-smoothstep(3.,22.,dist));
 }
 if(k<19&&dist<15.)for(int i=0;i<int(contactCount);i++){
   vec3 contactBase=contactPoints[i];
   if(abs(w.x-contactBase.x)>=1.2||abs(w.y-contactBase.y)>=1.2)continue;
   vec3 contactAxis=contactAxes[i];
   vec3 q=w-contactBase;
   float y=dot(q.xy,contactAxis.xy);
   float x=dot(q.xy,vec2(contactAxis.y,-contactAxis.x));
   float height=abs(q.z-y*contactAxis.z);
   if(height<.17){
     float tire=abs(abs(y)-.52);
     float a=.58*exp(-x*x*225.-tire*tire*59.);
     float b=.28*exp(-x*x*15.-y*y*3.8);
     occ*=1.-min(.78,a+b)*(1.-smoothstep(.025,.17,height));
   }
 }
 vec3 radiation=indirect+light*direct;
 if(lampRange>0.&&dist<16.&&k<20){
    vec3 q=w-lampPos;
    float depth=dot(q,lampAxis);
    if(depth>.0&&depth<lampRange){
      vec3 lateral=normalize(vec3(lampAxis.y,-lampAxis.x,0.));
      vec2 xy=vec2(dot(q,lateral),dot(q,cross(lateral,lampAxis)));
      // Broad dipped LED distribution, faint shoulders and a soft cutoff.
      vec2 lensSpace=xy/(vec2(.16,.07)+vec2(.43,.135)*depth);
      float cone=.74*exp(-dot(lensSpace,lensSpace)*1.80)+.26*exp(-dot(lensSpace,lensSpace)*.47);
      float cut=(1.-smoothstep(.28,.74,lensSpace.y))*(1.-smoothstep(lampRange*.52,lampRange,depth));
      float spot=cone*cut*max(.0,dot(n,normalize(-q)));
      radiation+=mix(vec3(1.,.91,.72),vec3(.93,.96,1.),night)*spot*beamPower*mix(13.,4.6,night)/(1.+.044*dot(q,q));
    }
 }""")
    bike=once(bike,' if(k==23)tint=',""" if((k==22||k==20)&&lampRange>0.&&distance(w,lampPos)<.68&&distance(col,vec3(255.,232.,179.)/255.)<.01)tint+=vec3(.8,.74,.51);
   if(k==23)tint=""")
    bike=once(bike,'uniform vec2 bikeAngles;', 'uniform vec2 bikeAngles;uniform vec3 axleSpec,gripFit;uniform float frontRoll;')
    bike=once(bike,' if(movingBlade>.5&&abs(kind-28.)<.25){', ''' if(axleSpec.x>.1&&kind>23.5&&kind<26.5){
   w+=vec3(sign(w.x)*gripFit.x,gripFit.y,gripFit.z)*smoothstep(-.18,.132,w.y);
 }
 if(movingBlade>.5&&abs(kind-28.)<.25){''')
    bike=once(bike,'vec3 pivot=vec3(.154*sign(w.x),.340,-.494);','vec3 pivot=vec3((.154+gripFit.x)*sign(w.x),.340+gripFit.y,-.494+gripFit.z);')
    bike=once(bike,'  w=hub+twist(w-hub,vec3(1.,0.,0.),-bikeAngles.y);', '''  if(axleSpec.x>.1)hub=vec3(0.,(front?.5:-.5)*axleSpec.x,(front?axleSpec.y:axleSpec.z)-1.52763);
  float roll=front&&axleSpec.x>.1?frontRoll:bikeAngles.y;
  w=hub+twist(w-hub,vec3(1.,0.,0.),-roll);''')
    bike=once(bike,'n=twist(n,vec3(1.,0.,0.),-bikeAngles.y);','n=twist(n,vec3(1.,0.,0.),-roll);')
    bike=once(bike,'  w=pivot+twist(w-pivot,axis,steer);','''  if(axleSpec.x>.1)pivot=vec3(0.,axleSpec.x*.5,axleSpec.y-1.52763);
  w=pivot+twist(w-pivot,axis,steer);''')
    gl=once(gl,'   locateBike(w,normal,kind);','''   if(movingBlade>.5&&abs(kind-22.)<.2&&distance(paint.rgb*255.,vec3(28.,57.,70.))<1.)
      uv=vec2(w.x*.53,(w.y-.268-gripFit.y)*.76);
   locateBike(w,normal,kind);''')
    return gl,bike
