// Shape-preserving cubic sections. The independent horizontal coordinates
// avoid the overshoot of a conventional spline at the ends of a dome.
export function series(data,x,k=1){
  let i=0,last=data.length-1
  if(x<=data[0][0])return data[0][k]
  if(x>=data[last][0])return data[last][k]
  while(i+1<last&&data[i+1][0]<x)i++
  const slope=j=>(data[j+1][k]-data[j][k])/(data[j+1][0]-data[j][0])
  const tan=j=>{if(!j)return slope(0);if(j===last)return slope(j-1)
    const a=slope(j-1),b=slope(j)
    return a*b>0?2*a*b/(a+b):0
  }
  const h=data[i+1][0]-data[i][0],u=(x-data[i][0])/h
  return data[i][k]+(data[i+1][k]-data[i][k])*u*u*(3-2*u)+h*u*(1-u)*((1-u)*tan(i)-u*tan(i+1))
}
export const smooth=(a,b,x)=>{let u=Math.min(1,Math.max(0,(x-a)/(b-a)));return u*u*(3-2*u)}
export const G=(x,w)=>Math.exp(-(x*x)/(w*w))
export function surface(T,emit){
 return function make(name,bone,U,V,point,flip=false,wrap=false){
  const pos=[],idx=[],weights=[],color=[]
  const cols=wrap?U:U+1
  for(let j=0;j<=V;j++)for(let i=0;i<cols;i++){
    let [x,y,z,t=1,c]=point(i/U,j/V)
    if(!Number.isFinite(x+y+z))throw Error('invalid '+name+' at '+i+'/'+j)
    pos.push(x,y,z)
    if(typeof t==='number')color.push(t,t,t);else color.push(...t)
    if(typeof bone!=='string')weights.push(c||bone)
    if(j>0&&(wrap||i>0)){
      const d=j*cols+i,b=j*cols+((i+cols-1)%cols),a=b-cols,h=d-cols
      if(flip)idx.push(a,d,b,a,h,d);else idx.push(a,b,d,a,d,h)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('ink',new T.Float32BufferAttribute(color,3))
  g.setIndex(idx);g.computeVertexNormals()
  emit(g,typeof bone==='string'?bone:weights,name)
 }
}
