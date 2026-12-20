// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {SubtitleChannel,clipKey,type Subtitle} from '../src/ui/subtitles'
import type {Social} from '../src/systems/community/state'

test('subtitles / one visible utterance, no UI strings or frame-by-frame repetition',()=>{
  const events=new EventTarget(),stream=new SubtitleChannel(events)
  const lines:(Subtitle|null)[]=[]
  events.addEventListener('wushan:subtitle',e=>lines.push((e as CustomEvent).detail))
  assert.equal(stream.current,null)
  for(let t=5;t<200;t++)stream.show('town.lin','林澈','等一下。','dialogue',21,t)
  assert.equal(lines.length,1)
  assert(Object.isFrozen(lines[0]))
  assert.equal(lines[0]!.clip,clipKey('town.lin','等一下。'))
  assert.notEqual(lines[0]!.clip,clipKey('town.yang','等一下。'))
  stream.show('town.lin','林澈','等一下。','dialogue',22,202)
  const s={intro:{cause:9}} as Social
  stream.goal(s,{phase:'cover',label:'找一根柱子'},203)
  stream.goal(s,{who:'player',phase:'signal',speaker:'我',label:'到位！'},204)
  stream.goal(s,{who:'town.lin',phase:'signal',action:'use',speaker:'林澈',label:'按 E'},205)
  stream.goal(s,{who:'town.lin',phase:'receive',speaker:'林澈',label:'接着。'},206)
  stream.clear();stream.clear()
  assert.deepEqual(lines.map(v=>v?.cause??null),[21,22,null,9,null])
})
