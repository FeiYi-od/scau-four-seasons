// SPDX-License-Identifier: MIT
import type {Outing} from './party'
import {gatherArt} from './gatherArt'
import {circuitArt} from './circuitArt'
import {festivalArt} from './festivalArt'

/** Original travel-print motifs. The same small shapes appear on the
 * invitation, the physical waypoints and the stamps on a finished walk. */
const petal=[
  'M0 4 Q-18-5-15-16Q-11-26-4-21Q-2-25 3-25Q23-24 10-5Z',
  'M1 3 Q-23-15 -9-24Q1-32 10-21Q18-9 1 3Z',
  'M0 3 Q-12-14 -1-29Q11-19 0 3Z'
]
export const shades=['#ff7147','#ef94d1','#fffbe4']
function flower(i:number){
  const count=i===2?9:5
  const dark=['#bb392b','#b44c94','#f5b645'][i]
  return Array.from({length:count},(_,k)=>'<g transform="rotate('+k*360/count+')">'+
    '<path d="'+petal[i]+'" fill="'+shades[i]+'"/><path d="M0 2Q-8-6-4-15L0-10L4-17Q7-10 0 2" fill="'+dark+'"/></g>').join('')+
    '<circle r="6" fill="#ffce52"/><circle r="3" fill="#a04326"/>'+
    '<path d="M-8-6h.5M-2-9h.5M6-7h.5M9-1h.5M-10 0h.5" stroke-linecap="round" stroke="#fff2ab" stroke-width="3"/>'
}
const flowers=[0,1,2].map(flower)
const berry='<path d="M0-21C12-26 25-12 22 2C20 16 2 28-9 21C-29 9-22-14-11-19Q-4-23 0-21" fill="#ad3030"/>'+
 '<path d="M0-21Q16-24 19-8Q23 4 10 12Q-6 23-17 5Q-25-7-12-17Q-5-22 0-21" fill="#fa5340"/>'+
 '<path d="M-12-14Q-1-24 8-17L13-11L7-10L3-5L-3-8L-8-3L-16-5Z" fill="#ff9960"/>'+
 '<path d="M-14-9l3-2 3 1M-6-15l3-2 3 2M3-12l3-2 2 2M-7 0l3-2 2 1M7 1l3-2 3 1M-2 8l3-2 2 1" fill="none" stroke="#ffcf88" stroke-width="2.6" stroke-linecap="round"/>'
const leaf='<path d="M0 0Q20-28 52-16Q31 4 0 0" fill="#1d6256"/><path d="M2-1Q24-13 52-16Q30-20 2-1" fill="#8cbb58"/>'
const fruit='<path d="M1-14L9-36" fill="none" stroke="#552c24" stroke-width="3"/><g transform="translate(7 -28) scale(.57 .62)">'+leaf+'</g>'+berry
export const flowerIcon=(i:number)=>'<svg aria-hidden="true" viewBox="-30 -30 60 60">'+flowers[i]+'</svg>'
export const fruitIcon='<svg aria-hidden="true" viewBox="-28 -40 68 68">'+fruit+'</svg>'
// A stamped enamel disc with the five-petal mark of a kapok flower.
const glider='<g transform="rotate(-17)">'+
  '<ellipse cy="5" rx="47" ry="15" fill="#b93625"/><ellipse rx="47" ry="15" fill="#ff7135"/>'+
  '<ellipse rx="39" ry="11" fill="#fa502a" stroke="#fff3b7" stroke-width="3.4"/>'+
  '<g transform="scale(.75 .24)" fill="#fff4be">'+Array.from({length:5},(_,i)=>
    '<ellipse cy="-11" rx="7" ry="13" transform="rotate('+i*72+')"/>').join('')+'</g>'+
  '<path d="M-29 10Q-12 16 12 14" fill="none" stroke="#ffc263" stroke-width="2.5" stroke-linecap="round"/></g>'
