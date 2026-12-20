// SPDX-License-Identifier: MIT
// Show measured, confirmed walls only. Do not infer missing partitions,
// infer rooms or draw the unprobed parts of a building as empty space.
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {HEIGHT} from '../../../src/kernel/protocol'
import type {Vec} from '../../../src/content/schema'
import type {Tap} from '../../qa/support-tracks'
import {local,type Result,type Site} from './audit'
import type {prove} from './reproduce'

const dir=process.env.QA_OUT??'local/inspection/walls'
const read=(name:string)=>JSON.parse(readFileSync(resolve(dir,name+'.json'),'utf8'))
type Point=[number,number]
type Proof={id:string}&NonNullable<ReturnType<typeof prove>>
type Walk={name:string;proofs:Proof[]}
const report:{version:string;source:string;walks:Walk[];hz:number}=read('report')
const source:{sites:Site[];source:string}=read('source')
const audit:{rows:Result[];version:string}=read('audit')
if(source.source!==report.source||report.version!==audit.version)throw Error('Mixed evidence')
const site=source.sites.find(s=>s.id==='hs')!,map=site.nav
const ink='#182f38',secondary='#50656c',field='#e1ecec',brick='#bc4833',trail='#047359',air='#8b5f14'
let svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 888" width="1440" height="888" role="img" aria-labelledby="title desc">'
svg+='<title id="title">华山 13 栋 · 墙体和实走轨迹</title><desc id="desc">同一份按键回放的局部平面轨迹。砖红色只标记几何与轨迹已复核的穿越面。</desc>'
svg+='<style>text{font-family:"PingFang SC","Microsoft YaHei",sans-serif;fill:'+ink+'}.code{font-family:Menlo,Consolas,monospace}</style>'
const num=(x:number)=>+x.toFixed(2)
const xy=([x,y]:Point)=>num(x)+','+num(y)
function label(x:number,y:number,str:string,size=18,color=ink,anchor='start',weight=500,mono=false){
  svg+='<text x="'+num(x)+'" y="'+num(y)+'" text-anchor="'+anchor+'" font-weight="'+weight+'" font-size="'+size+'" style="fill:'+color+'" class="'+(mono?'code':'')+'">'+str+'</text>'
}
function line(a:Point,b:Point,color:string,width:number,dash=''){
  svg+='<polyline points="'+xy(a)+' '+xy(b)+'" stroke="'+color+'" stroke-width="'+num(width)+'" stroke-linecap="round" stroke-dasharray="'+(dash||'none')+'"/>'
}
function spot([x,y]:Point,size:number,color:string,ring='#fff'){
  svg+='<circle cx="'+num(x)+'" cy="'+num(y)+'" r="'+size+'" stroke-width="2.2" stroke="'+ring+'" fill="'+color+'"/>'
}
function rect(x:number,y:number,w:number,h:number,fill:string){
  svg+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'"/>'
}
rect(0,0,1440,888,'#fcfbf8')
label(52,67,'华山 13 栋 · 墙体与实走轨迹',36,ink,'start',700)
label(1388,63,'上游 '+report.source.slice(0,9)+'   /   场景 '+report.version.slice(0,9)+'   /   '+report.hz+' Hz',17,secondary,'end')
const legend=(x:number,s:string,c:string,w:number,dash='')=>{
  line([x,113],[x+34,113],c,w,dash)
  label(x+51,119,s,18)
}
legend(59,'已穿过的可见墙体',brick,10)
legend(346,'同高度的原始阻挡线',ink,8)
rect(649,103,40,20,field)
label(706,119,'该层导航地面')
legend(933,'接地轨迹',trail,5)
legend(1183,'离地后的平面投影',air,5,'6 7')
line([52,150],[1388,150],'#c7d6d3',1)

