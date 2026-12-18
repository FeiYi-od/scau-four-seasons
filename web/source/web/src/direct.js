// SPDX-License-Identifier: MIT
// The pinned commit supplies data only. No fetched string is evaluated as JavaScript.
const wushanNet = (() => {
  const {sources, files, sections} = directManifest;
  const payload = new Map();
  const status = document.querySelector('#prepare');
  const meter = document.querySelector('#received');
  const retry = document.querySelector('#retry');
  // The gym packs are read on first entry, not during the first paint.
  const required = Object.keys(files).filter(k => k !== 'tune' && k !== 'yellow' && k !== 'arenaIndoor' && k !== 'arenaShell' && !k.startsWith('thumb.') && (!k.startsWith('site.')||['site.base','site.nav'].includes(k)));
  const size = required.reduce((sum,k) => sum + files[k].size, 0);
  let completed = 0, cache, preferred = 0;
  let failure = null, failureDiagnostics = '';
  // github mode adds hedgeMs: an external attempt that shows no progress for
  // this long is raced against the verified same-origin pack (0 = disabled).
  const hedgeMs = directManifest.hedgeMs || 0;
  let stalledCount = 0;
  retry.onclick = () => location.reload();

  function collectDiagnostics(record) {
    try {
      return WushanFailure.diagnostics({
        failure: record,
        manifest: directManifest,
        protocol: location.protocol,
        userAgent: navigator.userAgent,
        viewport: {width: innerWidth, height: innerHeight, dpr: devicePixelRatio || 1},
        online: navigator.onLine,
        connection: navigator.connection || null,
        features: {
          webgl2: record?.code !== 'webgl2' && !!window.WebGL2RenderingContext,
          decompression: !!window.DecompressionStream,
          subtle: !!(window.crypto && window.crypto.subtle),
          secureContext: !!window.isSecureContext,
          reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          coarse: matchMedia('(pointer:coarse)').matches
        },
        now: new Date()
      });
    } catch (error) {
      console.error(error);
      return '';
    }
  }
  function focusRetry() {
    const button = retry.querySelector('button') || retry;
    try { button.focus({preventScroll: true}); } catch { try { button.focus(); } catch {} }
  }
  function fail(detail) {
    if (letter.classList.contains('failed')) {
      console.warn('后续错误已忽略', WushanFailure.errorText(detail));
      return failure;
    }
    failure = WushanFailure.describe(detail);
    failureDiagnostics = collectDiagnostics(failure);
    const landing = document.querySelector('#landing');
    // A modal (catalogue or settings) may be open when the context is lost.
    for (const dialog of document.querySelectorAll('dialog[open]')) {
      dialog.addEventListener('close', () => {
        if (landing.classList.contains('failed')) focusRetry();
      }, {once: true});
      try { dialog.close(); } catch {}
    }
    landing.hidden = false;
    byId('loadingStatus').append(landing.querySelector('.slip'));
    for (const media of document.querySelectorAll('audio, video')) media.pause();
    landing.dataset.failure = failure.code;
    landing.dataset.failureStage = failure.stage;
    status.textContent = failure.title;
    letter.classList.remove('loading');
    letter.classList.add('failed');
    letter.querySelector('.loadingState').hidden = false;
    retry.hidden = false;
    meter.parentElement.hidden = true;
    document.getElementById('invite').hidden = true;
    const toast = document.getElementById('toast');
    if (toast) toast.classList.remove('show');
    // The seasonal cover is a visual backdrop once we are reporting a failure.
    const scenery = document.getElementById('scenery');
    if (scenery) scenery.setAttribute('aria-hidden', 'true');
    const advice = document.getElementById('failureAdvice');
    if (advice) { advice.textContent = failure.advice; advice.hidden = !failure.advice; }
    const actions = document.getElementById('failureActions');
    const download = document.getElementById('download');
    if (download) {
      if (failure.offline && !directManifest.offline && actions) {
        actions.insertBefore(download, actions.querySelector('#copyDiagnostics') || null);
        download.hidden = false;
      } else {
        download.hidden = true;
      }
    }
    if (actions) actions.hidden = false;
    const report = document.getElementById('reportIssue');
    if (report) report.href = WushanFailure.reportUrl(failure);
    const announce = document.getElementById('failureAnnounce');
    if (announce) announce.textContent = failure.title + (failure.advice ? ' ' + failure.advice : '');
    const copyStatus = document.getElementById('copyStatus');
    if (copyStatus) { copyStatus.hidden = true; copyStatus.textContent = ''; }
    focusRetry();
    return failure;
  }
  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return 'clipboard';
      }
    } catch {}
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.setAttribute('aria-hidden', 'true');
      area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.append(area);
      area.select();
      area.setSelectionRange(0, text.length);
      try {
        if (document.execCommand('copy')) return 'execCommand';
      } finally { area.remove(); }
    } catch {}
    try {
      window.prompt('请手动复制下面的诊断信息：', text);
      return 'prompt';
    } catch {}
    return 'failed';
  }
  function attemptChannel(index) {
    if (index === 2) return 'same-origin';
    return String(sources[index]).includes('raw.githubusercontent.com') ? 'raw' : 'jsdelivr';
  }
  function attemptReason(error) {
    if (error && error.name === 'AbortError') return 'timeout';
    return WushanFailure.errorText(error);
  }
  async function verified(bytes, info) {
    if (bytes.byteLength !== info.size) return false;
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    return Array.from(hash, b => b.toString(16).padStart(2,'0')).join('') === info.sha256;
  }
  const HEDGE_FLOOR = 65536;   // bytes expected within the rate window after headers
  const HEDGE_RATE_MS = 1800;  // throughput check window once headers arrive
  async function fetchVerified(url, info, timeout, signal, progress) {
    const control = new AbortController(), abort = () => control.abort();
    if (signal.aborted) abort(); else signal.addEventListener('abort', abort, {once:true});
    let timer = setTimeout(abort, timeout);
    try {
      const response = await fetch(url, {
        signal:control.signal, credentials:'omit', mode:'cors',
        redirect:'error', referrerPolicy:'no-referrer'
      });
      if (!response.ok) throw Error('HTTP ' + response.status);
      clearTimeout(timer); timer = setTimeout(abort, 60000);
      progress?.(0);
      let bytes;
      if (response.body) {
        const reader = response.body.getReader(), chunks = [];
        let total = 0;
        for (;;) {
          const {done, value} = await reader.read();
          if (done) break;
          if (value?.byteLength) { chunks.push(value); total += value.byteLength; progress?.(value.byteLength); }
        }
        const joined = new Uint8Array(total);
        let offset = 0;
        for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.byteLength; }
        bytes = joined.buffer;
      } else bytes = await response.arrayBuffer();
      if (bytes.byteLength !== info.size) throw Error('size mismatch (' + bytes.byteLength + '/' + info.size + ' bytes)');
      if (!await verified(bytes, info)) throw Error('SHA-256 mismatch');
      return bytes;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    }
  }
  function channelName(index) {
    if (index === 2) return 'same-origin';
    return String(sources[index]).includes('raw.githubusercontent.com') ? 'raw' : 'jsdelivr';
  }
  function reasonOf(error) {
    if (error && error.name === 'AbortError') return 'timeout';
    return (error && error.message) || String(error);
  }
  // github only. External attempts keep their existing order and preference
  // logic. An attempt is hedged when no headers arrive within hedgeMs, when
  // it trickles (under HEDGE_FLOOR bytes within HEDGE_RATE_MS of headers), or
  // when it goes silent for hedgeMs mid-body: the same-origin pack is then
  // raced against it. First size+SHA-verified candidate wins; the loser is aborted
  // and never cached. After two observed stalls, later packs start local
  // immediately alongside the external attempt.
  async function hedged(id, info, key) {
    const external = id === 'tune' ? [0] : [preferred, 1 - preferred];
    const stop = new AbortController();
    let localStarted = false, wakeLocal, skipStalled = null, lastReason = '';
    const attempts = [];
    const note = (channel, reason) => { lastReason = reason; attempts.push({channel, reason}); };
    const localGate = new Promise(resolve => { wakeLocal = resolve; });
    const launchLocal = () => {
      if (localStarted || stop.signal.aborted) return;
      localStarted = true; wakeLocal();
    };
    const externalChain = (async () => {
      for (const index of external) {
        if (stop.signal.aborted) throw Error('aborted');
        if (stalledCount >= 2) launchLocal();
        const attempt = new AbortController();
        const relay = () => attempt.abort();
        stop.signal.addEventListener('abort', relay, {once:true});
        let headerTimer = 0, rateTimer = 0, idleTimer = 0, bytes = 0;
        const hedgeNow = () => {
          clearTimeout(headerTimer); clearTimeout(rateTimer); clearTimeout(idleTimer);
          if (localStarted || stop.signal.aborted) return;
          stalledCount++;
          launchLocal();
        };
        const onProgress = n => {
          if (localStarted || stop.signal.aborted) return;
          if (!n) { // headers arrived: only a trickle or a mid-body silence can hedge now
            clearTimeout(headerTimer);
            clearTimeout(rateTimer);
            rateTimer = setTimeout(() => { if (bytes < HEDGE_FLOOR) hedgeNow(); }, HEDGE_RATE_MS);
          } else bytes += n;
          clearTimeout(idleTimer); idleTimer = setTimeout(hedgeNow, hedgeMs);
        };
        try {
          if (!localStarted) {
            headerTimer = setTimeout(hedgeNow, hedgeMs);
            idleTimer = setTimeout(hedgeNow, hedgeMs);
          }
          skipStalled = () => { if (!bytes) attempt.abort(); };
          return await fetchVerified(sources[index] + info.path, info, index === 0 ? 7000 : 16000, attempt.signal, onProgress);
        } catch (error) {
          stop.signal.removeEventListener('abort', relay);
          clearTimeout(headerTimer); clearTimeout(rateTimer); clearTimeout(idleTimer);
          skipStalled = null;
          if (stop.signal.aborted) throw error;
          if (attempt.signal.aborted) { note(channelName(index), 'aborted'); continue; } // local failed while this attempt had produced nothing: try next source now
          note(channelName(index), reasonOf(error));
          if (index === preferred) preferred = 1 - preferred;
          console.warn(info.path, error.message);
        }
      }
      throw Error(info.path);
    })();
    externalChain.catch(() => launchLocal());
    const localChain = (async () => {
      await localGate;
      if (stop.signal.aborted) throw Error('aborted');
      try {
        return await fetchVerified(info.pack, info, 16000, stop.signal, null);
      } catch (error) {
        if (!stop.signal.aborted) {
          note('same-origin', reasonOf(error));
          console.warn(info.path, error.message);
          skipStalled?.();
        }
        throw error;
      }
    })();
    try {
      const bytes = await Promise.any([externalChain, localChain]);
      wakeLocal(); stop.abort();
      if (cache) cache.put(key, new Response(bytes)).catch(() => {});
      return bytes;
    } catch {
      wakeLocal(); stop.abort();
      const integrity = attempts.some(a => /SHA-256 mismatch|size mismatch|checksum/i.test(a.reason));
      const error = Error(info.path);
      error.failure = {stage:'load', code: integrity ? 'integrity' : 'network', asset:id, path:info.path, detail:lastReason || 'asset load failed', attempts};
      throw error;
    }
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
      // Avoid materialising one array entry per character of an offline pack.
      const binary=atob(info.inline), bytes=new Uint8Array(binary.length);
      for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
      const data=bytes.buffer;
      if(!await verified(data,info)) {
        throw WushanFailure.loadError(id, info.path, [{channel:'inline', reason:'inline data failed size/SHA-256 check'}], 'inline data failed size/SHA-256 check');
      }
      return data;
    }
    // The gym packs exist only in this build, never on the pinned CDN.
    const bundled = id.startsWith('site.') || id === 'districts' || id === 'pavement' || id === 'fleet' || id === 'grade' || id === 'detail744' || id === 'grip' || id === 'yellow' || id === 'arenaIndoor' || id === 'arenaShell' || id === 'arenaLayer';
    if (hedgeMs > 0 && info.pack && !bundled) return hedged(id, info, key);
    const order = bundled ? [2] : id === 'tune' ? [0] : [preferred, 1 - preferred];
    if (info.pack && !bundled) {
      if(directManifest.localFirst) order.unshift(2);
      else order.push(2);
    }
    const attempts = [];
    let lastReason = '';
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
        if (bytes.byteLength !== info.size) throw Error('size mismatch (' + bytes.byteLength + '/' + info.size + ' bytes)');
        if (!await verified(bytes,info)) throw Error('SHA-256 mismatch');
        if (cache) cache.put(key,new Response(bytes)).catch(() => {});
        return bytes;
      } catch (error) {
        lastReason = attemptReason(error);
        attempts.push({channel: attemptChannel(index), reason: lastReason});
        if (index === preferred) preferred = 1 - preferred;
        console.warn(info.path, error.message);
      } finally {
        clearTimeout(timer);
      }
    }
    throw WushanFailure.loadError(id, info.path, attempts, lastReason);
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
    const missing = [];
    if (!window.WebGL2RenderingContext) missing.push('webgl2');
    if (!window.DecompressionStream) missing.push('decompression');
    if (!window.crypto?.subtle) missing.push('subtle');
    if (missing.length) {
      fail({stage:'feature', code:missing[0], detail:'缺少浏览器能力: ' + missing.join(', ')});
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
      fail(error && error.failure ? error.failure : {stage:'load', code:'network', detail:WushanFailure.errorText(error)});
      return;
    }
    status.textContent = '正在绘制建筑和树木…';
    let step = 'profile';
    try{
      const profile = take('profile');
      for (const [id,[first,last]] of Object.entries(sections)) {
        step = id;
        payload.set(id,JSON.parse(new TextDecoder().decode(profile.slice(first,last))));
      }
      const unpack=async k=>{
        try {
          const bytes=take(k);
          return await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        } catch (error) {
          const wrapped=Error('unpack failed');
          wrapped.failure={stage:'decode',code:'decode',asset:k,path:files[k]&&files[k].path,detail:WushanFailure.errorText(error)};
          throw wrapped;
        }
      };
      step = 'model';
      const [grid,local,profileGrid,walk]=await Promise.all([unpack('grade'),unpack('detail744'),unpack('pavement'),unpack('site.nav')]);
      const grade=readGrade(grid);
      grade.detail=readDetails744(local,grade);
      grade.pavement=readPavement(profileGrid);
      grade.buildings=campusBuildings(JSON.parse(new TextDecoder().decode(walk)));
      step = 'render';
      runCampus(grade);
    }catch(error){
      console.error(error);
      fail(error && error.failure ? error.failure : {stage:'decode', code:step==='render'?'render':'decode', asset:step, path:files[step]&&files[step].path, detail:WushanFailure.errorText(error)});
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
    const copyButton=byId('copyDiagnostics'),copyStatus=byId('copyStatus');
    let copyTimer=0;
    copyButton.onclick=async()=>{
      if(copyButton.disabled)return;
      copyButton.disabled=true;
      copyButton.setAttribute('aria-busy','true');
      const text=failureDiagnostics||collectDiagnostics(failure);
      const method=await copyText(text);
      const copied=method==='clipboard'||method==='execCommand';
      const messages={
        clipboard:'诊断信息已复制，请粘贴到「反馈问题」表单里。',
        execCommand:'诊断信息已复制，请粘贴到「反馈问题」表单里。',
        prompt:'请在弹窗中手动复制诊断信息。',
        failed:'复制没有成功，请再点一次，或手动抄写关键信息。'
      };
      clearTimeout(copyTimer);
      copyStatus.textContent=messages[method]||messages.failed;
      copyStatus.hidden=false;
      copyButton.textContent=copied?'已复制诊断信息':'复制诊断信息';
      if(copied)copyTimer=setTimeout(()=>{copyButton.textContent='复制诊断信息'},2400);
      copyButton.disabled=false;
      copyButton.removeAttribute('aria-busy');
    };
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
      if(failure||starting||document.hidden||journal.open||photo.open||paused)return;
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
      if(failure)return;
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
      if(starting||failure)return;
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
      start().catch(error=>{console.error(error);fail({stage:'render',code:'render',detail:WushanFailure.errorText(error)})});
    }
    go.onclick=()=>enter('ride');
    goMap.onclick=()=>enter('map');
  }
  return {init,startId:()=>startId,startMode:()=>startMode,share:()=>decodeShare(location.hash),fail,take,image,thumbnails,music,read,has:id=>payload.has(id)};
})();
