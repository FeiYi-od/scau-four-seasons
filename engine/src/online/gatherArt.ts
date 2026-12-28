// SPDX-License-Identifier: MIT
// Small campus prints share a 2:1 crop, cream highlights and a low horizon.
// Each silhouette is legible at the smallest width of the room sheet.
const cloud='<path fill="#fff6d8" d="M0 12Q3 4 12 7Q22-7 31 6Q42 5 44 12Z"/>'
const flashes='<path d="M16 17l2 6 7 2-7 2-2 7-2-7-6-2 6-2ZM135 40l2 5 6 2-6 1-2 6-1-6-6-1 6-2Z" fill="#fff8cc"/>'
const hill='<path fill="#398780" d="M0 49Q28 36 68 48Q88 44 110 40Q146 32 156 43V80H0Z"/>'
const trees='<path fill="#195752" d="M0 29Q11 27 11 37Q24 35 26 47Q34 46 39 56L0 66ZM156 24Q142 27 144 38Q132 35 128 47Q115 43 112 55L156 67Z"/>'
const horizon='<rect width="156" height="80" fill="#80cbd2"/><circle cx="110" cy="26" r="21" fill="#ffe996"/>'+
 '<g transform="translate(7 7)">'+cloud+'</g>'+hill+trees
const face=(x:number,y:number,skin:string,top:string,hair:string)=>
 '<g transform="translate('+x+' '+y+')"><path fill="'+top+'" d="M-26 44Q-26 11-4 11H4Q26 11 26 44Z"/>'+
 '<path fill="'+skin+'" d="M-6 7h12v8q-6 10-12 0Z"/><circle r="12" fill="'+skin+'"/>'+
 '<path fill="'+hair+'" d="M-12 6Q-23-15-3-15Q15-17 13 5L9-1 3-7Q0-1-10 0Z"/></g>'
