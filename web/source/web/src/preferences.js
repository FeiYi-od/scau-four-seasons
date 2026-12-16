// SPDX-License-Identifier: MIT
const preferences=(()=>{
  const by=id=>document.getElementById(id);
  const box=by('options'),toggle=by('gear'),menu=by('settings');
  const dock=by('seasonDock'),seasons=by('season'),tab=by('seasonSwitch');
  const current=tab.querySelector('span');
  function expand(open,returnFocus=false){
    seasons.hidden=!open;
    tab.setAttribute('aria-expanded',open);
    tab.setAttribute('aria-label',open?'收起季节':'切换季节，当前为'+current.textContent+'季');
    tab.title=open?'收起季节':'切换季节';
    if(returnFocus)tab.focus({preventScroll:true});
  }
  tab.onclick=()=>expand(seasons.hidden);
  seasons.addEventListener('click',e=>{
    if(e.target.closest('button'))expand(false,e.detail===0);
  });
  for(const event of ['pointerdown','focusin'])document.addEventListener(event,e=>{
    if(!seasons.hidden&&!dock.contains(e.target))expand(false);
  },true);
  document.addEventListener('keydown',e=>{
    if(seasons.hidden)return;
    if(e.key==='Escape'){
      expand(false,true);e.stopPropagation();e.preventDefault();
    }else if(e.key.toLowerCase()==='h')expand(false);
  },true);
  const hiddenByGate=[...document.querySelectorAll('body > :is(header,main,#scene,#deck,#ridePanel,#seasonDock,#instruments,#guide,#credits)')];
  const gate=by('landing');
  const gateState=()=>{
    for(const node of hiddenByGate)node.inert=!gate.hidden;
    if(gate.hidden){box.remove()}
  };
  gateState();
  new MutationObserver(gateState).observe(gate,{attributes:true,attributeFilter:['hidden']});
  let saved={};
  try {saved=JSON.parse(localStorage.getItem('wushan-display-v1'))||{}} catch {}
  const model={
    fine:typeof saved.fine==='boolean'?saved.fine:!matchMedia('(pointer:coarse)').matches&&innerWidth>=900,
    hands:saved.hands!==false, look:saved.look!==false
  };
  model.season=i=>{
    current.textContent=seasons.children[i].textContent;
    if(seasons.hidden)expand(false);
  };
  function repaint(){
    by('lookMode').setAttribute('aria-pressed',model.look);
    by('turnMode').setAttribute('aria-pressed',!model.look);
    by('qualityLow').setAttribute('aria-pressed',!model.fine);
    by('qualityHigh').setAttribute('aria-pressed',model.fine);
    by('showHands').setAttribute('aria-checked',model.hands);
    by('qualityNote').textContent=model.fine?'树影更细，水面倒影更清晰':'优先保持骑行流畅';
    try {localStorage.setItem('wushan-display-v1',JSON.stringify({fine:model.fine,hands:model.hands,look:model.look}))} catch {}
    model.changed?.();
  }
  by('lookMode').onclick=()=>{model.look=true;repaint()};
  by('turnMode').onclick=()=>{model.look=false;repaint()};
  by('qualityLow').onclick=()=>{model.fine=false;repaint()};
  by('qualityHigh').onclick=()=>{model.fine=true;repaint()};
  by('showHands').onclick=()=>{model.hands=!model.hands;repaint()};
  by('getOff').onclick=()=>by('walk').click();
  const slider=by('lightTime');
  by('auxTools').append(by('sound'),by('fullscreen'));
  by('howto').onclick=()=>{menu.close();by('about').click()};
  toggle.onclick=()=>{
    model.pause?.();
    by('graphics').append(box);
    expand(false);
    slider.value=by('hour').value;
    by('clockLabel').textContent=by('readout').textContent;
    slider.setAttribute('aria-valuetext',by('readout').textContent);
    menu.showModal();
    toggle.setAttribute('aria-expanded','true');
  };
  slider.oninput=slider.onchange=()=>model.adjustTime?.(slider.value);
  menu.onclose=()=>{
    toggle.setAttribute('aria-expanded','false');
    toggle.focus({preventScroll:true});
  };
  by('finishPrefs').onclick=()=>menu.close();
  menu.onclick=e=>{
    if(e.target!==menu)return;
    const r=menu.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)menu.close();
  };
  repaint();
  return model;
})();
