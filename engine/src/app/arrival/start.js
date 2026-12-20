// The game runs as soon as the world is ready. Illustrations may fail
// independently. Hold the last complete tableau while decoding the next.
(function(){
  const root=document.getElementById('boot')
  const shots=[...root.querySelectorAll('.ws-shot')]
  const alive=()=>root.isConnected&&!root.matches('.failed,.ready')
  const motion=()=>alive()&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!navigator.connection?.saveData
  let first=0
  try{
    const key='wushan:opening'
    const previous=Number(sessionStorage.getItem(key))
    first=Number.isInteger(previous)&&previous>=0?previous%shots.length:0
    if(location.hash==='#lake')first=2
    if(location.hash==='#hall')first=3
    if(/^#arena(-north|\.point\.court)$/.test(location.hash))first=1
    sessionStorage.setItem(key,String((first+1)%shots.length))
  }catch{/* local files and restricted storage still open the first shot */}
  const face=root.querySelector('h1 img')
  root.querySelector('.ws-title').style.setProperty('--logo','url("'+face.src+'")')
  const fallback=()=>{face.closest('h1')?.classList.add('ws-plain');face.replaceWith(document.createTextNode(face.alt))}
  face.addEventListener('error',fallback,{once:true})
  if(face.complete&&!face.naturalWidth)fallback()
  function loadScene(index,priority){
    return Promise.all([...shots[index].querySelectorAll('img')].map(img=>{
      if(!img.getAttribute('src')){
        img.fetchPriority=priority
        img.src=img.dataset.plate
      }
      if(img.parentElement.classList.contains('ws-hero'))
        img.parentElement.style.setProperty('--cut','url("'+img.src+'")')
      return img.decode().catch(()=>{
        img.style.visibility='hidden'
        return false
      })
    })).then(items=>!items.includes(false))
  }
  function reveal(index){
    root.dataset.paint=String(index%2)
    shots.forEach((box,k)=>{
      box.classList.toggle('ws-shown',k===index)
      if(k!==index)box.classList.remove('ws-enter')
    })
  }
  let current=first
  reveal(current)
  loadScene(first,'high').then(ok=>{
    if(!ok&&alive()){
      // Fallback for an offline cache missing one of the art files.
      const other=(first+1)%shots.length
      loadScene(other,'low').then(ready=>{
        if(ready&&alive()&&current===first){reveal(other);current=other}
      })
    }
  })
  const wait=ms=>new Promise(done=>setTimeout(done,ms))
  async function reel(){
    if(!motion())return
    let next=(current+1)%shots.length
    for(let i=0;i<shots.length-1&&motion();i++){
      const [ok]=await Promise.all([loadScene(next,'low'),wait(i===0?4850:0)])
      if(!motion())return
      if(!ok||current===next){next=(next+1)%shots.length;continue}
      root.classList.add('pair')
      shots[next].classList.add('ws-enter')
      root.querySelector('.ws-flash').animate([
        {transform:'translateX(-100%)',opacity:0},
        {transform:'translateX(0%)',opacity:.6,offset:.49},
        {transform:'translateX(100%)',opacity:0}
      ],{duration:930,easing:'ease-in-out'})
      current=next;reveal(next)
      return setTimeout(reel,2050)
    }
  }
  setTimeout(reel,1850)
})()
