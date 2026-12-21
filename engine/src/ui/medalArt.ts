// SPDX-License-Identifier: MIT
/**
 * 五山足迹 · 手绘景泰蓝小章。图形只负责装饰，名称、进度和解锁状态由外层控件朗读。
 * 同一枚章可同时出现在通知、列表和详情中。每次生成独立的 SVG 颜料引用。
 */
type Tier = 'normal' | 'rare' | 'legendary'

const ink = '#102f37', cream = '#fff3ce', milk = '#fffcf2', mint = '#87efd0', teal = '#19ac93'
const gold = 'url(#@g)', brass = 'url(#@b)', jade = 'url(#@j)', sky = 'url(#@s)'
const ivory = 'url(#@i)', fire = 'url(#@f)', gem = 'url(#@m)'
const edge = (stroke: string, width: number) => stroke ? ` stroke="${stroke}" stroke-width="${width}"` : ''
const p = (d: string, fill: string, stroke = '', width = 2) => `<path d="${d}" fill="${fill}"${edge(stroke, width)}/>`
const l = (d: string, stroke: string, width = 2) => p(d, 'none', stroke, width)
const c = (x: number, y: number, r: number, fill: string, stroke = '', width = 2) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${edge(stroke, width)}/>`
const g = (transform: string, body: string) => `<g transform="${transform}">${body}</g>`
const pair = (body: string) => body + g('translate(128) scale(-1 1)', body)
const fit = (scale: number, body: string) => g(`translate(64 63) scale(${scale}) translate(-64 -63)`, body)
const gleam = (x: number, y: number, r: number, color = milk) =>
  g(`translate(${x} ${y}) scale(${r})`, p('M0-1Q.1-.12.81 0Q.1.12 0 1Q-.1.12-.81 0Q-.1-.12 0-1', color))

function enamel(name: string, colors: string, vector = 'x2="0" y2="1"') {
  const stops = colors.split(' ').map((color, i, all) =>
    `<stop offset="${Math.round(100 * i / (all.length - 1))}%" stop-color="#${color}"/>`)
  return `<linearGradient id="@${name}" ${vector}>${stops.join('')}</linearGradient>`
}

const metal =
  enamel('g', 'fffde2 f4c771 fffac1 d18734 f9cc69 fff2aa ce8135', 'x2=".55" y2="1"') +
  enamel('b', '8b5529 ffcf77 ffefb7 ae6329 7e411e fcb547', 'x1="1" x2=".15" y2="1"') +
  enamel('i', 'fffffa fff2ca efbd77', 'x2=".25" y2="1"') +
  enamel('f', 'ffdc6e ff9436 eb4925 b72923', 'x2=".35" y2="1"')
const finish = {
  normal: {
    die: 'M64 2a61 61 0 1 1 0 122a61 61 0 1 1 0-122',
    jewel: '114952 27ab8d 095747 082d36 18846a', field: '085257 178477 8be2ad f8da83', stone: '#56ffc4',
  },
  rare: {
    die: 'M43 4H85Q89 4 92 7L120 35Q123 38 123 42V84Q123 88 120 91L92 119Q89 122 85 122H43Q39 122 36 119L8 91Q5 88 5 84V42Q5 38 8 35L36 7Q39 4 43 4Z',
    jewel: '7f3514 f8ac26 9b430d 6b2a0e f9a229', field: 'a54319 f4802c ffd078 fff5ac', stone: '#ffcf44',
  },
  legendary: {
    die: 'M64 1 77 8 95 7 103 23 119 31 118 48 126 63 118 78 119 95 103 103 95 119 77 118 64 125 51 118 33 119 25 103 9 95 10 78 2 63 10 48 9 31 25 23 33 7 51 8Z',
    jewel: '251853 8959e3 452ca9 191753 6b53c8', field: '251555 5034b5 9782ef ff9295', stone: '#a794ff',
  },
} as const

function frame(tier: Tier, secret: boolean, scene: string) {
  const {die, jewel, field, stone} = finish[tier]
  const defs = metal + enamel('j', jewel, 'x1=".2" x2=".72" y2="1"') +
    enamel('s', secret ? '102630 194052 32807b' : field) +
    enamel('m', 'fffed6 ' + stone.slice(1) + ' 15414c', 'x2=".45" y2="1"')
  const filigree = tier === 'normal'
    ? pair(l('M15 40Q24 19 49 11', '#91ffc9', 1.7) + c(11, 48, 1.7, gold))
    : tier === 'rare'
      ? pair(p('M11 38 39 10 23 31Z M11 88 39 116 23 95Z', gold) + p('M10 44 16 39 11 54Z', cream))
      : pair(p('M14 35 23 29 17 41Z M37 12 49 13 40 20Z M14 92 21 96 16 84Z M37 114 50 112 39 105Z', gold) +
        p('M12 59 18 63 12 67 8 63Z', '#ccaaff', cream, 1))
  const sprig = p('M54 116Q36 115 31 105Q42 106 54 116M42 110Q32 108 25 98Q36 100 42 110M31 101Q22 98 19 87Q27 90 31 101', gold, '#6f481f', .8)
  const facet = p('M64 107 73 114 64 122 55 114Z', gold, '#6b421e', 1.3) +
    p('M64 110 70 114 64 119 58 114Z', gem, '#6c471d', .9) + p('M64 110V114H58Z', cream)
  const rank = tier === 'normal' ? '' : pair(p('M51 109 56 113 51 117 47 112Z', gold, '#70401b', 1))
  return `<defs>${defs}<clipPath id="@v">${c(64,63,47,ink)}</clipPath></defs>` +
    g('translate(0 1.8)', p(die, '#744027', '#4d3826', 1.5)) +
    p(die, brass, '#64401e', 1.1) +
    fit(.962, p(die, gold, '#fff1ae', 1)) + fit(.907, p(die, jade, '#6e4016', 1.6)) + filigree +
    c(64, 63, 50.6, brass, '#492918', 1.2) + c(64, 63, 48.9, gold) + c(64, 63, 47.1, sky, '#433123', 1.6) +
    `<g clip-path="url(#@v)">${scene}</g>` +
    p('M22 43A46 46 0 0 1 94 28Q52 13 22 43Z', '#fff8dd24') +
    l('M22 43A46 46 0 0 1 88 24', '#fff9db75', 1.5) +
    l('M22 39A49 49 0 0 1 48 17M88 105Q101 98 107 84', '#fff7c9', 1.2) +
    pair(sprig) + rank + facet + gleam(30, 21, 6)
}

// 前景保持高反差，背后的树、观众席和晚霞则按各自的场景缩减细节。
function grove() {
  return p('M11 81V51Q18 38 27 47Q32 36 43 46Q47 51 47 57Q59 56 61 64L84 63Q78 46 94 48Q101 32 116 47V85Z', '#246e57') +
    p('M12 62Q27 49 36 64Q43 55 55 66L78 79Q82 62 96 67Q103 49 117 62V90H13Z', '#104942') +
    l('M17 61 35 75M113 60 94 75M30 58 33 73M100 61 96 73', '#86c978', 2)
}
function avenue() {
  return grove() + p('M10 76H118V114H10Z', '#2b6966') +
    p('M7 98 44 76H50L32 106H10M121 98 84 76H78L96 106H118', '#edcf85') +
    l('M55 101H78M45 95H85', '#123841', 3)
}
function stands() {
  return p('M11 47 44 65H84L117 47V99H11Z', '#155956') +
    l('M12 54 42 71M116 54 86 71M12 64 42 79M116 64 86 79', '#67c1a6', 3) +
    p('M10 84H118V113H10Z', '#e6a24e') + l('M16 96H112M42 85 33 104M86 85 95 104', cream, 2)
}
function hoopBall(x: number, y: number, r: number) {
  return g(`translate(${x} ${y}) scale(${r/20})`,
    c(0, 0, 20, fire, ink, 2.6) + l('M-18-8C-4-5 8-6 17 10M-9 18C-10 4 4-2 9-18M-18 7Q-8 2-7-18M4 19Q4 8 20 3', '#562f26', 2.2) +
    l('M-14-10Q-8-18 0-17', '#ffed96', 2.3))
}
function soccer(x: number, y: number, r: number, bright = false) {
  const seams = bright ? '#723012' : ink
  return g(`translate(${x} ${y}) scale(${r/24})`,
    c(0, 0, 24, bright ? gold : ivory, seams, 2.8) +
    p('M-1-10 9-3 5 8H-7L-10-3ZM-7-23H6L1-17H-5ZM17-16 23-8 22-1 17-3 14-10ZM23 8 17 16 11 17 10 12 17 7ZM-3 24-14 19-13 14-5 15 1 21ZM-23 5-23-6-18-12-15-5-17 3Z', seams) +
    l('M-1-8-2-19M8-3 18-8M5 8 13 14M-7 8-10 16M-8-3-19-4', seams, 1.8) +
    l('M-18-11Q-14-18-8-19', milk, 2.3))
}

// 体育馆 · 入口灯带、泊车线、球员通道和四楼的球。
function garage() {
  return grove() + p('M17 46 79 25 111 43V80H17Z', ivory, ink, 2.5) +
    p('M79 25 110 40V78H79Z', '#d49348') +
    l('M20 50 78 32 111 46M20 56 78 40 110 52', ink, 4) +
    p('M32 56H96V101H32Z', ink, cream, 3) + l('M38 61H90M44 67H84', mint, 2.5) +
    p('M7 108 47 78H81L121 108Z', '#28606a', ink, 2) +
    pair(p('M8 88 42 71 40 83 21 105Z', '#edb047', ink, 2) +
      l('M43 83 25 106', cream, 2)) +
    p('M58 73H70V83L83 80 64 101 45 80 58 83Z', gold, ink, 2.2) +
    gleam(91, 35, 6)
}
function car() {
  return avenue() + p('M34 41V24H94V41Z', '#713618', gold, 1.7) +
    p('M57 39V26H66Q76 26 73 33Q72 36 66 36H62V39ZM62 29V33H66Q70 31 66 29Z', cream) +
    pair(p('M26 66Q20 64 23 60L31 59 37 65 32 69ZM30 81H45V95H30Z', ink, ink, 2)) +
    p('M24 76Q24 70 31 65L39 48Q41 43 48 43H80Q87 43 89 48L97 65Q104 70 104 76L101 89Q96 93 64 93Q32 93 27 89Z', '#1db8bf', ink, 3) +
    p('M36 64 43 50Q44 48 48 48H80Q84 48 85 50L92 64Z', ink, '#cdf7e6', 1.7) +
    p('M45 50H66L52 61H40ZM74 50H79L65 61H60Z', '#408a8f') +
    p('M26 76 48 79H80L102 76 99 89Q64 94 29 89Z', '#126079') +
    p('M40 90 46 82H82L88 90Z', ink) + l('M56 86H72', '#ffda78', 3.5) +
    l('M43 67H85', '#95ecdb', 1.7) +
    pair(p('M30 71 49 74 45 79 31 77Z', milk, ink, 1.8)) + gleam(90, 70, 8)
}
function walk() {
  return p('M12 10 43 40V70L12 107M116 10 85 40V70L116 107', '#11434c') +
    p('M43 40H85V73H43Z', gold, ink, 2) +
    p('M0 110 43 68H85L128 110Z', '#cf6e28') + l('M17 109 49 70M111 109 79 70', ivory, 2.5) +
    pair(l('M31 31 45 44M20 42 39 53M29 51V71M36 55V68', '#98dab0', 2.5)) +
    p('M45 23 47 53 63 58 70 25Z', ivory, ink, 2.7) +
    l('M47 30 66 33M47 36 66 39', '#099e83', 3) +
    g('rotate(-15 64 69)', p('M30 70 40 51Q45 48 49 55Q57 62 65 52L79 68Q84 72 96 78Q102 81 99 89Q79 96 32 83Z', '#f3f3cd', ink, 3) +
      p('M31 73 41 55 50 64 64 58 79 72 95 80Q73 87 31 73Z', '#186d94', ink, 2) +
      p('M38 68 61 76 75 72 62 67 55 71Z', mint) +
      l('M62 60 57 64M67 65 62 69M73 69 69 73', cream, 2.4) +
      l('M43 83 64 88', '#da7d31', 3)) + gleam(82, 44, 7)
}
function ball() {
  return stands() +
    p('M25 36Q25 31 30 31H98Q103 31 103 36V68H25Z', '#428783', ivory, 3) +
    l('M43 63V44H85V63', cream, 2.5) +
    p('M35 68 48 98Q65 104 80 98L93 68Z', '#143a42', ink, 2.8) +
    l('M37 69 55 99M48 69 68 100M61 69 80 96M75 69 86 84M91 69 73 99M79 69 59 100M66 69 48 96M53 69 42 84M48 98Q64 102 80 98', ivory, 2.5) +
    p('M31 66Q64 56 97 66L96 71Q64 66 32 71Z', '#e4542b', ink, 2) +
    hoopBall(64, 49, 23) + p('M30 65Q64 75 98 65V72Q64 82 30 72Z', fire, ink, 2.2) +
    l('M36 68Q64 75 92 68', '#ffce72', 2) + gleam(89, 32, 7)
}
function timer() {
  return stands() + g('rotate(11 64 66)',
    p('M56 36V22H72V36M83 42 92 31 99 38 89 48', brass, ink, 3) + l('M56 23H72', cream, 4) +
    c(64, 65, 34, gold, ink, 3) + c(64, 65, 28, '#113f47', ink, 2) +
    l('M64 41A24 24 0 1 1 41 58', '#65dab1', 3) +
    l('M64 41A24 24 0 0 1 85 53', '#ff7c35', 4) +
    l('M60 52Q46 57 49 72Q50 79 57 76Q65 73 60 65Q57 61 50 65M69 59Q69 53 75 53Q81 53 81 59V71Q81 77 75 77Q69 77 69 71Z', ivory, 4.4)) +
    p('M18 59H36L27 51H16ZM17 66H39L24 73H17Z', gold) +
    hoopBall(84, 87, 15) + gleam(43, 33, 7)
}
function bird() {
  return p('M10 106 68 30 29 112M47 115 106 23 70 116', '#ffdb73') +
    p('M32 22 83 110H113L49 14Z', '#f79c39') +
    g('rotate(36 63 61)',
      p('M47 77 28 42 34 34 42 33 48 27 56 29 64 24 72 29 80 27 86 33 94 34 100 42 81 77Z', ivory, ink, 2.8) +
      p('M33 44 48 52 63 49 80 52 98 44 80 78H48Z', '#f6d694') +
      l('M43 34 55 75M56 30 61 75M72 30 67 75M85 34 73 75M39 60Q64 68 89 60', '#7e5224', 2.4) +
      p('M47 73Q64 79 81 73V84A17 17 0 0 1 47 84Z', ivory, ink, 3) +
      p('M46 72Q64 78 82 72V82Q64 88 46 82Z', '#078370', ink, 2.5) + l('M53 90 57 94', milk, 3)) +
    l('M70 96 98 68M84 92 102 74', '#ad4a11', 3) + gleam(39, 38, 10) + gleam(88, 73, 5)
}

function riddle() {
  return pair(p('M27 86Q35 68 50 85L54 96Q38 96 27 86M31 67Q18 64 24 49Q34 54 31 67', '#3c9b89', '#a5dbb6', 1.5)) +
    p('M44 47Q46 29 65 29Q85 29 85 47Q85 58 74 66Q70 69 70 75H57Q57 63 66 56Q72 51 72 47Q72 40 64 40Q56 40 56 50Z', gold, ink, 2.5) +
    p('M64 80 73 89 64 98 55 89Z', gold, ink, 2.3) + gleam(92, 45, 6) + gleam(45, 58, 4)
}
// 在路上 · 同一辆蓝车、同一朵洋紫荆，也出现在故事章里。
function scooter() {
  return c(39, 81, 13, ink, '#ffdf97', 2.3) + c(39, 81, 6, '#859fa1', ivory, 2) +
    c(90, 81, 13, ink, '#ffdf97', 2.3) + c(90, 81, 6, '#859fa1', ivory, 2) +
    l('M39 81 56 75M89 81 76 40H64', ink, 5) + l('M39 81 55 75M89 81 76 40H65', '#d2e7d3', 2.4) +
    p('M26 73Q26 57 37 54H52Q60 57 58 72L69 72 73 58 68 43H80L87 62Q74 64 73 81H54L46 71Z', '#28b5e4', ink, 3) +
    p('M30 52Q30 49 35 49H58Q63 53 56 58H32Z', ink, '#ffd77d', 1.6) +
    p('M76 42 85 38 90 43 88 51 79 50Z', ivory, ink, 2.5) +
    l('M33 63H48M69 40 63 35H57', '#c3fbff', 2.5) +
    p('M35 66H54L49 73Z', '#11518e') + l('M80 71Q89 63 100 71', '#f47833', 4)
}
function blossom(x: number, y: number, r: number) {
  return g(`translate(${x} ${y}) scale(${r/12})`,
    p('M0 0C-18 10-18-11-4-5C-13-19 9-17 4-5C18-16 18 6 4 2C19 12 0 19 0 6C-6 18-20 5-3 3Z', '#ee79b7', '#962d70', 1.6) +
    c(0, 1, 3, '#ffeca2'))
}
function bike() {
  return avenue() + c(45, 37, 15, gold, '#fdefac', 1.8) +
    p('M48 23 34 39H44L42 49 56 33H47Z', '#15515a') + scooter() + gleam(91, 39, 6)
}
function bus() {
  return avenue() + pair(p('M24 50H32V65H24ZM34 81H46V95H34Z', '#243241', ink, 2.5)) +
    p('M30 80V44Q30 28 44 28H84Q98 28 98 44V80Q98 88 91 88H37Q30 88 30 80Z', ivory, ink, 3) +
    p('M30 61Q61 81 98 61V81Q98 88 91 88H37Q30 88 30 81Z', '#914399', ink, 2) +
    p('M36 60V47Q36 43 40 43H88Q92 43 92 47V60Q65 66 36 60Z', '#16405a', ink, 2) +
    p('M41 45H59L45 60H38V50ZM65 45H74L60 61H51Z', '#559aaf') +
    l('M48 36H80', '#472e5d', 7) + l('M55 36H73', '#ffd65b', 2.8) +
    pair(l('M37 74 46 76', milk, 4.4)) + blossom(64, 73, 10) +
    l('M39 84H52M76 84H89', '#dbafec', 2.5) + gleam(91, 42, 6)
}
function hand() {
  return grove() + p('M10 82H118V113H10Z', '#215a5a') +
    l('M31 59Q24 44 37 33M24 47Q23 37 29 32M94 37Q106 45 101 61', gold, 3.1) +
    g('rotate(-18 64 66)', p('M46 90 44 82Q32 59 40 54Q43 51 47 57L53 66V38Q53 31 58 31Q63 31 63 38V53L64 29Q64 23 69 23Q74 23 74 30V53L75 34Q75 29 80 29Q85 29 85 36V58L86 45Q86 40 90 40Q95 40 95 47V65Q95 78 82 89Z', ivory, ink, 2.8) +
      p('M44 75Q51 89 65 80Q74 74 91 64Q88 78 79 88H48Z', '#efaa57') +
      l('M52 65Q65 57 69 70', '#b16a38', 2) +
      p('M43 85H84L89 112H39Z', '#8442a5', ink, 3) +
      l('M45 91H82', '#f7cafa', 3)) + blossom(77, 88, 11)
}
function up() {
  return grove() + p('M8 90Q39 80 64 91Q99 78 119 88V113H8Z', '#298673') +
    l('M24 86 39 63M31 96 46 74M57 98 70 80', '#d6ffd0', 2.6) +
    l('M38 121Q21 105 46 91', ink, 6.5) + l('M38 121Q21 105 46 91', '#eeb469', 3.2) +
    g('rotate(31 64 62)',
      p('M56 100V60H72V100Z', '#99532b', ink, 3) +
      p('M52 43 28 31Q30 61 56 67V72H72V67Q98 61 100 31L76 43 87 45Q82 54 72 55L64 25 56 55Q46 54 41 45Z', gold, ink, 3) +
      l('M64 35V63', '#faf4b5', 2.5) + c(64, 70, 10, brass, ink, 2.5) + c(64, 70, 5, mint, ink, 1.8) +
      l('M56 85H72M56 92H72', cream, 3)) + gleam(90, 31, 8)
}
function ride() {
  return c(64, 50, 27, '#ffea99') + grove() +
    pair(p('M12 24Q28 11 48 26L39 38Q27 30 17 51Z', '#167061', ink, 2) +
      l('M19 20 46 59', ink, 5) + l('M19 20 46 59', '#ffe383', 2.3)) +
    p('M6 89Q26 58 44 78Q60 72 78 90Q96 71 121 77V116H8Z', '#48ab77', '#185845', 2.6) +
    p('M11 99Q34 83 55 100Q83 82 116 92V111H11', '#175d51') +
    l('M57 77 50 88 35 85M68 80 80 85 89 75', ink, 10) + l('M57 77 50 88 35 85M68 80 80 85 89 75', '#48599d', 6) +
    l('M34 83 32 88M87 72 92 76', ink, 7.5) + l('M34 83 32 88M87 72 92 76', ivory, 3.6) +
    l('M41 52 51 67 77 65 86 48', ink, 10) + l('M41 52 51 67 77 65 86 48', ivory, 5) +
    p('M54 61 74 60 78 81 53 82Z', '#f46630', ink, 3) +
    c(41, 52, 4.5, '#f4c98d', ink, 2.3) + c(86, 48, 4.5, '#f4c98d', ink, 2.3) +
    c(64, 49, 11, '#f3b26f', ink, 3) + p('M53 51Q49 35 64 35Q78 35 75 49Q66 44 61 46Z', ink) +
    l('M60 50v1M68 50v1M62 55Q64 57 66 55', ink, 1.8) +
    p('M59 65 65 65 62 70 70 69 62 78 64 72 58 73Z', ivory) +
    gleam(30, 40, 5) + gleam(97, 36, 6)
}

// 六一运动场 · 网窝、夕照、还有一碗等着下课的饭。
function goal() {
  return p('M13 58 46 72 118 54V104H13Z', '#116756') +
    p('M24 32 95 44 108 90 43 81Z', '#225364', ink, 2.5) +
    l('M38 35 54 83M52 37 67 85M67 40 81 86M81 43 95 89M30 46 98 57M35 60 103 71M40 73 105 83', '#a3d6b0', 2.1) +
    l('M22 89V31L94 42V93', ink, 9) + l('M22 89V31L94 42V93', ivory, 5) +
    p('M8 82 120 88V115H8Z', '#33a873') +
    l('M9 89 109 98M29 107 60 90', '#f7eece', 2.7) +
    p('M25 55 52 53 45 60 20 65M21 72 51 69 46 74 29 78', '#ffac3d') +
    soccer(68, 66, 26) + gleam(90, 43, 7)
}
function golden() {
  return p('M63 52 20 29 33 21ZM66 49 54 11 64 11ZM75 48 87 14 97 20ZM72 57 111 37 114 47ZM68 59 115 67 113 79ZM65 64 9 83 9 72ZM64 59 14 55 14 45Z', '#b895fa') +
    l('M76 83 96 29M80 84 107 38', '#341941', 6) + l('M76 83 96 29M80 84 107 38', gold, 3.2) +
    p('M29 76Q35 64 46 68Q50 55 63 67Q80 59 90 72L93 81Z', ivory, '#4b2b52', 2.6) +
    c(59, 52, 26, '#ffea93', '#43204c', 2.3) + soccer(59, 52, 24, true) +
    p('M29 72Q64 80 99 72Q93 93 77 97L76 102H52L51 97Q34 94 29 72Z', ivory, '#3a1d4c', 3) +
    p('M31 78Q65 86 97 78L93 87Q64 93 35 87Z', '#4558ad') +
    p('M58 82 64 89 70 82Z', '#f6d474') +
    l('M52 98H76', '#925732', 2) + gleam(37, 39, 8) + gleam(82, 31, 7) + gleam(25, 64, 4) + gleam(71, 61, 5)
}

// 校园故事 · 热饭、取景框里的儒亭、滚回来的球与西湖的水花。
function box() {
  return grove() + p('M7 94 96 68 114 89 61 122 8 111Z', '#104b50') +
    l('M45 50Q52 45 46 39Q40 33 47 29M64 47Q70 41 63 35Q56 30 65 23M82 48Q87 45 81 39Q75 34 84 30', ivory, 4.8) +
    l('M64 71 100 37M71 71 104 43', ink, 6) + l('M64 71 100 37M71 71 104 43', gold, 3.1) +
    p('M26 63 49 51H80L102 63 78 80 44 80Z', '#9d3929', ink, 3) +
    p('M33 68Q31 59 42 58Q45 50 56 55Q66 49 73 59Q83 57 88 63L92 71 66 79Z', milk, ink, 2.3) +
    c(77, 64, 10, '#ed862f', ink, 2) + c(81, 62, 7, '#ffc449') +
    p('M27 66 87 72 102 62 97 89 80 99 32 94Z', fire, ink, 3) +
    p('M87 72 102 62 97 89 80 99Z', '#923823', ink, 2) +
    l('M30 73 86 79 99 70', cream, 2.7) + p('M50 70 65 71 63 97 49 96Z', gold, ink, 1.6)
}
function lens() {
  return p('M24 47H41L47 36H69L77 47H98Q104 47 104 54V87Q104 93 98 93H29Q23 93 23 87Z', ivory, ink, 3) +
    p('M24 59H103V84H24Z', '#283f49', ink, 2) +
    c(66, 69, 27, gold, ink, 3) + c(66, 69, 22, '#112d45', ink, 2) +
    c(66, 69, 16, '#175c78') + c(66, 69, 11, '#1d4053') +
    c(59, 62, 5, '#9bf0e6') + c(71, 76, 3, '#78adff') +
    l('M31 44H38', ink, 5) + l('M88 52H96', '#bc472a', 4) + gleam(87, 38, 10)
}
function pavilion() {
  return c(56, 43, 22, '#ffcf69') + grove() +
    p('M10 71H118V113H10Z', '#24778a') + p('M24 75Q65 72 107 75L70 83 83 89 52 96 58 85Z', '#67d4c0') +
    p('M48 46H80V73H48Z', '#f8ba69', ink, 2.5) +
    p('M56 50H72V73H56Z', '#824732') +
    l('M41 48V72M87 48V72M64 49V73', '#5b2721', 4) +
    p('M64 25Q61 33 49 39Q38 44 29 40Q36 51 51 51H77Q92 51 99 40Q90 44 79 39Q67 33 64 25Z', '#154054', '#ffe39e', 2.3) +
    l('M64 25V21M39 56H89M34 73H94', gold, 3) + p('M39 68H89L96 73H32Z', ivory, ink, 2) +
    p('M41 77H87L78 82H51ZM48 85H80L64 96Z', '#185265') +
    l('M20 80H40M74 87H92M41 93H66M65 100H81', '#9ff7df', 2.2) +
    l('M31 52V36H45M83 36H97V52M31 74V90H45M83 90H97V74', ink, 5) +
    l('M31 52V36H45M83 36H97V52M31 74V90H45M83 90H97V74', milk, 3.1) + gleam(88, 32, 7)
}
function pass() {
  return p('M16 79Q42 66 63 82Q92 64 119 76V114H16Z', '#137969') +
    l('M21 50Q27 35 45 32M27 58Q38 42 48 42', cream, 3) +
    hoopBall(60, 49, 22) +
    p('M27 76 42 68Q46 67 55 72L68 74Q77 75 72 81L87 76Q97 69 102 75Q103 79 93 85L70 96Q64 98 52 94L34 97Z', ivory, ink, 3) +
    l('M57 82 72 82', '#9c5c29', 2.3) +
    p('M14 78 35 70 49 100 25 107Z', '#315d8e', ink, 3) + l('M32 75 42 97', mint, 3.2) +
    g('translate(91 49) rotate(13) scale(.72)', love()) + gleam(40, 37, 7)
}
function lake() {
  return c(44, 38, 18, '#ffeda3') + grove() +
    p('M14 66Q64 35 114 66L114 78Q64 51 14 78Z', ivory, ink, 2.1) +
    l('M25 57V49M38 51V43M51 48V40M64 46V38M77 48V40M90 51V43M103 57V49', ivory, 3.2) +
    p('M14 72H114V117H14Z', '#1b8390') +
    p('M29 89Q31 73 21 66Q34 64 46 79L58 73 72 76Q92 55 107 61Q96 68 95 81L78 98Z', '#8df7e5', milk, 2) +
    g('translate(3 2) rotate(24 65 69)', scooter()) +
    p('M7 78Q19 72 34 80T62 80T90 80T120 80V120H7Z', '#098494', '#dfefe1', 3.2) +
    p('M68 81Q75 75 72 63Q81 65 82 76Q92 61 100 69Q93 72 91 80Z', '#8debdc', '#eeffdf', 1.7) +
    p('M7 90Q25 85 43 92T73 92T105 92L105 116H7Z', '#15537c') +
    l('M36 88Q43 91 55 89M65 99Q72 102 85 96M75 89 85 87', '#83f7d7', 3) +
    c(95, 55, 4, '#9ef7fa', milk, 2) + c(32, 59, 3, '#a7fff9') + gleam(84, 39, 6)
}

// 通用图案可供其他内容包复用。专属场景通过可选的 art 标识启用。
function ribbon() {
  return p('M31 22H56L82 65H60Z', '#be4736', ink, 2.8) +
    p('M97 22H72L47 65H69Z', '#178577', ink, 2.8) +
    l('M43 24 61 55M85 24 64 60', ivory, 3.4) +
    c(64, 73, 29, brass, ink, 2.8) + c(64, 73, 24, gold, '#924c13', 1.7) +
    p('M64 52 70 65 84 67 74 77 77 92 64 85 51 92 54 77 44 67 58 65Z', jade, '#8a4c16', 1.8) +
    gleam(45, 50, 7)
}
function night() {
  return p('M38 9H103L121 78H7V28Z', '#123651') +
    p('M75 24A29 29 0 1 0 95 60A26 26 0 0 1 75 24Z', gold, ink, 2.5) +
    gleam(83, 41, 7) + gleam(32, 55, 4) + gleam(45, 31, 4) +
    p('M9 85 31 65 58 86 79 74 93 80 108 65 119 93V113H9Z', '#1a736d', ink, 2) +
    p('M24 92Q64 86 103 95V110H24Z', ink) + l('M45 97H70M65 101H80', mint, 2)
}
function morning() {
  return c(64, 54, 23, gold, '#994925', 2.4) +
    l('M64 21V26M33 54H26M104 54H95M43 33 37 27M85 33 91 27', cream, 3.5) +
    p('M11 66Q38 50 71 79L115 56V111H11Z', '#56ad6b', ink, 2) +
    p('M11 87Q36 96 59 83Q84 65 117 68V111H11Z', '#146559', ink, 2) +
    l('M31 96Q71 88 98 79', mint, 3.8)
}
function flag() {
  return grove() + p('M16 90Q65 72 108 90V111H16Z', teal, ink, 2) +
    p('M41 32Q52 26 70 34Q87 43 100 34L94 69Q78 75 65 67Q53 60 41 66Z', fire, ink, 3) +
    l('M41 29V94', ink, 8) + l('M41 29V94', '#fbd170', 4.7) + c(41, 28, 5, gold, ink, 2) + gleam(63, 49, 10)
}
function love() {
  return p('M0-6C-8-23-32-9-12 8L0 18 12 8C32-9 8-23 0-6Z', fire, ink, 2.6) +
    l('M-13-3Q-10-9-5-5', '#ffdeac', 2.2)
}
function heart() {
  return g('translate(64 60) scale(1.9)', love()) + blossom(84, 78, 15) + gleam(87, 37, 7)
}
function turn() {
  return grove() + p('M12 77 64 60 119 77V115H12Z', '#206679') +
    p('M37 91Q27 38 63 35Q88 34 88 57V62H101L81 86 61 62H73Q75 44 61 47Q45 50 51 91Z', gold, ink, 3) +
    l('M42 95H54M44 103H57', ivory, 3.4) + gleam(42, 39, 7)
}

const art: Record<string, () => string> = {
  garage, car, walk, ball, timer, bike, bus, hand, up, ride, box, flag, heart, turn,
  medal: ribbon, camera: lens, moon: night, sun: morning,
  badminton: bird, goal, golden, pavilion, pass, lake,
}
let instance = 0
export function medalArt(icon: string, rarity: Tier = 'normal', hidden = false): string {
  const tier = rarity === 'rare' || rarity === 'legendary' ? rarity : 'normal'
  const draw = hidden ? riddle : Object.hasOwn(art, icon) ? art[icon] : ribbon
  const body = frame(tier, draw === riddle, draw()).replaceAll('@', `wsma${(++instance).toString(36)}-`)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="100%" height="100%" aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
}
