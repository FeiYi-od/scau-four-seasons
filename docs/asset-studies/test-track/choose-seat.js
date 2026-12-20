// SPDX-License-Identifier: GPL-3.0-only
// Role changes start a new service. Camera changes never reset the route.
export function chooseSeat({el,seats,select,pause}){
  const dialog=el('roleDialog'),chart=el('seatChart');
  const driver=el('chooseDriver'),passenger=el('choosePassenger');
  let active=-1,initial=true;
  function choose(number){
    if(number!==active||initial)select(number);
    active=number;
    initial=false;
    dialog.close();
  }
  function expand(show){
    el('seatPicker').hidden=!show;
    passenger.setAttribute('aria-expanded',String(show));
  }
  function show(){
    pause();
    el('closeRoles').hidden=initial;
    el('roleIntro').textContent=initial?'泰山九栋出发，沿途各站上下客':'更换身份或座位会从泰山九栋重新出发';
    driver.setAttribute('aria-pressed',String(!initial&&!active));
    for(const cell of chart.querySelectorAll('button')){
      cell.setAttribute('aria-pressed',String(Number(cell.dataset.seat)===active));
    }
    expand(active>0);
    dialog.showModal();
  }
  seats.forEach((s,i)=>{
    const b=document.createElement('button');
    b.style.gridColumn=s.userData.row;
    b.style.gridRow=2-Math.sign(s.position.x);
    b.textContent=String(i+1).padStart(2,'0');
    b.dataset.seat=i+1;
    b.title=b.textContent+' 号座 · '+(!i?'副驾':s.userData.rear_facing?'朝后':'朝前');
    b.setAttribute('aria-label',b.title);
    b.onclick=()=>choose(i+1);
    chart.appendChild(b);
  });
  driver.onclick=()=>choose(0);
  passenger.onclick=()=>expand(true);
  el('closeRoles').onclick=()=>dialog.close();
  dialog.oncancel=e=>{if(initial)e.preventDefault()};
  window.addEventListener('keydown',e=>{
    if(!dialog.open)return;
    e.stopImmediatePropagation();
    if(e.code==='KeyP'&&!e.repeat&&!initial)dialog.close();
  },true);
  return {dialog,show,init(test){
    initial=!test;
    if(initial)show();
  }};
}
