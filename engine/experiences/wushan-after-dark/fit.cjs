// Only the story bundle is adapted. The upstream checkout stays read-only.
const fs=require('fs'),path=require('path')
module.exports=(ctx,engine,root)=>{
 ctx.onLoad({filter:/[/\\]src[/\\]view[/\\]avatar[/\\]strikeContact\.ts$/},()=>{
    let s=fs.readFileSync(path.join(engine,'src/view/avatar/strikeContact.ts'),'utf8')
    s=s.replace("const inset=m.kind==='kick'?", "const inset=id==='night.stranger'?(m.kind==='kick'?-.025:-.004):m.kind==='kick'?")
    return {loader:'ts',contents:s}
 })
 ctx.onResolve({filter:/^night-fit$/},()=>({path:path.join(root,'src/fit.ts')}))
 ctx.onLoad({filter:/[/\\]src[/\\]view[/\\]avatar\.ts$/},()=>{
   let s=fs.readFileSync(path.join(engine,'src/view/avatar.ts'),'utf8')
   function patch(a,b){if(!s.includes(a))throw Error('avatar mismatch '+a);s=s.replace(a,b)}
   patch('new Boarding(door,ride.cabin.steps,transfer,f.side??1)','coachStep(door,ride.cabin.steps,transfer,f.side??1)')
   patch('b.quaternion.copy(q(roll+.084*Math.min(1,lift*7),bearing,0))','b.quaternion.copy(q(roll+.084*Math.min(1,lift*7),bearing,0));if(boarding instanceof ShuttleStep)boarding.plant(b.quaternion,s)')
   patch('if(car)car.reach(wrist,reach)','if(car)car.reach(wrist,reach);if(boarding instanceof ShuttleStep)boarding.clearWheel(wrist,reach,s)')
   patch("const hold=rimWrist(rim,s,target,handle,dorsal,1-ease((travel-.789)/.211))", "const openingRatio=1-ease((travel-.789)/.211);const hold=rimWrist(rim,s,target,handle,dorsal,boarding instanceof ShuttleStep?ease((openingRatio-.48)/.52):openingRatio);if(boarding instanceof ShuttleStep)hold.release=openingRatio")
   patch('-.045-.211*ease(stage/.2)+.034*boarding.settle','boarding instanceof ShuttleStep?boarding.bend():-.045-.211*ease(stage/.2)+.034*boarding.settle')
   return {contents:"import {coachStep,ShuttleStep} from 'night-fit';\n"+s,loader:'ts'}
 })
}
