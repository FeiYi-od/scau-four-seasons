// SPDX-License-Identifier: MIT
// Optional *transport* filter over an inflated contact file. Never changes the
// canonical gzip, atlas identity, page order, or the bytes consumed by physics.
// The caller verifies the wire archive before bounded inflation, then checks
// the byte length and SHA-256 of the restored file. No schema bypass here:
// SurfaceData / ContactLayers still parse the exact original header and body.
//
// WCT1, LE u32: magic, end of original JSON header, grid columns, grid cells,
// first page byte, page count, elevation table count, then [runs,faces] per
// table and [faces] per page. This tiny plan avoids parsing untrusted JSON and
// permits checking the complete allocation budget before writing any output.
// Then: opaque prefix with optional grid predictor, X/Y/Z streams in vertex
// order, and for each elevation table its gap-coded spans and height stream.
const magic=0x31544357,base=28,block=4096
export const maxContactWireBytes=32*1024*1024
function check(ok:unknown):asserts ok{
  if(!ok)throw Error('Invalid or unsupported contact transport')
}
function uint(v:number,max:number,min=0){
  check(Number.isSafeInteger(v)&&v>=min&&v<=max)
  return v
}
type Table=[number,number]
type Plan={header:number;cols:number;cells:number;start:number;pages:number[]|Uint32Array;tables:Table[]}
function sizeOf(pages:number,tables:number){return base+4*pages+8*tables}
function budget(plan:Plan,bytes:number){
  const {header,cols,cells,start,pages,tables}=plan
  uint(bytes,maxContactWireBytes,4)
  uint(header,Math.min(bytes,8000004),4)
  uint(cells,Math.floor((bytes-header)/2))
  uint(cols,cells,cells?1:0)
  uint(start,bytes,header+2*cells)
  check(cells?cells%cols===0&&!tables.length:!cols&&start===header)
  uint(pages.length,cells?100000:40000)
  check(cells||pages.length||tables.length)
  check(!tables.length||tables.length===2)
  let points=0,total=start
  for(const count of pages)points+=3*uint(count,1000000,1)
  total+=points*6
  for(const [runs,faces] of tables){
    uint(faces,4000000)
    uint(runs,Math.min(500000,faces))
    total+=8*runs+6*faces
  }
  check(total===bytes)
  return points
}

// Compiler only. Refuse unfamiliar layouts; the caller can keep serving the
// unmodified source, including future extensions with new trailing sections.
function describe(raw:Uint8Array,data:DataView):Plan{
  const header=uint(data.getUint32(0,true)+4,Math.min(raw.length,8000004),4)
  const h=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(raw.subarray(4,header)))
  check(h?.schema===1&&Array.isArray(h.pages)&&h.pages.length<=100000)
  const pages=h.pages.map((r:unknown)=>{check(Array.isArray(r));return r[3]})
  let cols=0,cells=0,start=header
  const tables:Table[]=[]
  if(h.step!==undefined){
    check(!h.elevation&&typeof h.step==='number'&&h.step>0&&typeof h.width==='number'&&typeof h.height==='number')
    cols=uint(h.width/h.step+1,raw.length,2)
    const rows=uint(h.height/h.step+1,raw.length,2)
    cells=cols*rows
    start+=2*cells+Math.ceil(cells/8)+Math.ceil((cols-1)*(rows-1)/8)+12*uint(h.trees,999999)
  }else if(h.elevation){
    check(h.elevation.schema===1)
    for(const t of [h.elevation.mesh,h.elevation.contact]){
      check(Array.isArray(t)&&t.length===2)
      tables.push([t[0],t[1]])
    }
  }
  return {header,cols,cells,start,pages,tables}
}

