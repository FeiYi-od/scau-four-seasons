// SPDX-License-Identifier: GPL-3.0-only
import {Engine} from '@sports/core/engine.js'
import {InputManager,KEY_LABELS} from '@sports/core/input.js'
import {preloadCharacterModel} from '@sports/core/stickman.js'
import {Audio} from '@sports/core/audio.js'
import {DEFAULT} from '@sports/core/save.js'
import {Crowd} from '@sports/core/crowd.js'
import {Hud} from '@sports/ui/hud.js'
import {TouchControls,isTouchDevice} from '@sports/ui/touch-controls.js'
import {LocalSession} from '@sports/game/session.js'
import {SPORTS} from '@sports/sports/registry.js'
import {charById,TOUR} from '@sports/sim/characters.js'
import {addInterior,bindPanel} from './interior.js'
export {isTouchDevice}
export const extra={}
const virtual=['bowling','soccer','sword']
export const about='本地扩展使用 stick-sports 的对战和人物，门厅活动台的三个趣味挑战为虚拟项目。'

export function createApp(stage,hudRoot,pause,controls,message,indoor){
  const engine=new Engine(stage,'mid')
  const audio=new Audio()
  audio.setVolumes(.76,.25,.42,.31)
  const hud=new Hud(hudRoot,engine)
  hud.hide()
  const save={data:DEFAULT()}
  audio.announcer.onCaption=(text,priority)=>hud.paCaption(text,priority)
  const app={engine,input:new InputManager(),audio,hud,save,ui:{showPause:pause},session:null,
       controlHint:(s,n)=>controls(s,n,true),toast:message}
  app.touchControls=new TouchControls(app)
  engine.indoor=indoor
  return app
}

export function clearKeys(input){
  input.keys.clear()
  input.pressedOnce.clear()
  input.tapped.clear()
  input.clearTouch()
}

let athlete
function prepare(){
  if(!athlete)athlete=preloadCharacterModel('data:model/gltf-binary;base64,'+document.getElementById('athlete').textContent.trim())
  return athlete
}

function release(app){
  app.touchControls.deactivate()
  app.audio.setCrowd(0)
  app.audio.stopMusic()
}

function populate(scene,parent,model,visit,app,sport){
  const root=addInterior(model,visit.room,scene,parent,app.engine,sport,sport)
  const seats=[]
  if(visit.room==='main'){
    for(const layer of ['fixed','retractable']){
      const rows=visit.r.layers[layer]
      for(let i=0;i<rows.length;i++){
        const [type,,key,x,y,z,a]=rows[i]
        if(type==='@'&&key.startsWith('seat.')&&(i*37%47)<(model.edition==='web'?3:9))
          seats.push({x,y:z+.398,z:-y,ry:a})
      }
    }
  }
  const crowd=new Crowd(seats,{seed:16})
  root.add(crowd.group)
  return crowd
}

async function match({app,sport,visit,model,local,opponent,options,key,matchResult}){
  await prepare()
  const n=options.doubles===1||SPORTS[sport].teamSize?4:2
  const players=Array.from({length:n},(_,i)=>{
    const ch=i===0?app.save.data.profile:charById(TOUR[sport][(i+1)%5])
    const human=i<local
    return {name:i===0?(local===2?'P1':'我'):i===1&&local===2?'P2':ch.name,look:ch.look,stats:ch.stats,
      control:human?'human':'ai',slot:human?i:-1,aiLevel:opponent,assist:human&&opponent<=2,
      beginner:human&&opponent===1}
  })
  app.session=new LocalSession(app,{sport,players,options,title:virtual.includes(sport)?'趣味挑战':model.rooms[key].name,onEnd:matchResult})
  await app.session.start()
  if(visit.room==='main'&&!virtual.includes(sport))bindPanel(app.session)
  app.touchControls.activate(sport)
}

export const competition={SPORTS,KEY_LABELS,virtual,prepare,release,populate,match}
