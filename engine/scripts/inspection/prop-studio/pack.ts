// SPDX-License-Identifier: MIT
// Only the hand-held primitives in gamekit's public _item contract reach the
// renderer. Other pack sections are data carried through for the next author.
import {z} from 'zod'
import {PackSchema,type Entity,type Pack} from '../../../src/content/schema'

export const byteLimit=256*1024
const schema=PackSchema.pick({schema:true,id:true,map:true,title:true,requires:true,entities:true,rules:true,actions:true,apps:true})
const sections={entities:128,requires:64,rules:64,actions:32,apps:8}
const range=(lo:number,hi:number)=>z.number().min(lo).max(hi)
const shared={
  mode:z.literal('dynamic'),mass:range(.15,3),friction:range(.1,2).optional(),
  restitution:range(0,.85).optional(),surface:z.enum(['rubber','wood']).optional()
}
const base=PackSchema.shape.entities.element.pick({id:true,name:true,p:true})
const color=z.string().regex(/^#[0-9a-fA-F]{6}$/).optional()
const item=z.union([
  base.extend({
    body:z.strictObject({...shared,shape:z.literal('ball'),radius:range(.07,.16)}),
    view:z.strictObject({kind:z.literal('sphere'),color}),
    grip:z.strictObject({reach:range(.38,.60)})
  }),
  base.extend({
    body:z.strictObject({...shared,shape:z.literal('box'),size:z.tuple([range(.18,.48),range(.18,.40),range(.18,.42)])}),
    view:z.strictObject({kind:z.enum(['crate','box']),color}),
    grip:z.strictObject({reach:range(.45,.65)}),yaw:range(-Math.PI,Math.PI).optional()
  }).refine(e=>e.view.kind!=='crate'||e.body.size[0]>=.25)
])

function fail(msg:string):never{throw Error(msg)}
export const limitMessage='每个 JSON 文件最多 256 KiB'
const fits=(s:string)=>new TextEncoder().encode(s).length<=byteLimit
const plain=(s:string)=>s===s.trim()&&/^[\p{L}\p{N} .,\-_!?·，。！？、—“”（）]+$/u.test(s)&&!/[a-z0-9]\.[a-z]/i.test(s)

// JSON.parse validates syntax first. Scan the original tokens as well, since
// JSON.parse alone silently keeps the last occurrence of a duplicate member.
function readObject(source:string){
  if(!fits(source))fail(limitMessage)
  let value
  try{value=JSON.parse(source)}catch{fail('无法解析文件，请选择 UTF-8 编码的 JSON 玩法包')}
  const stack:Set<string>[]=[]
  let count=0
  for(const token of source.matchAll(/"(?:[^"\\]|\\.)*"(?:\s*:)?|[\[\]{}]|[^\s,:"[\]{}]+/g)){
    if(++count>48000)fail('玩法包内容过多，请拆分后再试')
    const t=token[0]
    if(t==='{'||t==='['){
      if(stack.length>=20)fail('JSON 嵌套过深')
      stack.push(new Set())
    }else if(t==='}'||t===']')stack.pop()
    else if(t.endsWith(':')){
      const key=JSON.parse(t.slice(0,-1)),keys=stack.at(-1)!
      if(keys.has(key))fail('JSON 中有重复字段')
      if(['__proto__','prototype','constructor'].includes(key))fail('JSON 中含有保留字段')
      keys.add(key)
    }
  }
  if(!value||typeof value!=='object'||Array.isArray(value))fail('请选择完整的 JSON 玩法包')
  for(const [k,n] of Object.entries(sections)){
    const rows=value[k]
    if(rows!==undefined&&(!Array.isArray(rows)||rows.length>n))fail(k+' 应为不超过 '+n+' 项的数组')
  }
  return value
}

export function readPack(source:string){
  const raw=readObject(source)
  const parsed=schema.safeParse(raw)
  if(!parsed.success)fail('玩法包格式有误，请检查 schema、ID、实体和规则')
  // Keep the original values for export. Parsing can trim string fields.
  const pack=raw as Pack
  if(!plain(pack.title))fail('玩法包标题只能使用普通文字')
  const identifiers=new Set<string>()
  for(const row of [...pack.entities,...pack.actions??[],...pack.rules??[],...pack.apps??[]]){
    if(!row.id.startsWith(pack.id+'.')||identifiers.has(row.id))fail('请检查包内 ID 的前缀和唯一性')
    identifiers.add(row.id)
  }
  const indices:number[]=[]
  pack.entities.forEach((e,i)=>{
    if(!plain(e.name))fail('物件名称只能使用普通文字')
    if(!e.grip&&e.body?.mode!=='dynamic'){
      if(e.body?.surface)fail('只有可拿道具可以指定表面材质')
      if(!e.seat&&!e.anchor&&!e.zone)fail('仅支持可拿道具，以及包内的长椅、地点和区域')
      return
    }
    if(!item.safeParse(e).success)fail('第 '+(i+1)+' 个实体不符合可拿道具的形状、尺寸或参数范围')
    indices.push(i)
  })
  if(!indices.length)fail('没有可预览的道具，请选择含球或箱子的玩法包')
  if(indices.length>16)fail('每包最多预览 16 件可拿道具')
  return {pack,indices}
}

export function exportPack(pack:Pack){
  let text=JSON.stringify(pack,null,2)+'\n'
  if(!fits(text))text=JSON.stringify(pack)
  readPack(text)
  return text
}

export function paint(e:Entity){
  return e.view!.color??(e.view!.kind==='crate'?'#BC7443':e.view!.kind==='box'?'#687D75':
    e.body!.surface==='rubber'?'#73AD46':'#FFFFFF')
}