export function encodeContactWire(raw:Uint8Array):Uint8Array<ArrayBuffer>{
  uint(raw.length,maxContactWireBytes,4)
  const data=new DataView(raw.buffer,raw.byteOffset,raw.byteLength)
  const plan=describe(raw,data),points=budget(plan,raw.length)
  const {header,cols,cells,start,pages,tables}=plan
  const offset=sizeOf(pages.length,tables.length)
  // Worst case one escape per scalar, each with two payload bytes.
  const capacity=offset+4*(3+tables.length)+start+Math.ceil((raw.length-start)*1.5)
  const out=new Uint8Array(Math.min(capacity,maxContactWireBytes)),view=new DataView(out.buffer)
  function put(at:number,v:number){view.setUint32(at,v,true)}
  check(offset+start<=out.length)
  const fields=[magic,header,cols,cells,start,pages.length,tables.length]
  fields.forEach((n,i)=>put(4*i,n))
  tables.forEach(([runs,faces],i)=>{put(base+8*i,runs);put(base+8*i+4,faces)})
  pages.forEach((n,i)=>put(base+8*tables.length+4*i,n))
  out.set(raw.subarray(0,start),offset)
  // Input already contains row differences. Predict vertically, still in
  // modulo-16-bit arithmetic. Nothing is quantized or reconstructed as float.
  for(let i=0;i<cells;i++){
    const j=header+i,x=raw[j]|raw[j+cells]<<8
    const up=i<cols?0:raw[j-cols]|raw[j-cols+cells]<<8
    const d=(x-up)<<16>>16,z=(d<<1)^(d>>15)
    out[offset+j]=z;out[offset+j+cells]=z>>>8
  }
  let pos=offset+start
  const recent=new Uint32Array(65536)
  function lane(a:Uint16Array){
    check(pos+4+a.length<=out.length)
    const at=pos;pos+=4
    recent.fill(0)
    let prev=0,escapes=0
    for(let i=0;i<a.length;i++){
      const x=a[i],ref=i+1-recent[x],d=(x-prev)<<16>>16,z=(d<<1)^(d>>15)
      // 1..8 copy a recent sample. 9..255 encode a small signed delta.
      // 0 escapes to two split byte lanes, reusing the consumed input prefix.
      if(recent[x]&&ref<=8)out[pos++]=ref
      else if(z<247)out[pos++]=z+9
      else {out[pos++]=0;a[escapes++]=d}
      recent[x]=i+1;prev=x
    }
    check(pos+2*escapes<=out.length)
    put(at,escapes)
    for(let i=0;i<escapes;i++){
      out[pos+i]=a[i];out[pos+escapes+i]=a[i]>>>8
    }
    pos+=2*escapes
  }
  const samples=new Uint16Array(Math.max(points,...tables.map(t=>3*t[1])))
  for(let axis=0;axis<3;axis++){
    let src=start,j=0
    for(const n of pages){
      for(let i=0;i<n;i++)for(let vertex=0;vertex<3;vertex++){
        const k=src+(6*vertex+2*axis)*n+i
        samples[j++]=raw[k]|raw[k+n]<<8
      }
      src+=18*n
    }
    lane(samples.subarray(0,points))
  }
  let src=start+6*points
  for(const [runs,faces] of tables){
    check(pos+8*runs<=out.length)
    let prev=0
    for(let i=0;i<runs;i++,src+=8){
      const first=data.getUint32(src,true),gap=first-prev
      prev=first+data.getUint16(src+4,true)
      for(let j=0;j<8;j++)out[pos+j*runs+i]=j<4?gap>>>(8*j):raw[src+j]
    }
    pos+=8*runs
    for(let i=0;i<faces*3;i++,src+=2)samples[i]=data.getUint16(src,true)
    lane(samples.subarray(0,3*faces))
  }
  return out.slice(0,pos)
}

type Lane={tokens:number;low:number;high:number}
const staged=-1 // control bytes occupy the low byte of their final plane
function layout(view:DataView){
  check(view.getUint32(0,true)===magic)
  const count=uint(view.getUint32(20,true),view.getUint32(12,true)?100000:40000)
  const nt=uint(view.getUint32(24,true),2)
  return {count,nt,offset:sizeOf(count,nt)}
}
function readPlan(input:Uint8Array,restoredBytes:number,filteredBytes:number){
  uint(input.length,maxContactWireBytes,base)
  uint(restoredBytes,maxContactWireBytes,4)
  const view=new DataView(input.buffer,input.byteOffset,input.byteLength)
  const get=(at:number)=>view.getUint32(at,true)
  const {count,nt,offset}=layout(view)
  const header=get(4),cols=get(8),cells=get(12),start=get(16)
  check(header>=4&&offset+4<=input.length&&get(offset)+4===header&&offset+start<=filteredBytes)
  const tables:Table[]=[]
  for(let i=0;i<nt;i++)tables.push([get(base+8*i),get(base+8*i+4)])
  const pages=new Uint32Array(count)
  for(let i=0;i<count;i++)pages[i]=get(base+nt*8+4*i)
  const points=budget({header,cols,cells,start,pages,tables},restoredBytes)
  // Even a frame with no literals needs one control byte per sample.
  const samples=3*points+tables.reduce((n,t)=>n+3*t[1],0)
  const minimum=offset+start+samples+4*(3+nt)+tables.reduce((n,t)=>n+8*t[0],0)
  const extra=filteredBytes-minimum
  check(extra>=0&&extra<=2*samples&&extra%2===0)
  return {offset,header,cols,cells,start,pages,tables,points}
}
// Only the first eight references need inspection. All later codes 1..8
// have sufficient history, including across page or chunk boundaries.
function history(input:Uint8Array,tokens:number,len:number,prior=0){
  for(let i=0;i<Math.min(8,len);i++){
    const code=input[tokens+i]
    check(code>8||code<=i+prior)
  }
}
export function decodeContactWire(input:Uint8Array,restoredBytes:number):Uint8Array<ArrayBuffer>{
  const {offset,header,cols,cells,start,pages,tables,points}=readPlan(input,restoredBytes,input.length)
  const view=new DataView(input.buffer,input.byteOffset,input.byteLength)
  let pos=offset+start
  function lane(len:number):Lane{
    check(pos+4+len<=input.length)
    const n=uint(view.getUint32(pos,true),len),tokens=pos+4,low=tokens+len,high=low+n
    pos=high+n
    check(pos<=input.length)
    history(input,tokens,len)
    return {tokens,low,high}
  }
  const axes=[lane(points),lane(points),lane(points)]
  const heights=tables.map(([runs,faces])=>{
    const spans=pos
    pos+=runs*8
    return {spans,runs,faces,...lane(3*faces)}
  })
  check(pos===input.length)
  const raw=new Uint8Array(restoredBytes)
  raw.set(input.subarray(offset,offset+start))
  if(cells)restoreGrid(raw,header,cells,cols)
  const tmp=new Uint16Array(3*block+8)
  for(let a=0;a<3;a++)restoreAxis(input,raw,start,pages,a,axes[a],tmp)
  let dst=start+6*points
  for(const slab of heights){
    restoreSpans(input,raw,dst,slab.spans,slab.runs)
    dst+=8*slab.runs
    restoreHeights(input,raw,dst,slab.faces,input,slab)
    dst+=6*slab.faces
  }
  return raw
}

