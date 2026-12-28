// SPDX-License-Identifier: MIT
import type {Circuit} from './circuit'
import {festivalArt} from './festivalArt'

const wheel='<circle r="12.5" fill="#112944"/><circle r="7" fill="#51829b"/>'+
 '<circle r="4.5" fill="#fdeac2"/><circle r="1.9" fill="#152e49"/>'
const racer='<g transform="rotate(-5)"><ellipse cy="24" rx="53" ry="4" fill="#102b42"/>'+
 '<path d="M-47 9l-3-21h12l6 16l14-5l-5-17h8l12 12L10 3l8-11l6 2L18 4h17l14 7-2 7h-94" fill="#17314d"/>'+
 '<path d="M-46 3l25-7 18 10 19-1 12-8 17 10 6 9H-43" fill="#f84b33"/>'+
 '<path d="M-51-13h20L-34-7h-17M-20 0L-2 8l23-1 12-8 7 4-9 7-34 3-18-6" fill="#ff9c40"/>'+
 '<path d="M-17-6l7-7L3-5l9-4 4 5L3 1l-10-1 5 5h-8Z" fill="#f54830"/>'+
 '<circle cx="-10" cy="-16" r="14.7" fill="#fff2c7"/>'+
 '<path d="M-24-13Q-26-26-12-30L-6-26Q-19-24-24-13M-22-8h26L-1-3h-14Z" fill="#fb6342"/>'+
 '<path d="M-12-21H5L4-12H-8L-13-16Z" fill="#133655"/><path d="M-9-19H2L-6-15Z" fill="#86d3ce"/>'+
 '<g transform="translate(-31 13)">'+wheel+'</g><g transform="translate(30 13) scale(.91)">'+wheel+'</g>'+
 '<path d="M-15 11H13L9 19H-15" fill="#fff1ad"/><path d="M-47 13H-56M41 15H54" stroke-width="6" stroke-linecap="round" stroke="#f7472b"/></g>'
// Side profile of the campus So七 for mixed events. Keep the same print,
// palette and wheels as the formula invitation.
const saloon='<g transform="rotate(-5)">'+
 '<ellipse cy="21" rx="55" ry="5" fill="#102b42"/>'+
 '<path d="M-51-1L-35-7 -23-16Q-17-20 4-19L27-6Q46-5 53 4L51 17H-50Z" fill="#163651"/>'+
 '<path d="M-43-3L-21-17Q-6-22 6-18L29-6H24L7-14Q-8-18-20-14L-39-3Z" fill="#fff2ce"/>'+
 '<path d="M-30-6L-18-14H-9L-5-5ZM-6-14L4-13L20-5H-2Z" fill="#35657d"/>'+
 '<path d="M-54-5L-26-2L22-5Q42-6 52 3V11L40 14H-47L-55 9Z" fill="#13bdc6"/>'+
 '<path d="M-49-3L-23 0L38-3L18 1L-23 3Z" fill="#aff3ce"/>'+
 '<path d="M-53-3L-38 0V3H-54" fill="#ff6741"/><path d="M36-1L51 2V6L41 5Z" fill="#fff4c5"/>'+
 '<path d="M-16 10L21 6L12 12H-16Z" fill="#17618a"/>'+
 '<g transform="translate(-32 12)">'+wheel+'</g><g transform="translate(32 12)">'+wheel+'</g></g>'
const jumper='<g transform="rotate(-6)">'+
 '<path d="M-4 1L-18 9L-29-1M4-11L16-2L26-13" fill="none" stroke="#e08b5b" stroke-width="6" stroke-linecap="round"/>'+
 '<path d="M-7-1L16-5L36 9M-5-1L-23 11L-42 4" stroke="#ffcb88" stroke-width="8" stroke-linejoin="round" stroke-linecap="round" fill="none"/>'+
 '<path fill="#163857" d="M-15-6l25-4 2 11H0l-14 11-9-9Z"/>'+
 '<path fill="#fff5d6" d="M-47 3l8-1-4 7-8 5Zm79 6 6-4 7 5-1 3-10-1Z"/>'+
 '<path d="M-8-16L6-22L11-15L-5-4L-17-6Z" fill="#ee462d"/>'+
 '<path d="M-6-11l-8-6-11 10" stroke="#ffcd87" fill="none" stroke-linecap="round" stroke-width="5"/>'+
 '<circle cx="10" cy="-24" r="6.5" fill="#ffca8c"/><path d="M4-20Q-3-34 15-31l5 4-12 1-1 5ZM0-29Q-7-35-14-27L-2-26Z" fill="#173753"/>'+
 '<path d="M-2-17l6 1-6 5-5-1Z" fill="#fff6bc"/></g>'
const flag='<path fill="#fff1c7" d="M0 0H32V16H0Z"/><path fill="#132f46" d="M0 0h8v8H0zm8 8h8v8H8zm8-8h8v8h-8zm8 8h8v8h-8z"/>'

export const circuitArt:Record<Circuit,string>={
  tandem:festivalArt.milk+'<g transform="translate(119 58) scale(.66)">'+saloon+'</g>',
  kart:'<path fill="#ffac37" d="M0 0h156v78H0Z"/><circle cx="118" cy="21" r="20" fill="#fff3b2"/>'+
    '<path fill="#f65439" d="M0 24l92-9L0 40zm0 22L156 16v42H0Z"/>'+
    '<path fill="#286079" d="M0 58L156 27v51H0Z"/><path d="M0 66L156 35M18 79l124-24" stroke="#ffe5ae" stroke-width="4"/>'+
    '<g transform="translate(76 40)">'+racer+'</g><g transform="translate(10 8) skewX(-12) scale(.65)">'+flag+'</g>',
  vault:'<path fill="#45bdac" d="M0 0h156v78H0Z"/><circle cx="115" cy="31" r="24" fill="#ffe292"/>'+
    '<path d="M0 42l24-13 19 11 39-13 74 14v37H0Z" fill="#1d7371"/>'+
    '<path d="M0 53L156 42v36H0Z" fill="#e77148"/><path d="M0 63l156-12M0 75l156-14" stroke="#ffde97" stroke-width="2"/>'+
    '<path d="M53 70V50h47v16" fill="none" stroke="#173b56" stroke-width="4"/>'+
    '<path d="M49 50h55" stroke="#fff3cb" stroke-width="6"/><path d="M54 50h47" stroke="#f1432d" stroke-width="6" stroke-dasharray="8 10"/>'+
    '<g transform="translate(77 37) scale(1.06)">'+jumper+'</g>',
  duo:'<path fill="#224260" d="M0 0h156v78H0Z"/><path d="M109 0h47v78H53Z" fill="#ff9246"/>'+
    '<path d="M0 55l156-19v42H0Z" fill="#158583"/><path d="M0 69l156-15" stroke="#ffdb79" stroke-width="3"/>'+
    '<g transform="translate(12 10) skewX(-10) scale(.65)">'+flag+'</g>'+
    '<path d="M59 23L48 36h9L46 55l26-26H61l10-9Z" fill="#ffd451"/>'+
    '<g transform="translate(45 49) scale(.79)">'+saloon+'</g><g transform="translate(109 35) scale(.87)">'+jumper+'</g>'
}
