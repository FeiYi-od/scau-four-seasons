# 校园地物反查

用 `ground` 从入口、世界坐标、拾取记录或物理接触键查回树、路段、桥、水岸和脚下各层。查询读取本地编译结果，沿用引擎米制坐标，X 向东、Y 向上、Z 向南。它不写存档，也不加载渲染页或创建 Rapier 刚体。

```sh
npm run -s agent -- schema --only=ground
printf '%s\n' '{"schema":1,"around":{"center":"arena.point.north","radius":24}}' | npm run -s agent -- campus ground
printf '%s\n' '{"schema":1,"kind":"ground","around":{"center":"campus.xy.terrace","radius":8}}' | npm run -s agent -- campus ground
printf '%s\n' '{"schema":1,"id":"surface.trunk.-50.-16","point":[-1599.3,-0.84,-482.5]}' | npm run -s agent -- campus ground
printf '%s\n' '{"schema":1,"id":"ground.tree.-15993.-4825"}' | npm run -s agent -- campus ground
printf '%s\n' '{"schema":1,"kind":"road","query":"永根路"}' | npm run -s agent -- campus ground
printf '%s\n' '{"schema":1,"kind":"water","query":"西湖"}' | npm run -s agent -- campus ground
```

## 从画面到来源

在校园页把树冠移到屏幕中央，在控制台取一条实际命中。把下面返回的 JSON 通过标准输入交给上述 `ground` 命令。近看树干和远看树冠应能查到相同的 `items[0].id`。同屏多棵树时可选取其他命中。

```js
const hit = wushan.pick(.5, .5).hits.find(h => h.treeRoot)
if (hit) console.log(JSON.stringify({schema: 1, hit}))
```

- `treeRoot` 是命中实例局部原点变换后的世界位置。不同距离档和设备共用它，绘制序号会变。树根、树形码与接触包版本不相符时不会自动认领附近树木。旧记录缺少树根时只给候选，并返回 `tree-root-unavailable`。普通模型命中只查附近环境，三角面来源请用 `geometry`。
- `ground.tree.X.Z` 由当前树根的 X、Z 四舍五入到分米组成。位置查询仍使用实际坐标。16,537 株测绘树中有 24 株按场地调整过位置或高度，其中 9 株落在儒园、鄱阳湖东岸和竹园宾馆的模型台面上。迁移后可用 `source.row` 对照接触包中的原始行，不能只看旧树号和底土高度。
- `grounds.grove-*` 对应 50 个独立碰撞箱，其中 37 株位于树木园坡面，13 株位于广场。查询返回渲染时的树根位置，低于碰撞箱底面 6 毫米。可用 `{"schema":1,"id":"grounds.grove-201"}` 对照坡上的树。
- `surface.trunk.X.Z` 可能包含多棵树。传入接触点会按水平距离排序，`collision.firstFace` 给出该树在整页三角面中的起点。每棵树只有树干参加碰撞，树冠是可见几何。缺少面号时不能把最近的树当作唯一命中。
- `ground.road.*` 保留上游道路 ID 和分段号，`ground.bridge.*` 给出关联路段。无名路保留类型。返回路线投影点、分段、比例、宽度和到中线的距离，检索距离扣除半宽。路线和规划代价不能证明能否通过，材质以同坐标实际承托层为准。
- 水域复用水体实体 ID。返回的 `p` 是最近的水岸，`shore` 可定位到水体网格的三角面、边和插值位置。水面内部的查询距离为零，距岸距离单独列出。场内水位和模拟河床分别见 `probe.water` 和 `probe.terrain.bedY`。
- `layers` 列出查询点正下方和上方的地表层与固定箱上表面，`dy` 是相对输入高度的有符号高差。地形孔洞不会被名义高度填平。多个楼层可共用同一 `collision.id`，每个采样点的 `ground.sample.*` 键包含精确平面位置、宿主和层序，可直接回查。仅给碰撞页时，`page-example` 表示取了一个示例位置。真实净空、动态物体和可通行性另用运行时检查。

## 分页与限制

`point`、`xz`、`hit`、`around` 任选一种。默认附近半径 24 米，`around.center` 接受实体 ID 或三维坐标，最大半径 500 米。地面只采样中心的垂直分层。无坐标时可枚举树木、路段、桥和水域。指定 `limit` 后将 `next` 原样传回同一查询的 `cursor`，数据版本或条件改变后重新开始。

所有返回键只用于识别。给地物追加行为前，先检查 `source`、`capabilities`、`reason` 和碰撞宿主。共享碰撞页没有单独行为槽。地图重新编译后比对 `version` 和 `origin` 中各通道的 SHA，再决定是否复用采样点。无校园空间包的地图会返回 `available:false`。