export const discIcon='<svg aria-hidden="true" viewBox="-53 -50 106 100">'+
  '<path d="M-45 1L-10-28M-47 21L-6-14" stroke="#fff6b4" stroke-width="4" stroke-linecap="round"/>'+glider+'</svg>'
export type Print=Outing|keyof typeof gatherArt|'bird'|'ball'|'takeaway'
const scenery:Record<Print,string>={
  ...gatherArt,...festivalArt,...circuitArt,
  bird:'<path d="M0 0h156v80H0z" fill="#5691ce"/><circle cx="33" cy="23" r="15" fill="#fff1ad"/>'+
    '<path d="M0 54l55-14 30 4 71-19v55H0z" fill="#11526e"/>'+
    '<path d="M0 58h156v20H0z" fill="#37b394"/><path d="M0 70l90-11m34 0 24 19" stroke="#ffefa5" stroke-width="4"/>'+
    '<path d="M0 33l156 22M0 40l156 22" stroke="#e7f1f2" stroke-width="2" opacity=".65"/>'+
    '<g transform="translate(68 50) rotate(53)"><path d="M-14 0l-12-45 10-10 8 4 8-6 9 7 7-3 10 8-12 45Z" fill="#fff8da"/>'+
    '<path d="M-16-53 -8-8M0-57V-8M17-53 8-8M-22-33H22" stroke="#9bc6c9" fill="none" stroke-width="3"/>'+
    '<path d="M-15-6H15V3a15 15 0 0 1-30 0Z" fill="#fff9ee"/><path d="M-16-9H16v8h-32Z" fill="#f04433"/></g>'+
    '<path d="M22 63l19-5M30 51l10-3" fill="none" stroke="#ffe075" stroke-width="3"/>',
  ball:'<path d="M0 0h156v78H0z" fill="#8dd5da"/><path d="m0 37 32-19 49 12 27-13 48 16V60H0Z" fill="#197061"/>'+
    '<path d="M0 39h156v39H0z" fill="#82c74b"/><path d="M0 44l43 1-36 33H0zm74-2h28l32 36H52z" fill="#55af4d"/>'+
    '<path fill="none" d="M15 46V15h62v31M0 62h156M109 45l28 33" stroke="#fffadb" stroke-width="4"/>'+
    '<circle cx="89" cy="40" r="33" fill="#fff6d4"/><path fill="#163c46" d="m77 34 14-8 13 11-5 16-18-1Zm8-26 12 7 7-4-12-5Zm-28 26 10-5 3-11-11 7Zm58-13-2 11 9 7-3-14ZM60 54l11 3 3 12-11-8Zm41 17 8-15 9-1-9 12Z"/>'+
    '<path fill="none" d="m92 31 4-17m5 24 14-8M80 36l-15-9m18 23-14 9m27-9 14 8" stroke="#163c46" stroke-width="2.8"/>',
  takeaway:'<path d="M0 0h156v78H0z" fill="#f7c869"/><path d="M0 8l70-8h86v23H0Z" fill="#ef7343"/>'+
    '<path d="M0 0h22l-6 22H0zm41 0h21l-2 22H37zm41 0h20l3 22H81zm39 0h21l8 22h-23Z" fill="#fff1ce"/>'+
    '<path d="M0 52l156-16v42H0Z" fill="#276c68"/>'+
    '<g transform="rotate(-8 80 40)"><path d="M56 27q1-21 22-21t22 21" fill="none" stroke="#903a2a" stroke-width="7"/>'+
    '<path d="M40 25h79l-5 45H45Z" fill="#fff0c6"/><path d="M36 24h86v11H36Zm8 26h71v9H44Z" fill="#d73826"/>'+
    '<circle cx="80" cy="50" r="16" fill="#ff7844"/><path d="M69 49h22a11 11 0 0 1-22 0M75 47l7-9m0 9 7-9" stroke="#fff2bd" stroke-width="2.6" fill="#fff2bd"/></g>',
  disc:'<path fill="#71c8cd" d="M0 0h156v96H0z"/><circle cx="38" cy="28" r="19" fill="#ffeca6"/>'+
    '<path fill="#bcf3e4" d="M0 27l12-3 46 2-34 3H0zm29-13 25-4 25 2zm53 9 35-6 39 4z"/>'+
    '<path fill="#259790" d="M0 43l34-10 14 6 24-8 49 11 35-18v50H0z"/>'+
    '<path fill="#135a59" d="M0 43l16-4 45 10 45-10 50-2v20H0z"/>'+
    '<path fill="#44b8bc" d="M0 53h156v43H0z"/><path fill="#fff2bd" d="M12 56h46l-22 2zm12 6h44l-32 2zm53-4h55l-37 2z"/>'+
    '<path fill="#135a59" d="m0 57 51 9 51 6 54-14v38H0z"/><path fill="#b4d765" d="M0 63l58 6 72 9H0z"/>'+
    '<path d="M9 56Q31 48 52 33M24 59L58 44M58 27L69 17" fill="none" stroke="#fff9dd" stroke-width="3.5" stroke-linecap="round"/>'+
    '<g transform="translate(93 31) scale(1.08 1.05)">'+glider+'</g>',
  bloom:'<path fill="#80caba" d="M0 0h156v96H0z"/><circle cx="47" cy="26" r="18" fill="#fff0aa"/>'+
    '<path fill="#deefd0" d="m0 22 28-3 51 2-32 3-47 1Zm54 10 64-4v4z"/>'+
    '<path fill="#438f88" d="M0 31Q13 25 39 39L59 34L69 36L105 18L156 25V65H0Z"/>'+
    '<path fill="#186661" d="M0 40L24 34L59 47L135 37L156 44V57H0Z"/>'+
    '<path fill="#68b9b1" d="M0 54H156V96H0Z"/><path fill="#f5e9ae" d="M5 58H52L28 60ZM25 64H86L38 66ZM56 70H90L62 72Z"/>'+
    '<path d="M0 59Q48 21 104 56M0 53Q48 16 104 50" stroke="#f8e8ba" stroke-width="2.7" fill="none"/>'+
    '<path d="M0 61Q48 22 104 58M16 45v12M77 42v11" stroke="#12464b" stroke-width="2.5" fill="none"/>'+
    '<path d="M149-3Q133 24 113 47L81 88" fill="none" stroke="#16474a" stroke-width="7"/>'+
    '<g transform="translate(111 43) rotate(-125)">'+leaf+'</g><g transform="translate(131 27) rotate(53)">'+leaf+'</g>'+
    '<g transform="translate(128 21) scale(.55)">'+flowers[1]+'</g><g transform="translate(104 46) rotate(-15)">'+flowers[0]+'</g>'+
    '<g transform="translate(139 55) scale(.65)">'+flowers[2]+'</g><path d="M0 60L36 92H0Z" fill="#184a4a"/>',
  fruit:'<path fill="#f7b353" d="M0 0h156v96H0z"/><circle cx="103" cy="29" r="34" fill="#ffe5a3"/>'+
    '<path fill="#ef8248" d="M0 61L105 49L156 16V96H0Z"/><path d="M5 35L74 21M15 49L63 38M100 63L151 51" stroke="#fff4c1" stroke-width="3.5"/>'+
    '<path d="M80 39Q79 22 100-1M101 48L91 16" stroke="#5e3928" stroke-width="4" fill="none"/>'+
    '<g transform="translate(89 13) rotate(193)">'+leaf+'</g><g transform="translate(87 10) rotate(27)">'+leaf+'</g>'+
    '<g transform="translate(93 30) rotate(-13) scale(.85)">'+berry+'</g><g transform="translate(64 48) rotate(24) scale(1.15)">'+fruit+'</g>'+
    '<g transform="translate(111 50) rotate(-18) scale(.8)">'+berry+'</g>'+
    '<path fill="#fff7be" d="M22 10l3 8 7 2-7 2-3 7-2-7-8-2 8-2Zm113 23 2 5 5 2-5 2-2 6-2-6-6-2 6-2Z"/>',
  still:'<path fill="#88c8e2" d="M0 0h156v96H0z"/><path fill="#fff7dc" d="M15 32Q18 22 29 24Q39 4 57 24Q71 22 74 32H15M89 14h63l-20-3-20 1z"/>'+
    '<path fill="#387888" d="M0 35L41 43L100 39L121 29L156 25V56H0Z"/><path fill="#e45c44" d="M0 49H156V96H0Z"/>'+
    '<path fill="#fff1be" d="M0 65L76 49L0 69ZM32 86L81 49L43 86ZM93 85L86 49L102 85ZM156 73L91 49L156 67Z"/>'+
    '<g transform="translate(104 11) rotate(9)"><path d="M12 41V70" stroke="#1b3943" stroke-width="5"/><rect rx="9" width="26" height="49" fill="#172f40" stroke="#fef4c8" stroke-width="2.4"/>'+
    '<circle cx="13" cy="10" r="5.7" fill="#f57055"/><circle cx="13" cy="24" r="5.7" fill="#fcbe4d"/><circle cx="13" cy="38" r="7" fill="#8afd9f"/></g>'+
    '<path d="M8 5Q34 24 91 4" fill="none" stroke="#143546" stroke-width="2"/><path d="M13 8l5 17 10-13Z" fill="#ff7357"/><path d="M32 12l7 16 8-15ZM65 11l10 13 4-17Z" fill="#f9db6c"/><path d="M49 13l9 14 6-16Z" fill="#227b72"/>'
}
// The start card, invitation and score show the same route. On the
// switchback variant the near gate is left, then the far gate is right.
const flag=(x:number,y:number,scale:number)=>
  '<g transform="translate('+x+' '+y+') scale('+scale+')">'+
  '<path fill="#fff6da" d="M-2 0v-49h4V0z"/><path fill="#fbba35" d="M0-48h26l-7 9 7 10H0z"/>'+
  '<path fill="#fff2a0" d="M3-45h8v13H3z"/></g>'
