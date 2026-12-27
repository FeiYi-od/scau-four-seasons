// SPDX-License-Identifier: MIT
// Read actual positions from the campus GLBs after prepare:movement.
// Sample from above. Isolated antennae, mirrors, spoiler ends and door
// handles are not broad enough to support a pair of feet.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {Raycaster,DoubleSide,Vector3} from 'three'

const where=process.argv[2]??'dist/worlds/campus'
const profile={}
const fleet=JSON.parse(readFileSync(join(where,'fleet/index.json'),'utf8'))
for(const m of [{id:'so7',kind:'car',length:4.99709,width:1.96304,height:1.45502},...fleet]){
 if(m.kind!=='car')continue
 const bytes=readFileSync(join(where,m.id==='so7'?'car.glb':'fleet/'+m.id+'.glb'))
 const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
 scene.updateMatrixWorld(true)
 const meshes=[]
 scene.traverse(o=>{
   if(!o.isMesh) return
   o.material.side=DoubleSide
   meshes.push(o)
 })
 const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))

 const n=Math.ceil(m.length/.075),width=m.width*.5
 const bands=[]
 for(let j=0;j<=n;j++){
   const z=(m.length-.14)*(j/n-.5)
   const row=[]
   for(let k=-9;k<=9;k++){
     const x=k*width/10
     ray.ray.origin.set(x,m.height+.2,z)
     const hit=ray.intersectObjects(meshes,false)[0]
     row.push(hit?.point.y??0)
   }
   // Aggregate the two shoe prints and outer shoulder. A single
   // protruding badge or roof rack cannot become the supporting plane.
   const sorted=row.slice(6,13).sort((a,b)=>a-b)
   const top=sorted[3]
   const edge=row.slice(2,5).concat(row.slice(-5,-2)).sort((a,b)=>a-b)[3]
   bands.push([z,top,Math.max(top-.054,Math.min(top+.067,edge||top))].map(v=>Math.round(v*1000)))
 }
 // The last few cm of a nose can be a nearly vertical lamp or bumper.
 // End the support at the tangent of the load-bearing panel. Keep its
 // front face blocking shins instead of building steps out of the trim.
 const strong=bands.slice(1,-1)
 if(m.id==='hsparcel42'){
   // Cab glass is too steep for shoes. Keep its abrupt rise intact.
   strong[0][1]=strong[0][2]=strong[1][1]
 }else{
   for(let k=1;k<=2;k++){
     for(const i of [k-1,strong.length-k]){
       const d=i<3?1:-1
       for(let j=1;j<=2;j++)strong[i][j]=Math.max(strong[i][j],strong[i+d][j]-36)
     }
   }
 }
 const quant=arr=>arr.map(v=>Math.round(v))
 const result=[]
 for(let i=0;i<strong.length;i++){
   const b=strong[i],a=strong[i-1]??b,c=strong[i+1]??b
   const row=quant(b.map((v,k)=>k===0||Math.max(Math.abs(v-a[k]),Math.abs(v-c[k]))>145?v:(v*2+a[k]+c[k])*.25))
   if(i<1||i===strong.length-1||i%2===0||Math.abs(a[1]-c[1])>125)result.push(row)
 }
 profile[m.id]={digest:createHash('sha256').update(bytes).digest('hex'),bands:result}
 console.log(m.id,result.length,'profiles / highest',Math.max(...result.map(r=>r[1])),'mm')
}
const path='next/data/vehicle-decks.json'
const json=JSON.stringify(profile,null,1).replace(/\[\s*(-?\d+),\s*(\d+),\s*(\d+)\s*\]/g,'[$1,$2,$3]')+'\n'
if(process.argv.includes('--check')){
 if(readFileSync(path,'utf8')!==json)throw Error('Changed vehicle geometry. Inspect and refresh deck profiles.')
}else writeFileSync(path,json)
