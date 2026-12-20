# 从 Blender 做一辆能骑的车

引擎目前提供双轮车的刚体、转向、轮轴行程、上下车、头盔与停车行为。每辆车用一个独立 Blender 集合和一个内容包，作为已有地图的扩展。模型作者设置局部轴和接触位置，玩法作者可在自己的包里引用车的稳定 ID。车辆使用地图现有的道路、天气、人物和存档。

## 先看一辆可编辑的成品

```sh
node scripts/qa/blender.mjs --vehicle --keep
```

需要 Blender、Chromium 和 Node，环境准备见 [Blender 入口](blender.md)。命令会在 `local/blender/qa-*/` 新建项目，安装依赖并从头制作潮汐渡口和巡岸车。打开该目录下的 `motor/runabout.blend` 看部件层级，双击 `project/dist/五山引擎.html` 试玩。车停在出生点左侧，手机车库可以召车，按 E 上车，W 加速，空格制动，C 切换视角。屏幕读取仿真时间和车速，倒车显示 R，制动显示 B。离线复验可加 `--offline-install`，这需要已有 npm 缓存。

本轮验收会导出两次以检查模型复用，改漆后检查兼容性，在 Rapier 里骑行制动并完整重放，最后断开浏览器网络并记录实际 WebGL 画面。查看 `report.json`、`motor-dashboard.jpg`、`motor-front.jpg`、`motor-lens.jpg` 和 `motor-tail.jpg`。原始小蓝、小黄另用 `WUSHAN_URL=http://127.0.0.1:4187/ node scripts/qa/vehicles.mjs` 验收桌面和模拟竖屏。

## 用自己的车接入

集合沿用 `ws_package`、`ws_map`、`ws_label`、`ws_asset` 与 `ws_requires`。示例的包为 `coast`，地图为 `tide`，依赖地图基础包 `landing`。不要把出生点、场景地面或另一辆车放入该集合。单位是米，比例为 1。用本地 +Y 指向车头，+X 指向右手，+Z 向上。根是一个直立空物体，放在两轮中间的地面，可绕 Z 旋转。它决定初始停车位置。

在根上设 `ws_role=vehicle` 与稳定的 `ws_id`，例如 `coast.bike`。可设置 `ws_max_speed`（米每秒，默认 6）、`ws_summon`（默认开启）、`ws_parking`（逗号分隔的停车锚点 ID）。静止车架网格放在根下。把以下空物体按表挂接，用自定义字符串属性 `ws_part` 设置语义。对象名可用中文，重复导出只要保留宿主 ID 与语义即可。已有层级也可通过 [JSON 标记表](blender.md) 添加自定义属性。

| ws_part | 父物体 | 标记与网格 |
| --- | --- | --- |
| steering | 根 | 转向轴上的点，局部 +Z 沿转向柱向上。前叉、车把、表座与握把网格属于它 |
| front | steering | 前轮轴心，包含前轮胎、轮辋与随轮转动的网格 |
| rear | 根 | 后轮轴心，包含后轮胎与轮毂 |
| grip | steering | 右手握持中心，左手镜像。只有空物体 |
| foot | 根 | 右脚鞋底接触点，左脚镜像。只有空物体 |
| seat | 根 | 鞍面正中接触点。只有空物体 |

两轮轴线沿 X 方向，轮心高度相同。检查轮胎在轴心上、下、前、后四向的外半径，与轮心高度之差须小于 3 毫米。导出器也会查找握把、鞍面和踏板附近的真实网格面，避免人物接触点悬空。

### 可选部件

