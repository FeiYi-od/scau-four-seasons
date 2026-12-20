// SPDX-License-Identifier: MIT
// Read orthographic silhouette measurements, without baking highlights
// or any other image of the concept bust onto the runtime geometry.
import {launch} from '../chrome.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'

const root='art/atelier/'
export async function measure(){
  const browser=await launch()
  try{
    const page=await browser.newPage()
    const guides=JSON.parse(readFileSync(root+'sculpt.json'))
    const result={}
    for(const [key,guide] of Object.entries(guides)){
      const png=readFileSync(root+key+'.sculpt.png')
      if(createHash('sha256').update(png).digest('hex')!==guide.digest)
        throw Error('Sculpt sheet has changed • '+key)
      const rows=await page.evaluate(async ({data,bounds})=>{
        const image=new Image()
        image.src='data:image/png;base64,'+data
        await image.decode()
        const {width,height}=image
        const c=document.createElement('canvas')
        c.width=width;c.height=height
        const g=c.getContext('2d')
        g.drawImage(image,0,0)
        const b=g.getImageData(0,0,width,height).data
        return bounds.map(([start,end])=>{
          const contour=[]
          for(let y=15;y<=525;y++){
            const shade=b[(width*y+7)*4]
            let lo=end,hi=start
            for(let x=start;x<end;x++){
              if(b[(width*y+x)*4]>shade+20){
                lo=Math.min(x,lo);hi=x
              }
            }
            if(lo<hi)contour.push([y,lo,hi])
          }
          return contour
        })
      },{data:png.toString('base64'),bounds:guide.bounds})
      result[key]={...guide,rows}
    }
    return result
  }finally{await browser.close()}
}
if(process.argv[1]?.endsWith('/measure.mjs')){
  if(!process.argv[2])throw Error('measure.mjs <output.json>')
  writeFileSync(process.argv[2],JSON.stringify(await measure())+'\n')
}
