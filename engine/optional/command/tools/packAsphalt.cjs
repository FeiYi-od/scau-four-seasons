// Lossy 1K R/G/B/A data map for the original Wushan pavement shader.
// Run offline from the working directory holding the four Poly Haven PNGs.
// See ASPHALT.md for sources, dimensions, licence and tool versions.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const sharp=require(require.resolve('sharp',{paths:[process.cwd()]}));
const oneK=1024;
const clamp=v=>Math.min(255,Math.max(0,Math.round(v)));
async function read(key){
 const p='asphalt_01_'+key+'_1k.png';
 const {data,info}=await sharp(p).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
 assert.equal(info.width,oneK);assert.equal(info.height,oneK);assert.equal(info.channels,3);
 return data;
}
async function pack(){
 const [diff,ao,nor,rough]=await Promise.all(['diff','ao','nor_gl','rough'].map(read));
 const N=oneK*oneK,rgba=Buffer.alloc(N*4);
 for(let i=0;i<N;i++){
   const p=i*3,q=i*4;
   // Centre the sampled channels about their means. Pack tangent X/Y as
   // chroma so WebP can retain fine aggregate in the luminance plane.
   const l=.25*diff[p]+.57*diff[p+1]+.18*diff[p+2]-80.4;
   const y=128+1.59*(l*1.72+(ao[p]-182.6)*.293);
   const x=1.67*(nor[p]-128),z=1.65*(nor[p+1]-127);
   rgba[q]=clamp(y+x);rgba[q+1]=clamp(y-.5094*x-.194*z);rgba[q+2]=clamp(y+z);
   rgba[q+3]=Math.max(32,clamp(196+15*Math.round((rough[p]-197)/1.5)));
 }
 const bytes=await sharp(rgba,{raw:{width:oneK,height:oneK,channels:4}}).webp({
   quality:80,effort:5,alphaQuality:90,smartSubsample:true
 }).toBuffer();
 const data=await sharp(bytes).raw().toBuffer();
 assert.equal(data.length,4*N);
 function measure(a,b){
   let x=0,y=0,xx=0,yy=0,xy=0;
   for(let i=0;i<N;i++){
    const u=a(i),v=b(i);x+=u;y+=v;xx+=u*u;yy+=v*v;xy+=u*v;
   }
   return Math.round((xy-x*y/N)/Math.sqrt((xx-x*x/N)*(yy-y*y/N))*1000)/1000;
 }
 const luma=(src,p)=>.299*src[p]+.587*src[p+1]+.114*src[p+2];
 const quality={
   luminance:measure(i=>luma(rgba,i*4),i=>luma(data,i*4)),
   normalX:measure(i=>nor[i*3],i=>data[i*4]-luma(data,i*4)),
   normalY:measure(i=>nor[i*3+1],i=>data[i*4+2]-luma(data,i*4)),
   roughness:measure(i=>rough[i*3],i=>data[i*4+3])
 };
 assert(quality.luminance>.88&&quality.normalX>.66&&quality.normalY>.66&&quality.roughness>.88);
 const out=path.resolve(process.argv[2]||'asphalt-01-pbr.webp');
 fs.writeFileSync(out,bytes,{flag:'wx'});
 console.log({out,bytes:bytes.length,quality});
}
pack().catch(error=>{console.error(error.message);process.exitCode=1});
