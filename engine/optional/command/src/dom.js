// Standalone pages look up controls in document. A market session uses an
// isolated root and releases it when the player returns to the campus.
let panel=null,link=false;
export const $=id=>(panel||document).getElementById(id);
export const mount=node=>(panel?.getElementById('game')||document.body).append(node);
export function setPanel(node,rooms=false){panel=node;link=rooms}
export const embedded=()=>panel!=null;
export const roomsEnabled=()=>!embedded()||link;
export const gameSurface=()=>panel?.querySelector('.wsc-surface')||document.body;
let cleanup;
export function activeMenu(fn){cleanup=fn}
export function dismissMenu(){const x=cleanup;cleanup=null;x?.()}
