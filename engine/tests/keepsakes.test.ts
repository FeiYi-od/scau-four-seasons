// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Keepsakes} from '../src/view/keepsakes'

const first={id:'arena.walk',at:1},other={id:'arena.basket',at:2}

test('Keepsakes / delayed frames expire individually, cancellation and deletion are selective',async t=>{
  const book=new Keepsakes('campus')
  let now=0
  t.mock.method(Date,'now',()=>now)
  book.request([first])
  now=900;book.request([other])
  now=1001;assert.ok(book.pending)
  await book.forget(other.id,other.at)
  assert.equal(book.pending,false)
  book.request([first,other]);book.request([])
  assert.equal(book.pending,false)
})

test('Keepsakes / one centred draw per frame, no writes for bad JPEGs or unavailable storage',async t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'indexedDB')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'indexedDB',old);else Reflect.deleteProperty(globalThis,'indexedDB')})
  let opens=0
  Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:{open(){opens++;throw Error('disabled')}}})
  const book=new Keepsakes('campus'),draws:number[][]=[]
  const ctx={drawImage(_:unknown,...coords:number[]){draws.push(coords)}}
  const out={getContext:()=>ctx,toBlob(done:BlobCallback){done(new Blob([new Uint8Array(256*1024+1)],{type:'image/jpeg'}))}}
  const frame={width:2400,height:1000,ownerDocument:{createElement:()=>out}} as unknown as HTMLCanvasElement
  book.request([first]);book.request([other]);book.capture(frame);book.capture(frame)
  assert.deepEqual(draws,[[200,0,2000,1000,0,0,768,384]])
  assert.equal(book.pending,false)
  assert.equal(await book.get(first.id,first.at),undefined)
  assert.equal(opens,1)
  frame.width=360;frame.height=780
  out.toBlob=()=>{throw Error('tainted')}
  book.request([other]);book.capture(frame)
  assert.deepEqual(draws[1],[0,378,360,180,0,0,360,180])
  await book.forget(other.id,other.at)
  assert.equal(opens,2)
})

// KEEPSAKES_BROWSER=1 node --import tsx --test tests/keepsakes.test.ts
test('Keepsakes / real JPEG, first frame wins, durable keys, bounded storage and deletion',
  {skip:process.env.KEEPSAKES_BROWSER!=='1',timeout:30000},async()=>{
    const {build}=await import('esbuild')
    const {launch}=await import(new URL('../scripts/chrome.mjs',import.meta.url).href)
    const browser:import('playwright-core').Browser=await launch()
    try{
      const context=await browser.newContext({offline:true,serviceWorkers:'block'})
      await context.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}))
      const bundle=await build({entryPoints:['src/view/keepsakes.ts'],bundle:true,write:false,format:'iife',globalName:'photos'})
      await context.addInitScript({content:bundle.outputFiles[0].text+'\nwindow.photos=photos'})
      const page=await context.newPage()
      const errors:string[]=[]
      page.on('pageerror',e=>errors.push(e.message))
      await page.goto('http://127.0.0.1/keepsakes')
      const shot=await page.evaluate(async()=>{
        const Book=(window as any).photos.Keepsakes as typeof Keepsakes
        const book=new Book('campus'),c=document.createElement('canvas')
        c.width=1600;c.height=900
        const ctx=c.getContext('2d')!
        ctx.fillStyle='#ff0000';ctx.fillRect(0,0,c.width,c.height)
        book.request([{id:'a',at:100},{id:'b',at:100}]);book.capture(c)
        const remove=book.forget('b',100)
        ctx.fillStyle='#0000ff';ctx.fillRect(0,0,c.width,c.height)
        book.request([{id:'a',at:100},{id:'a',at:101}]);book.capture(c)
        await remove
        const blob=(await book.get('a',100))!,image=await createImageBitmap(blob)
        ctx.drawImage(image,0,0)
        return [image.width,image.height,ctx.getImageData(300,200,1,1).data[0]>240,blob.type,
          blob.size>0&&blob.size<=256*1024,!!await book.get('b',100),!!await new Book('other').get('a',100)]
      })
      assert.deepEqual(shot,[768,384,true,'image/jpeg',true,false,false])
      await page.reload()
      assert.deepEqual(await page.evaluate(async()=>{
        const book:Keepsakes=new (window as any).photos.Keepsakes('campus')
        const keys=[!!await book.get('a',100),!!await book.get('a',101),!!await book.get('a',102)]
        book.request(Array.from({length:31},(_,i)=>({id:'n'+i,at:102+i})))
        book.capture(document.createElement('canvas'))
        keys.push(!!await book.get('a',100),!!await book.get('a',101),!!await book.get('n30',132))
        const erase=IDBObjectStore.prototype.delete
        IDBObjectStore.prototype.delete=function(key){
          const request=erase.call(this,key)
          this.transaction.abort()
          return request
        }
        await book.forget('a',101)
        IDBObjectStore.prototype.delete=erase
        keys.push(!!await book.get('a',101))
        const previous=Object.getOwnPropertyDescriptor(window,'indexedDB')
        Object.defineProperty(window,'indexedDB',{configurable:true,get(){throw new DOMException('disabled','SecurityError')}})
        book.request([{id:'blocked',at:200}]);book.capture(document.createElement('canvas'))
        keys.push(!!await book.get('a',101))
        await book.forget('a',101)
        if(previous)Object.defineProperty(window,'indexedDB',previous)
        else Reflect.deleteProperty(window,'indexedDB')
        keys.push(!!await book.get('a',101),!!await book.get('blocked',200))
        await book.forget('a',101)
        keys.push(!!await book.get('a',101),!!await book.get('n30',132))
        return keys
      }),[true,true,false,false,true,true,true,false,true,false,false,true])
      assert.deepEqual(errors,[])
    }finally{await browser.close()}
  })
