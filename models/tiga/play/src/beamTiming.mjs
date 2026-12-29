// Real seconds -> pose phase. Separate charging and beam travel so the
// bright front still advances at full speed after the longer gathering motion.
export const FIRE=3.45, END=4.95, RELEASE=5.62
const keys=[[0,0],[.75,.30],[1.18,.33],[1.58,.57],[2.18,.85],[2.56,.88],[2.99,1.08],[3.36,1.32],
            [FIRE,1.4],[FIRE+.115,1.515],[END,2.8],[RELEASE,3.36]]
export function beamPhase(t){
 if(t<0)return -1
 for(let i=1;i<keys.length;i++){
   const [b,y]=keys[i]
   if(t<=b){
     const [a,x]=keys[i-1]
     return x+(y-x)*(t-a)/(b-a)
   }
 }
 return 3.36
}
