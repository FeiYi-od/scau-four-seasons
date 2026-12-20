// SPDX-License-Identifier: MIT
import type {Entity,Vec} from './schema'

type Basket=NonNullable<NonNullable<Entity['ride']>['basket']>

// A sphere may sit proud of a shallow, flared rim. Its centre still needs
// to cross the opening to count as loaded. This is only a size check.
export const fitsBasket=(basket:Basket,radius:number)=>
  Math.max(...basket.rim)>=2*radius&&Math.min(...basket.rim)>1.55*radius

export function looseRadius(item?:Entity){
  const shape=item?.body
  if(shape?.mode==='dynamic'&&shape.shape==='ball')return shape.radius
}

// Devices have their own grip solver. Only a loose, two-handed parcel
// can be guided square to the steering frame and released from above.
export function parcelSize(item?:Entity){
  const b=item?.body
  if(b?.mode==='dynamic'&&b.shape==='box'&&item?.grip&&!item.grip.tool)return b.size
}
export function fitsParcel(b:Basket,[x,y,z]:Vec){
  // Allow four millimetres on each side at the narrow base. Keep the
  // centre of mass below the rim, even if the top sticks out.
  return x+.008<=b.base[0]&&z+.008<=b.base[1]&&y*.5+.004<=b.height
}
export function cargoDiameter(item?:Entity){
  const r=looseRadius(item)
  if(r!==undefined)return r*2
  const size=parcelSize(item)
  if(size)return Math.hypot(size[0],size[2])
}
export function basketPair(host?:Entity,item?:Entity){
  const basket=host?.ride?.basket,diameter=cargoDiameter(item)
  if(!host||!item||!basket||!diameter)return
  const size=parcelSize(item)
  if(size?!fitsParcel(basket,size):!fitsBasket(basket,diameter/2))return
  return {vehicle:host.id,item:item.id,diameter,rim:[...basket.rim]}
}
