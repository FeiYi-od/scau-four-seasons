// SPDX-License-Identifier: MIT
import type {Outing} from './party'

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
const scenery:Record<Outing,string>={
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
export const printArt=(kind:Outing)=>'<svg class="outing-print" viewBox="0 0 156 78" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+scenery[kind]+'</svg>'
