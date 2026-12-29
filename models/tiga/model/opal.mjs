import { encodeRGB } from './png.cjs'

// Linear transmission through a cast eye diffuser and a faceted timer cover.
// Colour belongs to the lamp, so the same reflector works in blue, alarm red and off.
const {abs,cos,sin,exp,atan2,sqrt,floor,PI}=Math
const sq=x=>x*x, bell=(x,s)=>exp(-sq(x/s))
function hash(x,y) {
 let h=Math.imul(x,1597334677)^Math.imul(y,3812015801)
 h=Math.imul(h^(h>>>16),1597334677)
 return ((h^(h>>>16))>>>0)/4294967296-.5
}
function fog(u,v){
 const x=floor(u),y=floor(v),s=u-x,t=v-y
 const a=s*s*(3-2*s),b=t*t*(3-2*t)
 return (1-b)*((1-a)*hash(x,y)+a*hash(x+1,y))+b*((1-a)*hash(x,y+1)+a*hash(x+1,y+1))
}
function opal(x,y,r,f){
 // Wider upper scatter from the lit reflector. In lens coordinates y points up.
 const rim=bell(r-.88,.081), pool=bell(x+.05,.78)*bell(y+.15,.66)
 const arc=bell(y-.608+.42*x*x,.079)*bell(x+.05,.685)
 const pebbles=.34*abs(f)+.53*fog(29*x,17*y)+.28*fog(69*x,46*y)
 return .526+.17*pool-.263*r**6+.077*rim+.084*f+.121*pebbles+
   (.33+.61*pebbles)*arc+.124*bell(y+.72-.84*x*x,.114)*bell(x,.52)
}
function prism(x,y,r,f){
 // Six reflective cups and a pilot in the centre, all under one convex window.
 const sector=PI/3,a=atan2(y,x)+.24
 const angle=a-sector*Math.round(a/sector)
 const u=r<.228?x:r*cos(angle)-.47,v=r<.228?y:r*sin(angle)
 const d=sqrt(u*u+v*v), hot=bell(u-.036,.077)*bell(v-.048,.066)
 const ribs=(.5+.5*cos(24*a+f*.36))**5
 const lip=bell(r-.82,.149)*(.048+.107*ribs)+.17*bell(r-.88,.026)
 return .231+.098*f+.13*bell(r,.43)+.24*bell(d,.142)+.15*bell(d-.158,.024)
        +.327*hot+lip-.12*r**6
}
export function diffuserMap(isEye){
 const width=1024,height=isEye?640:1024
 const data=Buffer.alloc(width*height*3)
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const x=2*(i+.5)/width-1,y=2*(j+.5)/height-1
    const r=Math.min(1,sqrt(x*x+y*y))
    const f=.74*fog(8*x,6*y)+.48*fog(21*x,16*y)+.22*fog(72*x,51*y)+.16*hash(i,j)
    const t=(isEye?opal:prism)(x,y,r,f)
    for(let k=0;k<3;k++){
      const linear=Math.max(0,Math.min(1,t*(isEye?1-[0,.074,.228][k]*r**3:1)))
      data[3*(j*width+i)+k]=Math.round(255*(linear<=.0031308?12.92*linear:1.055*linear**(1/2.4)-.055))
    }
 }
 return encodeRGB(data,width,height,7)
}
