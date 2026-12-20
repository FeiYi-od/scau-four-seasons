// SPDX-License-Identifier: MIT
import {drawWallpaper} from '../view/deviceArt'

// Keep the two paths, not the detached opening DOM or a copy of every plate.
// Both HTTP and single-file builds use the same illustration as the opener.
function address(selector:string){
  return typeof document==='undefined'?undefined:
    document.querySelector<HTMLImageElement>('#boot '+selector+' .ws-back img')?.dataset.plate
}
const paths=[address('.ws-lake'),address('.ws-team')]
const papers=new Map<string,Promise<HTMLImageElement>>()
function get(source:string){
  let ready=papers.get(source)
  if(!ready){
    const image=new Image()
    image.fetchPriority='low'
    image.decoding='async'
    image.src=source
    ready=image.decode().then(()=>image)
    papers.set(source,ready)
  }
  return ready
}
export function homeWallpaper(canvas:HTMLCanvasElement,hour:number,complete:()=>void){
  const night=hour<6||hour>=18.8,k=night?1:0
  const source=paths[k]
  const paint=(image?:HTMLImageElement)=>{
    const p=canvas.getContext('2d')!,w=canvas.width,h=canvas.height
    if(image){
      const cut=image.naturalHeight*w/h
      const focal=night?.408:.347
      const x=Math.min(image.naturalWidth-cut,Math.max(0,image.naturalWidth*focal-cut/2))
      p.drawImage(image,x,0,cut,image.naturalHeight,0,0,w,h)
    }else drawWallpaper(canvas)
    const light=p.createLinearGradient(0,0,0,h)
    light.addColorStop(0,night?'#10162e6b':'#09202ea1')
    light.addColorStop(.26,night?'#0a192333':'#10273647')
    light.addColorStop(.42,'#12293608')
    light.addColorStop(.62,'#09243666')
    light.addColorStop(1,night?'#070d24f2':'#071724dd')
    p.fillStyle=light;p.fillRect(0,0,w,h)
  }
  paint()
  if(!source||(navigator as Navigator&{connection?:{saveData?:boolean}}).connection?.saveData)return
  get(source).then(image=>{
    if(!canvas.isConnected)return
    paint(image)
    complete()
  },()=>papers.delete(source))
}
