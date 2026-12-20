// SPDX-License-Identifier: MIT
// Capability-specific inputs are linked only for a campus build. If those
// optional files aren't installed, the rest of the project still typechecks.
// Keep the ambient fallback local to these five files, never to *.json.
declare module '*/content/venues/arena.json' {
  type Vec=import('../content/schema').Vec
  const arena:{
    name:string
    boxes:Array<{id:string;center:Vec;size:Vec}>
    spawns:Record<string,{position:Vec;target:Vec}>
    doors:Array<{id:string;triggerCenter:Vec;triggerSize:Vec;leaves:Array<{
      node:string;closed:Vec;centerOffset:Vec;size:Vec;slide:Vec
    }>}>
    hoops:Array<{id:string;center:Vec;radius:number;tube:number;towardCourt:Vec}>
    paths:Record<string,Vec[]>
  }
  export default arena
}
declare module '*/content/vehicles/blue.json' {
  type Vec=import('../content/schema').Vec
  const bike:{
    name:string;box:{size:Vec};frontHub:Vec;rearHub:Vec;steeringPivot:Vec
    seat:Vec;wheelRadius:number;axleLength:number;steeringAxis:Vec
    parts:import('./tyres').Wheels['parts']
  }
  export default bike
}
declare module '*/content/venues/grounds.json' {
  const grounds:{boxes:import('../view/grounds/shape').GroundsBox[]}
  export default grounds
}
declare module '*/content/packs/campus.paths.json' {
  const paths:{entities:import('../content/schema').Entity[]}
  export default paths
}
declare module '*/content/vehicles/parking.json' {
  const parking:{vehicles:Array<{p:number[]}>;parking:string[];noRide:string[]}
  export default parking
}
