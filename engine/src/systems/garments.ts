// SPDX-License-Identifier: MIT
/** Portable clothing IDs. 'match' removes a layer override and reveals the
 * artist-authored fabric for the current kit, including future kits. */
export const bottoms=['match','indigo','khaki','track','sage','pearl'] as const
export const shoes=['match','canvas','court','runner','leather','ink'] as const
export type Bottom=typeof bottoms[number]
export type Shoes=typeof shoes[number]
export type Separates={bottom?:Bottom;shoes?:Shoes}
export type Swatch={name:string;detail:string;main:string;trim:string}
export const trousers:Record<Bottom,Swatch>={
  match:{name:'原搭',detail:'套装下装',main:'#565c5e',trim:'#b2b7ae'},
  indigo:{name:'靛蓝牛仔',detail:'水洗 · 斜纹',main:'#344967',trim:'#ac865c'},
  khaki:{name:'卡其长裤',detail:'沙棕 · 中缝',main:'#c3ae88',trim:'#7b6b55'},
  track:{name:'校队长裤',detail:'深蓝 · 双边条',main:'#212a41',trim:'#eee9d7'},
  sage:{name:'山系工装',detail:'苔绿 · 侧袋',main:'#656c55',trim:'#434b3a'},
  pearl:{name:'米白长裤',detail:'原棉 · 直筒',main:'#dfdccd',trim:'#a6a591'}
}
export const sneakers:Record<Shoes,Swatch>={
  match:{name:'原搭',detail:'套装鞋履',main:'#a3a399',trim:'#ebecdc'},
  canvas:{name:'帆布低帮',detail:'象牙白 · 生胶底',main:'#f3f0e4',trim:'#b08b59'},
  court:{name:'球场板鞋',detail:'白绿 · 撞色',main:'#ede9db',trim:'#256353'},
  runner:{name:'轻跑鞋',detail:'银灰 · 木棉红',main:'#bec7c8',trim:'#c04031'},
  leather:{name:'复古皮鞋',detail:'榛果棕 · 深色底',main:'#895239',trim:'#3c2923'},
  ink:{name:'黑色板鞋',detail:'碳黑 · 白底',main:'#252831',trim:'#dadaca'}
}

/** The outfit's original accessory is opt-in after an explicit "none".
 * These are wearer choices, independent from protective riding gear. */
export const headwear=['auto','none','cap','bucket','beanie','clip','flower','bow'] as const
export const headColors=['pine','wine','oat','blue','ink','apricot'] as const
export type Headwear=typeof headwear[number]
export type HeadColor=typeof headColors[number]
export const pinSides=['right','left'] as const
export type HeadStyle={headwear?:Headwear;headColor?:HeadColor;pinSide?:typeof pinSides[number]}
export const hairPin=(id?:Headwear)=>id==='clip'||id==='flower'||id==='bow'
export const coversCrown=(id?:Headwear)=>id==='cap'||id==='bucket'||id==='beanie'
export const headNames:Record<Headwear,string>={auto:'随套装',none:'不佩戴',cap:'棒球帽',bucket:'渔夫帽',beanie:'针织帽',clip:'双发夹',flower:'紫荆发饰',bow:'蝴蝶结'}
export const tints:Record<HeadColor,{name:string;base:string;deep:string;thread:string}>={
  pine:{name:'松柏绿',base:'#175c50',deep:'#123b35',thread:'#f5e3bd'},
  wine:{name:'酒红',base:'#942e44',deep:'#5d1c30',thread:'#ffe6c3'},
  oat:{name:'燕麦白',base:'#f1e3cb',deep:'#c4ad8c',thread:'#425844'},
  blue:{name:'湖蓝',base:'#779bc1',deep:'#466887',thread:'#f6edd4'},
  ink:{name:'墨黑',base:'#303342',deep:'#151a25',thread:'#e9e5de'},
  apricot:{name:'杏粉',base:'#ef9f99',deep:'#b45867',thread:'#fff0d9'}
}
export function headColour(p:HeadStyle):HeadColor{
  return p.headColor??(p.headwear==='cap'?'pine':p.headwear==='beanie'?'blue':
    p.headwear==='clip'||p.headwear==='flower'?'apricot':p.headwear==='bow'?'wine':'oat')
}
