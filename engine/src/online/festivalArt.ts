// SPDX-License-Identifier: MIT
import type {FestivalKind} from './festival'

const shine='<path fill="#fff9c5" d="M18 29l3 9 9 3-9 3-3 10-3-10-9-3 9-3ZM128 8l2 7 7 2-7 2-2 8-2-8-7-2 7-2Z"/>'
const bottle='<path fill="#e4f2ea" d="M-12-24H12V-15Q12-12 18-5L20 2V26Q20 33 13 33H-13Q-20 33-20 26V2L-18-5Q-12-12-12-15Z"/>'+
 '<path fill="#fff7d7" d="M-12-24H7V-14L13-1V28H-17V-2L-12-15Z"/>'+
 '<path fill="#b6d9de" d="M-12-22H12V-18H-12ZM10-11L18 0V26L13 30V2Z"/>'+
 '<rect x="-15" y="-31" width="30" height="11" rx="3.5" fill="#dc4535"/>'+
 '<path d="M-12-28H12" stroke="#ff9e6d" stroke-width="3"/>'+
 '<path fill="#f05336" d="M-20 1Q-2-4 20 1V22Q-3 17-20 23Z"/>'+
 '<circle cy="10" r="8" fill="#fff6ca"/><path d="M-7 13L-2 4L2 9L5 6L8 13Z" fill="#168270"/>'
const egg='<path fill="#fff2c1" d="M-21 0Q-20-15-6-13Q7-21 13-11Q26-8 18 5Q13 18 2 12Q-20 18-21 0"/>'+
  '<circle fill="#ffac2d" r="9"/><path d="M-5-1Q-4-6 1-6" fill="none" stroke="#fff09b" stroke-width="3" stroke-linecap="round"/>'
const pan='<path d="M29-4L59-20" stroke="#4f2d21" stroke-width="9" stroke-linecap="round"/>'+
  '<path d="M-42-8Q-36 20 0 20Q36 20 42-8" fill="#183849"/><ellipse cy="-8" rx="42" ry="11" fill="#296074" stroke="#ffe493" stroke-width="3"/>'+
  '<path d="M-35-2Q-25 14-7 13" fill="none" stroke="#508197" stroke-width="3"/>'+
  '<g transform="translate(-3 -11) scale(1.25 .72)">'+egg+'</g>'
const stool='<path d="M-19 0L-25 30M17 0L24 30M-10 1L-12 21M11 2L13 21" stroke-linecap="round" stroke="#653a35" stroke-width="7"/>'+
  '<path d="M-21 14H21M-19 2L-24 27M18 2L23 27" fill="none" stroke="#eda74a" stroke-width="4"/>'+
  '<path d="M-30-7V1Q-30 13 0 13Q30 13 30 1V-7Z" fill="#bc5634"/><ellipse cy="-7" rx="30" ry="12" fill="#ffb74f"/>'+
  '<ellipse cy="-7" rx="23" ry="8" fill="#ffdf87"/><ellipse cy="-7" rx="6" ry="2.4" fill="#c27637"/>'
export const festivalArt={
  milk:'<path fill="#6bcad0" d="M0 0H156V80H0Z"/><circle cx="48" cy="29" r="26" fill="#ffecb5"/>'+
    '<path fill="#258d94" d="M0 45L54 25L156 49V80H0Z"/><path fill="#185478" d="M0 58L156 31V80H0Z"/>'+
    '<path fill="#ecf8df" d="M0 47Q14 64 27 60Q21 48 31 54Q53 77 93 64Q124 54 135 34Q143 26 139 45L156 31V80H0Z"/>'+
    '<g transform="translate(57 43)rotate(-19)scale(.77)">'+bottle+'</g><g transform="translate(93 39)rotate(12)">'+bottle+'</g>'+shine,
  cook:'<path fill="#fa9150" d="M0 0H156V80H0Z"/><circle fill="#ffce67" cx="70" cy="27" r="32"/>'+
    '<path d="M0 58L156 36V80H0Z" fill="#d74c35"/><path fill="#ffd047" d="M20 80L27 55L50 66L45 46L75 69L98 50L95 64L125 42L112 80Z"/>'+
    '<g transform="translate(73 45)rotate(7)">'+pan+'</g><path d="M43 23Q31 18 42 8M65 22Q55 15 70 3" fill="none" stroke="#fff1c2" stroke-width="4" stroke-linecap="round"/>'+
    '<path fill="#44864e" d="M81 12L91 15L89 20L79 17ZM103 24L112 17L116 22L107 29Z"/><circle fill="#d7372a" cx="55" cy="28" r="6"/>'+shine,
  chairs:'<path fill="#6c69a9" d="M0 0H156V80H0Z"/><path d="M53-3H91L124 80H25Z" fill="#e999ac"/>'+
    '<path fill="#443d79" d="M0 56L156 42V80H0Z"/><ellipse cx="75" cy="65" rx="51" ry="11" fill="#f4bd8c"/>'+
    '<g transform="translate(78 33)scale(1.04)">'+stool+'</g>'+shine+
    '<path d="M33 21L42 29M37 12L47 22M116 38L132 36M116 47L136 50" stroke-linecap="round" stroke="#ffdb83" stroke-width="3"/>'
}
const small:Record<FestivalKind,string>={milk:bottle,cook:pan,chairs:stool}
const icon=(shape:string,scale=1)=>'<svg viewBox="-35 -35 70 70" aria-hidden="true"><g transform="scale('+scale+')">'+shape+'</g></svg>'
export const festivalIcon=(k:FestivalKind)=>icon(small[k],k==='cook'?.62:1)
export const ingredientIcon=[
  icon('<circle r="26" fill="#ff6545"/><path d="M-21-18L-6-17L0-31L6-18L22-16L11-10L10 0L-3-9L-14-3L-11-13Z" fill="#64ae63"/>'),
  icon(egg,1.5),
  icon('<ellipse cy="-8" rx="28" ry="16" fill="#fff3d9"/><path d="M-31-7H31Q19 45-18 21Z" fill="#51c6c9"/>')
]
