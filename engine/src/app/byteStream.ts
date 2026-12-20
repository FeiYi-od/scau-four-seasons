// SPDX-License-Identifier: MIT
// The trusted directory supplies the limit. Never size buffers from network
// headers or let an overlong decoder stream materialise a larger file.
export async function exactStream(stream:ReadableStream<Uint8Array>,length:number){
  if(!Number.isSafeInteger(length)||length<=0||length>32*1024*1024)throw Error('Invalid stream budget')
  const reader=stream.getReader(),out=new Uint8Array(length)
  let offset=0
  try{
    for(;;){
      const step=await reader.read()
      if(step.done)break
      if(offset+step.value.length>length)throw Error('Overlong stream')
      out.set(step.value,offset)
      offset+=step.value.length
    }
    if(offset!==length)throw Error('Incomplete stream')
    return out
  }catch(error){
    void reader.cancel().catch(()=>{})
    throw error
  }finally{reader.releaseLock()}
}
