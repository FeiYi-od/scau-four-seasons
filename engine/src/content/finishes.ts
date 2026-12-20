// SPDX-License-Identifier: MIT
import {surfaces,type Surface} from './materials'
import {unpack} from './surface'

/** Each chart belongs to one or more *support surfaces*, never to the
 * listener. An elevated road, a crate and the ground below can occupy
 * exactly the same plan coordinates without sharing a sound. */
export type FinishChart={hosts:string[];x:number;z:number;step:number;cols:number;rows:number;
  palette:Surface[];blocks:number}
export type FinishHeader={schema:1;geometry:string;contact:string;charts:FinishChart[]}
type Loaded={chart:FinishChart;index:Uint32Array;ink:Uint8Array}

export class Finishes{
  private layers=new Map<string,Loaded>()
  constructor(bytes:Uint8Array,expected:{geometry:string;contact:string}){
    const {header:h,data}=unpack<FinishHeader>(bytes)
    if(h.schema!==1||h.geometry!==expected.geometry||h.contact!==expected.contact||
       !Array.isArray(h.charts)||!h.charts.length||h.charts.length>128)throw Error('Invalid finish source')
    let start=0
    for(const c of h.charts){
      const {x,z,step,cols,rows,blocks,palette,hosts}=c
      const tiles=cols*rows/256
      if(![x,z,step].every(Number.isFinite)||step<.02||step>5||
        ![cols,rows,blocks].every(n=>Number.isSafeInteger(n)&&n>0)||cols%16||rows%16||
        tiles>1e6||blocks>tiles||!Array.isArray(palette)||palette.length!==4||
        !palette.every(m=>surfaces.includes(m))||!Array.isArray(hosts)||!hosts.length||hosts.length>64||
        start+4*tiles+64*blocks>data.length)throw Error('Invalid finish chart')
      const view=new DataView(data.buffer,data.byteOffset+start,4*tiles)
      const index=new Uint32Array(tiles)
      for(let i=0;i<tiles;i++){
        const id=view.getUint32(i*4,true)
        if(id>=blocks)throw Error('Invalid finish block')
        index[i]=id
      }
      start+=4*tiles
      const ink=data.subarray(start,start+=64*blocks)
      for(const host of hosts){
        if(typeof host!=='string'||!/^([a-zA-Z0-9._-]{1,96}|surface\.[a-zA-Z0-9_-]+\.\*)$/.test(host)||this.layers.has(host))
          throw Error('Invalid finish host')
        this.layers.set(host,{chart:c,index,ink})
      }
    }
    if(start!==data.length)throw Error('Invalid finish length')
  }
  at(host:string,x:number,z:number):Surface|undefined{
    const layer=this.layers.get(host)??(host.startsWith('surface.')?
      this.layers.get(host.slice(0,host.indexOf('.',8))+'.*'):undefined)
    if(!layer)return
    const {chart:c,index,ink}=layer
    const i=Math.floor((x-c.x)/c.step),j=Math.floor((z-c.z)/c.step)
    if(!(i>=0&&i<c.cols&&j>=0&&j<c.rows))return
    const b=index[(j>>4)*(c.cols>>4)+(i>>4)]
    const word=ink[b*64+(j&15)*4+((i&15)>>2)]
    return c.palette[(word>>((i&3)*2))&3]
  }
}
