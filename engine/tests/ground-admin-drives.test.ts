// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {skins} from '../scripts/inspection/entries/skins'
import {roadSupport} from '../scripts/inspection/sitefit/roadSupport'

const campus=compile(loadSources('campus'),'campus'),s=surfaceFor(campus)!
const asphalt=(ink:number)=>ink===0x72757505
const slab=(ink:number)=>[0xaeaa9900,0xaeaa9964,0xaeaa9965,0xaeaa9966,0xaeaa9967,0x99b76104].includes(ink)

test('Administration / both 6 × 65 m drives meet their slab, turf and actual ground, including the cross street',()=>{
  const height=skins([-560,159,-422,231],-4,-.8)
  for(const side of [-1,1]){
    for(let i=0;i<24;i++)for(let j=0;j<260;j++){
      const u=60+(i+.5)/4,z=162.02+(j+.5)/4
      // Solid stair towers cover this part of the original drive.
      if(u<63.26&&z>196.06&&z<214.18)continue
      const x=-491.27+side*u,h=height(x,z,asphalt),base=height(x,z,slab)
      assert(Number.isFinite(h),'missing lane at '+[x,z])
      assert(h-base>.008,'grass/slab reaches lane at '+[x,z,h,base])
      const foot=roadSupport(s,x,z)
      assert(!foot.water&&Math.abs(foot.y-h)<.04,'detached contact at '+[x,z,h,foot.y,foot.id])
    }
    // The original court ends here, not at the row of trees beyond.
    const x=-491.27+side*63
    assert(!Number.isFinite(height(x,161.5,asphalt)))
  }
})
