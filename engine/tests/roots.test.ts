// SPDX-License-Identifier: MIT
import {treeSeats,checkTreeSeat,unplantedStock} from './fixtures/hs2-trees'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {streetTreeHistory} from '../src/adapters/treeIdentity'
import {lip} from '../src/content/huashanLake'
import {streetY} from '../src/content/huashanFork'

test('survey and planter trunks meet their own ground and block at shin height',async()=>{
  await ready()
  const w=new World(compile(loadSources('campus'),'campus'))
  try{
    const p=w.physics,s=p.stream!.data,a=s.trees
    // Beds in the actual Blender models sit above the old terrain. Only
    // their declared, transplanted trunks may use this alternate support.
    const beds=new Map<number,string>()
    for(const id of [1438,5489,5490,5491,13217])beds.set(id,'surface.districts-ruyuan-terrace.')
    for(const id of [1603,16075,16468])beds.set(id,'surface.districts-poyang-court.')
    // Keep these four trees at their surveyed XZ on the raised No. 17 walks.
    for(const id of [1028,9045,9083,12680])beds.set(id,'surface.buildings-ls017-walk.')
    beds.set(13462,'surface.central-zhuyuan-floor.')
    beds.set(7504,'surface.tsexpress-bed.')
    beds.set(15335,'surface.tsexpress-tent.')
    // Only the five B05 pit centres sit above the underlying terrain.
    // The sixth north-gate tree (15694) stays on soil east of the road.
    const northPits=[3819,7880,7881,11389,15695]
    for(const id of northPits)beds.set(id,'surface.five-piaoxiang73-floor.')
    const east=[2969,2970,2991,2992,3033,7034,7059,7060,7061,7089,14677,14714,14715,14716,
      14717,14718,14748,14750,14815,14816,14817,14818,14862,14863,14864]
    for(const id of east)beds.set(id,'surface.eastapproach-bank.')
    const relocated=new Set(s.layers!.cuts!.sites.flatMap(site=>site.trees?.map(t=>t[0])??[]))
    // Lock each signed transplant by owner. A count alone let a missing
    // row and a duplicate cancel out, and broke on every new contributor.
    const expected:Record<string,number[]>={
      eastapproach:east,huijinggate:[3263,3264,15083],
      tsexpress:[3492,7504,7592,15335,15336,15337,15338],
      maker18:[3444,3445,7499,7551,11127],poyang:[1601,1603,9470,16075,16468],
      ruyuan:[1438,5489,5490,5491,9306,13134,13217,16442,16445,16446,16447],
      tianjiabing:[6048,9810],zhuyuan:[13462],
      qilin31:[7374,10972],qilin32:[10971,10974],qilin35:[3346,10978],
      qilin36:[3288,10849,15045],qilin37:[10801,10805],qilin40:[15055],
      piaoxiang73:[3819,7880,7881,11389,15694,15695],heyuan77:[7380,7466],heishan90:[9600,13379],
    }
    const sites=s.layers!.cuts!.sites
    for(const [owner,ids] of Object.entries(expected)){
      const moves=sites.find(site=>site.asset===owner)?.trees
      assert.deepEqual(moves?.map(([id])=>id).sort((x,y)=>x-y),ids,owner)
    }
    // A successor proves the predecessor by site, asset hash and all three
    // previous coordinates. No other duplicate forest rows are allowed.
    const handed=new Map<number,string>()
    for(const cut of sites)for(const [id,site,sha] of cut.inheritTrees??[]){
      const before=sites.find(c=>c.site===site)!
      assert(before&&before.sha256===sha&&sites.indexOf(before)<sites.indexOf(cut))
      const old=before.trees!.find(t=>t[0]===id)!,current=cut.trees!.find(t=>t[0]===id)!
      assert.deepEqual(current.slice(1,4),old.slice(4))
      assert(!handed.has(id))
      handed.set(id,site)
    }
    assert.equal(relocated.size+handed.size,sites.reduce((n,e)=>n+(e.trees?.length??0),0))
    // Check the original two street addresses separately from the active
    // transplant. The west palm is now placed directly in the site layer.
    const relief=s.layers!.relief!,road=relief.spec.transplants!,survey=s.west!.survey
    assert.deepEqual(streetTreeHistory(s).map(r=>[r.tree,r.asset,r.before,r.target]),[
      [8533,'hsyard',[-112200,-140,-39750],[-112050,-39850]],
      [15976,'hslane',[-110326,-248,-38005],[-110205,-38121]]
    ])
    assert.deepEqual(road.map(r=>r.tree),[8533])
    assert.deepEqual(sites.find(site=>site.asset==='hslane')?.trees?.find(t=>t[0]===15976),
      [15976,-110330,-157,-38500,-109878,-243,-37782])
    const cm=(v:number)=>Math.round(100*v)
    const second=new Map((s.west?.court?treeSeats:[]).map(row=>[row[0],row]))
    assert.equal(second.size,s.west?.court?treeSeats.length:0)
    for(const row of second.values())checkTreeSeat(s,row)
    for(const site of sites)for(const [id,,,,x,y,z] of site.trees??[]){
      if(handed.get(id)===site.site)continue // exact intermediate state checked above
      const [u,v,t]=survey.trees.subarray(id*6,id*6+3)
      const landed=[u,v,t].map(cm)
      const move=road.find(r=>r.tree===id)
      if(move){
        assert.equal(site.asset,move.asset)
        assert.deepEqual([x,y,z],move.before)
        assert.deepEqual(landed,[move.target[0],cm(survey.height(u,t)),move.target[1]])
      }else if((site.asset==='art24'||site.asset==='hs037')&&second.has(id)){
        // These two packets are installed after the street snapshot.
        const art=site.asset==='art24'
        assert.equal(id,art?12694:966)
        assert.deepEqual(landed,art?[-61060,33,-25655]:[-66790,353,-13790])
        assert.deepEqual([...a.subarray(id*6,id*6+3)].map(cm),[x,y,z])
      }else assert.deepEqual([cm(u),cm(v-relief.at(u,t)),cm(t)],[x,y,z],site.asset+' / '+id)
      // The two terrace trees keep their signed heights above the cut.
      // All other unchanged placements follow the local soil displacement,
      // apart from the two measured beds at the drive and the east steps.
      if(a[id*6]===u&&a[id*6+2]===t){
        const grade=s.height(u,t)
        const root=second.get(id)?.[2]??(id===604||id===8636?v:id===543?grade-.08:id===544?
          s.levels(u,t).find(l=>l.id.startsWith('surface.hsreal-east-steps.'))!.y-.104:
          v+grade-survey.height(u,t))
        assert.equal(cm(a[id*6+1]),cm(root),'live placement '+id)
      }
    }
    for(const {tree} of road)relocated.add(tree)
    const entries=s.layers!.relief!.spec.entries!.trees
    const raised=entries.filter(t=>t.planter)
    assert.deepEqual(raised.map(t=>[t.tree,t.kind,t.target,t.planter?.address,t.planter?.y]),[
      [10675,'relief-steps-205495147',[74647,44015],['928831d579b90848',15,14163,2105],-1766]
    ])
    for(const {tree} of entries)relocated.add(tree)
    assert.equal(s.shape.trees,16537)
    assert.equal(a.length,6*(s.shape.trees+sites.reduce((n,e)=>n+(e.saplings?.length??0),0)))
    // After signed placement, the fitted streets reuse existing trees.
    // Lock every changed XZ and its root height in centimetres. The old
    // forest cell must release the same row when a trunk crosses a tile.
    const moved:number[][]=[]
    for(let i=0;i<a.length;i+=6){
      const [x,y,z]=a.subarray(i,i+3),[u,,t]=survey.trees.subarray(i,i+3)
      if(x===u&&z===t)continue
      const old=s.cell(u,t),cell=s.cell(x,z)
      if(old!==cell)assert.ok(!s.forest.get(old)?.includes(i),'old cell '+i/6)
      assert.equal(s.forest.get(cell)?.filter(j=>j===i).length,1,'live cell '+i/6)
      moved.push([i/6,cm(x),cm(y),cm(z)])
      relocated.add(i/6)
    }
    const original=[
      [178,-131649,-516,-28732],[223,-129908,-542,-36062],[224,-130442,-541,-36811],
      [316,-120093,-479,-39173],[318,-120964,22,-51744],[319,-120019,87,-53644],
      [320,-121086,-52,-52434],[371,-114634,-491,-32884],[372,-113956,213,-50259],
      [424,-111485,-219,-38094],[481,-106335,369,-42258],[548,-100850,645,-41658],
      [4333,-124480,-523,-37460],[4490,-111891,-219,-38549],[4492,-112732,224,-48708],
      [4551,-105011,-89,-31614],[4553,-108497,-237,-30502],[4602,-103618,-47,-30440],
      [4607,-104601,492,-41617],[8316,-131882,-576,-35939],[8404,-123953,-435,-32760],
      [8448,-118093,-495,-32431],[8532,-109752,47,-40664],[8533,-111663,-128,-39851],
      [8534,-110320,253,-46438],[8581,-104960,-153,-33272],[8583,-107080,317,-42534],
      // The north return lowered the soil at 8677. The spur test also
      // checks its 4 mm inset independently of this centimetre snapshot.
      [8584,-105619,420,-41993],[8677,-97633,181,-28821],[11866,-116161,-486,-32902],
      [11868,-129712,-543,-36775],[11911,-124804,-410,-32319],[11963,-127540,-398,-29190],
      [11965,-120643,-45,-41361],[11966,-120523,-105,-40475],[12078,-114232,-479,-34096],
      [12083,-112219,230,-47992],[12142,-106720,-54,-27810],[12144,-106195,358,-43550],
      [12192,-103057,-4,-32192],[12198,-103424,541,-42693],[16252,-128878,-398,-29948],
      [16253,-126509,-387,-31432],[16254,-127600,-385,-30738],[16255,-126695,-515,-36675],
      [16257,-120868,-480,-33747],[16258,-125814,-518,-36825],[16259,-122816,-466,-33237],
      [16260,-119836,-477,-33853],[16261,-119272,-476,-33883],[16262,-120344,-478,-33818],
      [16263,-117610,-368,-39678],[16264,-118854,-447,-38934],[16265,-116912,-339,-40034],
      [16266,-108647,-246,-30632],[16267,-104662,-60,-30960],[16268,-105793,-176,-32588]
    ]
    const expectedMoves=new Map(original.map(row=>[row[0],row]))
    if(s.west?.court){
      // B144: palm beside the shop-side end of the No. 17 bike apron.
      expectedMoves.set(4492,[4492,-112203,218,-48582])
      expectedMoves.set(8846,[8846,-80125,88,-15743])
      // Compare the independent second-survey positions to the signed
      // source, not to the deployed forest we are testing.
      for(const [id,x,y,z] of second.values()){
        const [u,,t]=survey.trees.subarray(id*6,id*6+3)
        if(Math.hypot(x-u,z-t)>.0001)expectedMoves.set(id,[id,cm(Math.fround(x)),cm(Math.fround(y)),cm(Math.fround(z))])
        else expectedMoves.delete(id)
      }
    }
    // The second survey checks unrounded positions and level offsets
    // above. Quantizing the same point twice at a half-cm boundary can
    // change which centimetre it lands in, so use its checked slot here.
    const slots=(row:number[])=>second.has(row[0])?[row[0]]:row
    assert.deepEqual(moved.map(slots),[...expectedMoves.values()].sort((x,y)=>x[0]-y[0]).map(slots))
    for(const [i,source] of s.saplings.entries()){
      const record=sites.find(site=>site.site===source.site)!
      const [x,y,z,w,h,code,wash]=record.saplings![source.row]
      assert.deepEqual(Array.from(a.subarray((s.shape.trees+i)*6,(s.shape.trees+i+1)*6),n=>Math.round(n*100)),
        [x,y,z,w,h,100*code],source.site+' / '+source.row)
      assert.equal(source.wash,wash/100)
    }
    // These trunks stand on the fitted verge, raised steps, deck or lawn.
    // Only the listed rows may use an alternate support, with their own
    // measured collar offset. The old survey still checks every soil root.
    const fitted=new Map<number,[string,number]>()
    for(const id of [481,4607,8583,8584])fitted.set(id,['hsreal-lower-paving.',-.079])
    for(const id of [12144,12198])fitted.set(id,['hs14-parking-deck.',-.063])
    for(const id of [8404,11911,12078,16252,16253,16254,16257,16259,16260,16261,16262])
      fitted.set(id,['hs-lake-walk-',-.066])
    fitted.set(544,['hsreal-east-steps.',-.104])
    fitted.set(548,['xiyuan-junction-hill14-1.',-.059])
    fitted.set(604,['hsreal-lower-paving.',-.048])
    fitted.set(8533,['hsreal-1113-gallery-floor.',0])
    fitted.set(12192,['huashan-east-walk.',.114])
    // At No. 19 the soil grid was cut under the lawn after planting.
    // The collar is 62 mm above the lawn, inside the original 10 cm bound.
    fitted.set(16258,['d19-lawn.',.062])
    const bank=new Map([[424,lip(13,.204,.83,-.20)[1]],[4490,lip(12,.643,.76,-.20)[1]]])
    for(const id of [16263,16265])bank.set(id,streetY(s,a[id*6],a[id*6+2]-1.34)-.36)
    bank.set(8532,s.height(a[8532*6],a[8532*6+2])-.125)
    for(let i=0;i<a.length;i+=6){
      const id=i/6,x=a[i],y=a[i+1],z=a[i+2],bed=beds.get(id)
      if(id>=s.shape.trees){
        assert.ok(s.levels(x,z).some(l=>Math.abs(l.y-y)<=.1),'new planting '+JSON.stringify(s.saplings[id-s.shape.trees]))
      }else if(id===10675){
        // The rendered planter is bounded by walls, not a walkable level.
        assert.deepEqual([x,y,z],[746.47,-1.766,440.15].map(Math.fround))
        assert.ok(y-s.height(x,z)>.7&&y-s.height(x,z)<.85)
      }else if(bed){
        assert(relocated.has(id))
        assert(s.levels(x,z).some(l=>l.id.startsWith(bed)&&Math.abs(l.y-y)<.006),'planter '+id)
      }else{
        const [u,v,t]=survey.trees.subarray(i,i+3)
        assert.ok(Math.abs(v-survey.height(u,t))<=.1,'survey tree '+id)
        if(second.has(id)){
          checkTreeSeat(s,second.get(id)!)
          continue
        }
        const seat=fitted.get(id)
        if(seat){
          const [name,inset]=seat
          const level=s.levels(x,z).find(l=>l.id.startsWith('surface.'+name))
          assert.ok(level,'fitted surface '+id)
          assert.ok(Math.abs(y-level.y-inset)<.006,'fitted tree '+id)
        }else if(bank.has(id))assert.ok(Math.abs(y-bank.get(id)!)<.006,'bank '+id)
        else assert.ok(Math.abs(y-s.height(x,z))<=.1,'live tree '+id)
      }
    }
    for(const id of [10208,13964,14150,6048,9306,13134]){
      const [x,y,z]=a.subarray(id*6,id*6+3)
      const ground=s.height(x,z)
      assert.ok(Math.abs(y-ground)<.006)
      if(id===13134)assert(!s.levels(x,z).some(l=>l.id.startsWith('surface.districts-ruyuan-bridge.')))
    }
    for(const id of [10208,13964,14150,...relocated]){
      const [x,y,z]=a.subarray(id*6,id*6+3)
      if(second.has(id)&&unplantedStock.has(id)){
        assert.equal(id,4397)
        assert(!s.forest.get(s.cell(x,z))?.includes(id*6))
        continue
      }
      const ground=second.has(id)||beds.has(id)||id===10675||fitted.has(id)||bank.has(id)?y:s.height(x,z)
      p.ensure([x,ground,z])
      let hit=p.cast([x-.48,ground+.54,z],[x+.23,ground+.54,z],.026,[],true)
      if(second.has(id)&&(id===618||id===621||id===4480)){
        // The stone edge stands west of the trunk. At 4480 a full
        // tree well surrounds the stem, so start inside the coping.
        const wall=id===4480?'surface.hs2-canopy-fork-wall.':'surface.wall-ground.'
        assert.ok(hit?.id.startsWith(wall)&&hit.distance<.45,JSON.stringify({id,hit}))
        hit=p.cast([x+(id===4480?.24:.48),ground+.54,z],[x-.23,ground+.54,z],.026,[],true)
      }
      if(id===8531&&second.has(id)){
        // The revised No. 5 walk now clears the west shin sweep. Check
        // both approaches and the exposed trunk above the new slab.
        const deck=s.levels(x,z).find(l=>l.id.startsWith('surface.hs2-inner-walk5-deck-1.'))
        assert.ok(deck&&Math.abs(deck.y-y-.154)<.006)
        assert.ok(hit?.id.startsWith('surface.trunk.')&&hit.distance<.45)
        const above=p.cast([x-.48,deck.y+.54,z],[x+.23,deck.y+.54,z],.026,[],true)
        assert.ok(above?.id.startsWith('surface.trunk.')&&above.distance<.45)
        hit=p.cast([x+.48,ground+.54,z],[x-.23,ground+.54,z],.026,[],true)
      }
      if(id===16266){
        // At the east door the wall is nearer from the west. Confirm
        // both obstructions with the same shin-height sweep from each side.
        assert.ok(hit?.id.startsWith('surface.hs-lakeside-edge-3-0.')&&hit.distance<.45)
        hit=p.cast([x+.48,ground+.54,z],[x-.23,ground+.54,z],.026,[],true)
      }
      assert.ok(hit?.id.startsWith('surface.trunk.')&&hit.distance<.45,JSON.stringify({id,hit}))
    }
  }finally{w.dispose()}
})
