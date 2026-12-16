// SPDX-License-Identifier: MIT
// Twelve Blender poses share one compact set of deformation curves. The
// acceleration and brake are mutually exclusive, with neutral at pose 1.
function bindGrip(gl,bin,count) {
  const [vertices,n,curves,frames]=new Uint32Array(bin,0,4);
  if (vertices!==count || frames!==12 || n>vertices || curves>65535 ||
      bin.byteLength!==16+n*6+curves*frames*6)throw Error('Unexpected grip rig');
  const indices=new Uint32Array(bin,16,n),keys=new Uint16Array(bin,16+n*4,n);
  const data=new Int16Array(bin,16+n*6),stride=frames*3;
  for(let i=1;i<n;i++)indices[i]+=indices[i-1];
  if(indices[n-1]>=vertices)throw Error('Bad handle binding');
  for(let c=0;c<curves;c++)for(let i=c*stride+3;i<(c+1)*stride;i++)data[i]+=data[i-3];
  const delta=new Int16Array(vertices*3),sample=new Int16Array(curves*3);
  const buf=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  gl.bufferData(gl.ARRAY_BUFFER,delta,gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(5);
  gl.vertexAttribPointer(5,3,gl.SHORT,false,6,0);
  let last=-1;
  return pose=>{
    if (pose===last)return;
    last=pose;
    const j=Math.max(0,Math.min(frames-2,pose|0)),t=pose-j;
    for(let c=0,k=j*3;c<curves;c++,k+=stride){
      for(let d=0;d<3;d++)sample[c*3+d]=Math.round(data[k+d]*(1-t)+data[k+d+3]*t);
    }
    for(let i=0;i<n;i++){
      const a=indices[i]*3,b=keys[i]*3;
      delta[a]=sample[b];delta[a+1]=sample[b+1];delta[a+2]=sample[b+2];
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,delta);
  }
}
function pedalPose(c,brake,power,dt){
  // Relax throttle, lift index clear of lever, curl over it, then pull.
  // The physical brake has priority immediately, even during a pose transition.
  const goal=brake?11:power?0:1;
  let pose=c.pose;
  const returning=goal<pose;
  const rate=pose>7||goal>7&&pose>=7 ? (returning?38:30)
    : pose>1||goal>1&&pose>=1 ? (returning?42:34)
    : goal===0 ? 5.8:12;
  pose+=Math.sign(goal-pose)*Math.min(Math.abs(goal-pose),dt*rate);
  c.pose=pose;
  const load=brake?-.038:power?.018:0;
  c.dip+=(load-c.dip)*(1-Math.exp(-12*dt));
  if(Math.abs(c.dip-load)<.0002)c.dip=load;
}
