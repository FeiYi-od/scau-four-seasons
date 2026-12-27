// SPDX-License-Identifier: MIT
// A 16:9 off-axis camera renders one frozen scene. Each tile sees only its
// fraction of the frustum, retaining 1:1 detail and the manual HUD offset.
export function installSnapshot(renderer,scene,camera,unit,notify){
 const button=document.querySelector('#save8k'),quality=document.querySelector('#quality')
 const gl=renderer.getContext(),canvas=renderer.domElement
 button.onclick=()=>{
    if(button.disabled)return
    const n=Number(quality.value)/4,label=quality.value+'K'
    const tw=3840,th=2160,W=n*tw,H=n*th
    const size=renderer.getSize({set:(w,h)=>({w,h})}),ratio=renderer.getPixelRatio()
    const aspect=camera.aspect,shift=camera.projectionMatrix.elements[9],id=unit().kind
    const fov=camera.fov,projection=camera.projectionMatrix.clone(),view=camera.view
    const finish=()=>{button.disabled=false;quality.disabled=false}
    button.disabled=quality.disabled=true
    try{
       const still=Object.assign(document.createElement('canvas'),{width:W,height:H})
       const g=still.getContext('2d',{alpha:false,willReadFrequently:true})
       if(!g)throw Error('2D buffer unavailable')
       renderer.setDrawingBufferSize(tw,th,1)
       if(gl.drawingBufferWidth!==tw||gl.drawingBufferHeight!==th)throw Error('4K tile unavailable')
       camera.aspect=W/H
       camera.fov=Math.atan(Math.tan(fov*Math.PI/360)*Math.max(1,aspect/camera.aspect))*360/Math.PI
       camera.view=null
       for(let row=0;row<n;row++)for(let col=0;col<n;col++){
          camera.setViewOffset(W,H,col*tw,row*th,tw,th)
          camera.projectionMatrix.elements[9]+=shift*n
          camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
          renderer.render(scene,camera)
          if(gl.isContextLost())throw Error('WebGL context lost')
          g.drawImage(canvas,col*tw,row*th)
       }
       still.toBlob(image=>{
          finish();still.width=still.height=1
          if(!image||image.size<2048){notify(label+' 图像编码失败');return}
          const a=document.createElement('a')
          a.href=URL.createObjectURL(image)
          a.download=({f:'F-16C',z:'Z-20',u:'UH-1H'})[id]+'_'+Date.now()+'_'+label+'.png'
          a.click()
          setTimeout(()=>URL.revokeObjectURL(a.href),30000)
          notify('已生成 '+W+' × '+H+' PNG')
       },'image/png')
       notify('正在编码 '+label+' 画面')
    }catch(err){
       finish();notify('无法生成 '+label+' 留影，请检查可用内存或硬件加速')
    }finally{
       camera.view=view;camera.fov=fov;camera.aspect=aspect;camera.projectionMatrix.copy(projection)
       camera.projectionMatrixInverse.copy(projection).invert()
       renderer.setDrawingBufferSize(size.w,size.h,ratio)
       renderer.render(scene,camera)
    }
 }
}
