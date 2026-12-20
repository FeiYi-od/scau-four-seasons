// SPDX-License-Identifier: MIT
// Approved procedural finishes for garden_mesh's compressed GLB hashes.
// Original Blender material and slab provenance: tests/campus-tiles.test.ts.
import type {TileFinish} from '../view/ceramic'

const blueGrey={
  material:'garden paint',zone:'shell',size:[.113,.052,.0019],noiseScale:[1.14,103],
  inks:[[44534,48359,49841],[24658,29911,36591],[34948,40009,45002],
    [44534,45947,41785],[37852,41337,40009],[13209,20577,28452]]
} as const

export const campusTiles:Record<string,TileFinish>={
  'a121beb911731872a74176f80ef0c5548052943a949d2f84858e44d1a35ce028':{
    ...blueGrey,angle:.0002626,relief:.00052*.38,
    decks:['qilin-south-37.0fe5c7a132db36349224','qilin-south-37.97c95a6a0ce10b9896b6'],
    eaves:'qilin-south-37.dd6b116378c326c7a51c'},
  'aad9469730755d58faf68ba9bf804a017c2a4a1772fb0d4b7e39a4b8609981d6':{
    ...blueGrey,angle:.0075648,relief:.00050*.36,
    decks:['qilin-south-40.4918a6faa61476a2fe19','qilin-south-40.18e6bd781b6191013870'],
    eaves:'qilin-south-40.aefd1ead320d3c71c17a'}
}
