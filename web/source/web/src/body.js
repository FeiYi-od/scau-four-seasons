// SPDX-License-Identifier: MIT
// A continuous, articulated caster in physical metres. The camera keeps the
// high-detail Blender hands. Draw only the lower body in the first-person colour pass.
function createBodyShadow(gl){
 const sides=20,capacity=180*sides;
 const vertices=new Float32Array(capacity*6),indices=new Uint16Array(capacity*6);
 const circle=Array.from({length:sides},(_,i)=>[Math.cos(i*2*Math.PI/sides),Math.sin(i*2*Math.PI/sides)]);
 const vao=gl.createVertexArray(),vbo=gl.createBuffer();
 gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,vertices.byteLength,gl.DYNAMIC_DRAW);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);
 gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,3,gl.FLOAT,false,24,12);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
 gl.bindVertexArray(null);
 const X=[1,0,0],Y=[0,1,0],Z=[0,0,1];
 let R,F,U,count,used=0,ready=false,bodyCount,legsStart,legsEnd;
 function issue(u,base,start,length){
   gl.bindVertexArray(vao);
   gl.vertexAttrib4f(1,.258,.287,.316,18/255);
   gl.uniform3fv(u.origin,base);gl.uniform3f(u.unitMetres,1,1,1);
   gl.drawElements(gl.TRIANGLES,length,gl.UNSIGNED_SHORT,start*2);
   gl.bindVertexArray(null);
 }
 const offset=(a,v,s)=>[a[0]+s*v[0],a[1]+s*v[1],a[2]+s*v[2]];
 // Every pose uses the same ring topology. Upload the index buffer once.
 function ring(center,u,v,rx,ry,first=false,tilt=0){
   const axial=tilt?cross(u,v):null;
   const start=count;
   for(let j=0;j<sides;j++){
     const x=circle[j][0]*rx,y=circle[j][1]*ry;
     const r=center[0]+u[0]*x+v[0]*y,f=center[1]+u[1]*x+v[1]*y,z=center[2]+u[2]*x+v[2]*y;
     for(let i=0;i<3;i++){
       vertices[count*6+i]=R[i]*r+F[i]*f+U[i]*z;
       const nx=R[i]*u[0]+F[i]*u[1]+U[i]*u[2],ny=R[i]*v[0]+F[i]*v[1]+U[i]*v[2];
       vertices[count*6+i+3]=nx*circle[j][0]+ny*circle[j][1];
       if(axial)vertices[count*6+i+3]+=tilt*(R[i]*axial[0]+F[i]*axial[1]+U[i]*axial[2]);
     }
     if(!first&&!ready){
       const next=start+(j+1)%sides;
       indices[used++]=count-sides;indices[used++]=next-sides;indices[used++]=count;
       indices[used++]=count;indices[used++]=next-sides;indices[used++]=next;
     }
     count++;
   }
 }
 function limb(a,b,top,bottom,depth=1){
   const dir=unit(subtract(b,a)),x=unit(cross(Math.abs(dir[1])<.92?Y:Z,dir)),y=cross(dir,x);
   ring(offset(a,dir,-top*.8),x,y,0,0,true,-5);
   ring(offset(a,dir,-top*.48),x,y,top*.82,top*depth*.82,false,-.78);
   ring(a,x,y,top,top*depth);
   const mid=.73*top+.27*bottom;
   ring(offset(a,subtract(b,a),.38),x,y,mid,mid*depth);
   ring(b,x,y,bottom,bottom*depth);
   ring(offset(b,dir,bottom*.65),x,y,bottom*.67,bottom*depth*.67,false,.79);
   ring(offset(b,dir,bottom*.92),x,y,0,0,false,5);
 }
 // Two-bone solve. Keep the end at the handle or pedal, including tight turns.
 function bend(a,b,l1,l2,pole){
   const d=subtract(b,a),len=Math.hypot(...d),axis=unit(d);
   const span=Math.min(l1+l2-.002,Math.max(.05,len));
   const t=(l1*l1-l2*l2+span*span)/(2*span);
   const outward=unit(offset(pole,axis,-dot(axis,pole)));
   return offset(offset(a,axis,t*len/span),outward,Math.sqrt(Math.max(0,l1*l1-t*t)));
 }
 function grip(c,s,yellow){
   const [x,y,z]=c.basis.gripFit;
   const axle=c.basis.axleSpec;
   const p=yellow?[0,.38,.48763]:axle[0]>.1?[0,axle[0]*.5,axle[1]]:[0,.40865,.414];
   const axis=unit(yellow?[0,-.32,.93]:[0,-.322,.947]);
   const d=subtract(yellow?[s*.23776,.15188,.95554]:[s*(.24676+x),.27888+y,1.01654+z],p);
   const cos=Math.cos(c.steer),sin=-Math.sin(c.steer),v=cross(axis,d);
   return p.map((b,i)=>b+cos*d[i]+sin*v[i]+(1-cos)*axis[i]*dot(axis,d));
 }
 return function drawBody(u,c,eye,a,h,legs=false){
   count=0;
   const frame=c?.basis;
   R=frame?.bikeRight??[Math.cos(a),-Math.sin(a),0];
   F=frame?.bikeFront??[Math.sin(a),Math.cos(a),0];U=frame?.bikeUp??Z;
   let base=c?offset(frame.bikeOrigin,U,-1.52763):offset(eye,Z,-1.65);
   const move=c?.change,stand=move?.stand??0;
   if(move){
     // Turn the hips into the first step. Feet follow the real grade
     // while the eyes have their own small vertical settling movement.
     const yaw=a-saddleAngle(c.yaw,a/rad)*rad*(1-stand);
     const right=[Math.cos(yaw),-Math.sin(yaw),0];
     U=unit(offset(U,subtract(Z,U),stand));
     F=unit(cross(U,right));R=cross(F,U);
     base=[base[0]+(eye[0]-base[0])*stand,base[1]+(eye[1]-base[1])*stand,move.floor];
   }
   if(legs){issue(u,base,legsStart,legsEnd-legsStart);return}
   const spec=c&&models.get(c.model),yellow=c?.model==='yellow',pedal=spec?.pedal;
   const hip=c?((spec.seat??(yellow?.717:.780))+.097)*(1-stand)+.916*stand:.916;
   const seat=(!c?0:yellow?-.285:pedal?-.25:c.model==='blue'?-.3:-.27)*(1-stand);
   const brake=c?clamp((c.pose-7)/4,0,1):0;
   const reach=c?((yellow?.082:pedal?.178:.126)+brake*.034)*(1-stand):0;
   const tilt=c?reach*.26:0,sy=seat+reach,sz=hip+.493-tilt;
   // Pelvis, waist, chest, sloped shoulders and neck.
   for(const [t,rx,ry] of [[-.114,0,0],[-.081,.147,.119],[.008,.175,.14],[.14,.157,.116],[.255,.159,.114],[.39,.188,.135],[.472,.211,.116],[.509,.178,.099],[.544,.087,.075],[.61,.063,.063],[.624,0,0]]){
     const f=clamp(t/.493,0,1);
     ring([0,seat+reach*f,hip+t-tilt*f],X,Y,rx,ry,!rx);
   }
   const turn=clamp(move?saddleAngle(c.yaw,a/rad)*(1-stand):c?.look||0,-72,72)*rad,nod=clamp((h-.18)*.36,-.29,.35);
   const right=[Math.cos(turn),-Math.sin(turn),0],face=[Math.sin(turn),Math.cos(turn),0];
   const headUp=offset([0,0,Math.cos(nod)],face,Math.sin(nod));
   const front=cross(headUp,right),skull=offset([0,sy+(c ? .035 : .008),sz+.122],headUp,.096);
   for(const [z,y,rx,ry] of [[-.125,.048,0,0],[-.108,.033,.055,.065],[-.057,.01,.079,.093],[.005,0,.091,.105],[.063,-.006,.085,.097],[.1,-.009,.065,.075],[.122,-.008,.036,.046],[.129,-.007,0,0]]){
     ring(offset(offset(skull,headUp,z),front,y),right,front,rx,ry,z===-.125);
   }
   limb(offset(skull,front,.083),offset(offset(skull,front,.117),headUp,-.037),.022,.014);
   const airborne=!c&&leap?clamp((base[2]-rideSurface(base[0],base[1],renderer.land))/.45,0,1):0;
   const walk=!c&&!airborne&&(stride||stick.x||stick.y||['w','s','a','d'].some(k=>keys.has(k)));
   for(const s of [-1,1]){
     const swing=walk?s*Math.sin(gaitPhase):0;
     const shoulder=[s*.185,sy,sz-.032];
     const palm=c?grip(c,s,yellow):[s*(.239+.13*airborne),.035-.23*swing+.13*airborne,hip-.161+.07*swing*swing+.16*airborne];
     const free=move?.hands[s>0?1:0]??(c?0:1);
     if(move){
       const ease=free*free;
       palm[0]+=(s*.239-palm[0])*free;
       palm[1]+=(.035-palm[1])*free;
       palm[2]+=(hip-.161-palm[2])*ease+.055*Math.sin(free*Math.PI);
     }
     const elbow=bend(shoulder,palm,.31,.338,[s*(.44-.22*free),-.14-.86*free,-1+.85*free]);
     limb(shoulder,elbow,.076,.052);limb(elbow,palm,.054,.036);
     const wrist=unit([0,1-free,free]);
     limb(offset(palm,wrist,-(.038+.039*free)),offset(palm,wrist,.042),.043,.041,.86);
   }
   if(!ready)legsStart=used;
   for(const s of [-1,1]){
     const swing=walk?s*Math.sin(gaitPhase):0;
     const thigh=[s*.09,seat,hip],angle=c?c.total*1.38:0;
     const foot=pedal?[s*.136,-.095+s*.16*Math.sin(angle),.404+s*.16*Math.cos(angle)]:
       c?[s*.125,-.034,.259]:[s*.108,swing*.29+s*.125*airborne,.082+.105*(walk?Math.max(0,s*Math.cos(gaitPhase)):0)+(.14+.055*s)*airborne];
     if(move){
       const first=s===move.side,t=clamp((move.t-(first?.025:.17))/.36,0,1),lift=t*t*(3-2*t);
       foot[0]+=(s*.108-foot[0])*lift+s*.115*Math.sin(Math.PI*lift);
       foot[1]*=1-lift;
       foot[2]+=(.082-foot[2])*lift+.11*Math.sin(Math.PI*lift);
     }
     const knee=bend(thigh,foot,.431,.419,[s*.092,1,.09]);
     limb(thigh,knee,.096,.076);limb(knee,foot,.074,.047);
     limb(offset(offset(foot,Y,-.036),Z,-.018),offset(offset(foot,Y,.155),Z,-.039),.057,.053,.78);
   }
   if(!ready)legsEnd=bodyCount=used;
   // The open-face shell, lowered rear rim, peak and chin straps turn
   // with the head. The walking draw range ends before the helmet.
   if(c||!ready){
     const at=(x,y,z)=>offset(offset(offset(skull,right,x),front,y),headUp,z);
     const rim=offset(front,headUp,.32);
     for(const [z,y,rx,ry] of [[-.026,-.01,0,0],[-.022,-.011,.113,.133],[-.012,-.011,.122,.142],[.002,-.011,.124,.143],[.054,-.01,.123,.146],[.098,-.015,.113,.128],[.137,-.016,.085,.096],[.156,-.017,.052,.058],[.164,-.017,0,0]]){
       ring(at(0,y,z),right,z<.004?rim:front,rx,ry,z===-.026);
     }
     const bill=offset(front,headUp,-.17);
     for(const [z,rx,ry] of [[.009,0,0],[.016,.101,.073],[.027,.103,.077],[.035,.092,.067],[.04,0,0]]){
       ring(at(0,.11,z),right,bill,rx,ry,z===.009);
     }
     for(const side of [-1,1]){
       limb(at(.102*side,-.042,-.019),at(.045*side,.043,-.116),.012,.009);
     }
   }
   gl.bindVertexArray(vao);
   if(!ready){
     if(!used||count>capacity)throw Error('Body shadow vertex capacity exceeded');
     gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices.subarray(0,used),gl.STATIC_DRAW);ready=true;
   }
   gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferSubData(gl.ARRAY_BUFFER,0,vertices,0,count*6);
   issue(u,base,0,c&&(!move||move.stand<.91)?used:bodyCount);
 };
}
