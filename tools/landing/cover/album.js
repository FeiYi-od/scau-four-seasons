'use strict';
// SPDX-License-Identifier: MIT
// Each spread uses the cover still and two prints loaded only when opened.
function bindAlbum({photo,print,choices,shots,byId,suspend,continueFilm,motion,current,depart}) {
  const pages=[
    ['行政楼前，花开两色','沿着稻香草海往前走，红墙就在两排花树的尽头。','稻香草海','08','五号楼 · 绿瓦红柱','09','图书馆 · 石上题字'],
    ['宁荫湖上，双鹅过桥','荷叶轻轻摇了两下，桥下游来一对黑天鹅。','宁荫湖畔','07','西南门 · 校巴','24','荷塘 · 初绽'],
    ['牌坊门下的秋光','走到牌坊下，金字上还留着斑驳的树影。','茶山牌坊门','10','北部实验田','34','牌坊 · 金字与瓦当'],
    ['洪泽湖畔的暖冬','落羽杉红了，水里还映着惠泽亭的绿瓦。','冬日杉林','06','杉影里的黑天鹅','23','标本园老传达室']
  ];
  const viewer=byId('light48'),big=viewer.querySelector('img'),shotsOnPage=[...print.querySelectorAll('.snap48')];
  const tabs=[...print.querySelectorAll('.tabs48 button')],book=print.querySelector('.book48');
  const label=viewer.querySelector('.largeNav48 span'),arrows=viewer.querySelectorAll('.largeNav48 button');
  const num=x=>String(x).padStart(2,'0');
  let page=0,at=0,drag=null,ignoreClick=false;
  function src(i,j){
    if(j===0)return shots[i].src;
    return './home/leaf-'+pages[i][1+j*2]+'.webp';
  }
  function picture(img,i,j) {
    const caption=pages[i][2+j*2];
    img.alt=caption;
    img.onerror=()=>{
      img.onerror=null;
      img.alt='图片暂时无法加载，显示本季封面';
      img.src=shots[i].src;
      if(img===big)label.textContent=img.alt;
      else img.nextElementSibling.textContent='本季封面 · 原图暂无';
    };
    img.src=src(i,j);
    return caption;
  }
  function show(i,animate=true){
    const next=(i+pages.length)%pages.length,dir=i>page?1:-1;
    if(animate&&next!==page&&!motion.matches){
      const leaf=book.querySelector(dir>0?'.recto48':'.verso48');
      leaf.getAnimations().forEach(a=>a.cancel());
      leaf.animate([{transform:'perspective(1300px) rotateY('+(-dir*21)+'deg)',opacity:.65},{transform:'none',opacity:1}],{duration:320,easing:'cubic-bezier(.16,.64,.28,1)'});
    }
    page=next;
    print.dataset.season=page;
    tabs.forEach((tab,j)=>tab.setAttribute('aria-pressed',String(j===page)));
    byId('printTitle').textContent=pages[page][0];
    byId('seal48').textContent=choices[page].textContent;
    byId('note48').textContent=pages[page][1];
    print.querySelector('.page48').textContent='—  '+num(2*page+2)+'  —';
    byId('printNumber').textContent=num(page+1)+' / 04';
    byId('albumRide').querySelector('span').textContent='从'+choices[page].dataset.name+'出发';
    shotsOnPage.forEach((btn,j)=>{
      const title=picture(btn.querySelector('img'),page,j);
      btn.querySelector('span').textContent=title;
      btn.setAttribute('aria-label','放大查看'+title);
    });
  }
  function enlarge(i){
    at=(i+12)%12;
    const pi=Math.floor(at/3);
    if(pi!==page)show(pi,false);
    label.textContent=picture(big,pi,at%3)+'　'+num(at+1)+' / 12';
    if(!viewer.open)viewer.showModal();
  }
  function turn(step){if(viewer.open)enlarge(at+step);else show(page+step)}
  function gesture(el){
    el.addEventListener('pointerdown',e=>{
      ignoreClick=false;
      drag=e.isPrimary&&e.button===0?[e.clientX,e.clientY]:null;
    });
    el.addEventListener('pointercancel',()=>{drag=null});
    el.addEventListener('pointerup',e=>{
      if(!drag||!e.isPrimary)return;
      const dx=e.clientX-drag[0],dy=e.clientY-drag[1];drag=null;
      if(Math.abs(dx)>38&&Math.abs(dx)>Math.abs(dy)*1.35){ignoreClick=true;turn(dx<0?1:-1)}
    });
    el.addEventListener('click',e=>{if(ignoreClick&&e.detail){e.stopPropagation();ignoreClick=false}},true);
  }
  gesture(book);gesture(viewer.querySelector('.large48'));
  document.addEventListener('keydown',e=>{
    if(!photo.open)return;
    if(e.altKey||e.metaKey||e.ctrlKey)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();turn(e.key==='ArrowLeft'?-1:1);
    }
  });
  shotsOnPage.forEach((btn,j)=>btn.onclick=()=>enlarge(3*page+j));
  tabs.forEach((btn,j)=>btn.onclick=()=>show(j));
  byId('viewAlbum').onclick=()=>{suspend();show(current(),false);photo.showModal()};
  byId('closePhoto').onclick=()=>photo.close();
  byId('printPrev').onclick=()=>turn(-1);
  byId('printNext').onclick=()=>turn(1);
  byId('albumRide').onclick=()=>{photo.close();depart(page)};
  byId('back48').onclick=()=>viewer.close();
  viewer.querySelector('.large48').onclick=()=>viewer.close();
  viewer.onclose=()=>{big.removeAttribute('src');if(photo.open)shotsOnPage[at%3].focus({preventScroll:true})};
  arrows[0].onclick=()=>turn(-1);arrows[1].onclick=()=>turn(1);
  photo.onclose=()=>{
    if(location.hash==='#album'){
      try{history.replaceState(history.state,'',location.pathname+location.search)}catch{}
    }
    continueFilm();
  };
}

  const byId=id=>document.getElementById(id);
  const letter=byId('landing');
    const journal=byId('journal'),photo=byId('fullPhoto'),print=byId('printFrame');
    const choices=Array.from(byId('postcards').querySelectorAll('button'));
    const shots=Array.from(byId('scenery').querySelectorAll('img'));
    const go=byId('go'),goMap=byId('goMap'),prefs=byId('beforePrefs'),toggle=byId('openOptions');
    const film=byId('campusShot'),making=byId('makingShot'),control=byId('filmControl');
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    const saveData=()=>navigator.connection?.saveData||['slow-2g','2g'].includes(navigator.connection?.effectiveType);
    let choice=0,paused=motion.matches||saveData(),resume=false,starting=false;
    let requested=0,autoplayTimer=0;
    // A slow or unsupported decoder must never block either 3D entry.
    const movieSource=key=>'./home/film-'+key+'.mp4';
    function playback(playing){
      control.title=playing?'暂停校园短片':film.ended?'重播校园短片':'播放校园短片';
      control.setAttribute('aria-label',control.title);
      byId('motionSign').setAttribute('d',playing?'M17 16h3.3v12H17zm6.7 0H27v12h-3.3z':'M19 15.9 28 22l-9 6.1Z');
    }
    const meterArc=byId('filmMeter');
    film.ontimeupdate=()=>{meterArc.style.strokeDashoffset=film.duration?1-film.currentTime/film.duration:1};
    film.onplaying=()=>{if(!starting){film.classList.add('onAir');playback(true)}};
    film.onpause=film.onended=()=>playback(false);
    film.onerror=()=>{film.classList.remove('onAir');playback(false)};
    function play(){
      if(starting||document.hidden||journal.open||photo.open||paused)return;
      const name=choices[choice].dataset.film;
      const version=requested;
      if(film.dataset.name!==name){
        film.dataset.name=name;film.src=movieSource(name);
      }
      film.muted=true;
      film.play().catch(()=>{if(requested===version)playback(false)});
    }
    function stopFilm(){
      ++requested;
      clearTimeout(autoplayTimer);
      film.pause();film.classList.remove('onAir');
      film.removeAttribute('src');delete film.dataset.name;film.load();
      meterArc.style.strokeDashoffset=1;playback(false);
    }
    control.onclick=()=>{
      clearTimeout(autoplayTimer);
      if(film.paused){paused=false;play()}
      else{paused=true;film.pause()}
    };
    function suspend(){
      resume=resume||!film.paused||(!paused&&!film.ended);
      film.pause();
      making.pause();
    }
    function continueFilm(){
      if(!resume||document.hidden||photo.open||journal.open)return;
      resume=false;play();
    }
    document.addEventListener('visibilitychange',()=>document.hidden?suspend():continueFilm());
    motion.addEventListener?.('change',()=>{if(motion.matches){paused=true;film.pause();making.pause()}});
    function options(on,focus=false){
      prefs.hidden=!on;toggle.setAttribute('aria-expanded',String(on));
      if(focus)toggle.focus({preventScroll:true});
    }
    options(false);
    toggle.onclick=()=>options(prefs.hidden);
    for(const name of ['pointerdown','focusin'])document.addEventListener(name,e=>{
      if(!prefs.hidden&&!prefs.contains(e.target)&&!toggle.contains(e.target))options(false);
    },true);
    bindAlbum({photo,print,choices,shots,byId,suspend,continueFilm,motion,
      current:()=>choice,depart:i=>{select(i);go.click()}});
    byId('readJournal').onclick=()=>{
      suspend();journal.showModal();journal.scrollTop=0;
      if(!making.src){
        making.src=movieSource('making');
        making.hidden=false;
        making.poster=byId('makingStills').querySelector('img').src;
        byId('makingStills').hidden=true;
      }
      making.muted=true;
      if(!motion.matches&&!saveData())making.play().catch(()=>{});
    };
    making.onerror=()=>{making.hidden=true;byId('makingStills').hidden=false};
    byId('closeJournal').onclick=()=>journal.close();
    journal.onclose=()=>{making.pause();continueFilm()};
    for(const dialog of [photo,journal])dialog.onclick=e=>{
      if(e.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
    };
    function swipe(surface,step){
      let origin=null;
      surface.onpointerdown=e=>{if(e.isPrimary)origin=[e.clientX,e.clientY]};
      surface.onpointercancel=()=>{origin=null};
      surface.onpointerup=e=>{
        if(!origin||!e.isPrimary||starting)return;
        const dx=e.clientX-origin[0],dy=e.clientY-origin[1];origin=null;
        if(Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)*1.4)step(dx<0?1:-1);
      };
    }
