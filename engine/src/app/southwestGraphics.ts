// SPDX-License-Identifier: MIT
// Passing the entire Three namespace to an external module keeps every
// renderer, helper and loader in even the smallest client.
export {
  Box3,BoxGeometry,BufferAttribute,BufferGeometry,CanvasTexture,Color,CylinderGeometry,
  DataTexture,DoubleSide,Float32BufferAttribute,Group,InstancedMesh,LOD,LinearFilter,
  LinearMipmapLinearFilter,Matrix4,Mesh,MeshBasicMaterial,MeshStandardMaterial,PlaneGeometry,
  RepeatWrapping,SRGBColorSpace,SphereGeometry,TorusGeometry,Vector3
} from 'three'
