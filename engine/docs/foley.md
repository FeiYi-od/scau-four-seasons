# 足音、触地和树下的声音

本文记录程序音效和复测方法。游戏还会按事件调用[音效切片](../content/audio/index.json)，运行时无需生成服务密钥。再利用请先核对[资源说明](../LICENSING.md)。

动作由物理事件决定时间。每次 `actor.footstep` 或 `actor.landed` 只触发一次脚底音色。常速前行先鞋跟后前掌，后退时重点移到前掌，横移和急转有短暂擦地，跑动时两次接触靠近。角色实际划水时，两侧在同一时刻拨水，回落的水滴分布不同。声音合成不会修改动作、地面或存档。

## 材料来自哪里

- 脚步和落地读 `data.surface`，碰撞同时读物件的 `data.surface` 和撞到的 `data.otherSurface`。发布地图前可用 `wushan.events(0)` 查看原事件，再在采集模式用 `wushan.audio.finish()` 返回的 `events` 核对 `sole.surface`。采集要先执行 `wushan.audio.begin()`。
- 9 种材质沿用 [已有标签](acoustics.md)。木板有短促的板面振动，石砖有清脆的硬边，泥土有零散颗粒，草地有较迟的轻擦。软面让球的尖锐触地和短时共振更弱。同一轮运球的弹跳只随实际 `body.impact` 发声。
- 不明材质使用 `solid`。看起来像木纹的图片自身不能证明脚下是木板。若事件标签缺失，应检查接触点取样与作者设置。声音模块不按地图和建筑猜测。

## 环境与听者

两个方向上的鸟鸣和夜虫各自有不同的停顿和循环长度。日照、季节、降雨、树木、水岸、屋顶和墙体沿用已有观察结果，快速移动会让近处的鸣声收敛。附近突然响铃、入水或较强的碰撞能让近处短暂安静，远处的虫鸣和水声继续。过远或隔墙的事件不会触发这次变化。

方位随听者转头，近声向开阔水岸偏移，避开紧贴的墙体。这是环境合成，未给每棵树分配发声个体。风、虫、鸟、脚步和水声均由代码生成，声调和反射是听感设计，未作物种鉴定或声学测量。新图没有定义树木或水体时，林间声部保持安静。

脚步音色按材质、动作和 8 个变化编号缓存，最多 40 条。四个昼夜缓冲区按需创建，合计最多 689,880 个单声道采样，约 2.63 MiB。没有增加射线或物理更新。

## 复测

```sh
node_modules/.bin/tsx --test tests/{acoustics,hearing,materials,foley,pedal-audio}.test.ts
node scripts/qa/foley.mjs
```

`local/foley/` 中的 WAV 为 Chromium 对同一段控制事件的离线合成。每种材质都先走六步，再让同一只球在第 238 帧触地。对照 `wood.wav` 和 `chamber.wav` 可单听房间的影响。`report.json` 列出原始事件、脚步和球声均方根、按脚步能量归一化的采样差分、摩擦尾段和室内余音。

`night.wav` 与 `turned.wav` 的听者相差半圈。`near.wav` 将铃的直接音色移除，单独听近处虫声的变化。`blocked.wav` 和 `distant.wav` 是隔墙和远处的对照，`bell.wav` 保留实际铃音。

实机场景另用 `npm run build` 构建，运行 `HOST=127.0.0.1 PORT=4187 node scripts/serve.mjs`，再在另一终端串行运行以下检查。三套脚本各用一个独立输出目录。

```sh
export WUSHAN_URL=http://127.0.0.1:4187/
QA_OUT=local/foley/basic node scripts/qa/acoustics.mjs
QA_OUT=local/foley/walk node scripts/qa/soundscape.mjs
QA_OUT=local/foley/ride node scripts/qa/pedal-audio.mjs
```

这些检查覆盖广场、球馆、昼夜、水边、运球、车辆、桌面键盘和浏览器模拟触摸。输出来自游戏混音器，未录制麦克风、系统声音或设备扬声器。

## 馆内外、雨天和定位铃

启动上面的本地服务后运行 `WUSHAN_URL=http://127.0.0.1:4187/ node scripts/qa/sound-balance.mjs`。脚本用调试模式设定起始机位，实际取样由当前游戏生成。产物在 `local/sound-balance/`。

- `square`、`court`、`shore` 各有相同位置的日间、夜间和雨天片段，分别是广场、馆内和湖边。文件名末尾的 `day`、`night`、`rain` 对应三个条件。
- `stone`、`wood`、`grass` 与 `wet-step` 保留真实脚步事件和混音结果。雨天连续底声与近处零散水滴分开，进入屋檐后近声削弱，保留低频的远处雨声。近声有两个不同长度的单声道缓冲区，首次下雨时才创建，合计约 1.08 MiB。停雨时平滑淡出，释放对应声源。
- `near` 和 `far` 使用同一辆停放车辆的远程定位铃，检查方向、距离、遮挡标志和实际输出峰值。`report.json` 记录 15 条对照。峰值与均方根使用数字满刻度比例，不能用于推算现实声压。

## 驾驶室

四轮车的轮速进入固定步长的仪表与拟音模型。按车型使用不同的怠速、主减速比和五个前进传动比。低速模拟打滑，升降挡阈值错开，换挡时负荷先降再恢复。车辆加速度由底盘系统负责，关掉声音不会改变轨迹。这里的转速为拟音计算值，还没有使用厂商实测的发动机扭矩曲线。

`vehicle.shifted` 记录原挡位、现挡位、转速和车速。`vehicle.door.opening` 与 `vehicle.door.latched` 归因于同一次 `transfer.started`，包括中途取消。驾驶员按 B 触发一声双音喇叭，寻车触发两记短鸣。校巴有气阀声，低顶车有门锁、门板和关门声。所有这些声音来自本地合成，原声复测可用 `scripts/qa/cabin.mjs` 输出的 `drive.wav` 与 `sound.json` 对齐。
