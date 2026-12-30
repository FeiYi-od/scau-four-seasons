// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Presence} from '../src/ui/presence'

test('vehicle UI follows boarding by default and honours the saved display and map switches',t=>{
  const key='wushan.controls.guide',map='wushan.controls.minimap'
  const stored=new Map([[map,'off']])
  const storage={getItem:(k:string)=>stored.get(k)??null,setItem:(k:string,v:string)=>stored.set(k,v)}
  for(const [name,value] of Object.entries({window:new EventTarget(),localStorage:storage})){
    const before=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>{if(before)Object.defineProperty(globalThis,name,before);else Reflect.deleteProperty(globalThis,name)})
  }
  for(const touch of [false,true]){
    stored.delete(key)
    const classes=new Set<string>()
    const root=Object.assign(new EventTarget(),{classList:{
      toggle:(k:string,on:boolean)=>on?classes.add(k):classes.delete(k),
      add:(k:string)=>classes.add(k),remove:(k:string)=>classes.delete(k)
    }}) as unknown as HTMLElement
    const presence=new Presence(root,touch)
    assert(classes.has('immersive'))
    assert(presence.ride(true))
    assert(!classes.has('immersive')&&!classes.has('resting'))
    presence.fade()
    assert(!classes.has('resting'))
    assert(!presence.ride(true))
    assert(presence.ride(false))
    assert(classes.has('immersive'))
    assert(!presence.minimap&&!stored.has(key))
    for(const guide of ['on','off']){
      stored.set(key,guide)
      const chosen=new Presence(root,touch)
      assert(!chosen.ride(true)&&!chosen.ride(false))
      assert.equal(chosen.guided,guide==='on')
      assert.equal(classes.has('immersive'),guide==='off')
    }
    stored.delete(key)
    const current=new Presence(root,touch)
    current.ride(true);current.toggle()
    current.ride(false);current.ride(true)
    assert(!current.guided)
    assert.equal(stored.get(key),'off')
    assert.equal(stored.get(map),'off')
  }
})
