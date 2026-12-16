/* Temporary instrumentation for Wushan. Only works on the current draw path.
   Count a completed CPU submission to the default framebuffer. Do not call
   gl.finish/readPixels as these would force GPU synchronization. */
(() => {
 const P=WebGL2RenderingContext.prototype;
 const records=[],tasks=[], events=[];
 const orig=Object.fromEntries(['drawArrays','drawArraysInstanced','drawElements','bindFramebuffer','clear','viewport'].map(n=>[n,P[n]]));
 let g=null,fb=null,vw=0,vh=0,stage='',active=false,draws=0,tri=0,inst=0,groups={},calls={},pre=0,t0=0;
 function begin(){draws=tri=inst=pre=t0=0;groups={};calls={};stage=''}
 const machine={
  reset(){
   begin();records.length=tasks.length=events.length=0;
   active=true;this.start=performance.now()
  },
  stop(){
   active=false;
   return {stamp:[this.start,performance.now()],records,tasks,events,
           speed:document.querySelector('#rate').textContent,distance:document.querySelector('#mileage').textContent,
           sun:document.querySelector('#rideTime').textContent,
           high:document.querySelector('#qualityHigh')?.getAttribute('aria-pressed'),contextOK:!g.isContextLost()};
  }
 };
 window.__measure=machine;
 function count(n){
  if(stage==='marker')return;
  tri+=n;draws++;
  groups[stage]=(groups[stage]||0)+n;
  calls[stage]=(calls[stage]||0)+1;
 }
 P.bindFramebuffer=function(t,f){
   if (this.canvas.id==='world'&&t!==this.READ_FRAMEBUFFER){g=this;fb=f;if(!f)stage='present'}
   return orig.bindFramebuffer.call(this,t,f)
 };
 P.viewport=function(x,y,w,h){
   if(this===g){vw=w;vh=h;if(w===32&&h===1)stage='marker'}
   return orig.viewport.call(this,x,y,w,h)
 };
 P.clear=function(mask){
   if(active&&this===g&&stage!=='marker'){
     if(!t0)t0=performance.now();
     stage=mask===this.DEPTH_BUFFER_BIT?'z'+vw:vw===this.canvas.width&&vh===this.canvas.height?'scene':'mirror';
   }
   return orig.clear.call(this,mask)
 };
 P.drawElements=function(m,n,t,o){
   if(active&&this===g&&m===4)count(n/3);
   return orig.drawElements.call(this,m,n,t,o)
 };
 P.drawArraysInstanced=function(m,s,n,k){
   if(active&&this===g&&m===4){count(n*k/3);inst+=k}
   return orig.drawArraysInstanced.call(this,m,s,n,k)
 };
 P.drawArrays=function(m,s,n){
   const out=orig.drawArrays.call(this,m,s,n);
   if(!active||this!==g||m!==4)return out;
   if(!fb&&n===3){
    const t=performance.now();
    records.push({t,w:this.canvas.width,h:this.canvas.height,world:!!groups.scene,pre,draws,tri,inst,groups,calls,submit:t0?t-t0:0});
    begin()
   }else if(fb&&n===3&&stage!=='marker'&&vw===Math.ceil(this.canvas.width/4)&&vh===Math.ceil(this.canvas.height/4)){pre++}
   else count(n/3);
   return out
 };
 if(PerformanceObserver.supportedEntryTypes.includes('longtask')){
   const observer=new PerformanceObserver(list=>{if(active)for(const e of list.getEntries())tasks.push([e.startTime,e.duration])});
   observer.observe({type:'longtask'})
 }
 document.addEventListener('input',e=>{if(active&&e.target.id==='hour')events.push([performance.now(),e.target.valueAsNumber])},true)
})();
