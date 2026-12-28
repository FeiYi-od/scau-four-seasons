import {linePoints,gateBox,lineSpawns} from './breakthrough.js';
import {layout} from './campusLayout.js';
export const LETTERS='ABCDEFGHI';
export const lakePoints=[[-596,-192,'湖西环岛'],[-600,-130,'三教路口'],[-594,-65,'图书馆西']];
export const lakeSectors=[[-759,-241,-641,-95],[-552,-236,-426,-73]];
export const provinces=['西线','中线','东线'];
export const isCampus=r=>r?.field==='campus';
export const pointsFor=r=>r.operation==='siege'?linePoints:isCampus(r)?layout.points:lakePoints;
// Free play uses the east sector for one company and west + centre for
// two. Keep the dispatch locations in the three authored story missions.
export const frontFor=(r,army)=>r.roster==='battalion'&&r.chapter==null?
 (r.armies===1?2:army):r.armies===2&&army===1?2:army;
export const boundsFor=r=>isCampus(r)?[-1600,-1152,1600,832]:[-880,-470,-160,180];
export function mapPoint(r,x,z){
 const [l,b,h,f]=boundsFor(r);
 return Number.isFinite(x)&&Number.isFinite(z)&&x>=l&&x<=h&&z>=b&&z<=f
}
export const sectorsFor=(r,t)=>r.operation==='siege'?(t?[gateBox(1,4)]:[gateBox(0)]): isCampus(r)?Array.from({length:r.armies},(_,i)=>layout.sectors[t][frontFor(r,i)]):[lakeSectors[t]];
export const centerPoint=(r,army)=>isCampus(r)?3*frontFor(r,army)+1:army%3;
export const nearPoint=(r,army,team)=>isCampus(r)?centerPoint(r,army)+(team?1:-1):army%3;
export function campusSpawns(r){
 if(r.operation==='siege')return lineSpawns(r);
 const positions=[];
 for(let t=0;t<2;t++)for(let a=0;a<r.armies;a++){
  const base=frontFor(r,a)*16;
  for(let j=0;j<r.brigades*4;j++)positions.push([...layout.spawns[t][base+(r.operation==='siege'&&j>=12?j>=4*r.brigades-4?12+j%4:j%12:j)]])
 }
 return positions
}
