// SPDX-License-Identifier: MIT
// The coordinate frame and rendered overview come from 游历五山, engine/content/campus.
import * as T from 'three'
import chart from './chart.json'
export const sites=[
 ['图书馆',-495,12],['宁荫湖',-514,-284],['华山',-1023,-390],['西园',-1105,-443],
 ['六一运动场',-268,-612],['启林北',1199,-466],['启林南',886,-165],['泰山',905,480],
 ['紫荆桥',436,486],['华农牌坊',-135,552],['田家炳体育馆',-130,248],
 ...(chart.installed??[])
]
const V=T.Vector3, PI=Math.PI
export const route=new T.CatmullRomCurve3([
 [-530,138,178],[-726,143,-70],[-1090,134,-305],[-979,145,-590],[-635,157,-703],
 [-277,142,-630],[147,159,-685],[722,167,-682],[1126,150,-565],[1257,151,-224],
 [1103,140,206],[885,137,464],[553,144,491],[175,158,431],[-157,144,497]
].map(p=>new V(...p)),true,'catmullrom',.52)
route.arcLengthDivisions=1400
route.updateArcLengths()
export const tourLength=route.getLength()
export function closest(x,z){
 let best=Infinity,u=0
 for(let i=0;i<720;i++){const p=route.getPointAt(i/720),d=(p.x-x)**2+(p.z-z)**2;if(d<best){best=d;u=i/720}}
 return u
}
export function closestName(p){
 let best=1e9,name=''
 for(const [s,x,z] of sites){const d=(p.x-x)**2+(p.z-z)**2;if(d<best){best=d;name=s}}
 return name
}
export async function campus(parent,plate,raw){
 const b=new DataView(plate),a=b.getUint32(0,true)+4
 const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(plate,4,a-4)))
 const bitmap=await createImageBitmap(new Blob([plate.slice(a,a+meta.albedo)],{type:meta.mime}))
 const overview=new T.Texture(bitmap);overview.colorSpace=T.SRGBColorSpace
 overview.flipY=false;overview.needsUpdate=true;overview.anisotropy=8
 const [trees,faces]=new Uint32Array(raw,0,2),W=1601,H=993
 const heights=new Int16Array(raw,8,W*H)
 const forest=new Int16Array(raw,8+W*H*2,trees*6)
 const plane=new T.PlaneGeometry(3200,1984,800,496)
 plane.rotateX(-PI/2)
 const uv=plane.attributes.uv,points=plane.attributes.position
 for(let i=0;i<points.count;i++){
    points.setY(i,.01*heights[(i%801)*2+Math.floor(i/801)*2*W])
    uv.setY(i,1-uv.getY(i))
 }
 const lawn=new T.Mesh(plane,new T.MeshBasicMaterial({map:overview,color:0xffffff,toneMapped:false}))
 lawn.position.z=-160;parent.add(lawn)
 // Position and sRGB colour streams are transposed per triangle in the offline pack.
 const buf=new Uint8Array(raw,8+W*H*2+trees*12)
 const pts=new Float32Array(faces*9),colors=new Uint8Array(faces*9)
 const lut=Array.from({length:256},(_,i)=>Math.pow(i/255,2.15)*255)
 for(let j=0;j<9;j++){
    for(let k=0;k<faces;k++)pts[k*9+j]=((buf[k+2*j*faces]|buf[k+(2*j+1)*faces]<<8)<<16>>16)*.1
 }
 for(let i=0;i<faces;i++){
    const j=i*9,x=pts[j+3]-pts[j],y=pts[j+4]-pts[j+1],z=pts[j+5]-pts[j+2]
    const u=pts[j+6]-pts[j],v=pts[j+7]-pts[j+1],w=pts[j+8]-pts[j+2]
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
    const l=Math.sqrt(nx*nx+ny*ny+nz*nz)+.0001
    const sun=.68+.43*Math.max(0,(.5*nx+.73*ny+.467*nz)/l)+.12*Math.abs(ny/l)
    for(let c=0;c<3;c++){
       const color=lut[buf[(18+c)*faces+i]]*sun
       colors[j+c]=colors[j+c+3]=colors[j+c+6]=Math.min(255,color)
    }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(pts,3));geo.setAttribute('color',new T.BufferAttribute(colors,3,true))
 parent.add(new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false})))
 const canopy=new T.DodecahedronGeometry(1,0)
 const leaves=new T.InstancedMesh(canopy,new T.MeshLambertMaterial({flatShading:true}),trees)
 const trunks=new T.InstancedMesh(new T.CylinderGeometry(.16,.225,1,4,1,true),new T.MeshLambertMaterial({color:0x665443}),trees)
 const o=new T.Object3D(),color=new T.Color()
 for(let i=0;i<trees;i++){
    const j=i*6,h=forest[j+4]*.01,r=forest[j+3]*.009
    o.position.set(forest[j]*.1,forest[j+1]*.01+.72*h,forest[j+2]*.1)
    o.rotation.set(i*.02,i*.51,i*.035);o.scale.set(r,.36*h,r*.96);o.updateMatrix();leaves.setMatrixAt(i,o.matrix)
    color.setHex([0x526f30,0x759748,0x486a3c,0x5a7e32,0x32634b,0x7a9647,0x659457,0x739f3d,0x536f2c][forest[j+5]%9])
    color.multiplyScalar(.77+.23*Math.sin(i*26.328));leaves.setColorAt(i,color)
    o.rotation.set(0,0,0);o.position.y-=h*.45;o.scale.set(1,h*.71,1);o.updateMatrix();trunks.setMatrixAt(i,o.matrix)
 }
 parent.add(leaves,trunks)
 // Sky dome and low-contrast haze beyond the edge of the surveyed terrain.
 const sky=new T.Mesh(new T.SphereGeometry(86500,36,22),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
    vertexShader:'varying vec3 eye;void main(){eye=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 eye;
    void main(){
      vec3 d=normalize(eye);
      float t=smoothstep(-.12,.75,d.y);
      vec3 c=mix(vec3(.738,.842,.891),vec3(.085,.344,.674),pow(t,.55));
      c+=vec3(.54,.4,.21)*pow(max(0.,dot(d,normalize(vec3(.5,.69,.46)))),19.);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`}))
 parent.add(sky)

 // The second layer records campus elevations including roofs and vegetation.
 const tile=await createImageBitmap(new Blob([plate.slice(a+meta.albedo)],{type:'image/png'}))
 const c=document.createElement('canvas');c.width=tile.width;c.height=tile.height
 const ctx=c.getContext('2d');ctx.drawImage(tile,0,0)
 const pixels=ctx.getImageData(0,0,c.width,c.height).data
 tile.close()
 function surface(x,z){
    const ix=T.MathUtils.clamp(Math.floor((x+1600)*c.width/3200),0,c.width-1)
    const iz=T.MathUtils.clamp(Math.floor((z+1152)*c.height/1984),0,c.height-1)
    return pixels[4*(iz*c.width+ix)]/1.62-40
 }
 // Reuse the actual flight mesh and instance matrices. The overview height
 // image includes treetops and roofs and is unsuitable for wheel contact.
 return {bitmap,sky,surface,solids:{buildings:pts,trees:[leaves,trunks],lawn:plane}}
}