export const gatherArt={
  open:horizon+
    '<path d="M0 55L77 49L156 56V80H0Z" fill="#88bf70"/><path fill="#ffe2a1" d="M64 50H92L143 80H13Z"/>'+
    '<path fill="#923e33" d="M24 32H132V56H24Z"/><path fill="#ffe9b5" d="M23 30H133V35H23ZM29 35H46V55H29ZM110 35H127V55H110ZM51 34H105V56H51Z"/>'+
    '<path fill="#236457" d="M56 55V43H100V55ZM32 55V42H43V55ZM113 55V42H124V55Z"/>'+
    '<path fill="#b14731" d="M15 25Q35 28 42 17H114Q121 28 141 25L134 32H22Z"/><path fill="#ed6d43" d="M20 24Q37 24 43 15H113Q119 24 136 24Q82 30 20 24"/>'+
    '<path d="M45 13H111" stroke="#833631" stroke-width="3"/><path d="M56 38H100M18 30H138" stroke="#ffca74" stroke-width="2.5"/>'+
    '<path fill="#f9f9d9" d="M73 65H83V77H73ZM75 56H81V62H75Z"/>',
  join:'<path fill="#faad57" d="M0 0H156V80H0Z"/><circle cx="116" cy="22" r="30" fill="#ffe79e"/>'+
    '<path d="M0 56L156 23V80H0Z" fill="#e87047"/><path d="M6 43L75 31M2 51L47 44" stroke="#ffefad" stroke-width="3"/>'+
    '<g transform="translate(83 39) rotate(-12)"><path d="M-40-10L0-32L40-10V26H-40Z" fill="#923e38"/>'+
    '<path d="M-32-17H32V20H-32Z" fill="#fff9da"/><path d="M-40-11L0 9L40-11V26H-40Z" fill="#2b8586"/>'+
    '<path d="M-40 26L0-1L40 26Z" fill="#50b1a3"/><circle r="9" cy="3" fill="#ffd978"/>'+
    '<path fill="#d8623b" d="M0 9Q-11 0-4-2Q-2-3 0 0Q6-6 6 1Z"/></g>'+flashes,
  hall:'<path fill="#a1d4ea" d="M0 0H156V80H0Z"/><circle fill="#ffefac" cx="41" cy="23" r="18"/>'+
    '<g transform="translate(94 8)">'+cloud+'</g>'+hill+trees+
    '<path d="M0 59Q78 44 156 59V80H0Z" fill="#9bc563"/><path d="M69 52H83L155 80H9Z" fill="#ffce7b"/>'+
    '<path d="M58 28H95V53H58Z" fill="#f8ecbb"/><path d="M55 28L60 21H93L98 28Z" fill="#bb5543"/>'+
    '<path d="M63 33h27M63 39h27M63 45h27" stroke="#267478" stroke-width="3" stroke-dasharray="4 2"/>'+
    '<path fill="#ab533d" d="M71 15H82V53H71Z"/><path fill="#234953" d="M68 16L77 4L85 16Z"/><circle fill="#ffefc5" cx="76.5" cy="22" r="4"/>'+
    '<path d="M0 6Q36 27 69 11M85 10Q127 26 156 4" stroke="#173d48" stroke-width="2" fill="none"/>'+
    '<path fill="#ed6548" d="M7 10L14 25L21 15ZM101 15L109 26L115 16ZM136 13L145 22L148 9Z"/>'+
    '<path fill="#ffce4c" d="M26 17L34 29L40 17ZM47 17L55 28L60 15ZM119 16L127 27L133 14Z"/>',
  invite:'<path fill="#76bfdb" d="M0 0H156V80H0Z"/><circle cx="105" cy="29" r="25" fill="#ffe897"/>'+
    '<g transform="translate(2 15)">'+cloud+'</g>'+hill+
    '<path fill="#185065" d="M0 62L156 49V80H0Z"/><path stroke="#ffe694" stroke-width="2.7" d="M-2 64Q44 76 52 49" stroke-dasharray="7 5" fill="none"/>'+
    '<path d="M23 37L129 8L76 71L61 51Z" fill="#fff8d8"/><path fill="#e56b47" d="M46 49L129 8L63 49L58 67Z"/>'+
    '<path fill="#a74734" d="M63 49L58 67L70 60Z"/><path fill="#f9d397" d="M129 8L76 71L63 49Z"/>',
  play:'<path fill="#ef8752" d="M0 0H156V80H0Z"/><circle cx="80" cy="54" r="48" fill="#ffcb66"/>'+
    '<path fill="#ce533b" d="M0 66L156 41V80H0Z"/><path d="M7 51L120 16M28 75L152 30" stroke="#ffe9aa" stroke-width="2.5"/>'+
    '<g transform="translate(80 39) rotate(-11)"><path d="M-48 18Q-44-20-31-22H32Q44-16 48 18Q48 36 35 27L20 13H-20L-35 27Q-51 36-48 18" fill="#1a4358"/>'+
    '<path d="M-47 11Q-42-25-29-25H28Q41-23 46 11Q46 29 35 20L20 7H-20L-35 20Q-49 27-47 11" fill="#fff4ca"/>'+
    '<path d="M-27-16V5M-37-6H-17" stroke="#1a4358" stroke-width="7"/><circle cx="22" cy="-2" r="6" fill="#d95541"/><circle cx="32" cy="-12" r="6" fill="#399e92"/></g>'+flashes,
  crew:'<path fill="#84cdbe" d="M0 0H156V80H0Z"/><circle fill="#fff0bb" cx="76" cy="39" r="32"/>'+
    '<path d="M0 54Q85 30 156 47V80H0Z" fill="#379086"/>'+
    face(47,34,'#ffc097','#e96248','#263946')+face(109,33,'#ffcf9a','#ffcb54','#86472e')+
    '<path d="M68 30Q52 22 62 16Q70 14 72 24M86 27Q88 13 96 16Q104 25 88 31" fill="#253545"/>'+
    face(78,44,'#ffdeb0','#26617d','#253545')+flashes
}
