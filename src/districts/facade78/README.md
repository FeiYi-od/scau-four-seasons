# R78 四区试装

[分区进度、照片依据与试渲](../../../docs/progress/r78/README.md) · [机位表](cameras.json) · [车辆摆位](commute.json)

本目录是单独的 Blender 装配入口。四个区的建模代码放在相邻目录中。每个区的 `status.json` 记录暂停位置，中心区另有 `library.json`，泰山另有 `shop.json` 和 `zhiyuan.json`。状态 `integrated` 仅表示本地试装，名录统计仍沿用 R74.4。

## 从整校底本装配

使用 Blender 5.2.2 LTS。在仓库根目录按[复建说明](../../../docs/REBUILD.md#从哪里开始)取得未修改的 `Wushan/Wushan-R74.4.blend`。以下命令假定 Blender 已加入 PATH，输出路径还没有同名文件。把 `blender` 换成本机的 Blender 可执行文件路径也可以。

```sh
base="Wushan/Wushan-R74.4.blend"
dir="src/districts/facade78"
mkdir -p Wushan/r78
blender --factory-startup -b "$base" --python-exit-code 1 -P "$dir/assemble.py" -- Wushan/r78/Campus.blend
blender --factory-startup -b Wushan/r78/Campus.blend --python-exit-code 1 -P "$dir/verify.py" -- Wushan/r78/verify.json
```

`assemble.py` 写出独立副本和同名 JSON。打开场景「00 · R78 四区现场巡看」，每帧切换一个检查机位。第 2 帧看竹园门廊，9 看教六，22 看启林南 34 栋，57 看芷园，69 看超市，72 看车棚。118 个机位中含排查遮挡和接缝用的角度，未逐帧验收。大纲视图中可按「R78 · 四区沿街立面」展开各区。

装配器按编号、网格校验值和既有车位检查底本。它会在副本内隐藏对应旧构件，调整局部挡墙、坡口、店前地面和绿化，并移动 6 辆既有电瓶车。四季共用这些修改。请勿再将独立构件包追加到整校。

整校已含启林南使用的泰九宿舍网格和 R57 车辆。[超市陈列组件](../taishan/shop_super62/)随源码提供。无需在本机建立原作者的素材目录。若只做独立构件测试，可用 `extract_stock.py` 从同一底本导出车、树和天空，并把 `SCAU_R78_STOCK` 指向导出文件、`SCAU_DORM60` 指向底本，再从空场景运行 `assemble.py`。独立构件包不含原有校园地形。

## 复查

```sh
python3 -B src/districts/facade78/package.py
blender --factory-startup -b "$base" --python-exit-code 1 -P "$dir/fleet_audit.py" -- Wushan/r78/before.json
blender --factory-startup -b Wushan/r78/Campus.blend --python-exit-code 1 -P "$dir/fleet_audit.py" -- Wushan/r78/vehicles.json --original Wushan/r78/before.json
```

第一项检查站点登记和几何。后两项比较原始车辆编号、实例集合、车身网格、材质绑定和坐标。复开脚本另查贴图依赖、场景共享、相机绑定和接地点。[本轮检查记录](../../../docs/progress/r78/verify.json)来自本地整校副本。

按需导出指定机位时可用 `render.py --` 后的参数。默认保留全场景，`--nearby` 仅适合地面试片，会在渲染进程里略去远处部分物体和植被点。此批量导出入口本轮尚未完整跑过。

```sh
blender --factory-startup -b Wushan/r78/Campus.blend --python-exit-code 1 -P "$dir/render.py" -- --views store,ride3 --output Wushan/r78/preview
```
