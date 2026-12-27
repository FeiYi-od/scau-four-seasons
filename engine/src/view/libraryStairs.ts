// SPDX-License-Identifier: GPL-3.0-only
import type {SurfaceLayerPlan} from './surfaceLayers'

// South entrance, campus.plot.614119184. In local space the pale core
// (design.library) stops at 0.517/2, behind the grey riser (libdetail.stairs)
// at 0.248 + 0.056/2. At 110 m the intended 17.5 mm gap is about
// 1.3 depth units for a 55 mm near plane. Tag only the vertical core.
// Two L0 pages carry the top step. Neither the treads nor the nosings move.
export const libraryStairs:SurfaceLayerPlan={
  geometry:'e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2',
  backings:[{
    id:'library.stairs.risers',clearanceMm:17,
    source:'d6991615be2ba2b407329827e34f15ae2f6de513:src/campus/design.py#library + src/campus/libdetail.py#stairs',
    pages:{
      d7276bd282ea2425:[
        ...[1429,1437,1445,1453,1461,1469,1475].map(first=>[0,5254,first,2]),
        ...Array.from({length:25},(_,i)=>[0,5254,1326+i*4,1]),
        ...[1480,1484,1488,1492,1496,1500,1504,1508,1512,1516,1520,1524,
          1530,1536,1542,1548,1554,1560,1566,1572,1578,1582,1586,1590].map(first=>[0,5254,first,1]),
      ],
      '6b6637b1fcaed0d9':[[4,5413,1895,1]],
    },
  }],
}