function restoreGrid(raw:Uint8Array,header:number,cells:number,cols:number){
  for(let i=0;i<cells;i++){
    const j=i+header,z=raw[j]|raw[j+cells]<<8
    const up=i<cols?0:raw[j-cols]|raw[j-cols+cells]<<8
    const x=up+((z>>>1)^-(z&1))
    raw[j]=x;raw[j+cells]=x>>>8
  }
}

function restoreAxis(input:Uint8Array,raw:Uint8Array,start:number,pages:Uint32Array,axis:number,lane:Lane,tmp:Uint16Array){
  // 24 KiB of scratch, including the history tail across pages. The original
  // file stores the 18 component bytes of each triangle in separate planes.
  const {tokens,low,high}=lane
  let src=tokens,lo=low,hi=high,prev=0,dst=start
  for(const n of pages){
    for(let j=0;j<n;j+=block){
      const end=8+3*Math.min(block,n-j)
      if(tokens===staged){
        for(let k=8,p=dst+2*axis*n+j;k<end;k+=3,p++){
          tmp[k]=raw[p];tmp[k+1]=raw[p+6*n];tmp[k+2]=raw[p+12*n]
        }
      }
      for(let k=8;k<end;k++){
        const code=tokens===staged?tmp[k]:input[src++],z=code-9
        if(code>8)prev=(prev+((z>>>1)^-(z&1)))&65535
        else if(code)prev=tmp[k-code]
        else {check(lo<high);prev=(prev+(input[lo++]|input[hi++]<<8))&65535}
        tmp[k]=prev
      }
      let p=dst+2*axis*n+j
      for(let k=8;k<end;k+=3,p++){
        let v=tmp[k];raw[p]=v;raw[p+n]=v>>>8
        v=tmp[k+1];raw[p+6*n]=v;raw[p+7*n]=v>>>8
        v=tmp[k+2];raw[p+12*n]=v;raw[p+13*n]=v>>>8
      }
      tmp.copyWithin(0,end-8,end)
    }
    dst+=18*n
  }
  check(lo===high)
}

function restoreSpans(input:Uint8Array,raw:Uint8Array,dst:number,spans:number,runs:number){
  let first=0
  for(let j=spans;j<spans+runs;j++){
    first+=input[j]|input[j+runs]<<8|input[j+2*runs]<<16|input[j+3*runs]<<24
    raw[dst++]=first;raw[dst++]=first>>>8;raw[dst++]=first>>>16;raw[dst++]=first>>>24
    const len=input[j+4*runs]|input[j+5*runs]<<8
    raw[dst++]=len;raw[dst++]=len>>>8
    raw[dst++]=input[j+6*runs];raw[dst++]=input[j+7*runs]
    first+=len
  }
}
function restoreHeights(input:Uint8Array,raw:Uint8Array,dst:number,faces:number,codes:Uint8Array,lane:Lane){
  const {tokens,low,high}=lane
  let lo=low,hi=high,prev=0
  for(let i=0;i<3*faces;i++){
    const code=codes[tokens+i],z=code-9
    if(code>8)prev=(prev+((z>>>1)^-(z&1)))&65535
    else if(code){const at=dst-2*code;prev=raw[at]|raw[at+1]<<8}
    else {check(lo<high);prev=(prev+(input[lo++]|input[hi++]<<8))&65535}
    raw[dst++]=prev;raw[dst++]=prev>>>8
  }
  check(lo===high)
}

