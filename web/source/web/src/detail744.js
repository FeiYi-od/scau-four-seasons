// SPDX-License-Identifier: MIT
// All four streams share the campus east/north datum. Local mesh coordinates
// are absolute. The original WS74 grid remains the fallback away from entries.
function readDetails744(buffer,grade) {
  const v=new DataView(buffer);
  if(buffer.byteLength<20 || v.getUint32(0)!==0x57373434)throw Error('Expected W744');
  let offset=20;
  function section(k){
    const length=v.getUint32(4+4*k,true);
    if(!length||offset+length>buffer.byteLength)throw Error('Incomplete W744 section');
    const data=buffer.slice(offset,offset+length);offset+=length;
    return data;
  }
  const relief=createRelief(section(0)), steps=createSteps(section(1));
  const lamps=createLamps(section(2)), roots=new Int16Array(section(3));
  if(offset!==buffer.byteLength||roots.length%4)throw Error('Invalid W744 index');
  // The original track paint sat 6–11 cm above its running surface and
  // projected a dark raised stripe. Keep the original XY tessellation.
  function seatPaint(groups,packed){
    const data=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
    let next=0;
    for(const g of groups){
      const start=next;next+=g[0]*14;
      if(Math.abs(g[8]+284.7)>48+g[11]||Math.abs(g[9]-626.66)>91+g[11])continue;
      for(let p=start;p<next;p+=14){
        if(data.getUint32(p+6,false)!==0xece9d900)continue;
        const x=g[2]+g[5]*data.getInt16(p,true),y=g[3]+g[6]*data.getInt16(p+2,true);
        if(x< -331.3||x> -238.2||y<538||y>715.3)continue;
        const z=g[4]+g[7]*data.getInt16(p+4,true);
        if(Math.abs(z-3.37)>.001&&Math.abs(z-3.32)>.001)continue;
        const q=Math.round(((z>3.34?3.273:3.269)-g[4])/g[7]);
        if(Math.abs(q)<=32767)data.setInt16(p+4,q,true);
      }
    }
  }
  function apply(id,groups,packed){
    if(id==='ground'||id==='walls')steps.fit(id,groups,packed,grade.rise);
    if(id==='ground'){
      seatPaint(groups,packed);
      packed=relief.apply(groups,packed);
      packed=lamps.apply(id,groups,packed);
      if(grade.pavement)packed=grade.pavement.refine(id,groups,packed);
      return steps.append(groups,packed);
    }
    if(id==='urban_near'||id==='streets')packed=lamps.apply(id,groups,packed);
    if(grade.pavement&&(id==='built'||id==='urban_near'))return grade.pavement.refine(id,groups,packed);
    return packed;
  }
  function support(x,y,z) {
    const tread=steps.height(x,y);
    if(tread!=null)return tread;
    const road=grade.pavement?grade.pavement.surface(x,y,z):z;
    // A continuous running plane avoids picking up raised lane paint at
    // either axle. Blend out before the track meets the edge of the field.
    if(x> -332&&x< -237&&y>537&&y<717){
      const u=x+284.7,v=y-626.66;
      const r=Math.hypot(u-.002777*v,Math.max(0,Math.abs(v+.002777*u)-42));
      if(r<45.8&&Math.abs(road-3.26)<.22){
        const t=Math.min(1,(45.8-r)/.85);
        const green=1-Math.min(1,Math.abs(Math.abs(u-.002777*v)-35)/1.4);
        const z0=3.26-.02*green*Math.max(0,Math.min(1,42-Math.abs(v)));
        return road+(z0-road)*t*t*(3-2*t);
      }
    }
    return relief.contact(x,y,road);
  }
  return {apply,roots,support,lamps,steps,relief};
}
