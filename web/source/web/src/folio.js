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
    const file=directManifest.album[pages[i][1+j*2]];
    return file.path||('data:image/webp;base64'+','+file.inline);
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
