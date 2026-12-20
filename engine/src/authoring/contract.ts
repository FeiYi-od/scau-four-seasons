// SPDX-License-Identifier: MIT
// Dependency-free validation shared with the browser.
export class EditError extends Error {
  constructor(readonly code:string,readonly detail:Record<string,unknown>={}){super(code)}
}
export function ensure(condition:unknown,code:string,detail:Record<string,unknown>={}):asserts condition{
  if(!condition)throw new EditError(code,detail)
}
export function fields(obj:unknown,names:string[]):asserts obj is Record<string,unknown>{
  ensure(obj && typeof obj==='object' && !Array.isArray(obj),'invalid-object')
  const extra=Object.keys(obj).filter(k=>!names.includes(k))
  ensure(!extra.length,'extra-field',{extra})
}
export const isKey=(key:unknown):key is string=>typeof key==='string'&&key.length<=100&&
  /^[a-z][a-zA-Z0-9_-]*(?:\.[a-zA-Z0-9_-]+)*$/.test(key)&&
  !key.split('.').some(x=>['constructor','prototype','__proto__'].includes(x))

export const runLimits=Object.freeze({steps:10000,commands:10000,ticks:162000,interval:18000})
export const limits=Object.freeze({steps:128,commands:128,perTick:256,ticks:1800,expect:32,events:1024,assertions:16,path:8})
