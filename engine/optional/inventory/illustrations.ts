// SPDX-License-Identifier: MIT
// Both inventories use a single 32-unit drawing per object. No separate
// sprite requests, no copies inside each pack and no generated asset URLs.
const tile=(d:string,color?:string)=>'<path'+(color?' fill="'+color+'"':'')+' d="'+d+'"/>'
const disc=(x:number,y:number,r:number,c:string)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
const tilt=(angle:number,svg:string)=>'<g transform="rotate('+angle+' 16 16)">'+svg+'</g>'
const ivory='#fff1cc',white='#f7fffc',sun='#f6ba49',aqua='#72cfc2',denim='#77b8df',rose='#ff8d78',pine='#49726b',steel='#b4cfd8'
const spark=tile('M16 9l2 5 5 1-4 4 1 5-4-3-5 3 1-5-4-4 6-1Z',ivory)
const cross=tile('M14 11h4v4h4v4h-4v4h-4v-4h-4v-4h4Z',white)
const coin=disc(16,16,12,sun)+disc(16,16,9,'#e99a36')+spark
const leaf=tile('M16 25V14m0 5q-10 0-9-9 8 0 9 9Zm0-4Q15 5 24 6q0 9-8 9Z',aqua)
const medal=tile('M5 3h8l5 10-6 4ZM27 3h-8l-5 10 6 4Z',rose)+disc(16,20,9,sun)+tile('M16 15v10m-3 0h6m-6-7 3-3')
const bound=(color:string)=>tile('M6 5q0-2 2-2h18v26H8q-2 0-2-2Z',color)+tile('M26 25H8q-4 2 0 4h18Z',ivory)+tile('M10 3v22')
const card=(color:string)=>tile('M5 6h22q2 0 2 2v16q0 2-2 2H5q-2 0-2-2V8q0-2 2-2Z',ivory)+tile('M3 10h26v4H3Z',color)
const wrap=(color:string)=>tile('M9 5h14l2 3v18q0 2-2 2H9q-2 0-2-2V8Z',color)+tile('M7 9h18M7 24h18M11 6h10')
const blossom=(color:string)=>Array.from({length:5},(_,i)=>tilt(72*i,tile('M16 16C1 9 14-4 16 5c5-8 12 6 0 11Z',color))).join('')+disc(16,16,3,ivory)
const dial=(color:string)=>disc(16,17,11,color)+disc(16,17,8,ivory)+tile('M16 12v5l4 2')
const tube=(color:string)=>tile('M10 5h12v22q-6 4-12 0Z',color)+tile('M10 8h12m-12 16h12M13 12v9')+tile('M10 3h12v4H10z',steel)