function plot(name:string,left:number,right:number,u:number,v:number,scale:number,start:number,stop:number){
  const fifth=name==='hs-5',walk=report.walks.find(w=>w.name===name)!,proofs=walk.proofs
  const taps:Tap[]=read(name+'.samples')
  if(proofs.length!==(fifth?1:3))throw Error('Evidence changed. Review the focus area before drawing.')
  const first=proofs[0],height=map.floors[first.probe.floor][1],slice=height+HEIGHT/2
  const top=224,bottom=708
  const pt=([x,y]:Point):Point=>[left+(x-u)*scale,bottom-(y-v)*scale]
  const pos=([x,,z]:Vec)=>pt(local([x,z],map.placement))
  label(left,198,fifth?'5F   楼梯尽端':'B1   连续三道隔墙',25,ink,'start',650)
  label(right,198,first.probe.name+'  /  Y '+first.probe.y.toFixed(3)+' m',17,secondary,'end',500,true)
  rect(left,top,right-left,bottom-top,'#f2f2ed')
  svg+='<clipPath id="'+name+'"><rect x="'+left+'" y="'+top+'" width="'+(right-left)+'" height="'+(bottom-top)+'"/></clipPath><g clip-path="url(#'+name+')">'
  for(const [,z,outer,holes] of map.floors)if(Math.abs(z-height)<.0001){
    const path=[outer,...holes].map(r=>'M'+r.map(p=>xy(pt(p))).join(' L')+' Z').join(' ')
    svg+='<path d="'+path+'" fill-rule="evenodd" fill="'+field+'" stroke="#b7cdcb" stroke-width="1"/>'
  }
  for(const [,a,b,c,d,lo,hi,r] of map.walls)if(lo<=slice&&slice<=hi)
    line(pt([a,b]),pt([c,d]),ink,2*r*scale)
  for(const p of proofs){
    const {panel}=audit.rows.find(r=>r.id===p.id)!
    const a=pt(local(panel.a,map.placement)),b=pt(local(panel.b,map.placement))
    const thick=panel.thickness*scale/map.placement.scale
    svg+='<polyline points="'+xy(a)+' '+xy(b)+'" stroke="'+brick+'" stroke-width="'+num(thick)+'"/>'
    const x=(a[0]+b[0])/2,y=Math.min(a[1],b[1])
    const t=p.entry.tick+'–'+p.exit.tick
    if(fifth){
      label(x+22,y-40,'穿过墙体',17,brick,'start',600)
      label(x+22,y-15,t,16,brick,'start',500,true)
      const w=map.walls.find(([id])=>id==='13w.5.outer1')!
      const tip=pt([w[3],w[4]])
      spot(tip,5,ink)
      label(tip[0]+26,tip[1]-79,'阻挡线终点',17,secondary)
      label(tip[0]+26,tip[1]-55,'V '+w[4],16,ink,'start',500,true)
      line(tip,[tip[0]+18,tip[1]-57],secondary,1.5)
    }else{
      label(x,y-55,'面 '+p.id.split('/').at(-1),17,brick,'middle',600)
      label(x,y-29,t,16,brick,'middle',500,true)
    }
  }
  const trace=taps.filter(t=>t.tick>=start&&t.tick<=stop)
  const vertices=(a:Tap[])=>a.map(q=>xy(pos(q.p))).join(' ')
  const lost=trace.findIndex(q=>q.air)
  const path=(list:Tap[],color:string,dash:string)=>{
    svg+='<polyline points="'+vertices(list)+'" fill="none" stroke="'+color+'" stroke-width="5" stroke-linecap="round" stroke-dasharray="'+dash+'"/>'
  }
  path(lost===-1?trace:trace.slice(0,lost+1),trail,'none')
  if(lost>=0)path(trace.slice(lost),air,'6 8')
  const a=pos(trace[0].p),b=pos(trace.at(-1)!.p)
  spot(a,6,trail);spot(b,6,lost<0?trail:air)
  label(a[0],a[1]+(fifth?-17:32),String(start),16,trail,'middle',500,true)
  label(b[0],b[1]+32,String(stop),16,lost<0?trail:air,'middle',500,true)
  const unit=fifth?1:2,length=scale*unit/map.placement.scale
  const origin=left+(fifth?26:74),baseline=bottom-(fifth?22:53)
  line([origin,baseline],[origin+length,baseline],secondary,3)
  label(origin+length+12,baseline+6,unit+' m',16,secondary)
  svg+='</g>'
  if(first.lost&&first.land){
    label(left,751,'tick '+first.lost.tick+' 离地，'+first.land.tick+' 落地。脚底从 '+first.before.p[1].toFixed(3)+' m 降至 '+first.land.p[1].toFixed(3)+' m。',17)
  }else{
    label(left,751,'按住 W，沿同一层连续穿过三处。三个标注均为进入、穿出墙面的 tick。',17)
  }
}
plot('hs-5',52,606,23.62,15.35,69,5325,5598)
plot('hs-b1',642,1388,60.45,15.30,39,1473,1911)
line([52,792],[1388,792],'#c7d6d3',1)
label(52,831,'局部平面，比例尺按场景米制。阻挡线取导航层高以上 0.88 m。红色仅列本次穿越的墙体，未标区域未作通行推断。',17,secondary)
label(52,861,'图中面号取上游提取网格的三角面序号。坐标使用 site-nav 原始局部轴，V 向上。实走路线和墙面均按同一变换投影。',16,secondary)
writeFileSync(resolve(dir,'plan.svg'),svg+'</svg>\n')
