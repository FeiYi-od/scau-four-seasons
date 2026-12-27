// SPDX-License-Identifier: MIT
// QA_OUT=... node --import tsx scripts/outing/items.mjs
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import * as inventory from '../../optional/inventory/inventory.ts'
import {picture,esc} from '../../optional/inventory/bagArt.ts'
import {catalogue} from '../../optional/breakout/profile.ts'
import {launch,cleanShot} from '../chrome.mjs'

const items=[...catalogue(inventory).values()],browser=await launch()
try{
  const p=await browser.newPage({viewport:{width:942,height:622},deviceScaleFactor:1,locale:'zh-CN'})
  const faults=[]
  p.on('console',m=>{if(m.type()==='error')faults.push(m.text())})
  p.on('pageerror',e=>faults.push(e.message))
  await p.setContent('<!doctype html><html lang="zh"><meta charset="utf-8"><style>'+
    'body{display:grid;grid-template-columns:repeat(10,1fr);gap:6px;background:#e8eee7;margin:13px}'+
    'div{display:grid;place-items:center;border-radius:10px;font:550 12px system-ui;background:#fff;color:#204031;height:94px}'+
    'svg{margin-top:4px;width:56px;height:56px}</style><body>'+
    items.map(item=>'<div>'+picture(item)+esc(item.name)+'</div>').join('')+'</body></html>')
  assert.equal(await p.locator('svg').count(),items.length)
  assert.deepEqual(await p.locator('svg').evaluateAll(list=>list.flatMap(svg=>{
    const {x,y,width,height}=svg.getBBox()
    return x<0||y<0||x+width>32||y+height>32||width<9||height<9?[{name:svg.parentNode.textContent,x,y,width,height}]:[]
  })),[])
  assert.deepEqual(faults,[])
  if(process.env.QA_OUT){
    mkdirSync(process.env.QA_OUT,{recursive:true})
    await cleanShot(p,join(process.env.QA_OUT,'illustrations.png'))
  }
  console.log(items.length,'inventory pictograms')
}finally{await browser.close()}