const water='<path fill="#dff8ff" d="M12 7v3l-3 4v13q0 2 2 2h10q2 0 2-2V14l-3-4V7Z"/><path fill="#7ad2dd" d="M9 17q3-3 7 0t7 0v8H9Z"/><path fill="#5196bc" d="M12 3h8v4h-8Z"/><path d="M13 12l-1 2m1 5v3" stroke="white"/>'
const glyphs:Record<string,string>={
  pin:blossom('#db87c2'),
  album:bound('#7bb4cc')+tile('M12 8h12v12H12Z',ivory)+tile('M12 19l4-6 3 3 2-2 3 5Z',aqua)+disc(20,11,1,sun),
  specimen:tile('M6 3h20v26H6Z',ivory)+leaf+tile('M12 23h8v2h-8Z',sun),
  badge:disc(16,16,12,denim)+disc(16,16,9,ivory)+tile('M8 19l5-6 3 3 3-6 5 9Z',aqua)+tile('M12 22h8'),
  sketch:tilt(-8,tile('M6 4h19v24H6Z',ivory)+tile('M9 23h13M11 20v-9h10v9m-6 0v-7h2v7M9 11l7-4 7 4Z',steel))+tile('M21 26 27 9l3 1-6 17-4 2Z',sun),
  years:bound('#a66355')+tile('M13 7h10v13H13Z',sun)+tile('M15 10h6m-6 4h6m-6 3h3'),
  medal,
  orchid:blossom(sun),
  card:tilt(-7,card(denim)+disc(10,19,3,aqua)+tile('M16 18h9m-9 4h5')),
  keys:tilt(-20,disc(14,10,7,steel)+disc(14,10,4,ivory)+tile('M12 14h4v8h4v3h-4v4h-4Z',sun)+tile('M21 8l6 5v10h-6ZM24 14v5',aqua)),
  stopwatch:tile('M13 2h6v6h-6ZM23 10l4-4m-2-1 3 3',steel)+dial(denim),
  whistle:tilt(-24,tile('M11 10h18v6l-10 3a8 8 0 1 1-8-9Z',steel)+disc(11,18,4,denim)+tile('M18 12h4m3 2h4')),
  torch:tilt(-34,tile('M7 4h18v8l-4 4v12H11V16l-4-4Z',pine)+tile('M7 4h18v5H7Z',sun)+tile('M14 16h4v6h-4Z',rose)),
  gloves:tilt(-13,'<g transform="translate(2 2) scale(.875)">'+tile('M8 25 4 14q-1-4 3-3l3 4V5q1-3 4-1l1 8V3q2-3 4 0l1 9V5q2-3 4 0v9l1-5q3-2 3 1l-2 11-4 6Z',denim)+tile('M8 24h15v5H8Zm3-7h11v4H11Z',pine)+'</g>'),
  headset:tile('M3 19V14a13 12 0 0 1 26 0v5h-4v-5a9 8 0 0 0-18 0v5Z',steel)+tile('M4 15h7v12H6l-3-5Zm24 0h-7v12h5l3-5Z',pine)+tile('M9 15v12m14-12v12'),
  compass:disc(16,5,3,sun)+disc(16,17,12,sun)+disc(16,17,9,ivory)+tile('M11 24l3-9 7-5-3 9Z',rose)+tile('M11 24l3-9 4 4Z',denim),
  trophy:tile('M8 7H3q0 10 9 10m12-10h5q0 10-9 10M16 17v10')+tile('M7 4h18q0 16-9 16T7 4ZM11 24h10v4H11Z',sun)+tile('M10 6q0 6 3 8M8 29h16'),
  map:tile('M3 7l8-3 10 4 8-3v20l-8 3-10-4-8 3Z',ivory)+tile('M11 4v20l10 4V8Z',aqua)+tile('M4 20l5-5 6 4 9-9 4 1')+disc(24,11,2,rose),
  flask:tilt(10,tube(aqua)+tile('M10 5h12v6H10Z',pine)+tile('M14 4h4')+disc(16,17,2,ivory)),
  shuttle:tilt(28,tube(rose)+tile('M11 12h10l-3 7h-4Z',ivory)+disc(16,20,2.2,white)),
  pods:tilt(12,tile('M7 6h18l-2 19-4 3h-6l-4-3Z',steel)+disc(13,20,3.3,aqua)+disc(19,21,3,sun)+disc(16,15,3.2,rose)+tile('M6 4h20v5H6Z',pine)),
  permit:tilt(-9,card(aqua)+tile('M12 23v-6h5a2 2 0 0 1 0 4h-5M6 10h20')),
  token:tile('M4 3h8l4 9 4-9h8l-6 12H10Z',aqua)+disc(16,19,10,sun)+'<g transform="translate(0 2)">'+spark+'</g>',
  record:tilt(9,card(rose)+tile('M8 18h2m3 0h11M8 22h2m3 0h8')),
  water,
  tea:wrap('#eb9b5e')+disc(16,17,6,'#ffe583')+tile('M16 11v12m-5-9 10 6m-10 0 10-6'),
  coffee:tile('M7 9h18l-2 19H9Z','#bc8254')+tile('M5 6h22v4H5zm3-3h16v3H8Z',ivory)+tilt(25,disc(16,18,5,ivory)+tile('M16 13q-4 3 0 5t0 5')),
  juice:wrap('#efaaac')+disc(14,18,4,rose)+disc(20,19,3.5,ivory)+tile('M12 11q5-2 7 3-5 1-7-3Z',aqua),
  biscuit:disc(16,16,12,'#e6a052')+disc(16,16,9,'#ffdf97')+tile('M12 12h1m5 0h1m-4 4h1m3 4h1m-8 0h1'),
  rice:tile('M3 21 14 5q2-3 5 0l10 16q1 4-4 6H7q-5-2-4-6Z','#86b971')+tile('M3 21 21 8M7 15l20 10M10 27l12-13M16 4l3 5'),
  candy:tilt(-32,tile('M10 13 3 9v14l7-4m12 0 7 4V9l-7 4Z',aqua)+disc(16,16,8,white)+tile('M11 10q9 3 10 12M8 15q6 3 7 9')),
  bandage:tilt(-37,tile('M8 10h16a6 6 0 0 1 0 12H8a6 6 0 0 1 0-12Z','#f3bd89')+tile('M12 11h8v10h-8Z',ivory)+tile('M7 14v1m2 2v1m14-4v1m2 2v1')),
  care:tile('M10 9V6q0-2 2-2h8q2 0 2 2v3M4 8h24q2 0 2 2v15q0 2-2 2H4q-2 0-2-2V10q0-2 2-2Z',rose)+tile('M6 8v19M26 8v19')+cross,
  tape:tile('M6 7h13a9 9 0 0 1 0 18H4v-5h8Z',aqua)+disc(19,16,9,'#83aadd')+disc(19,16,4,ivory)+tile('M4 20h6m-3 0v5'),
  cold:tilt(7,wrap(denim)+tile('M16 12v10m-5-7 10 5m-10 0 10-5M14 13l2 1 2-1M14 21l2-1 2 1')),
  pads:tilt(14,tile('M7 5q9-4 18 0l-1 20q-8 7-16 0Z',pine)+tile('M4 8h24v5H4zm1 10h22v5H5Z',aqua)+tile('M11 7h10q4 12-5 17-9-5-5-17Z',steel)+tile('M13 11h6m-6 4h6')),
  vest:tile('M4 12Q8 10 7 4l5-1q4 9 8 0l5 1q-1 6 3 8v16H4Z',denim)+tile('M5 14h22v4H5zm0 7h22v3H5Z',pine)+tile('M12 3l4 9 4-9m-4 9v16'),
  coin,
  ticket:tilt(-15,tile('M3 8h26v5a3 3 0 0 0 0 6v5H3v-5a3 3 0 0 0 0-6Z',sun)+tile('M21 9v3m0 3v2m0 3v3M8 13h10m-10 5h6')),
  book:bound('#669f83')+tile('M13 7h10v13H13Z',ivory)+tile('M16 18q-2-8 5-9 1 6-5 9Z',aqua),
  lens:tilt(29,tile('M7 8h18v17q-9 5-18 0Z',pine)+tile('M7 13q9 5 18 0v5q-9 5-18 0Z',steel)+tile('M7 8a9 4 0 1 0 18 0 9 4 0 1 0-18 0Z',denim)+tile('M11 8h3')),
  pen:tilt(38,tile('M13 5h6v19l-3 5-3-5Z',denim)+tile('M13 4h6v8h-6ZM13 23h6l-3 6Z',steel)+tile('M13 8h-2v10')),
  pencil:tilt(41,tile('M13 5h6v18l-3 6-3-6Z',sun)+tile('M13 3h6v5h-6Z',rose)+tile('M13 22h6l-3 7Z',ivory)+tile('M16 10v10')),
  ruler:tilt(36,tile('M11 3h10v26H11Z',sun)+tile('M11 7h6m-6 4h3m-3 4h6m-6 4h3m-3 4h6')),
  drive:tilt(35,tile('M11 3h10v10H11Z',steel)+tile('M9 11h14v16q0 2-2 2H11q-2 0-2-2Z',aqua)+tile('M14 6v1m4-1v1m-6 8h8m-6 9h4')),
  power:tilt(10,tile('M8 4h16q2 0 2 2v20l-3 3H6V7Z',steel)+tile('M7 4h16v22H5V6Z',denim)+tile('M16 8l-6 8h4l-1 6 6-9h-4Z',ivory)+tile('M8 7h2')),
  cable:tile('M7 8v11a9 9 0 1 0 18 0v-5M11 9v10a5 5 0 1 0 10 0v-5Z',steel)+tile('M5 5h8v7H5zm14 4h8v8h-8Z',aqua)+tile('M7 2v3m4-3v3m10 0v4m4-4v4'),
  radio:tile('M7 11 24 3M4 10h24v17H4Z',aqua)+disc(12,18.5,5.2,ivory)+tile('M21 14h4m-4 4h4m-4 4h2M11 17v3m3-3v3'),
  watch:tile('M11 3h10v26H11Z',pine)+tile('M9 8h14q2 0 2 2v12q0 2-2 2H9q-2 0-2-2V10q0-2 2-2Z',steel)+tile('M10 11h12v10H10Z',aqua)+tile('M13 14v4h2m3-4h1v4'),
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
