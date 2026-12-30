// Shared by the visibility worker and the authoritative contact grid.
// The common edge tolerance matters where a ray meets a seam between tiles.
export function intersectFace(v,i,x,y,z,vx,vy,vz,entry,exit,best,damage){
    const a=v[i],b=v[i+1],c=v[i+2],ux=v[i+3]-a,uy=v[i+4]-b,uz=v[i+5]-c;
    const wx=v[i+6]-a,wy=v[i+7]-b,wz=v[i+8]-c;
    const px=vy*wz-vz*wy,py=vz*wx-vx*wz,pz=vx*wy-vy*wx,det=ux*px+uy*py+uz*pz;
    if(Math.abs(det)<1e-10)return best;
    const ax=x-a,ay=y-b,az=z-c;
    const u=(ax*px+ay*py+az*pz)/det;
    if(u< -1e-6||u>1.000001)return best;
    const qx=ay*uz-az*uy,qy=az*ux-ax*uz,qz=ax*uy-ay*ux;
    const w=(vx*qx+vy*qy+vz*qz)/det;
    if(w< -1e-6||u+w>1.000001)return best;
    const t=(wx*qx+wy*qy+wz*qz)/det;
    if(!(t>1e-6&&t>=entry&&t<=exit+1e-8&&t<best))return best;
    if(damage?.length){
     const X=x+vx*t,Y=y+vy*t,Z=z+vz*t;
     let skip=false;
     for(const d of damage)if(!d.hp&&Math.abs(X-d.x)<d.r&&
       (X-d.x)**2+(Y-d.y)**2+(Z-d.z)**2<d.r*d.r){skip=true;break}
     if(skip)return best;
    }
    return t;
}
