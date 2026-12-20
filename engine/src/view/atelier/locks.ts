// SPDX-License-Identifier: MIT
export type XYZ=[number,number,number]

function line(a:number,b:number,c:number,d:number,t:number){
  return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
}
export function vector(a:XYZ,b:XYZ,c:XYZ,d:XYZ,t:number):XYZ{
  return [line(a[0],b[0],c[0],d[0],t),line(a[1],b[1],c[1],d[1],t),line(a[2],b[2],c[2],d[2],t)]
}
