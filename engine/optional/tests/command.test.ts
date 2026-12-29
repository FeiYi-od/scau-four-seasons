// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import {createRequire} from 'node:module'
const load=createRequire(import.meta.url)

// These same cases can also be run directly from the source directory.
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

test('command / campus grade follows the host before streaming, including obstacle vertices',()=>{
  load('../command/src/verifyGrade13.cjs')
})

test('command / smooth camera travel and persistent soldier appearance',()=>{
  return load('../command/src/verifyCameraContinuity.cjs')
})

test('command / prime audio silently, retry on interaction and release on exit',()=>{
  load('../command/src/verifyAudioStartup.cjs')
})
