// SPDX-License-Identifier: MIT
import {before,test} from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const load=createRequire(import.meta.url)

before(()=>load('../command/src/testSimulation.cjs').prepare())
test('command / map anchors, frame stalls and proportional zoom',()=>{
  load('../command/src/verifyZoom.cjs')
})
test('command / crowded route retries, manual priority and emergency exits',()=>{
  load('../command/src/verifyFootRetry13.cjs')
})
test('command / campus orders, sector handover and scoring locks',()=>{
  load('../command/src/verifyContinuity13.cjs')
})
test('command / command hierarchy and own-team visibility',()=>{
  load('../command/src/verifyCommand13.cjs')
})
test('command / worker stalls, stale replies and actual timeouts',()=>{
  load('../command/src/verifyWorker13.cjs')
})
test('command / shared tickets, sector time bank and contested final objective',()=>{
  load('../command/src/verifyQuickBalance13.cjs')
})

test('command / mounted terrain, connected deployments, matching saves and stale layers',()=>{
  return load('../command/src/verifyGrade13.cjs')
})

test('command / smooth camera travel and persistent soldier appearance',()=>{
  return load('../command/src/verifyCameraContinuity.cjs')
})

test('command / prime audio silently, retry on interaction and release on exit',()=>{
  load('../command/src/verifyAudioStartup.cjs')
})

test('command / hand the regional shader scheduler back to the campus',()=>{
  const {guardSiteLinks}=load('../command/src/warm.js')
  const prime=async()=>{},sites={prime},view={landscape:{sites}}
  const release=guardSiteLinks(view)
  assert.equal(sites.prime,undefined)
  release()
  assert.equal(sites.prime,prime)
  assert.equal(guardSiteLinks({...view,software:true}),undefined)
  assert.equal(sites.prime,prime)
  const again=guardSiteLinks(view)
  const newer=async()=>{}
  sites.prime=newer
  again()
  assert.equal(sites.prime,newer)
  assert.equal(guardSiteLinks({}),undefined)
})