// Streaming alternative. The caller supplies the SHA-verified, inflated WCT1
// stream, plus its trusted length and the authenticated output length.
export async function streamContactWire(stream:ReadableStream<Uint8Array>,filteredBytes:number,restoredBytes:number){
  const reader=stream.getReader()
  let pending:Uint8Array=new Uint8Array(0),remaining=filteredBytes
  async function fill(out:Uint8Array){
    check(out.length<=remaining)
    let i=0
    while(i<out.length){
      if(!pending.length){
        const {done,value}=await reader.read()
        check(!done&&value.length>0&&value.length<=remaining)
        pending=value
      }
      const n=Math.min(pending.length,out.length-i)
      out.set(pending.subarray(0,n),i)
      pending=pending.subarray(n)
      remaining-=n;i+=n
    }
  }
  try{
    uint(filteredBytes,maxContactWireBytes,base)
    uint(restoredBytes,maxContactWireBytes,4)
    const first=new Uint8Array(base),view=new DataView(first.buffer)
    await fill(first)
    const {offset}=layout(view)
    check(offset+4<=filteredBytes)
    const prefix=new Uint8Array(offset+4)
    prefix.set(first)
    await fill(prefix.subarray(base))
    const {header,cols,cells,start,pages,tables,points}=readPlan(prefix,restoredBytes,filteredBytes)
    const raw=new Uint8Array(restoredBytes)
    raw.set(prefix.subarray(offset))
    await fill(raw.subarray(4,start))
    if(cells)restoreGrid(raw,header,cells,cols)
    // Fail back to the original archive if a future page, escape table or
    // span block exceeds this fixed scratch budget. No growth by file size.
    const tmp=new Uint16Array(3*block+8)
    const workspace=new Uint8Array(Math.min(filteredBytes,(tables.length?2:1)*1024*1024))
    const word=first.subarray(0,4)
    for(let axis=0;axis<3;axis++){
      await fill(word)
      const n=uint(view.getUint32(0,true),points)
      check(2*n<=workspace.length)
      // Place a batch of complete pages into the low planes of this axis.
      // restoreAxis reads them back in 4096-triangle blocks before overwriting.
      let pos=start,prior=0
      for(let i=0;i<pages.length;){
        let batch=0,end=i
        while(end<pages.length&&batch+3*pages[end]<=workspace.length)batch+=3*pages[end++]
        check(batch>0)
        await fill(workspace.subarray(0,batch))
        if(prior<8)history(workspace,0,batch,prior)
        prior+=batch
        let j=0
        for(;i<end;i++){
          const count=pages[i]
          for(let k=0,p=pos+2*axis*count;k<count;k++,p++){
            raw[p]=workspace[j++];raw[p+6*count]=workspace[j++];raw[p+12*count]=workspace[j++]
          }
          pos+=18*count
        }
      }
      await fill(workspace.subarray(0,n*2))
      restoreAxis(workspace,raw,start,pages,axis,{tokens:staged,low:0,high:n},tmp)
    }
    let dst=start+6*points
    for(const [runs,faces] of tables){
      check(runs*8<=workspace.length)
      await fill(workspace.subarray(0,runs*8))
      restoreSpans(workspace,raw,dst,0,runs)
      dst+=runs*8
      await fill(word)
      const count=3*faces,n=uint(view.getUint32(0,true),count)
      check(n*2<=workspace.length)
      // Stage N control bytes at [N,2N) inside the destination. The two
      // decoded bytes for i stop at 2i+1 < N+i+1, so never erase unread codes.
      const tokens=dst+count
      await fill(raw.subarray(tokens,tokens+count))
      history(raw,tokens,count)
      await fill(workspace.subarray(0,n*2))
      restoreHeights(workspace,raw,dst,faces,raw,{tokens,low:0,high:n})
      dst+=2*count
    }
    check(!remaining&&(await reader.read()).done)
    return raw
  }catch(error){
    await reader.cancel().catch(()=>{})
    throw error
  }finally{reader.releaseLock()}
}

// Blob.stream() can feed megabytes to a decompressor in one write. Keep
// input batches small and let downstream reads apply backpressure. The caller
// owns the verified compressed bytes and keeps them immutable until EOF.
export function contactWireStream(packet:Uint8Array){
  uint(packet.length,8*1024*1024,1)
  const buffer=packet.buffer
  check(buffer instanceof ArrayBuffer)
  const bytes=new Uint8Array(buffer,packet.byteOffset,packet.byteLength)
  let offset=0
  return new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(ctrl){
      const part=bytes.subarray(offset,offset+8192)
      offset+=part.length
      ctrl.enqueue(part)
      if(offset===bytes.length)ctrl.close()
    }
  }).pipeThrough(new DecompressionStream('gzip'))
}
