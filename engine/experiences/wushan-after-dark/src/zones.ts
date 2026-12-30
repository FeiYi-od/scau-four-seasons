// Campus trigger boxes are immutable, axis-aligned world coordinates.
// The index is a conservative broad phase. The engine still runs inBox
// and does the original event dispatch in source order, including at seams.
export function indexZones(zones){
 const cell=x=>Math.floor(x/24),columns=new Map(),empty=[]
 for(const zone of zones){
   const [x,,z]=zone.p,[width,,length]=zone.zone.size
   for(let i=cell(x-width/2);i<=cell(x+width/2);i++){
     let column=columns.get(i)
     if(!column)columns.set(i,column=new Map())
     for(let j=cell(z-length/2);j<=cell(z+length/2);j++){
       let list=column.get(j)
       if(!list)column.set(j,list=[])
       list.push(zone)
     }
   }
 }
 return p=>columns.get(cell(p[0]))?.get(cell(p[2]))??empty
}
