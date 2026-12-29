// SPDX-License-Identifier: MIT
// Map data © OpenStreetMap contributors, https://www.openstreetmap.org/copyright.
// The plate must already be accepted by the host's overflight source check.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {crc32,deflateSync,gunzipSync,inflateSync} from 'node:zlib'
import {ShapeUtils,Vector2} from 'three'
import {plateHeader} from '../../../src/view/flightPlate.ts'

function shadowFootprints(plots,png){
 const w=png.readUInt32BE(16),h=png.readUInt32BE(20)
 if(!w||!h||w*h>2**24||png[24]!==8||png[25]!==0||png[28]!==0)throw Error('Unsupported campus height plate')
 const chunks=[];
 for(let i=8;i<png.length;){
  const n=png.readUInt32BE(i);
  if(png.toString('ascii',i+4,i+8)==='IDAT')chunks.push(png.subarray(i+8,i+8+n));
  i+=12+n;
 }
 const raw=inflateSync(Buffer.concat(chunks),{maxOutputLength:h*(w+1)}),image=new Uint8Array(w*h);
 for(let y=0,k=0,j=0;y<h;y++){
  const f=raw[k++];if(f>4)throw Error('Unknown height filter');
  for(let x=0;x<w;x++,j++){
    const a=x?image[j-1]:0,b=y?image[j-w]:0,c=x&&y?image[j-w-1]:0;
    const pa=Math.abs(b-c),pb=Math.abs(a-c),pc=Math.abs(a+b-2*c);
    const p=pa<=pb&&pa<=pc?a:pb<=pc?b:c;
    image[j]=(raw[k++]+(f===0?0:f===1?a:f===2?b:f===3?(a+b)>>1:p))&255;
  }
 }
 const W=3200/w,H=1984/h;
 function roof(poly,plot){
  const heights=[],all=poly.flat(),zs=all.map(p=>p[1]);
  const lo=Math.max(0,Math.floor((Math.min(...zs)+1152)/H)),hi=Math.min(h-1,Math.ceil((Math.max(...zs)+1152)/H));
  for(let j=lo;j<=hi;j++){
    const z=(j+.5)*H-1152,cuts=[];
    for(const ring of poly)for(let n=0;n<ring.length;n++){
      const [x,y]=ring[n],[X,Y]=ring[(n+1)%ring.length];
      if((y>z)!==(Y>z))cuts.push(x+(X-x)*(z-y)/(Y-y));
    }
    cuts.sort((a,b)=>a-b);
    for(let s=0;s+1<cuts.length;s+=2){
      const start=Math.max(0,Math.ceil((cuts[s]+1600)/W-.5)),end=Math.min(w,Math.ceil((cuts[s+1]+1600)/W-.5));
      for(let i=start;i<end;i++){
        const elevation=image[j*w+i]/1.62-40;
        if(elevation>plot.base+2.1)heights.push(elevation);
      }
    }
  }
  heights.sort((a,b)=>a-b);
  if(heights.length)return heights[Math.floor((heights.length-1)*.6)];
  if(Number(plot.floorsHint)>0)return plot.base+3.2*Number(plot.floorsHint)
  return null;
 }
 const packed=[];
 for(const plot of plots)for(const poly of plot.shape){
  const y=roof(poly,plot);
  if(!Number.isFinite(y))continue;
  const rings=poly.map(r=>r.map(([x,z])=>new Vector2(Math.round(x*10),Math.round(z*10))));
  const faces=ShapeUtils.triangulateShape(rings[0],rings.slice(1));
  if(!faces.length)continue;
  const pts=rings.flat();
  packed.push(Math.round(y*10),Math.round(plot.base*10),rings.length,faces.length,...rings.map(r=>r.length));
  for(const p of pts)packed.push(p.x,p.y);
  for(const t of faces)packed.push(...t);
 }
 return packed
}

// The host can intentionally omit overflight in a development or reduced
// build. Draw the current grade and roads, without reusing a stale aerial.
export function reliefPreview({w,h,H,cost},surface){
 const width=w-1,height=h-1,stride=1+3*width,pixels=Buffer.alloc(height*stride)
 for(let z=0;z<height;z++)for(let x=0;x<width;x++){
  const i=z*w+x,k=z*stride+3*x+1,c=cost[i]&63
  const r=Math.max(-32,Math.min(32,(H[i]-H[i+1]+H[i]-H[i+w])*.23))
  const water=!c&&surface.isWet(x+surface.shape.x,z+surface.shape.z)
  const rgb=water?[57,91,103]:!c?[86,101,80]:c<=22?[176,176,156]:[112,135,94]
  for(let j=0;j<3;j++)pixels[k+j]=rgb[j]+r
 }
 function chunk(name,data){
  const b=Buffer.alloc(12+data.length)
  b.writeUInt32BE(data.length,0);b.write(name,4);data.copy(b,8)
  b.writeUInt32BE(crc32(b.subarray(4,-4)),8+data.length)
  return b
 }
 const header=Buffer.alloc(13)
 header.writeUInt32BE(width,0);header.writeUInt32BE(height,4);header[8]=8;header[9]=2
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))])
}

export function artwork(plots,ref,D,surface){
 if(!ref)return {image:reliefPreview(D,surface),mime:'image/png',shadows:[],aerial:false}
 const file=readFileSync('public/campus/overflight.bin.gz')
 if(file.length!==ref.bytes||createHash('sha256').update(file).digest('hex')!==ref.sha256)
  throw Error('The aerial changed during the campus build')
 const raw=gunzipSync(file,{maxOutputLength:36*1024*1024})
 const {box,mime,start,split}=plateHeader(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length))
 if(box.join(',')!==[D.x0,D.z0,D.x1,D.z1].join(','))throw Error('Incompatible command aerial projection')
 return {image:raw.subarray(start,split),mime,shadows:shadowFootprints(plots,raw.subarray(split)),aerial:true}
}
