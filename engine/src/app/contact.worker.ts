// SPDX-License-Identifier: MIT
import {contactWireStream,streamContactWire} from '../content/contactWire'

// This worker processes one verified archive. It receives no URL or source code.
const send=(message:{ok:false}|{ok:true;raw:ArrayBuffer},ports:ArrayBuffer[]=[])=>
  (globalThis as unknown as {postMessage:(data:unknown,transfer:ArrayBuffer[])=>void}).postMessage(message,ports)
globalThis.onmessage=async({data}:{data:{bytes:ArrayBuffer;size:number;expanded:number}})=>{
  try{
    const stream=contactWireStream(new Uint8Array(data.bytes))
    const raw=(await streamContactWire(stream,data.expanded,data.size)).buffer
    send({ok:true,raw},[raw])
  }catch{send({ok:false})}
}