const routes=[
  scenery.still,
  '<path fill="#ffbb62" d="M0 0h156v78H0z"/><circle fill="#fff2bb" cx="111" cy="27" r="25"/>'+
  '<path fill="#eb7151" d="M0 36L68 22l41 19 47-20v57H0Z"/><path fill="#205768" d="M0 53l67-12h89v37H0z"/>'+
  '<path fill="#fff2b3" d="M0 69l108-27L23 71Zm55 12 62-39-48 39Zm84 0-14-38 22 38Z"/>'+
  '<g fill="#173842" stroke="#fff3be" stroke-width="3"><path d="M40 22V7m-7 0h14m12 17 9-9"/><circle cx="40" cy="43" r="25"/></g>'+
  '<path d="M40 25v18l13-8" stroke="#7cf5ae" stroke-width="5" fill="none" stroke-linecap="round"/>'+
  '<path fill="#fff5c9" d="M67 48h32l-24 4H65zM64 58h20l-37 7zM3 13h14l-6 4H3z"/>',
  '<path fill="#8bd1d7" d="M0 0h156v78H0z"/><path fill="#fff1c0" d="M96 17q5-7 11-6 10-14 23 1l21 4zM14 31l16-6 28 5Z"/>'+
  '<path fill="#2c6c78" d="M0 29l27 6 36-8 49 8 44-14v57H0z"/>'+
  '<path fill="#399779" d="M0 43l156-6v41H0Z"/><path fill="none" d="M49 84Q33 62 95 53T86 37" stroke="#f8e5a6" stroke-width="17"/>'+
  '<path fill="none" d="M49 84Q33 62 95 53T86 37" stroke="#e66245" stroke-width="13"/>'+
  flag(88,46,.54)+flag(123,46,.54)+flag(19,69,1)+flag(72,69,1)
]
export const printArt=(kind:Print,course?:number)=>'<svg class="outing-print" viewBox="0 0 156 78" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+
  (kind==='still'?routes[course??0]:scenery[kind])+'</svg>'
