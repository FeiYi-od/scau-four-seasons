// Local build adapters, upstream sources are read only.
const fs=require('fs'),p=require('path')
module.exports=function(ctx,engine,root){
 ctx.onResolve({filter:/^night-surface$/},()=>({path:p.join(root,'src/surfaceIndex.ts')}))
 ctx.onLoad({filter:/[/\\]src[/\\]content[/\\]surface\.ts$/},r=>{
   let s=fs.readFileSync(r.path,'utf8')
   const a='if(!v){v=this.triangles(row);cache.set(row,v)}\n    for(let k=0;k<v.length;k+=9){'
   s=s.replace(/\r\n/g,'\n')
   if(!s.includes(a))throw Error('unexpected surface archive layout')
   return {loader:'ts',contents:"import {nightFaces} from 'night-surface'\n"+s.replace(a,
    'if(!v){v=this.triangles(row);cache.set(row,v)}\n    const keys=nightFaces(v,x,z);const size=keys?keys.length:v.length/9;for(let cursor=0;cursor<size;cursor++){const k=keys?keys[cursor]:cursor*9;')}
 })
 ctx.onResolve({filter:/^night-paint$/},()=>({path:p.join(root,'src/nightSurface.ts')}))
 ctx.onLoad({filter:/[/\\]src[/\\]view[/\\]campus\.ts$/},r=>{
   const s=fs.readFileSync(r.path,'utf8')
   if(!s.includes('fragmentShader:fragment,side:'))throw Error('no campus surface')
   return {loader:'ts',contents:"import {nightSurface} from 'night-paint'\n"+s.replace('fragmentShader:fragment,side:',"fragmentShader:params.get('quality')==='fast'?nightSurface:fragment,side:")}
 })
 ctx.onLoad({filter:/[/\\]src[/\\]view[/\\]avatar[/\\]outfit\.ts$/},r=>{
   let s=fs.readFileSync(r.path,'utf8')
   const a=s.indexOf('if(collection==10){'),b=s.indexOf('$'+'{lowerCloth}',a)
   if(a<0||b<a)throw Error('unexpected uniform code')
   s=s.slice(0,a)+'$'+"{quick?nightFabric:"+String.fromCharCode(96)+s.slice(a,b)+String.fromCharCode(96)+'}\n'+s.slice(b)
   return {loader:'ts',contents:"import {nightFabric} from 'night-paint'\nconst quick=new URLSearchParams(location.search).get('quality')==='fast'\n"+s}
 })
}
