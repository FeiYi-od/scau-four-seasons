# 双腕飞索与连续跨楼

能力挂在主角身上。日常衣服、织跃套装、飞梭和自选模型都可以佩戴。地图提供真实接触面，飞索、镜头和活动各自读写明确的状态。

静止瞄准时，白圈标出真实可接触的表面，完整模式会同时显示首发距离。左索橙色，右索青色，触屏按钮、绳股和扣头一一对应。腾空后收起读数，保留挂点和绳索。已安装时可在 `wushan.mods.status().apps.find(a => a.id === "campus.tether").session.hands` 读取每只手的挂点、放绳长度与状态。发射中为 `fired`，挂住为 `caught`，受力为 `taut`，放开后移除对应记录。

默认沉浸模式把目标留在手机里。打开「活动」，最上面一项可以继续、查看要求或结束挑战。电脑也可以按 X 退出。手机「设置」切换到「完整」后，画面上方会显示当前目标和结束键。

## 直接玩

按 P 或点手机。「应用空间」里安装「双腕飞索」，点「佩戴飞索」即可在原地试飞。也可以进「应用 → 能力装备」，开关腕部飞索后点「应用装备」。离线校园在「应用空间」选择与当前版本配套的飞索 `.wsmod` 文件安装。命令行引擎默认包含飞索。

安装后，「活动」里的双腕试飞、檐间转向、楼间长跃分别从启林南 40 栋、竹园宾馆、启林南 37 栋起步，会给当前人物戴上飞索并朝向可用的楼檐。活动结束后装备仍在。手机暂停时保留空中姿势和两手的接触，快速旅行则放开飞索。

| 想做什么 | 桌面 | 触屏 |
| --- | --- | --- |
| 各用一只手 | 仰视楼檐。分别按住鼠标左、右键，松开哪一侧就放开那一根 | 左索、右索支持两个独立触点。挂稳后按钮亮环 |
| 带着速度转弯 | 按住 Q，转动视线寻找另一面楼，按空格或左键接索。接稳前保留原索 | 保持一侧，转动视线后点接索 |
| 释放 | 松开所持按键。双索时按空格一起放开 | 分别松指，或点脱离 |
| 收放与摆动 | W 收索、S 放索，A / D 转向。松开后也可以调整空中方向 | 左摇杆与右侧视角分开 |
| 看落点 | C 切换视角。镜头会跟随下坠方向，主动环顾优先 | 点相机切换视角，滑动环顾 |

持球时 Q 仍然换手，游泳时 Q 下潜，当前手部动作优先。命中、接稳和开始承重是三个时刻。接索时先放开旧手、再发射新手可能失去原来的牵引。保持按住，等接上再松。

## 停用和旧档

停用或卸载后，装备、飞索操作和相关活动一起退出，保留穿搭、面罩、佩戴偏好和最高成绩。空中停用时，人物从当前位置继续落下，本次飞行不计成绩。未启用时读取旧档也会收索，原存档不变。若要从旧档的挂索时刻继续，先启用再读原档。自制活动可用 `equip.reel` 声明装备，依赖 `tether.*` 或 `flight.landed` 的目标也会在停用期间自动隐藏。

网页上的 Agent 可以调用 `await wushan.mods.install('campus.tether')` 和 `wushan.mods.launch('campus.tether')`。从 `wushan.mods.status().apps.find(a => a.id === 'campus.tether')` 读安装与启用状态，启用时 `session` 提供实际佩戴、飞行和挂索数量。`wushan.actor().appearance.reel` 反映当前佩戴状态，`wushan.data().state.appearance?.reel` 保存偏好。停用、重新启用和卸载分别调用 `disable`、`enable` 和 `uninstall`，均传入上述应用 ID 并等待完成。

## 世界规则

