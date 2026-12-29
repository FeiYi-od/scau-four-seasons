# 三角市便民服务站

珠江路北侧，三角市综合楼南翼古茗店东南方，广场东端靠挡土墙。重建橙色木屋、双扇木窗、山花与瓦当、蓝底白字招牌、篷布、维修铺及其工具。店面约 9.84 × 3.04 米，按画面估算。未保留人物、联系方式及支付图案，背景树木与铺地只用于比对。

## 位置与方向

手持录像《珠江路（自东始往返）》07:18–07:42 沿南翼向东依次经过宝视眼镜、e 农图文、古茗。07:20–07:22 古茗和木屋同框，两组门面近似垂直。07:31 起转回珠江路，对面旧校医院与 00:24–00:30 反向行驶时的位置对应。Match、Side、Awning 近似 07:25、07:27、07:29 的画面。文字为近似字形，篷布只还原可辨图案。

## 地形试装

以 SS-001 东南角为参照，正面朝西略偏南，局部原点在立面中点下方，−Y 朝向广场。SS-087 长轴接近东西向，轮廓约 14.84 × 3.18 米，与实拍木屋的南北走向不同。保留该待核建筑，木屋作为新增模型，不指定楼号。实测原候选基底范围地面高差约 0.535 米。试装向北偏西移 0.76 米避开原树根，再按 R74.4 网格抬高约 0.134 米。新条基顺坡收口，分段踏步连接门前作业坪。位置、尺度和阶坪均为估算。见[偏差登记](../../docs/model-deviations/sanjiao-service.md)。

## 后台复建

在本目录使用 Blender 5.2.2 和新的输出目录。需本机中文字体，默认查找楷体、黑体或 Noto Sans CJK。可在第一条命令结尾指定 `--font /path/to/cjk.ttf` 及可选的 `--heavy /path/to/bold.ttf`。生成时文字转为几何，未分发字体文件。

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P build.py -- out
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P verify.py -- out --preview
```

默认生成局部米制 `out/candidate.blend`。在第一条命令后加 `--campus-frame` 可按 [装配记录](assembly.json) 变换到 R74.4 估算坐标，仍是独立场景。第二条命令写出 check.json 及各机位预览，可加 `--optix`，省略 `--preview` 只复核几何。详见[检查记录](receipt.json)。原样取件审计只用于校对参照物。

### 在 R74.4 副本中装入木屋

将 `/path/to/site.blend` 替换为 [site_patch](../../tools/site_patch/README.md) 以 SS-087 的待核建筑 `2c4c82a0-9` 为中心、26 米边距取得的原样 `site.blend`，或使用未改动的 R74.4 工作副本并激活「00 · R74.4 五山地形巡看」。保留母工程。以下两条命令采用新的输出目录。

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P build.py -- world --campus-frame
blender -b --factory-startup --disable-autoexec /path/to/site.blend --python-exit-code 1 -P fit_service.py -- world/candidate.blend trial --save-copy
```

第二步只追加主体、顺坡基础和门前阶坪，保留宿主文件。输出 `trial/fitted.blend` 和 `trial/site-check.json`。省略 `--save-copy` 只做内存复核。整校场景内可调用 `fit_service.install(candidate)`，返回包含高程、36 个支点及两条接近路线的检查数据。雨棚最低悬绳离作业坪约 1.837 米，木门前净高约 2.506 米。

局部取件不含完整植被。仅在局部副本复查邻物时，末尾可加 `--window-trees /path/to/SS-087-trees.blend`，提供一个集合，含偏差登记所列五株实例的原始母株网格、世界变换和 `sourceIndex` 属性。该检查在保存试装副本之后执行。整校保留原点云，无需重复追加。未改游戏运行时或导航。

代码遵循 GPL-3.0-only。底图 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL 1.0。原始录像不随源码分发。
