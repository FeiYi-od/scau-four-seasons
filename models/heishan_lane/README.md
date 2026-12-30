# 黑山 12 栋南侧背巷

初稿是独立街景，当前提供 R74.4 副本适配脚本。从石球向西看，右手为宿舍，左手为停车坪和林坡。重建了弧形阳台、防护网、空调管线、绿篱缺口、车棚、车坪与尽端分杈树。车坪共用七种电单车网格，数量与排列按画面密度估算。临巷立面只表现可见段约 42.7 米，原建筑南边约 51.1 米，不足以替代整栋。

## 楼号与方向

[校方地图](https://www.scau.edu.cn/17991/list.htm)中的[手绘图](https://www.scau.edu.cn/_upload/article/files/91/7b/44ce55df4b02a79ed9c344cb8705/2fbcfa2e-c34a-4dd2-a780-c524d80e6128.pdf#page=1)把 11 栋标在北、12 栋标在南。[学工部门](https://xg.scau.edu.cn/2024/0426/c11392a373878/page.htm)列明黑山区 11、12 栋。[国际学院报到图](https://gdic.scau.edu.cn/2026/0828/c11155a442315/page.htm)可对照东口 GDIC 字牌和两楼之间的入口。

手持录像《紫荆桥泰山上→大圆环花坛→黑山宿舍区背面小路》02:12–02:42 经过彩色字牌南侧、绿棚与红白柱后向西。按上述地标和录像行进方向判断为 12 栋南侧，未直接读出门牌。Entry、Match、Side、Turn 分别近似 02:27、02:32、02:37、02:41 的画面。

## 底本适配

原点在入口主路石球下，+Y 沿巷向西，+X 指向宿舍。以 NQ-007 南墙东端和朝向作平面参考。保留 NQ-006、NQ-007 主体、原门廊和两楼间的路 902721291、902721294。R74.4 的 12 栋南立面只有五层。按原五层和约 51.1 米的墙长重排双弧阳台，保留门廊上部开间，移除两侧旧阳台等独立装饰件。新开间的数量、尺寸和楼层适配均参照底本与实拍推定。

[fit.py](fit.py) 从底本的三角网逐点读取局部高程，为停车坪、林下步道、石球、立柱和植栽定位。入口与原门阶之间补齐 17.1 厘米铺装。两棵与巷道冲突的乔木及 12 个林下点按[原点号与位置](trees.json)核对后一起让到树池，原点、种类和朝向均可查。按树岛和邻车避让后保留 212 辆电单车。两轮分别取高确定车身俯仰。展示用山坡、原型建筑块、摄影灯、背景道路和棚边车辆不装入。详见[偏差记录](../../docs/model-deviations/heishan-lane.md)。

## 后台复建

在本目录使用 Blender 5.2.2 和新的输出目录。保留仓库内的 [几何工具](../house14/geometry.py)。

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P build.py -- out
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P verify.py -- out --preview
```

默认生成局部米制 `out/candidate.blend`。在第一条命令后加 `--campus-frame` 可按 [装配记录](assembly.json) 变换到 R74.4 估算坐标，仍是独立场景。第二条命令写出 check.json 及各机位预览，可加 `--optix`，省略 `--preview` 只复核几何。详见[检查记录](receipt.json)。独立场景和安装脚本分开验证，原样取件审计只用于校对参照物。

## R74.4 地形试装

底本取件用 [site_patch](../../tools/site_patch/README.md) 提取 NQ-007 的三件原物，边距 26 米，保留 DSM、坡地台基、门阶、车道及慢行带的锁定参照。以下使用该 `site.blend` 完成局部复验。不要把旧版局部原点的 candidate.blend 当成校园坐标传入。

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P build.py -- world --campus-frame
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P fit.py -- /path/to/take/site.blend world/candidate.blend check --render
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P verify_fit.py -- check
```

取件不包含点云。默认按记录的树池边界留空，可给第二条命令追加 `--trees /path/to/trees.blend` 引用带 `sourceName` 和 `sourceIndex` 的现场实例副本，对象名含 `#`。取件锁定参照仅在渲染时显现，DSM 的预览色只用于辨认草坡。

整校在已打开的 R74.4 副本中调用 `fit.install(校园坐标候选路径)`，保留原场景，返回安装记录，不自动保存。请在 `00 · R74.4 五山地形巡看` 场景运行并确认返回值中 `cloudPresent` 为真。脚本按该版本的网格顶点序、点号、位置和门廊区间核对，换版需重取件并重新校正。检查范围限于 Blender 场景，不代表引擎已上线或碰撞导航已复测。

代码遵循 GPL-3.0-only。底图 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL 1.0。原始录像不随源码分发。
