# 把画面反馈定位到模型

在出现问题的同一帧，从开发者控制台或浏览器测试脚本调用 `wushan.pick(u,v)`。原点在游戏画布左上角，向右、向下到 1。用相对于画布的像素除以画布宽、高。截图经过裁切时，先还原在原图上的坐标。保留地图版本、截图、返回的完整 JSON 和触发问题的存档或录像。只有一张旧截图时，需要先重现当时的位置与相机。

查询只在显式调用时发射一条射线，没有游戏界面，最多返回六个由近及远的几何候选。透明片、着色器位移、贴花、反射及皮肤蒙版可能让第一项与肉眼看到的像素不同。结合 `distance`、`point`、`material`、`path` 检查遮挡。

## 从虚拟座牌找到 Blender 点

`scripts/qa/arena-views.mjs` 的桌面实测帧 `seatfront.jpg` 是 1100 × 700。将 0196 号牌附近的坐标换算为比例，执行

```js
const trace = wushan.pick(0.593769, 0.616479)
console.log(trace.version, trace.tick, trace.camera, trace.hits[0])
```

同一位置的手机竖屏实测是 (0.751537, 0.591880)。测试从当前相机重新投影目标，写出各自的 `seatfront-pick.json`。两者都命中以下来源。

- `instance-seat.charcoal#196` 是导出时该节点从零计数的实例序号。座牌展示这个虚拟编号。移近换成精模、转身、缩放和实例重排后，仍返回原序号。
- `blender` 指向 `arena.blend` 的 `main / retractable` 集合，物体 `阵列 / seat.charcoal.003`，点索引 48。单独移动此椅应编辑阵列点。修改 `预制 / seat.charcoal` 里的 `seat.charcoal` 会影响所有共享这份原型的实例。
- 使用 `nearestSlot` 可定位 `arena.main-stands-south.row1-x146194`。多人长凳的 `slots` 保留全部坐席，`slotSources` 按命中点到坐席的距离排序。可坐性取决于实际占用和空间条件。
- `part` 可直接交给 Agent，在相同世界版本中复查实体、渲染引用及座位状态。

```sh
printf '%s' '{"schema":1,"id":"arena.chair.p146194-288-559214"}' | npm run -s agent -- campus parts
```

## 其他作品

`glb` 给出模型引用与摘要、原始节点名、节点和图元下标、可选部件语义及实例序号。顶层 `face` 属于当前画面。`glb.face` 仅在可以唯一还原导出三角形时出现。模型经过分区重排时按原始三顶点核对，近景替换和仪表叠层只追溯到挂载的部件。版本或模型摘要不同，应重新查询。

[Blender 导出](blender.md)自带源对象关联。导入后命中带标注的网格可得到 `blender.blend`、`collection`、`object` 和 `pieces`。合并网格的 `pieces` 是候选清单。运行 `node scripts/qa/blender.mjs --offline-install` 可在已缓存 npm 依赖的机器上，验证独立地图中手持海图箱的回查。

旧有 GLB 若只有集合实例和未变形点阵，可用后台 Blender 匹配。以下命令只读原文件，输出须为新文件。工具逐实例核对位置、朝向和缩放，要求一一对应。旧地图适配器按模型摘要启用索引，摘要不符时跳过来源推断。未标注的合并建筑网格只能追溯到 GLB 图元。

```sh
blender --factory-startup -b --disable-autoexec --python-exit-code 1 /path/to/arena.blend \
  -P scripts/blender/index_instances.py -- public/models/arena.glb.gz /path/to/new-index.json
```

## 复查地形、楼板和接缝

仅在带 `?capture` 的开发取景页可以指定固定机位。相机只改变取景，主角仍在原位置。先旅行到附近地点，以便人物所在区域的室内、天气和载入条件与镜头一致。帧数为零时保留实验的物理时刻。固定机位紧贴角色头部时会沿用第一人称的头部裁切，保留手脚和完整投影，避开发梢遮住地表。离开头部范围或恢复跟随镜头后按当前视角显示角色。

```js
const w = window.wushan
w.frameFrom({eye: [-1185.1,-1.2,-430], target: [-1187.5,-2.723,-428.59], fov: 51})
w.renderSteps(0)
await w.warm()
w.renderSteps(0)
console.table(w.pick(.5,.5).hits.map(h => h.tile))
w.frameFrom(null)
w.renderSteps(0)
```

`tile` 给出上游版本、数据页摘要、层次、网格坐标和所选三角形的三个世界坐标。老字段 `fragment` 是区块内该段的原始起始面偏移。按 `level / x / z / chunk / sourceFace` 可直接定位到 `scene.wsp` 内部面。树根处展开出的新三角形用父面号回查。顶点取自加载后几何，可能与磁盘中的原始坐标不同。

`node scripts/qa/witness.mjs` 用默认案例拍摄普通玩家运动和标定机位。首个参数可传自定义 JSON 数组，后续参数按名字筛选。参见 `scripts/inspection/samples.json`。每例返回机位、时间步、输入、位置和射线结果。游戏内不增加操作按钮或反馈弹窗。
