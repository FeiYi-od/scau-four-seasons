// SPDX-License-Identifier: MIT
// Survey pigments on the pendant fittings, strip lights and lit rings.
// Only small faces matching both the swatch and the dimensional cut are
// sampled as light sources. Display also requires local fixture energy.
export const lamps={
  shade:[0xffca8c,0xffe7c0],
  strip:[0xe8f3ff,0xebf4ff,0xf5f9ff],
  ring:[0xfafafa]
} as const
export const fixturePaint=new Set<number>(Object.values(lamps).flat())
