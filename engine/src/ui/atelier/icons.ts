// SPDX-License-Identifier: MIT
const path:Record<string,string>={
  back:'M14 5l-7 7 7 7',next:'M10 5l7 7-7 7',down:'m6 9 6 6 6-6',
  close:'M6 6l12 12M6 18L18 6',undo:'M8 4 3 9l5 5M3 9h12a5.5 5.5 0 1 1 0 11h-3',
  redo:'M16 4l5 5-5 5m5-5H9a5.5 5.5 0 1 0 0 11h3',
  refresh:'M3 11a9 9 0 1 1 1 6M3 5v6h6',check:'M4 12l5 5L20 6',
  save:'M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5',
  open:'M12 15V3M8 7l4-4 4 4M4 15v5h16v-5',
  focus:'M3 8V4h4m10 0h4v4m0 8v4h-4M7 20H3v-4m5-4a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  face:'M5 10V8a7 6 0 0 1 14 0v2l-1 6c-.6 2-4.4 6-6 6s-5.4-4-6-6l-1-6M8 10h1.5m5 0H16M10 16q2 1 4 0m-2-5v2h-.5',
  eye:'M2 12Q12-2 22 12 12 26 2 12Zm6 0a4 4 0 1 1 8 0 4 4 0 1 1-8 0m4 0h.15',
  star:'M11 3c.8 6.7 2.6 8.1 8.5 9-5.9 1-7.7 2.2-8.5 9-1.1-6.8-2.5-8-8.5-9 6-.9 7.4-2.3 8.5-9ZM19 2v5m-2.5-2.5h5M4 17v4m-2-2h4',
  hair:'M9 20q-6 0-7-4c2-2 1-6 3-10 2-4 7-5 10-3 7 0 5 10 7 14-1 2-3 3-6 3M14 6q-1 4-7 6 0 7 5 9 5-2 5-9l-2-2',
  body:'M12 2a3 3 0 1 0 0 6 3 3 0 1 0 0-6M2 20v-3q0-5 6-6l4 2 4-2q6 1 6 6v3m-16 0v-3m12 3v-3',
  clay:'M12 2 3 7v10l9 5 9-5V7L12 2Zm0 20V12L3 7m9 5 9-5M8 5l9 5',
  rotate:'M3 13a9 4 0 1 1 4 3.4M2 9l1 4 4-1M12 3v3m0 14v1',
  light:'M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  pause:'M8 5v14m8-14v14',play:'M7 4v16l12-8L7 4Z',
  more:'M6 12h.1m5.9 0h.1m5.9 0h.1',
  compare:'M12 2v20M8 5H4v14h4m8 0h4V5h-4M8 12H2m2.5-2.5L2 12l2.5 2.5M16 12h6m-2.5-2.5L22 12l-2.5 2.5',
  random:'M3 6h3c6 0 5 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 3.5-2.5m5-7Q16 6 18 6h3m-3-3 3 3-3 3',
  dice:'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm1.5 4.5h.5m8-.01h.5m-4.75 4.5h.5m-4.75 4.5h.5m8-.01h.5',
  pin:'M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
  hint:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-2.5-11a2.5 2.5 0 1 1 4.1 2c-1.7 1-1.6.8-1.6 2m0 2.5v.1',
  reset:'M4 11a8 8 0 1 1 1 5M3 5l1 6 6-1',
  target:'M8 4H4v4m12-4h4v4m0 8v4h-4M8 20H4v-4M9 12h6m-3-3v6',
  right:'M4 12h16m-6-6 6 6-6 6',
  moreH:'M4 7h16M4 12h16M4 17h16'
}
export const icon=(name:string,size=20)=>'<svg viewBox="0 0 24 24" aria-hidden="true" width="'+size+'" height="'+size+'" fill="none" stroke="currentColor" stroke-width="'+(name==='more'?3.4:1.65)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+path[name]+'"/></svg>'
export const mark='<svg viewBox="0 0 48 34" width="47" height="34" fill="currentColor" aria-hidden="true"><path d="m1 27 14-21 4 6-10 15H1Zm12 0L29 2l3.5 6L20 27h-7Zm11 0L38 6l4 6-10 15h-8Zm12 0 7-11 4 6-3 5h-8Z"/><path d="M2 31h41" stroke="currentColor" opacity=".5"/></svg>'
