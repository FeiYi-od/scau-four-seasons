// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {spawn,spawnSync} from 'node:child_process'
import {once} from 'node:events'
import {cpSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'

test('staged previews use the staged files on loopback with an independent port',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'wushan-preview-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  mkdirSync(join(dir,'scripts'))
  cpSync('scripts/serve.mjs',join(dir,'scripts/serve.mjs'))
  const entry='scripts/serve.mjs'
  const opts={cwd:dir,env:{...process.env,PORT:'0',HOST:'ignored.invalid'}}
  for(const root of ['dist','local/preview']){
    mkdirSync(join(dir,root),{recursive:true})
    writeFileSync(join(dir,root,'index.html'),root)
  }
  const conflict=spawnSync(process.execPath,[entry,'--staged','--cloud'],{...opts,timeout:4000})
  assert.match(String(conflict.stderr),/Local preview cannot be used/)
  const child=spawn(process.execPath,[entry,'--staged'],opts)
  try{
    const [msg]=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('preview exited')})])
    const url=String(msg).match(/http:\/\/127\.0\.0\.1:[1-9]\d*\//)?.[0]
    assert.ok(url)
    assert.equal(await (await fetch(url)).text(),'local/preview')
  }finally{
    if(child.exitCode===null){
      const done=once(child,'exit')
      child.kill()
      await done
    }
  }
})
