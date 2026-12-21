<!-- SPDX-License-Identifier: MIT -->
# 给 Blender 模型接上灯光

灯带、筒灯和庭院球灯都使用当前模型自己的坐标。搬动或转动静态建筑，灯会跟着走。渲染器在模型卸载时释放照明贴图，另一个世界不需要安装校园数据。

## 一个吊灯

把灯罩的发光面单独命名为 `ReadingLamp`，保留为一个实体网格、一个不透明材质。外壳分开。导出静态 GLB 并按现有流程注册模型。使用 `agent <地图> art` 核实模型名和文件摘要，或对项目中实际的 `.glb.gz` 计算 SHA-256。

在 `content/lighting/<模型资产名>.json` 放置一份配置。填入模型的 64 位小写十六进制摘要。下例的零值仅占位。

```json
{
  "schema": 1,
  "sha256": "0000000000000000000000000000000000000000000000000000000000000000",
  "tint": "#ffe3bd",
  "day": 0.28,
  "pitch": 0.18,
  "parts": [
    {"node": "ReadingLamp", "kind": "down", "power": 1.15, "reach": 4.2}
  ]
}
```

跑 `npm run build`，再用 `npm start` 从门外、门内和楼上核对。把同一栋楼转动后再看灯带与阴影是否对齐。

| 参数 | 含义 |
| --- | --- |
| day | 白天保留的光强比例，0 表示只在夜间亮起，1 表示常亮 |
| pitch | 期望采样间距，单位为米。编译器按范围和内存预算增加间距 |
| down / globe | 向下出光 / 向周围出光。长条灯按长度自动分布采样点 |
| power / reach | 相对强度与最大照射距离。采用游戏美术单位，不能换算为实测照度 |
| tile | 在选定的水平面上添加有过滤的 80 厘米地砖、接缝和光泽 |
| first / faces | 合并网格中从零起算的首个三角面和数量。缺省选择整个节点 |
| ink | 在面范围内按线性顶点色筛选，三个角都必须匹配。用于保留同一零件内的暗色外壳 |
| source / copies | 追溯原 Blender 零件的 ID，或核对重复节点的实例数量 |

静态网格使用 GLB 内嵌缓冲、浮点位置与三角面。组装后的灯具需要独立顶点，不能与未选中的面共享一个顶点。用多个发光面时，编译器会按重合位置找出独立灯罩。关灯的实例需要分到未选中的实例组中。修改了源模型时，请一并检查面号、色号、实例和文件摘要。

## 校园的来源与复核

```sh
printf '%s\n' '{"schema":1,"id":"lighting.practical"}' | node --import tsx scripts/agent.ts campus art
printf '%s\n' '{"schema":1,"id":"model.maker18"}' | node --import tsx scripts/agent.ts campus art
node --import tsx --test tests/practicals.test.ts tests/map-art.test.ts
python3 -B scripts/inspection/sitefit/practicals.py --out local/check-lighting
diff -ru content/lighting local/check-lighting
```

最后两步供维护校园的作者使用，与其他场地检查脚本共用 NumPy 和 SciPy。校园采用原有对象卡中的灯罩、已亮的日光管和前台脚灯。框边、整片白墙、未开的灯管均保留原色。维护校园灯组时同步修改生成脚本和对应配置，其他作品可直接编写独立的 JSON。

## 运行边界

编译时在模型本地把不透明表面投到格子内，沿光线检查遮挡，再计算一层墙面漫反射。每个建筑保留一张随模型装卸的三维贴图，打包为每格 4 字节，最多 86 万格。保留水平方向、反射量和直接光强。移动端与桌面共用同一张贴图。纯软件渲染沿用轻量材质。

照明只改外观。角色移动、碰撞、分区和存档不参与烘焙。动态家具不会进入静态遮挡。窄缝、小于采样间距的薄墙、斜板边缘以及邻栋间接光都应在现场复核。角色在室内还会按脚下位置平滑调整环境光。场地特写验收可用 `QA_PANES=1 node scripts/qa/exterior.mjs maker desk gallery q40`，服务地址用 `WUSHAN_URL` 指定。

## 在同一室内换展

泰山 18 的字牌、六幅原创主题画、前台木饰面与六张长凳共用一张在场地加载时生成的图集。选材为游戏内创作，不代表学校实际陈设。改 `src/adapters/exhibits.json` 中的标题、图名或图版编号（0 到 5）即可换展。绘图和字距在 `src/view/art/printshop.ts`，画面采光使用上文的灯光场。墙面只接受相互独立、长宽比例相符的四边形，座面还须水平。表面选择沿用模型摘要、节点和原面号。首个三角面从 0 算起，两个连续三角面组成一个四边形。版本不符时保留原件。

`pots` 标记原始植株，`vessels` 标记带顶盖的直立花盆。可省略这两项和 `seats`。新增叶片和盆沿复用原材质和光源，碰撞、落座点与世界存档保持不变。用以下命令查询源物件和复检桌面、移动的网格与追溯。

```sh
printf '%s\n' '{"schema":1,"id":"exhibit.prints"}' | node --import tsx scripts/agent.ts campus art
node --import tsx --test tests/garden-foliage.test.ts
QA_PANES=1 node scripts/qa/exterior.mjs maker desk prints etch sprout
```
