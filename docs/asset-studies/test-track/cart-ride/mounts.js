// SPDX-License-Identifier: GPL-3.0-only
// Empty attachment points for the enlarged virtual cart, Y up, local +Z forward.
import {Object3D} from 'three';
import {scale} from './motion.js';
export function mounts(group) {
  function mount(name,x,y,z){
    const node=new Object3D();
    node.name=name;
    node.position.set(x,y,z);
    group.add(node);
    return node;
  }
  return {
    seat:mount('Ride.Seat',0,.556*scale,-.098),
    eye:mount('Ride.Eye',0,1.602,-.168),
    push:mount('Ride.Push',0,0,-.425*scale-.489),
    left:mount('Ride.Grip.L',.168,.923*scale,-.425*scale),
    right:mount('Ride.Grip.R',-.168,.923*scale,-.425*scale)
  };
}
