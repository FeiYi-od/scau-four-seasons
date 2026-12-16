// SPDX-License-Identifier: MIT
// Entry of the bundled gym client. The campus page keeps ownership of the
// document; the gym builds a shadow tree so its ids and styles stay private.
import base from './base.css'
import styles from './arena.css'
import {boot} from './app.js'

const markup=`
<div id="stage"></div>
<div id="hud" class="hidden"></div>
<div id="toast"></div>
<main id="visit" class="ws" hidden></main>
<div id="matchbar" class="ws" hidden></div>
<section id="swim" class="ws" hidden></section>
<section id="training" class="ws" hidden></section>
<dialog id="sheet" class="ws" aria-labelledby="sheetTitle"></dialog>
<div id="loader" class="ws" role="status">
  <div class="emblem"><i></i><i></i><i></i></div>
  <div>五山运动场</div>
  <small id="status">正在打开综合体育馆</small>
</div>
<template id="notices"></template>`

// data: {indoor, shell} gzip buffers from the campus loader, plus notices HTML.
// hooks.leave() hands the page back to the campus.
export function open(root,data,hooks){
  const template=document.createElement('template')
  template.innerHTML=markup
  root.append(template.content)
  const style=document.createElement('style')
  style.textContent=base+'\n'+styles
  root.append(style)
  return boot(root,data,hooks)
}