在固定墙、细柱、树干和可碰撞的上盖上寻找承力点。准星只提议方向，发射时还要重查实际接触。装饰树冠、地图标记、动态物件和车辆不承重。挂点在 2.25 至 72 米之间，精确指定的 `aim` 距实际表面超过 26 厘米会落空。两只手不能占用完全相同的点。空旷处允许落空。存档恢复会复查两根索以及等待中的接索，卸载过的分区也要验证宿主。

物理按 90 Hz 更新，张力只沿索牵引。卷轮受阻可打滑，两根索分担负载。第一次接触时，只有脚下有支撑才有起跳助力。松索保留惯性，墙面由角色扫掠接触。受遮挡的一侧可独立释放，另一侧继续工作。每根索为单段近似，尚无绕柱与动态载荷。非常规比例的外部角色仍需检查腕部挂点和贴合。

## 人、物与事件

键鼠、触屏、Agent 都发同一套命令。`hand` 取 `left` 或 `right`。`cast` 挂另一手，`transfer` 在接稳后换手，`release` 不写手别时松开全部。下面的命令在[两柱试验场](examples/dual-reels/README.md)有实际输入、固定步和反例。

```json
{"cmds":[
  {"type":"tether","op":"cast","hand":"left","aim":[-4,8,-9]},
  {"type":"tether","op":"cast","hand":"right","aim":[4,8,-9]}
],"ticks":31}
```

- `actor().tether` 存当前承力索或先发的一侧，`other` 是独立第二根，`next` 是等待换手的下一根。不要把第一根永远当作右手。读 `hand`、`point`、`host`、`travel`、`length` 与 `tension`。
- `tether.fired`、`tether.attached`、`tether.transferred`、`tether.released` 和 `tether.missed` 有手别和可回溯的事件原因。发生一次接索不等于同时双挂。
- `flight.landed` 报告水平直线距离 `distance`、相对起点的最大升幅 `rise`、秒数 `seconds`、成功接索次数 `relays`、是否出现过双手同时挂稳 `paired`。地点传送不产生飞行纪录。累计路程、离地前助跑与楼层海拔都不应读作本次成绩。
- [校园活动包](../content/packs/campus.air.json)提供三个可选目标。活动只追踪本次目标，自由飞行照样更新个人最高成绩。`measure` 只采样事件目录里声明的有限数字，下一步或指定延迟后以 `max`、`min`、`last` 更新。数值相同时不重复发奖。手机显示纪录，完整模式的落地提示显示本次成绩，两者可能不同。

## 重跑

先 `npm run build` 和 `npm start`，再从另一终端执行。网页脚本默认访问 4187 端口，可设 `WUSHAN_URL`，每次用不同的 `QA_OUT`。需要浏览器，录像另需 ffmpeg。

```sh
node --import tsx --test tests/tether.test.ts tests/measure.test.ts tests/journey.test.ts
QA_OUT=local/gear node scripts/qa/tether-mod.mjs
QA_OUT=local/hands node scripts/qa/dual-wrist.mjs
QA_OUT=local/first OUTING=1 node scripts/qa/dual-wrist.mjs mouse touch-reverse
QA_OUT=local/yard OUTING=1 node scripts/qa/sky-crossing.mjs
QA_OUT=local/hotel OUTING=1 ROUTE=hotel node scripts/qa/sky-crossing.mjs
QA_OUT=local/roof ROUTE=bridge node scripts/qa/sky-crossing.mjs
QA_OUT=local/eye FIRST=1 MOUSE=1 npm run test:tether
QA_OUT=local/touch MOBILE=1 npm run test:tether
```

`tether-mod.mjs` 测试有应用空间的校园网页，检查安装前零下载、停用后保留穿搭、重新启用复用缓存、卸载，以及手机横竖屏装备控件可见性。要以新版动作跑双腕脚本，请把 `?movement=1` 加到 `WUSHAN_URL`。双腕脚本含键鼠、反向手序、触屏和实时段。跨楼脚本用固定步控制输入时刻，记录人物实际轨迹、挂点、事件、画面和声音。`FILM=1` 会额外导出逐帧画面。`ADDONS=1` 只用于已装两作者示例包的网页。
