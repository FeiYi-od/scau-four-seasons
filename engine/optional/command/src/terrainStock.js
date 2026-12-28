// Optional match scenery. Negative ids never overlap player construction.
// Half extents are in model space; the optional 90° turn swaps the axes.
// The collapsed obstacle keeps its footprint until it is fully cleared.
// A blast near the edge loses more energy than a direct vehicle hit.
export const partHeight={sand:.62,barricade:.68,debris:.54};
export const splashScale={sand:.65,barricade:.48,debris:.34,crates:1,stop:.65};
export const portable={
 barricade:{name:'混凝土墩',size:[2.25,.5,1.1],hp:180},
 crates:{name:'物资箱堆',size:[1.6,1.15,1.65],hp:82},
 debris:{name:'碎块堆',size:[2.2,1.3,1.02],hp:112},
 sand:{name:'预设沙袋',size:[2.5,.5,1.26],hp:90},
 stop:{name:'拒马',size:[3,1,1.67],hp:270}
};
export function obstacle(P,kind,x,z,turn,id,zone,road){
 const item=portable[kind],[a,b,h]=item.size;
 return {id,team:-1,built:true,kind,x,z,y:P.height(x,z),turn,dx:turn?b:a,dz:turn?a:b,h,hp:item.hp,zone,road}
}
