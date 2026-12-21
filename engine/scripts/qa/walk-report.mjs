// SPDX-License-Identifier: MIT
// Use request starts, not completion times, so a transfer straddling the
// turnaround belongs to one leg only. Zero-byte cache hits remain visible.
const round=n=>Math.round(n*100)/100
const percent=(sorted,p)=>sorted[Math.max(0,Math.ceil(sorted.length*p)-1)]
const summary=values=>{
  const data=values.filter(Number.isFinite).sort((a,b)=>a-b)
  return data.length?{count:data.length,median:percent(data,.5),p95:percent(data,.95),max:data.at(-1)}:null
}

export function walkReport({initial,shots,bench,errors}){
  const span=(phase,at,end)=>{
    const during=t=>t>=at&&t<end
    const resources=bench.assets.filter(([,t])=>during(t))
    const ops=bench.ops.filter(([t])=>during(t))
    const count=k=>ops.filter(([,name])=>name===k).length
    const times=bench.frames.filter(([t,g])=>during(t)&&t-g>=at)
    const gaps=times.map(r=>r[1])
    const linked=ops.filter(([,k])=>k==='linkProgram')
    const frameIds=new Set()
    const submit=[]
    for(const r of times){
      if(frameIds.has(r[2]))continue
      frameIds.add(r[2])
      submit.push(r[3])
    }
    return {phase,ms:round(end-at),rafMs:summary(gaps),over25:gaps.filter(x=>x>25).length,
      over50:gaps.filter(x=>x>50).length,submitMs:summary(submit),
      longTasks:bench.long.filter(([t])=>during(t)).length,
      links:linked.length,compiles:count('compileShader'),bufferUploads:count('bufferData'),
      textureCalls:count('texImage2D')+count('texSubImage2D'),
      requests:resources.length,transfers:resources.filter(r=>r[3]>0).length,
      transferBytes:resources.reduce((n,r)=>n+r[3],0)}
  }
  let last=initial
  const legs=shots.map(s=>{
    const p=last.p,stats=span(s.phase,s.at,s.end)
    const travelled=Math.hypot(s.p[0]-p[0],s.p[2]-p[2])
    const row={...stats,p:s.p.map(round),displacement:round(travelled),
      readBytes:s.bytes-last.bytes,grounded:s.grounded,errors:s.errors}
    last=s
    return row
  })
  return {schema:1,software:initial.software,initial:span('start',0,bench.start),legs,errors}
}
