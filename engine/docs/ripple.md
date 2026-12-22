# 星湖回响 · 泰山 18 栋创客空间

从创客空间门厅绕过接待台和隔断，后厅靠墙有一台双圆屏音游机。地图可搜「星湖回响」或「音游」。本次离线试玩版从机台前方起步，正常网络版保持校园原出生点，直达地址在 `play.html` 后加 `#campus.arcade`。

## 试玩

走到机台正面，靠近想使用的圆屏。按 E 或点演奏键，镜头会从肩侧推到玻璃面前。右侧默认《风过星湖》，左侧默认《木棉汽水》。两侧都可以选全部三首。当前一次由一位玩家演奏。

| 动作 | 键盘 | 触屏与鼠标 |
| --- | --- | --- |
| 选曲 | 左右方向键 | 点曲封两侧箭头 |
| 开始、重试 | 空格或回车 | 点圆屏中心 |
| 击打 | 左手 A S D F，右手 J K L 分号 | 在对应方向点圆屏外圈或发光键 |
| 暂停与继续 | 空格 | 点右上角暂停，再点继续演奏 |
| 回到选曲 | 退格键 | 暂停或结算时点列表 |
| 离开 | E 或 Esc | 左上角返回 |
| 声音 | V | 右上角扬声器 |

等音符从中心飞到亮线再按。冷色对应左手，暖色对应右手。金色长音需要按到尾部通过亮线，两个音符可以同时击打。浏览器失去焦点时会暂停。个人最高分按曲目存在当前浏览器。读档会退出机台，保留所在地点。单局最高 100000 分，早、晚和提前松开分别影响得分。

| 曲目 | 速度 | 音符数 | 特点 |
| --- | ---: | ---: | --- |
| 风过星湖 | 100 BPM | 44 | D、F、J、K 四键入门 |
| 木棉汽水 | 120 BPM | 66 | 切分与长按 |
| 天台信号 | 135 BPM | 98 | 八键、双按、长按 |

机身、封面、灯效、谱面和合成器编曲均为原创。调研参考了 [SEGA 公开的环形按键与触摸节奏说明](https://maimai.sega.com/play/howto/)和[机台规格及按键示意](https://gcis.nat.gov.tw/graphics/game_pic/295/game295d_040.pdf)。游戏使用自己的判定、曲库和设计。

## 放置另一台

- 参考 [campus.ripple.json](../content/packs/campus.ripple.json) 的第一个实体。给新机台分配唯一 ID，设置中心坐标、朝向、触发距离和曲目顺序。机身宽 2.14 m，高 2.22 m，深 0.94 m。游戏坐标中正面朝局部 +Z，机身中心比地面高 1.11 m。给玩家和镜头留出正面空间。
- 在引擎原生内容包内使用固定碰撞盒、`view.kind = "rhythm"` 和 `rhythm` 组件。一个实体同时提供外观和物理接触。屏幕和环形键共用贴图坐标，命中射线以当前镜头和屏幕变换为准。靠近才创建网格和画布，离开后释放 GPU 资源。不要在同一位置再叠一份 GLB。
- 若增加可传送地点，还要补实走路线，更新 [航拍索引](map-assembly.md) 和存档迁移。这个版本把 `campus.arcade` 与门厅合并到同一航拍分区。旧档中仅因新机身占位而无法站立的普通步行角色使用机前的已测落脚点。
- 新曲目在 [songs.ts](../src/systems/rhythm/songs.ts) 里声明，同时编写 [编曲](../src/app/audio/rhythm.ts) 和 [曲封](../src/view/rhythm/ink.ts)。每个字符是八分音符，数字 0 到 7 表示按键，大写 A 到 H 表示从相应键开始延续一拍，点号休止，加号让顶部两键齐奏。曲面动画、节奏判定、音频调度和录像共用 90 Hz 世界时钟。

## Agent 和事件

从引擎目录检查实体和地点来源。

```sh
npm run -s agent -- campus inspect ripple.cabinet
npm run -s agent -- campus inspect campus.arcade
```

浏览器里 `window.wushan.rhythm()` 返回附近机台、曲库摘要、所在一侧、当前乐曲时间、接下来四个音符、分数和判定。返回对象是副本。以下命令各在相应阶段执行，等一个模拟步再读回。输入与玩家共用距离、遮挡和事件检查。

```js
const w = window.wushan
w.rhythm()
w.command({type:'use'})
// 选曲后
w.command({type:'rhythm', op:'play'})
// 右机入门曲第一拍位于 2.4 秒，7 对应 F
w.command({type:'rhythm', op:'down', lane:7})
w.command({type:'rhythm', op:'up', lane:7})
w.command({type:'rhythm', op:'exit'})
```

`lane` 从一点钟方向顺时针编号 0 到 7，依次对应 J、K、L、分号、A、S、D、F。其他操作有 `previous`、`next`、`pause`、`resume`、`menu`。用 `rhythm.started` 追溯本局 `rhythm.held`、`rhythm.note` 和 `rhythm.finished`。结算事件含曲目、机位、分数、最高连击、命中、精准、错过与等级。中止、离开由 `rhythm.stopped`、`rhythm.closed` 区分。事件定义见 [catalog.ts](../src/kernel/catalog.ts)。

## 本机验证与资产导出

以下命令在 `engine/` 执行。环境需要 Node.js 22 或 24、Chromium 或 Chrome。模型另存为可编辑工程时使用 Blender 5.2。

```sh
npm ci
npm run typecheck
node --import tsx --test tests/rhythm*.test.ts
node scripts/build.mjs --map=campus --community --offline-location=campus.arcade
node scripts/art/export-ripple.mjs local/ripple/cabinet.glb
blender --background --factory-startup --disable-autoexec --python-exit-code 3 --python scripts/art/ripple-blend.py -- local/ripple/cabinet.glb local/ripple/cabinet.blend local/ripple/preview.png
```

离线入口为 `dist/worlds/campus/五山引擎.html`。浏览器回归请将 `WUSHAN_URL` 指向当前源码编译生成的完整 `play.html` 地址，然后执行 `node scripts/qa/rhythm.mjs`。它用键盘走近，检查两侧、镜头切换、八键、触控多指、暂停、音量、结算、重开及退出位置。

GLB 和 Blender 工程保存待机画面，单独载入模型不会包含脚本、判定或音乐。模型根节点为 `Ripple.Centre`，左右屏为 `Ripple.L.Screen`、`Ripple.R.Screen`，各自含八个独立按键。Blender 的第四个集合为产品渲染布光，移植只需前三个集合。
