// SPDX-License-Identifier: MIT
import type {EntryPlan} from './entrance'
import type {SurfaceData} from './surface'

// Compact index of approved dry columns, followed by the joint stamp
// of the exact ordered WSP edits and their original/new grade triples.
// road_recovery.py checks the SHA-256 receipt when building the package.
const profiles:[string,[number,number][],number][]=[
  ['tools/terrain_survey/arena_road.py#fit',[
    [1395251,3],[1396851,6],[1398452,10],[1400053,14],[1401655,18],[1403256,21],
    [1404856,27],[1406457,29],[1408059,19],[1408080,7],[1409662,2],[1409665,14],
    [1409681,3],[1409686,2],[1411270,15],[1411287,1],[1412876,13],[1414482,8],[1416088,2]
  ],504903568],
  ['tools/terrain_survey/east_service.py#fit',[
    [599820,1],[601422,2],[603023,3],[604624,4],[606226,4],[607828,4],
    [609430,4],[611032,4],[612634,4],[614236,4],[615838,4],[617440,4],
    [619042,3],[620643,4],[622245,4],[623847,3],[625449,3],[627050,3],
    [628652,1],[654278,2],[655878,3],[657479,4],[659081,3],[660682,3],
    [662283,4],[663885,3],[665486,3],[667087,4],[668689,2],[670291,2],
    [671892,2],[673493,2],[675095,1],[676696,2],[678297,2],[679898,2],
    [681499,2],[683101,2],[684702,2],[686303,2],[687904,2],[689506,1],
    [691107,1],[692708,2],[694309,1]
  ],2407080410],
  ['tools/terrain_survey/yuquan_road.py#fit',[
    [486038,1],[487638,3],[489239,3],[490839,4],[492440,4],[494041,4],
    [495642,3],[497243,3],[498844,3],[500445,3],[502046,3],[503647,3],
    [505248,3],[506848,4],[508449,4],[510050,4],[511651,4],[513252,4],
    [514853,4],[516454,3],[518055,3],[519656,3],[521257,3],[522857,4],
    [524458,4],[526059,4],[527660,4],[529261,3],[530862,3],[532463,3],
    [534064,4],[535665,4],[537266,4],[538868,3],[540469,3],[542070,3],
    [543671,4],[545272,4],[546873,4],[548475,3],[550076,3],[551677,4],
    [553279,3],[554880,4],[556482,2],[558084,2],[559685,2],[561286,3],
    [562888,2],[564489,2],[566091,2],[567692,2],[569293,2],[570895,2],
    [572496,2],[574097,3],[575699,2],[577300,2],[578902,2],[580503,2],
    [582104,3],[583706,2],[585307,2],[586909,2],[588510,2],[590111,2],
    [591713,2],[593315,1],[594916,2],[596518,3]
  ],4204567987],
  ['tools/terrain_survey/ring_road_mid.py#fit',[
    [426851,2],[428451,4],[430053,3],[431655,1]
  ],3197310107],
  ['tools/terrain_survey/ring_road_east.py#fit',[
    [436470,2],[438070,4],[439672,3],[441273,3],[442874,3],[444475,3],
    [446076,3],[447676,3],[449277,2],[450878,2],[452479,1],[454080,1],
    [455681,1],[457282,1],[458883,1],[460484,1],[462085,2],[463686,2],
    [465288,1],[466889,2],[468491,1],[470092,2]
  ],294409603],
  ['tools/terrain_survey/huijing_west.py#fit',[
    [1379146,10],[1380746,12],[1382337,22],[1383929,31],[1385529,32],[1387130,12],
    [1387146,16],[1388731,1],[1388737,6],[1388747,16],[1390332,1],[1390338,26],
    [1391933,31],[1393534,29],[1395135,6]
  ],2743475578]
]

export function restoredRoads(s:SurfaceData,plan:EntryPlan){
  const bound=roadMembership(plan)
  if(bound.nodes.size&&(s.shape.x!==-1600||s.shape.z!==-1152||s.shape.step!==2||s.cols!==1601))
    throw Error('Wrong road frame')
  return bound
}

// Previous installations may lack a recipe. An assembled release must
// prove every one even when both the edits and recipe name disappeared.
export function roadMembership(plan:EntryPlan,required=false){
  const nodes=new Set<number>(),recipes=new Set<number>()
  const grid=new Map(plan.coarse.map(r=>[r[0],r]))
  const blocks=[...plan.blocks].sort((a,b)=>a.page===b.page?a.chunk-b.chunk:a.page<b.page?-1:1)
  for(const [source,runs,stamp]of profiles){
    const index=plan.recipes?.indexOf(source)??-1
    if(index<0){
      if(required)throw Error('Missing installed road '+source)
      continue
    }
    if(recipes.has(index)||plan.recipes?.lastIndexOf(source)!==index)throw Error('Repeated road profile '+source)
    const surveyed=[]
    for(const [k,count]of runs)for(let i=k;i<k+count;i++){
      const row=grid.get(i)
      if(!row||nodes.has(i)||row[2]<=row[1])throw Error('Missing road grade '+i)
      surveyed.push(row)
      nodes.add(i)
    }
    const edits=[]
    for(const b of blocks)for(const [face,ink,old,next,r]of b.edits)if(r===index){
      if(face>=b.size||next.length!==3||next.some((y,j)=>y<old[3*j+1]))
        throw Error('Invalid road edit')
      edits.push([b.page,b.chunk,b.fragment,face,ink,old,next])
    }
    let h=2166136261
    for(const ch of JSON.stringify([edits,surveyed]))h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0
    if(h!==stamp)throw Error('Changed road profile '+source)
    recipes.add(index)
  }
  return {nodes,recipes}
}
