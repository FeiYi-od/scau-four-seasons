// SPDX-License-Identifier: MIT
// The first walk and the lakeside outing each have a small illustrated kit.
// Keep the drawing and its proportions identical in the grid and detail pane.
const water='<path fill="#dff8ff" d="M12 7v3l-3 4v13q0 2 2 2h10q2 0 2-2V14l-3-4V7Z"/><path fill="#7ad2dd" d="M9 17q3-3 7 0t7 0v8H9Z"/><path fill="#5196bc" d="M12 3h8v4h-8Z"/><path d="M13 12l-1 2m1 5v3" stroke="white"/>'
const glyphs:Record<string,string>={
  water,
  sports:water.replace('#7ad2dd','#ffbe5d').replace('#5196bc','#ef8e58')+'<path fill="white" d="M17 15l-4 6h3l-1 4 5-7h-3Z"/>',
  bread:'<path fill="#ecaa4f" d="M3 20a13 12 0 1 1 26 0q-3 7-13 7T3 20Z"/><path fill="#ffda79" d="M3 18a13 11 0 0 1 26 0Q16 26 3 18Z"/><path d="m10 9 12 12M5 13l9 9m3-15 11 11M21 9 9 21m17-8-9 9M14 8 4 18" stroke="#ab6728"/>',
  bar:'<g transform="rotate(28 16 16)"><path fill="#efa653" d="M9 3h14v26H9Z"/><path fill="#fff4cb" d="M9 10h14v12H9Z"/><path d="M9 6h14M9 26h14M12 19l8-6m-5 3v-3m2 5h2"/></g>',
  towel:'<path fill="#66b9ae" d="M7 6h18v20H7z"/><path fill="#c6eddb" d="M11 6h14v17H11Z"/><path d="M11 18h14m-14 2h14M7 9h4M7 12h4"/>',
  notebook:'<g transform="rotate(9 16 16)"><rect x="6" y="5" width="20" height="24" rx="2" fill="#fffbdf"/><rect x="6" y="3" width="20" height="23" rx="2" fill="#83cbb1"/><path d="M10 3v23m11-23v23"/><path fill="#fff6db" d="M13 9h5v4h-5z"/></g>',
  camera:'<path fill="#f8edd3" d="M5 8h4l2-3h10l2 3h4q3 0 3 3v13q0 2-2 2H4q-2 0-2-2V11q0-3 3-3Z"/><path fill="#557a7d" d="M2 13h28v10H2Z"/><circle cx="16" cy="17" r="8" fill="#fcf7df"/><circle cx="16" cy="17" r="5" fill="#47798e"/><path d="m14 16 1-1" stroke="white" stroke-width="2.5"/><path d="M25 11h1"/>',
  film:'<path fill="#7c8c8d" d="M12 10h17v16H12Z"/><path d="M21 13h1m3 0h1m-5 10h1m3 0h1" stroke="#fff3d8"/><path d="M4 7h14v21H4Z" fill="#fcbd4c"/><path fill="#4c635e" d="M3 6h16v4H3zm0 18h16v4H3zM8 3h6v3H8Z"/><path d="M7 15h8m-8 4h4"/>',
  kite:'<path fill="#eba452" d="M4 8l17-5 7 14-17 4Z"/><path fill="#f9df88" d="M4 8l12 5 12 4-17 4Z"/><path d="M21 3 11 21q-6 3-5 8"/><path fill="#70c8c8" d="m5 21 7 7 1-4-10 1Z"/>',
  postcard:'<g transform="rotate(-9 16 16)"><path d="M3 7h26v18H3Z" fill="#fff4d1"/><path d="M17 10v12m3-5h6m-6 3h4"/><path d="M5 21l4-6 3 3 3-2v5Z" fill="#8bc6af"/><circle cx="12" cy="12" r="1.5" fill="#ffd060"/><path fill="#e38b73" d="M22 9h4v5h-4Z"/></g>',
  milk:'<path fill="#fdf3d8" d="M9 7h14l3 5v16H6V12Z"/><path fill="#83bde6" d="M9 4h14v3H9zm-3 8h20v5H6zm0 12h20v4H6z"/><path d="M21 7v21m0-16 2-5M10 20h7"/>',
  fruit:'<path d="M15 8C-2 9 4 29 16 28 29 30 34 10 17 8Z" fill="#bbd789"/><path d="M15 10q1-7-5-8m6 6q1-7 9-5-2 6-9 5Z" fill="#5ea573"/><path fill="#fba08d" d="M8 18c-1-8 18-8 16 0s-15 8-16 0Z"/><path d="M14 17h.2m4 3h.2"/>'
}
export function illustrated(id:string){
  const shape=Object.hasOwn(glyphs,id)?glyphs[id]:undefined
  if(shape)return '<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="#314e46" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">'+shape+'</svg>'
}