| ws_part | 父物体 | 设置 |
| --- | --- | --- |
| headlamp | steering | 锚点落在前灯透镜，局部 +Y 为出光方向。子网格只放发光面，灯框留在转向柱下 |
| stop | 根 | 子网格为尾灯发光面。行驶灯响应时段与滑行，制动时尾灯变亮 |
| brake-left、brake-right | steering | 空物体在闸把铰链，局部 +Z 为转轴。子网格随制动旋转，`ws_angle` 为有符号弧度，默认左 +0.24、右 −0.24 |
| speed | steering | 仪表平面中心，局部 X 向右、Y 向表盘上沿、Z 朝向骑手。设 `ws_width` 与 `ws_height`，单位米。可设 `ws_accent=#76efe0` |
| trip | steering | 第二块表盘，显示世界时间和里程。尺寸与方向同 speed，需同时存在 speed |

表盘空物体比盖板高约 1 毫米，盖板本身归入 steering。导出时会从坐垫上方 0.72 米处向表盘中心投射检测线，拒绝朝反或被外壳挡住的屏幕。导出器保留作者的 PBR 材质、法线和兼容的嵌入贴图，灯光运行时只复制发光面的材质，车身可继续与灯罩共用原材质。

## 导出、查源、重放

以下命令在已经有潮汐渡口的工程内执行。先 preview，检查车起步前方、碰撞与落脚空间，再将返回的版本号传给 apply。版本变化会中止写入。

```sh
node --import tsx scripts/blender/import.ts list ../motor/runabout.blend
node --import tsx scripts/blender/import.ts preview ../motor/runabout.blend --collection '潮汐 · 巡岸车' --verify vehicle-check.json > preview.json
VERSION=$(node -p "require('./preview.json').data.version")
node --import tsx scripts/blender/import.ts apply ../motor/runabout.blend --collection '潮汐 · 巡岸车' --verify vehicle-check.json --expect "${VERSION:?}"
node --import tsx scripts/blender/import.ts trace coast VehicleHeadlamp
echo '{"schema":1,"id":"coast.bike.speed"}' | npm run -s agent -- tide parts
node -p "JSON.stringify({steps:require('./vehicle-check.json').steps})" | npm run -s agent -- tide run > run.json
npm run -s agent -- tide replay < run.json
```

`vehicle-check.json` 由前面的验收生成，内容为 `steps` 和 `expect`。导入时可加 `--verify vehicle-check.json`。将语义包与其不可变 GLB 一起交给 Git，手写玩法放在独立内容包里并声明 `requires: ["coast"]`。回退时一起恢复版本化的生成包与对应模型，旧模型会保留。当前语义只涵盖这种双轮车。自定义车型使用作者的完整网格，请在导出前检查面数与材质数。

旧站的小蓝和小黄来源是已经合并部件的网格。单独的兼容适配器仅匹配原文件摘要，恢复材质、仪表、灯与近景轮胎。Blender 新车型直接读取带语义的节点，轮胎花纹与轮辋造型由作者自己控制。

## 轮胎接地与车尾净空

两轮分别用实际半径对静态几何做球形扫掠，载荷只能从地面向上施加。下台阶时各轴按重力下落，双轮离地期间转动前叉不会改变飞行方向。存档中可选的 `vehicles[id].axles.front`、`rear` 为两轴垂直速度（米/秒），`air` 的位 1 和 2 对应离地前轮和后轮。机身和乘员保持各自的碰撞检查。车轮下方没有可验证支撑面的地图空洞仍会拦车。

车辆包可选配 `ride.clearance`。在 `below` 米以下，车尾以 `bands` 中按局部 Z 递增排列的 `[起始Z,半宽]` 覆盖到下一段，最后一段延伸至尾端。未覆盖区域仍用完整外廓。参数仅在宽盒命中时细查。车头、握把和人的净空检查继续生效。

现有两车的核验命令为 `node_modules/.bin/tsx scripts/blender/clearance.ts`。更新 GLB 后带 `--write` 重新生成 `content/vehicles/parking.json` 中的测量值。脚本收起脚撑，检查每个相交三角形的全部顶点，保留 9 毫米余量。自动测试逐车比较重新测量值、跨坎、空中存档、落地、止挡与重放。
