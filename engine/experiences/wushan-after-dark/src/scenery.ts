import {Matrix4} from 'three'

// The lakeside parking exhibit has no moving parts. The native LOD still
// chooses parked cars and scooters for each camera, including mirrors.
// Only their world transforms can be reused. Drivable vehicles, passengers
// and every other scene child continue through the complete native update.
export function sceneryTransforms(parked,terrain){
 const last=new Matrix4(),ground=new Matrix4()
 let parkingReady=false,terrainReady=false
 return child=>{
   if(child===parked){
     child.updateWorldMatrix(false,false)
     if(parkingReady&&last.equals(child.matrixWorld))return
     for(const node of child.children)node.updateMatrixWorld(true)
     last.copy(child.matrixWorld)
     parkingReady=true
   }else if(child===terrain){
     child.updateWorldMatrix(false,false)
     const moved=!terrainReady||!ground.equals(child.matrixWorld)
     for(const node of child.children){
       // Static chunks are attached with updateMatrix() already called.
       // Uploads, reparenting under a moved stage and edited transforms
       // must all propagate. Skip only clean, immutable leaf transforms.
       if(moved||node.matrixAutoUpdate||node.matrixWorldNeedsUpdate||
         node.children.length||node.userData.chunk===undefined)node.updateMatrixWorld(true)
     }
     ground.copy(child.matrixWorld)
     terrainReady=true
   }else child.updateMatrixWorld(true)
 }
}
