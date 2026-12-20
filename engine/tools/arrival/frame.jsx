// SPDX-License-Identifier: MIT
import React,{memo,useState,useRef,useLayoutEffect} from 'react'
import {registerRoot,Composition,useCurrentFrame,useVideoConfig,delayRender,continueRender,cancelRender,interpolate,AbsoluteFill} from 'remotion'
import {html,css} from './scene.js'

const plate={__html:html}
const Stage=memo(function Stage(){return <><style>{css+' #boot *,#boot *:before,#boot *:after{transition:none!important;animation-play-state:paused!important}'}</style><div dangerouslySetInnerHTML={plate}/></>})
function Arrival(){
  const f=useCurrentFrame(),{fps,durationInFrames}=useVideoConfig()
  const [loaded]=useState(()=>delayRender('Decode all illustration layers'))
  const ref=useRef(null)
  useLayoutEffect(()=>{
    let live=true
    Promise.all([...ref.current.querySelectorAll('img')].map(i=>i.decode())).then(()=>{
      if(live)requestAnimationFrame(()=>requestAnimationFrame(()=>{if(live)continueRender(loaded)}))
    },e=>{if(live)cancelRender(e)})
    return ()=>{live=false}
  },[loaded])
  useLayoutEffect(()=>{
    const root=ref.current.querySelector('#boot')
    if(!root.dataset.filtered){
      root.querySelector('.ws-title').style.setProperty('--logo','url("'+root.querySelector('h1 img').src+'")')
      for(const hero of root.querySelectorAll('.ws-hero'))hero.style.setProperty('--cut','url("'+hero.querySelector('img').src+'")')
      root.dataset.filtered='true'
    }
    const ms=f*1000/fps
    const span=6900
    const images=[...root.querySelectorAll('.ws-shot')]
    const take=Math.min(3,Math.floor(ms/span))
    const start=ms-take*span
    const cross=take===0?1:interpolate(start,[0,760],[0,1],{extrapolateRight:'clamp'})
    const mix=cross*cross*(3-2*cross)
    root.dataset.paint=String(take%2)
    images.forEach((box,i)=>{
      box.style.opacity=String(take===i?mix:take===i+1?1-mix:0)
    })
    const flash=root.querySelector('.ws-flash')
    flash.style.transform='translateX('+(-100+200*mix)+'%)'
    flash.style.opacity=String(Math.sin(mix*Math.PI)*.55)
    for(const animation of root.getAnimations({subtree:true})){
      const shot=images.indexOf(animation.effect?.target?.closest?.('.ws-shot'))
      animation.pause()
      animation.currentTime=animation.animationName==='ws-step'&&shot>=0?Math.max(0,ms-shot*span):ms
    }
    // Illustrative edit clock only. The playable build never imports this code.
    const v=Math.round(interpolate(f/durationInFrames,[0,.09,.35,.48,.56,.76,.86,.965,1],[0,11,35,41,62,76,92,100,100]))
    root.style.setProperty('--loaded',String(v/100))
    root.querySelector('span').textContent=v>=96?'准备出发':v>=82?'绘制街景':v>=14?'加载校园':'正在前往五山'
    root.querySelector('em').textContent=v+'%'
  },[f,fps,durationInFrames])
  return <AbsoluteFill ref={ref} style={{background:'#12292d'}}><Stage/></AbsoluteFill>
}
registerRoot(()=> <><Composition id="Wushan" component={Arrival} width={1600} height={900} fps={30} durationInFrames={813}/>
  <Composition id="WushanPocket" component={Arrival} width={390} height={844} fps={30} durationInFrames={813}/></>)
