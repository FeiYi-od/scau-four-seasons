// SPDX-License-Identifier: MIT
// The pinned commit supplies data only. No fetched string is evaluated as JavaScript.
const wushanNet = (() => {
  const {sources, files, sections} = directManifest;
  const payload = new Map();
  const status = document.querySelector('#prepare');
  const meter = document.querySelector('#received');
  const retry = document.querySelector('#retry');
  const required = Object.keys(files).filter(k => k !== 'tune' && k !== 'yellow' && !k.startsWith('thumb.'));
  const size = required.reduce((sum,k) => sum + files[k].size, 0);
  let completed = 0, cache, preferred = 0;
  retry.onclick = () => location.reload();

  function fail(message) {
    document.querySelector('#landing').hidden = false;
    status.textContent = message;
    letter.classList.remove('loading');
    letter.classList.add('failed');
    letter.querySelector('.loadingState').hidden=false;
    retry.hidden = false;
    meter.parentElement.hidden = true;document.getElementById('invite').hidden=true;
  }
  async function verified(bytes, info) {
    if (bytes.byteLength !== info.size) return false;
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    return Array.from(hash, b => b.toString(16).padStart(2,'0')).join('') === info.sha256;
  }
  async function read(id) {
    const info = files[id];
    // Stable key per path, checked against the current build's SHA-256 on every use.
    // cache.match/put do not issue network requests. Private browsing may disable them.
    const key = sources[0].replace(/\/[0-9a-f]{40}\/$/, '/wushan-local-cache/') + info.path;
    if (cache) {
      try {
        const hit = await cache.match(key);
        if (hit) {
          const bytes = await hit.arrayBuffer();
          if (await verified(bytes,info)) return bytes;
        }
      } catch { /* Network still works if local storage is unavailable. */ }
    }
    if (info.inline) {
      const data=Uint8Array.from(atob(info.inline),ch=>ch.charCodeAt(0)).buffer;
      if(!await verified(data,info)) throw Error(info.path);
      return data;
    }
    const bundled = id === 'districts' || id === 'pavement' || id === 'fleet' || id === 'grade' || id === 'detail744' || id === 'grip' || id === 'yellow';
    const order = bundled ? [2] : id === 'tune' ? [0] : [preferred, 1 - preferred];
    if (info.pack && !bundled) {
      if(directManifest.localFirst) order.unshift(2);
      else order.push(2);
    }
    for (const index of order) {
      const control = new AbortController();
      let timer = setTimeout(() => control.abort(), index === 0 ? 7000 : 16000);
      try {
        const url = index === 2 ? info.pack : sources[index] + info.path;
        const response = await fetch(url, {
          signal:control.signal, credentials:'omit', mode:'cors',
          redirect:'error', referrerPolicy:'no-referrer'
        });
        if (!response.ok) throw Error('HTTP ' + response.status);
        clearTimeout(timer);
        timer = setTimeout(() => control.abort(), 60000);
        const bytes = await response.arrayBuffer();
        if (!await verified(bytes,info)) throw Error('SHA-256 mismatch');
        if (cache) cache.put(key,new Response(bytes)).catch(() => {});
        return bytes;
      } catch (error) {
        if (index === preferred) preferred = 1 - preferred;
        console.warn(info.path, error.message);
      } finally {
        clearTimeout(timer);
      }
    }
    throw Error(info.path);
  }
  async function pool(list, concurrency, task) {
    let next = 0, stopped = false;
    await Promise.all(Array.from({length:concurrency}, async () => {
      while (!stopped && next < list.length) {
        const item = list[next++];
        try { await task(item); } catch(e) { stopped = true; throw e; }
      }
    }));
  }
  async function start() {
    if (!window.crypto?.subtle || !window.DecompressionStream || !window.WebGL2RenderingContext) {
      fail('请用支持 WebGL 2 的新版浏览器打开，在线部署需使用 HTTPS。');
      return;
    }
    if(!directManifest.offline)try { cache = await caches.open('wushan-public-assets-v1'); } catch {}
    meter.max = size;
    const mb = n => (n/1e6).toFixed(n<1e5?2:1);
    try {
      await pool(required, matchMedia('(pointer:coarse)').matches?4:6, async id => {
        const bytes = await read(id);
        payload.set(id, bytes);
        completed += bytes.byteLength;
        if (retry.hidden) {
          meter.value = completed;
          meter.parentElement.style.setProperty('--loaded',completed/size);
          byId('downloadPercent').textContent=Math.floor(100*completed/size)+'%';
          status.textContent = '载入五山校园　' + mb(completed) + ' / ' + mb(size) + ' MB';
        }
      });
    } catch (error) {
      fail('未能载入 ' + error.message.split('/').pop() + '。请检查网络后重试，或下载离线版。');
      return;
    }
    status.textContent = '正在绘制建筑和树木…';
    const profile = take('profile');
    for (const [id,[first,last]] of Object.entries(sections)) {
      payload.set(id,JSON.parse(new TextDecoder().decode(profile.slice(first,last))));
    }
    try{
      const unpack=k=>new Response(new Blob([take(k)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const [grid,local,profileGrid]=await Promise.all([unpack('grade'),unpack('detail744'),unpack('pavement')]);
      const grade=readGrade(grid);
      grade.detail=readDetails744(local,grade);
      grade.pavement=readPavement(profileGrid);
      runCampus(grade);
    }catch(error){
      console.error(error);
      fail('校园模型未能解码，请刷新后重试或打开离线版。');
    }
  }
  function take(id) {
    if (!payload.has(id)) throw Error('Missing data ' + id);
    const bytes = payload.get(id);
    payload.delete(id);
    return bytes;
  }
  function image(img,id) {
    const url = URL.createObjectURL(new Blob([take(id)], {type:'image/webp'}));
    const done = () => URL.revokeObjectURL(url);
    img.addEventListener('load',done,{once:true});
    img.addEventListener('error',done,{once:true});
    img.src = url;
  }
  async function thumbnails() {
    const pending = [...document.querySelectorAll('#catalog img[data-key]')];
    for (const img of pending) img.removeAttribute('data-key');
    await pool(pending, 5, async img => {
      const id = img.dataset.thumb;
      try {
        payload.set(id,await read(id));
        image(img,id);
      } catch {
        img.dataset.key = id;
      }
    });
  }
  async function music(player,button,toast) {
    if (button.disabled) return;
    button.disabled = true;
    try {
      if (!player.src) {
        button.setAttribute('aria-busy','true');
        player.src = URL.createObjectURL(new Blob([await read('tune')], {type:'audio/mp4'}));
        player.volume = .6;
      }
      if (player.paused) await player.play(); else player.pause();
    } catch (error) {
      toast(error.name === 'NotAllowedError' ? '配乐已就绪，再点一下播放' : '配乐暂时无法播放，可稍后重试');
    } finally {
      button.removeAttribute('aria-busy');
      button.disabled = false;
    }
  }
  const byId=id=>document.getElementById(id);
  const letter=byId('landing');
  let startId=location.hash.slice(1),startMode='ride',share=decodeShare(location.hash);
  function init(){
    const journal=byId('journal'),photo=byId('fullPhoto'),print=byId('printFrame');
    const choices=Array.from(byId('postcards').querySelectorAll('button'));
    const names=new Map(directManifest.starts);
    const shots=Array.from(byId('scenery').querySelectorAll('img'));
    const go=byId('go'),goMap=byId('goMap'),prefs=byId('beforePrefs'),toggle=byId('openOptions');
    const film=byId('campusShot'),making=byId('makingShot'),control=byId('filmControl');
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    const saveData=()=>navigator.connection?.saveData||['slow-2g','2g'].includes(navigator.connection?.effectiveType);
    let choice=0,paused=motion.matches||saveData(),resume=false,starting=false;
    let requested=0,autoplayTimer=0;
    // A slow or unsupported decoder must never block either 3D entry.
    function movieSource(key) {
      const clip=directManifest.films[key];
      if(clip.path)return clip.path;
      if(!clip.url){
        const data=Uint8Array.from(atob(clip.inline),ch=>ch.charCodeAt(0));
        clip.url=URL.createObjectURL(new Blob([data],{type:'video/mp4'}));
      }
      return clip.url;
    }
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

    function replaceHash(id){
      try{history.replaceState(history.state,'',location.pathname+location.search+'#'+id)}catch{}
    }
    function select(i,origin,shared=false){
      const {place,story}=choices[i].dataset;
      const same=!shared&&choice===i&&!origin&&!share&&startId===place;
      if(same){if(location.hash.slice(1)!==startId)replaceHash(startId);return}
      stopFilm();choice=i;
      if(shared){share=decodeShare(location.hash);if(!share)return;startId=location.hash.slice(1)}
      else{share=null;startId=origin||place}
      choices.forEach((btn,j)=>{
        btn.setAttribute('aria-pressed',String(i===j));
        shots[j].classList.toggle('printed',i===j);
        shots[j].setAttribute('aria-hidden',String(i!==j));
      });
      const title=shared?'分享的位置':(startId===place?choices[i].dataset.name:names.get(startId)[0]);
      byId('startPlace').textContent='从'+title+'出发';
      byId('shotName').textContent=story;
      go.setAttribute('aria-label','骑行漫游，从'+title+'出发');
      if(!origin&&!shared)replaceHash(startId);
      if(!paused)autoplayTimer=setTimeout(play,origin?380:120);
    }
    const initialShare=decodeShare(location.hash);
    const active=names.has(startId)?startId:directManifest.defaultStart;
    if(initialShare){share=initialShare;select(initialShare.season,null,true)}
    else select(names.get(active)[1],active);
    window.addEventListener('hashchange',()=>{
      const id=location.hash.slice(1);
      const nextShare=decodeShare(location.hash);
      if(nextShare){
        if(starting){ location.reload();return }
        share=nextShare;select(nextShare.season,null,true);
        return;
      }
      if(!names.has(id)){
        // Match a fresh load when a fragment is cleared, malformed or opens the album.
        if(!starting){
          const fallback=directManifest.defaultStart;
          select(names.get(fallback)[1],fallback);
          if(id==='album'&&!journal.open&&!photo.open)byId('viewAlbum').click();
        }
        return;
      }
      if(starting){ location.reload();return }
      share=null;select(names.get(id)[1],id);
    });
    if(location.hash==='#album')byId('viewAlbum').click();
    choices.forEach((btn,i)=>{
      btn.onclick=()=>select(i);
      btn.onkeydown=e=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
        e.preventDefault();
        const j=e.key==='Home'?0:e.key==='End'?choices.length-1:(i+(e.key==='ArrowLeft'?-1:1)+choices.length)%choices.length;
        select(j);choices[j].focus({preventScroll:true});
      };
    });
    swipe(byId('scenery'),d=>select((choice+d+choices.length)%choices.length));
    function quickStart(e){
      if(letter.hidden||starting||e.repeat||e.metaKey||e.altKey||e.ctrlKey)return;
      if(journal.open||photo.open)return;
      if(!prefs.hidden){if(e.key==='Escape')options(false,true);return}
      if(e.key.toLowerCase()==='w'){e.preventDefault();go.click()}
      if(e.key.toLowerCase()==='m'){e.preventDefault();goMap.click()}
    }
    document.addEventListener('keydown',quickStart);
    status.textContent=directManifest.offline?'离线版 · 资源已内置':'在线首载约 '+(size/1e6).toFixed(1)+' MB';
    function enter(wanted){
      if(starting)return;
      starting=true;startMode=wanted;
      document.removeEventListener('keydown',quickStart);
      stopFilm();options(false);
      go.disabled=true;goMap.disabled=true;
      letter.classList.add('loading');

      byId('loadingStatus').append(letter.querySelector('.slip'));
      byId('where').textContent=wanted==='map'?'正在展开全景地图':'正在前往'+(share?'分享的位置':names.get(startId)[0]);
      const touch=matchMedia('(pointer:coarse)').matches;
      byId('firstRide').textContent=wanted==='map'
        ?(touch?'双指缩放，点地标进入校园。':'滚轮缩放，点地标进入校园。')
        :(touch?'左手转向，右手加速，滑动看两旁。':'按 W 加速，A / D 转向，按 F 下车走走。');
      letter.querySelector('.loadingState').hidden=false;
      byId('invite').hidden=true;
      const rider=byId('ride').querySelector('.blueMark');
      const symbol=wanted==='ride'?rider:byId('goMap').querySelector('.paperPin');
      const marker=rider.cloneNode(false);
      if(wanted==='ride')marker.append(rider.firstElementChild.cloneNode(true));
      else{
        marker.setAttribute('viewBox','124 4 42 52');
        marker.append(symbol.cloneNode(true));
      }
      marker.classList.add('progressMark');
      meter.after(marker);
      meter.parentElement.hidden=false;
      status.textContent='正在加载校园模型…';
      start().catch(error=>{console.error(error);fail('校园数据未能展开，请重新载入。')});
    }
    go.onclick=()=>enter('ride');
    goMap.onclick=()=>enter('map');
  }
  return {init,startId:()=>startId,startMode:()=>startMode,share:()=>decodeShare(location.hash),fail,take,image,thumbnails,music,read,has:id=>payload.has(id)};
})();
