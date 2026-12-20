// SPDX-License-Identifier: MIT
// Live animation plate. Every image is a new skinned pose, including the
// first frame of each direction. Drive the gallery with a virtual clock.
import assert from 'node:assert/strict'

const cuts=[
  ['cen',1,1,0,3.16,'招手',-.22,.24,.49,.57],
  ['lin',0,2,0,3.54,'指路',-.16,.32,.35,.41],
  ['qiao',1,3,0,4.46,'交谈',.32,-.19,.53,.64],
  ['cen',0,6,6,4.52,'起停',1.19,1.56,.01,.055],
  ['lin',1,6,0,2.67,'前进',1.49,.94,.17,.14],
  ['lin',1,6,1,2.67,'后退',1.48,1.82,.17,.14],
  ['qiao',0,6,2,1.97,'左移',.22,-.06,.105,.145],
  ['qiao',0,6,3,1.97,'右移',-.06,-.44,.145,.165],
  ['cen',1,6,4,2.56,'斜走',-.82,-1.32,.16,.11],
  ['lin',0,6,5,3.96,'转弯',.32,.63,.085,.11]
]

export async function motionSequence(page,fps,write,probe=false){
  await page.addStyleTag({content:`
    #names,#looks,footer,.top-actions,#credits{display:none!important}
    #stage{transform:translateX(6%)}header{top:6%;transform:scale(1.36);transform-origin:top left}
    #action-note{position:absolute;left:var(--edge);bottom:12%;color:#16352e;padding-left:3px}
    #action-note p{display:flex;align-items:center;gap:18px;margin:0;font-size:24px;letter-spacing:.085em;color:#35584e}
    #action-note small{font:20px Menlo,monospace;color:#a64727;letter-spacing:.025em}
    #action-note b{font:800 98px/1.32 'Songti SC',serif;letter-spacing:.05em}
    #action-note span{display:block;width:238px;height:3px;background:#1a463a24;margin-top:19px}
    #action-note i{background:#a44727;display:block;width:100%;height:3px;transform-origin:left}
    *{transition:none!important}
  `})
  await page.evaluate(()=>{
    const panel=document.createElement('section')
    panel.id='action-note'
    panel.innerHTML='<p><small></small><em style="font-style:normal"></em></p><b></b><span><i></i></span>'
    document.querySelector('main').append(panel)
    document.querySelector('.brand').lastChild.textContent='人物动作'
  })
  for(const [index,cut] of cuts.entries()){
    const [who,look,action,way,length,title,x,y,a,b]=cut
    await page.locator('[data-person="'+who+'"]').evaluate(el=>el.click())
    await page.waitForFunction(id=>window.fitting.inspect().id===id&&document.querySelector('#load').hidden,who)
    const pin=await page.evaluate(async({look,action,way,title,index})=>{
      document.activeElement?.blur()
      const f=window.fitting
      document.querySelector('[data-way="'+way+'"]').click()
      f.wear(look);f.seek(action,0)
      const note=document.querySelector('#action-note')
      note.querySelector('small').textContent=String(index+1).padStart(2,'0')
      note.querySelector('em').textContent=document.querySelector('#name').textContent+(action===6?' · 蹲行':'')
      note.querySelector('b').textContent=title
      await document.fonts.ready
      return f.inspect()
    },{look,action,way,title,index})
    const n=Math.round(length*fps)
    const frames=probe?[Math.round(n*.41)]:Array.from({length:n},(_,i)=>i)
    for(const i of frames){
      const k=i/(n-1),u=k*(.45+.55*k*(3-2*k))
      const ok=await page.evaluate(({dt,angle,close,k,pin,look,index,scrub})=>{
        const f=window.fitting
        if(scrub)f.seek(pin.action,scrub)
        else if(dt)f.advance(dt)
        f.view(angle,close,.028)
        document.querySelector('#action-note i').style.transform='scaleX('+k+')'
        const r=f.inspect()
        return r.head===pin.head&&r.skeleton===pin.skeleton&&r.direction===pin.direction&&r.active[look]&&r.pose.every(Number.isFinite)
      },{dt:i?1/fps:0,angle:x+(y-x)*u,close:a+(b-a)*u,k,look,index,pin,scrub:probe?i/fps:0})
      assert(ok)
      const still=probe||i===0||i===Math.round(n*.41)||i===n-1||i===Math.round(n*.68)
      await write(await page.screenshot({type:'jpeg',quality:96,animations:'disabled'}),still?String(index+1).padStart(2,'0')+'-'+who+'-'+i:undefined)
    }
    console.log(who,title,frames.length)
  }
}
