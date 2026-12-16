// SPDX-License-Identifier: MIT
// Resolve all candidate labels in one tiny pass. Transfer asynchronously via a fence.
// World shading and animated lake rendering do not depend on this readback.
const markerFS=`#version 300 es
precision highp float;
uniform highp sampler2D depth;
uniform vec3 anchors[32];
uniform float nearZ;
out vec4 lit;
void main(){
 vec3 a=anchors[int(gl_FragCoord.x)];
 vec2 stepUV=1./vec2(textureSize(depth,0));
 float limit=a.z-min(18.,a.z*.12);
 float count=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  float z=texture(depth,a.xy+vec2(i,j)*stepUV*4.).r;
  float d=nearZ*9600./(9600.-z*(9600.-nearZ));
  count+=step(limit,d);
 }
 lit=vec4(step(3.,count),0.,0.,1.);
}`;
function markerVisibility(gl,program){
 const {p,u}=program(fullscreenVS,markerFS),fb=gl.createFramebuffer(),color=gl.createRenderbuffer();
 gl.bindRenderbuffer(gl.RENDERBUFFER,color);gl.renderbufferStorage(gl.RENDERBUFFER,gl.RGBA8,32,1);
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,color);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 const target=gl.PIXEL_PACK_BUFFER,buffer=gl.createBuffer(),readback=new Uint8Array(128);
 gl.bindBuffer(target,buffer);gl.bufferData(target,128,gl.STREAM_READ);gl.bindBuffer(target,null);
 let fence=null,pending=0;
 function stop(){
   cancelAnimationFrame(pending);if(fence)gl.deleteSync(fence);fence=null
 }
 function test(points,clipNear,w,h,done){
   stop();if(!points.length)return;
   let inputs=new Float32Array(96);
   points.forEach(([x,y,d],i)=>inputs.set([x/w,1-y/h,d],i*3));
   gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,32,1);gl.disable(gl.DEPTH_TEST);
   gl.useProgram(p);gl.uniform1f(u.nearZ,clipNear);gl.uniform1i(u.depth,11);
   gl.uniform3fv(u['anchors[0]'],inputs);gl.drawArrays(gl.TRIANGLES,0,3);
   gl.bindBuffer(target,buffer);gl.readPixels(0,0,32,1,gl.RGBA,gl.UNSIGNED_BYTE,0);
   gl.bindBuffer(target,null);gl.enable(gl.DEPTH_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
   fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();
   function check(){
     if(gl.isContextLost())return;
     const status=gl.clientWaitSync(fence,0,0);
     if(status===gl.TIMEOUT_EXPIRED){pending=requestAnimationFrame(check);return}
     stop();if(status===gl.WAIT_FAILED)return;
     gl.bindBuffer(target,buffer);gl.getBufferSubData(target,0,readback);gl.bindBuffer(target,null);
     done(points.filter((_,i)=>readback[i*4]>128))
   }
   pending=requestAnimationFrame(check)
 }
 return {stop,test}
}
