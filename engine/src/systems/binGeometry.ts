// SPDX-License-Identifier: MIT
// Metres from the centre of the bin. Inset the crossbar so fingers can
// wrap over it without entering the previous bin's rear contact pads.
export const binHandle={y:.517,z:-.271,radius:.018,tieX:.19} as const
export const binFloorDepth=.444

// The visual shell sits a little below the conservative towing envelope.
// A rider's shoe datum and camera must turn about the same axle as the mesh.
export function binDrop({pitch,roll}:{pitch:number;roll:number}){
  const a=Math.abs(pitch)
  return (.102*Math.cos(a)+.126*Math.sin(a)-.101)*Math.cos(roll)+.006*Math.abs(Math.sin(roll))
}
