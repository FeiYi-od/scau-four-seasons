// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {World} from './world'

type Hit={id:string;y:number}
type Site={key:string;bottom:number;top:number;ring:[number,number][]}

// Closed wall courses in the signed contact survey (metres, rounded to
// contact precision). Neither the render bounds nor a roof projection is
// sufficient: they also cover the gate lane, porches and open repair bay.
export const sealedCourses:readonly Site[]=[
  {key:'house15',bottom:-4.96,top:12.30,ring:[
    [-748.65,94.54],[-745.38,94.58],[-745.38,95.23],[-716.32,95.58],
    [-716.29,93.69],[-712.47,93.74],[-712.36,84.03],[-716.18,83.98],
    [-716.16,82.35],[-745.23,82.01],[-745.23,82.66],[-748.50,82.62]]},
  {key:'sanjiao89',bottom:.30,top:3.64,ring:[
    [-286.23,89.32],[-286.09,94.37],[-282.98,94.28],[-283.12,89.24]]},
  {key:'piaoxiang73',bottom:-20.25,top:-16.14,ring:[
    [1395.92,339.36],[1398.17,339.36],[1398.17,342.57],[1395.92,342.57]]},
  {key:'heishan90',bottom:-5.42,top:-2.66,ring:[
    [-217.61,479.60],[-217.66,475.50],[-220.36,475.54],[-220.31,479.64]]},
  // Only the foundation below the first storey. The doors, stairs
  // and lower exits have authored walking supports of their own.
  {key:'heyuan77',bottom:-19.84,top:-14.86,ring:[
    [922.95,-403.70],[991.63,-366.13],[991.46,-346.57],[982.48,-333.93],
    [965.64,-324.31],[930.19,-327.53],[928.42,-334.62],[922.87,-337.54],
    [919.51,-344.77],[922.59,-352.22],[929.45,-355.82],[929.65,-363.63],
    [921.11,-364.61],[920.87,-384.11],[912.27,-384.49]]}
]

export function enclosedArrival(w:World,[x,,z]:Vec,hit:Hit|undefined){
  const s=w.physics.stream?.data
  if(!s||!hit)return
  for(const {key,ring,bottom,top} of sealedCourses){
    if(hit.y<bottom||hit.y>=top)continue
    if(!hit.id.startsWith('surface.ground.')&&
       (key==='heyuan77'||!hit.id.startsWith('surface.five-'+key+'-floor.')))continue
    let inside=false
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const [a,b]=ring[i],[c,d]=ring[j]
      if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))inside=!inside
    }
    if(!inside)continue
    const site=w.defs.get('district.'+key),dest=w.defs.get('district.'+key+'.arrival')
    if(site?.view?.asset!==key||!dest?.anchor?.travel)continue
    if(s.levels(x,z).some(h=>h.id.startsWith('surface.five-'+key+'-floor.')&&h.y>=top-.01))return dest
  }
}

// Do not mistake a former roof for a buried ground save. Only a measured
// old roof elevation at the same XZ can select the signed replacement.
export function revisedRoof(w:World,id:string,[x,y,z]:Vec,ignore:string[]):Vec|undefined{
  const house=id==='district.house15.arrival',hall=id==='district.heyuan77.arrival'
  if(!house&&!hall)return
  const heights=house?[12.28,12.79,15.57]:[-3.70]
  if(!heights.some(h=>Math.abs(y-h)<.05))return
  const p=w.physics,levels=p.stream?.data.levels(x,z)
  const name=house?'surface.five-house15-floor.':'surface.five-heyuan77-floor.'
  for(const floor of levels??[]){
    if(!floor.id.startsWith(name)||(house?floor.y<12.4:Math.abs(floor.y+.16)>.03))continue
    const at:Vec=[x,floor.y+.015,z]
    if(p.support(at,.06,.09,ignore)?.id===floor.id&&!p.standBlocker(at,ignore)&&!p.waterAt(at))return at
  }
}
