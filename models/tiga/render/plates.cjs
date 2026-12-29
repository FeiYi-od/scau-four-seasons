// Assemble native Cycles framebuffer tiles. No scaling of the original PNG data.
const sharp=require('sharp'), fs=require('fs'), path=require('path'),assert=require('assert/strict')
sharp.cache(false);sharp.concurrency(3)
// Film-space windows on the final RGB framebuffer. No extra sampling, lens
// filter, or sharpening. The centre is relative to each full sensor.
const windows={"satin":[[0.495,0.541,3472,2640],[0.589,0.66,3960,2650]],"distance":[[0.366,0.431,2736,2152],[0.49,0.514,2940,2320]],"brace":[[0.524,0.517,3000,2476],[0.595,0.643,3336,2016]],"raised":[[0.473,0.446,2610,2214],[0.583,0.548,3040,1872]],"fenster":[[0.385,0.452,3408,2600],[0.308,0.533,3696,2464]],"court":[[0.31,0.357,3380,2590],[0.333,0.466,3996,2304]]}
async function output(plate){
 const [id,sz]=plate.split('-'),target=path.resolve(__dirname,plate+'.png'),dir=path.resolve(__dirname,plate+'-tiles')
 const defs=path.join(dir,'pixels.json')
 if(Number(sz)>=8000)assert(fs.existsSync(defs),'Missing tile manifest for '+plate)
 if(fs.existsSync(defs)){
   const {width,height,pad,files,render}=JSON.parse(fs.readFileSync(defs))
   const pass=path.join(dir,'pass.json')
   if(render){
     assert.deepEqual(render,JSON.parse(fs.readFileSync(pass)),plate+' incomplete tile set')
     const digest=require('./verifySource.cjs')(render)
     assert.equal(render.shot,id)
     console.log(id,render.site,render.spp,'samples',digest.slice(0,12))
   }
   assert.equal(Math.max(width,height),Number(sz))
   const bleed=Math.min(20,Math.floor(pad/2))
   const blend=Float64Array.from({length:2*bleed},(_,k)=>(1-Math.cos(Math.PI*(k+.5)/(2*bleed)))*.5)
   // Join complete horizontal strips first, then blend the rows. The
   // overlap is in shared film coordinates and no resampling is involved.
   const grid=new Map()
   for(const f of files){
     if(!grid.has(f[2]))grid.set(f[2],[])
     grid.get(f[2]).push(f)
   }
   const raw={width,height,channels:3},pixels=Buffer.alloc(width*height*3)
   let nextY=0
   for(const [y,tiles] of [...grid].sort((a,b)=>a[0]-b[0])){
     assert.equal(y,nextY)
     const h=tiles[0][4],top=y===0?0:bleed,bot=y+h===height?0:bleed,rows=h+top+bot
     const buf=Buffer.alloc(rows*width*3)
     let nextX=0
     for(const [file,x,,w,th] of tiles.sort((a,b)=>a[1]-b[1])){
       assert.equal(th,h);assert.equal(x,nextX)
       const source=path.join(dir,file)
       if(render)assert(fs.statSync(source).mtimeMs>=fs.statSync(pass).mtimeMs,file+' from a previous pass')
       const left=x===0?0:bleed,right=x+w===width?0:bleed,cols=w+left+right
       const {data,info}=await sharp(source).extract({left:pad-left,top:pad-top,width:cols,height:rows}).removeAlpha().raw().toBuffer({resolveWithObject:true})
       assert.equal(info.channels,3)
       for(let row=0;row<rows;row++){
         const to=3*(row*width+x-left),from=row*cols*3,overlap=left*2*3
         for(let j=0;j<overlap;j++){
           const a=blend[Math.floor(j/3)]
           buf[to+j]=Math.round(buf[to+j]*(1-a)+a*data[from+j])
         }
         data.copy(buf,to+overlap,from+overlap,from+cols*3)
       }
       nextX+=w
     }
     assert.equal(nextX,width)
     const to=3*(y-top)*width,overlap=top*2*width*3
     for(let j=0;j<overlap;j++){
       const a=blend[Math.floor(j/(3*width))]
       pixels[to+j]=Math.round(pixels[to+j]*(1-a)+buf[j]*a)
     }
     buf.copy(pixels,to+overlap,overlap)
     nextY+=h
   }
   assert.equal(nextY,height)
   function avg(p,dx,dy,n){let sum=0;for(let j=0;j<n;j++,p+=dy)sum+=Math.abs(pixels[p]-pixels[p-dx]);return sum/n}
   for(const [file,x,y,w,h] of files){
    const f=[-2,-1,0,1,2]
    if(!x&&y)console.log('Y',y,f.map(k=>avg((y+k)*width*3,width*3,3,width).toFixed(2)))
    if(!y&&x)console.log('X',x,f.map(k=>avg((x+k)*3,3,3*width,height).toFixed(2)))
   }
   const pending=target+'.staging.png'
   await sharp(pixels,{raw}).png({compressionLevel:3}).toFile(pending)
   fs.renameSync(pending,target)
   if(render&&windows[id]&&Number(sz)===16384){
     for(const [i,[x,y,w,h]] of windows[id].entries()){
       const offset=(v,a,b)=>Math.max(0,Math.min(a-b,Math.round(v*a-b/2)))
       const box={left:offset(x,width,w),top:offset(y,height,h),width:w,height:h}
       const file=path.resolve(__dirname,id+(i?'-trim.png':'-mask.png'))
       await sharp(pixels,{raw}).extract(box).png({compressionLevel:4}).toFile(file)
       console.log('window',file,box)
     }
   }
 }
 const {width,height}=await sharp(target).metadata()
 assert.equal(Math.max(width,height),Number(sz))
 console.log('saved',target,width,height,fs.statSync(target).size)
 await sharp(target).resize({width:2112,height:2112,fit:'inside'}).jpeg({quality:96,chromaSubsampling:'4:4:4'}).toFile(path.resolve(__dirname,id+'-preview.jpg'))
 const {channels}=await sharp(target).resize(128,128,{fit:'fill'}).raw().toBuffer({resolveWithObject:true}).then(({data,info})=>sharp(data,{raw:info}).stats())
 assert(channels[0].stdev>16)
 if(Number(sz)===16384 && windows[id])await require('./arms.cjs')(id)
 console.log(id,'mean/std',channels[0].mean,channels[0].stdev)
}
;(async()=>{for(const p of process.argv.slice(2))await output(p)})().catch(e=>{console.error(e);process.exitCode=1})
