// SPDX-License-Identifier: MIT
// Optional artwork regeneration with Node + sharp. The PNGs are also shipped
// with the source, so Python-only rebuilds require no graphics dependencies.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const here=path.join(__dirname,'../src');
const read=f=>fs.readFileSync(path.join(here,f),'utf8'),write=(f,b)=>fs.writeFileSync(path.join(here,f),b);
const gate=read('paifang.svg').replace(/^[^>]*>/,'').replace(/<\/svg>\s*$/,'');
const phone='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512">'+
  '<defs><linearGradient id="jade" x1="0" y1="0" x2=".6" y2="1"><stop stop-color="#226351"/><stop offset="1" stop-color="#0a3029"/></linearGradient></defs>'+
  '<rect width="100" height="100" fill="url(#jade)"/><circle cx="66" cy="24" r="6.3" fill="#f4be76"/>'+
  '<g transform="translate(50 30) scale(.91 1.02)" fill="#fff6dd">'+gate+'</g>'+
  '<path fill="#d3a464" d="M25 75h50l-25 1.85zM37 79.5h26L50 81z"/></svg>';
const small=read('site-icon.svg');
async function raster(svg,n){
  return sharp(Buffer.from(svg),{density:288}).resize(n,n).png({compressionLevel:9}).toBuffer();
}
(async()=>{
 write('app-mark.svg',phone);
 for(const w of [180,192,512])write(w===180?'apple-touch-icon.png':'wushan-'+w+'.png',await raster(phone,w));
 const sizes=[16,32,48],buf=Buffer.alloc(6+sizes.length*16),parts=[buf];
 buf.writeUInt16LE(1,2);buf.writeUInt16LE(sizes.length,4);
 let offset=buf.length;
 for(const [i,n]of sizes.entries()){
   const data=await raster(small,n),at=6+i*16;
   buf[at]=buf[at+1]=n;buf.writeUInt16LE(1,at+4);buf.writeUInt16LE(32,at+6);
   buf.writeUInt32LE(data.length,at+8);buf.writeUInt32LE(offset,at+12);
   parts.push(data);offset+=data.length;
   if(n===32)write('favicon-32.png',data);
 }
 write('favicon.ico',Buffer.concat(parts));
})().catch(e=>{console.error(e);process.exitCode=1});
