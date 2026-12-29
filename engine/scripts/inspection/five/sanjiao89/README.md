# 三角市便民服务站 · #89

在仓库的 `engine/` 运行。模型原稿见 [models/sanjiao_service](../../../../../models/sanjiao_service)，用 `assembly.json` 中的 `fit.origin` 和 `fit.yawDeg`。这是按作者现场画面估算的落位。SS-001、SS-087 保留，树、路、地形均无裁切或迁移。

* 仅取 `01  便民服务站  |  主体` 的 9 组、1,340 件。原稿背景、树池、相机和灯光留在作者场景。保留橙色木挂板、蓝底五字灯箱、棚布、手写价目、内胎与维修工具。用线性顶点色还原材质底色，简化瓦面纵向细分、细管圆周与小字背面。四个节点的三角索引由各自的 `extras.sourceSpans` 分成 16 段，来源名按原稿 01.1–01.9 及新增踏步分组。
* 原点在正立面中央正下方。原稿局部坐标先转 −88.404°，再从 Blender 的 `(x,y,z)` 换成游戏的 `(x,z,-y)`。朝向已烘入 GLB。游戏中仅平移 `[-286.02118,1,94.24030]`。所有接触和旅行点都使用游戏世界米制坐标。
* 现场接触网格与实际渲染面各自采样。木屋保持水平，条基与作业坪侧边每隔至多 18 cm 采样收边。门前作业坪高 1 m，北侧一阶，向南展开至七阶。每级进深 28 cm，高差 11.2–13.4 cm。5667 号树心至最近级边约 47 cm。木门保持闭合，南侧维修铺可进入，柜台、隔断、座凳和撑杆有独立阻挡。
* `district.sanjiao89.arrival` 位于广场西南侧 `[-296.6,-0.423,100]`，视线朝向灯箱。近处仰视会被原有棚布遮挡。注册路径从南侧道路起步，长 13.5 m。

## 复建和验收

依赖 Blender 5.2.2、Node 24 与当前引擎依赖、Python 和 NumPy。原稿制字使用本机 STHeiti Medium，字体文件不入库。可用 `BLENDER`、`WUSHAN_CJK_FONT`、`PYTHON` 指定相应路径，换字体会改变字形和指纹。以下为本工作区命令。复建只在临时区生成文件，最后逐字节比较已签入的两份产物。

```sh
d=scripts/inspection/five/sanjiao89
~/.local/bin/kw-wushan-task --qa -- env PYTHON=../../geo/bin/python /bin/bash "$d/rebuild.sh"
~/.local/bin/kw-wushan-task --qa -- node "$d/verify.mjs"
# 装入 five 层后，在实际游戏地图上运行
~/.local/bin/kw-wushan-task --qa -- node --import tsx "$d/walk.ts"
```

`verify.mjs` 用 Three 读取压缩 GLB，核对来源区间、范围、三种眼高的五字视线以及作业坪和各级面。它只检查小屋自身的视线遮挡。`walk.ts` 在正式碰撞层逐面核对楼面、踏步和屋面支撑。仅开头旅行一次，之后用连续走路输入往返道路、木门和维修铺，检查每段终点和全程失足、阻挡、异常位移事件。
