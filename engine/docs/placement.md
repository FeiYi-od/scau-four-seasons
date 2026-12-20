# 在已加载的世界里取放置点

`src/authoring/placement.ts` 导出 `placement(world, raw?)` 和请求字段定义 `placementSchema`。查询当前物理步的支撑与净空。它不推进时间、发出命令、让角色换位置、移动碰撞体或请求加载地图。结果里的向量与来源记录可独立修改。

## 网页与命令行

在游戏里按 `P` 暂停，打开控制台。下面第一种写法查脚下往前 2 米的空间。第二种给定青柠软球的位置，第三种查询箱子。全尺寸与半径均以米为单位。

```js
const a = window.wushan.author
a.placement()
a.placement({at:[98.10,.1,467.44],shape:"sphere",radius:.12})
a.placement({at:[96,.1,467.8],shape:"box",size:[.38,.30,.32]})
```

Agent 可获取同一接口的请求格式并提交查询。可选的 `snapshot` 仅用于在相同版本的临时世界恢复玩家位置和动态实体。网页直接读本地世界。

```sh
npm run -s agent -- schema --only=placement
echo '{"at":[98.1,0.1,467.44],"shape":"sphere","radius":0.12}' | npm run -s agent -- campus placement
```

在空广场，上述两次定点查询的 `center` 可填入实体的 `p`。启用示例后在原位重查，阻挡清单中应出现对应的球或箱子。物件移动后再查可见新的实际占用情况。公开玩法包构建器另查水平面登记及位置冲突。

## 取点

坐标以米为单位，Y 向上。传 `at: [x, y, z]` 时，Y 是预计**底面**的高度。查询上下各 0.5 米内的固定支撑，优先选最接近预期高度的命中。XZ 保持原值。要放到另一层，应在该层附近给出高度。

也可传 `forward`，从玩家脚下沿当前水平视线取点，距离默认 2 米，忽略抬头和低头角度。它测目的地的支撑与净空，不检查人与目的地之间的路径。省略形状时试半径 0.15 米的球。

```ts
import {placement} from './src/authoring/placement'

const ball = placement(world, {forward: 2, shape: 'sphere', radius: 0.12})
const box = placement(world, {at: [96, 0.1, 467.8], shape: 'box', size: [0.38, 0.30, 0.32]})
if (box.ok) console.log(box.center, box.support?.id)
else console.log(box.reason, box.missing, box.blockers)
```

- `schema` 可省略，填写时为 `1`。`at` 与 `forward` 互斥。距离非负。
- `box` 必须给出 X、Y、Z 方向的全尺寸 `size`。可设置绕 Y 轴的 `yaw`，单位为弧度，默认 0。`sphere` 只用 `radius` 确定大小。此探针面向局部物件，全尺寸范围 0.01–12 米。
- 传入未知字段、命令、冲突参数或无效数字会抛出 Zod 输入错误。通过字段 schema 后，函数仍会核对互斥条件。

## 如何使用结果

只有 `status === 'clear'` 时才可把 `center` 复制为实体 JSON 的 `p`。箱子还要复制试放时的朝向。球的物理形状在实体包中写 `body.shape: "ball"`，查询时写 `shape: "sphere"`。其余情况 `center` 为 `null`。

| 字段 | 含义 |
| --- | --- |
| `map`、`version`、`tick` | 这次测量的地图、版本和模拟步。场景变化后要重新查询 |
| `at`、`shape`、`size`、`radius`、`yaw` | 目标参考点和测试体规格。球的全尺寸为直径 |
| `support` | 实际命中的实体或接触页。含 `id`、`point`、`normal`、角度制 `slope`、`material` 和可用的来源字段 |
| `pack`、`source`、`page` | 登记实体沿用包、文件、JSON 指针与原始来源。分块接触面给出实际页 ID、层、文件与 SHA-256，`/tiles/…` 为格子定位键。没有实体包归属时 `pack` 为 `null` |
| `footprint` | 支撑采样。每项保留参考点、命中 ID、高度和坡度。缺失处为 `null` |
| `blockers` | 最多 8 个当前障碍，包括人、车、门和松散道具。含来源、运动模式及可用的位置、尺寸、速度。移动物的 `point` 取刚体中心，固定物取靠近测试体的点 |
| `gamekit` | 与公开工具底本核对用的候选资料，见下文 |

`blocked` 的 `reason` 可能是越界 `outside`、缺支撑 `unsupported`、有障碍 `occupied`、脚印越过边缘 `edge`、有坡度 `slope`、脚印不等高 `uneven` 或中心支撑在水下 `submerged`。`unknown` 配合 `unloaded` 和 `missing` 表示范围内存在未加载的接触页。走近让正常游戏流程加载后再复查。中心点已加载也可能有一角跨入下一页。

测量使用现驻 Rapier 碰撞体，包括已经挂载、尚未进入宽相位的接触页。只供人物走楼梯的辅助坡面不作为物件支撑。箱子按朝向在底面采样中心、四角、边和内部，最多 13 × 13 点。球采中心和投影圆周 12 点。按直立、静放筛选，采样坡度超过 0.25° 或相对中心高差超过 1 毫米会拒绝。净空另用整个实体做形状相交检查，球皮和箱底留 0.5 毫米接触容差。采样点之间的细小孔隙、之后的滚动与碰撞、可拾取性和可通行性仍需试玩验证。

## 与公开 gamekit 的区别

运行时没有发布底本的 `gamekit.tops` 注册表。若中心命中无倾转的固定盒面、两条水平边均至少 0.75 米，且该实体没有座位，则返回 `gamekit.status: "unverified"` 和候选行 `top`。行顺序为 `[id, 中心X, 顶面Y, 中心Z, 半宽, 半深, yaw]`。`fits` 只表示工具使用的矩形包络能否落在该单一平面内，球按外接正方形核对。无此候选时为 `ineligible` 与 `top: null`。

作者应将 `support.id` 和候选行逐项对照目标版本 `game/base.json` 的 `gamekit.tops`，再核实来源包已列入 `requires`。实体还须通过公开工具的 `--check` 和构建期净空检查。地形三角面和跨两块齐平板的物件可能物理可放，却没有单块已登记平面。反过来，登记过的平面也可能正被物品占着。

## 回归

```sh
node --import tsx --test tests/placement.test.ts
```

小型台架覆盖朝向、隔层、低梁、边缘、旋转、坡面、同一步内移动的刚体、睡眠状态与录制回放。校园样例在原版上测软球和木箱，再装入同尺寸道具包重测。底面 Y 为 0.1 米，两件中心分别为 `[98.1, 0.22, 467.44]` 和 `[96, 0.25, 467.8]`。第二次在原位能查到具体占用物。另核对跨页脚印、远方未加载与外部流程已挂载的接触页。
