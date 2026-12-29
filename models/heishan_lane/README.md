# 黑山 12 栋南侧背巷

独立的街景片段。从石球向西看，右手为宿舍，左手为停车坪和林坡。重建了弧形阳台、防护网、空调管线、绿篱缺口、车棚、车坪与尽端分杈树。车坪共用七种电单车网格，数量与排列按画面密度估算。临巷立面只表现可见段约 42.7 米，原建筑南边约 51.1 米，不足以替代整栋。

## 楼号与方向

[校方地图](https://www.scau.edu.cn/17991/list.htm)中的[手绘图](https://www.scau.edu.cn/_upload/article/files/91/7b/44ce55df4b02a79ed9c344cb8705/2fbcfa2e-c34a-4dd2-a780-c524d80e6128.pdf#page=1)把 11 栋标在北、12 栋标在南。[学工部门](https://xg.scau.edu.cn/2024/0426/c11392a373878/page.htm)列明黑山区 11、12 栋。[国际学院报到图](https://gdic.scau.edu.cn/2026/0828/c11155a442315/page.htm)可对照东口 GDIC 字牌和两楼之间的入口。

手持录像《紫荆桥泰山上→大圆环花坛→黑山宿舍区背面小路》02:12–02:42 经过彩色字牌南侧、绿棚与红白柱后向西。按上述地标和录像行进方向判断为 12 栋南侧，未直接读出门牌。Entry、Match、Side、Turn 分别近似 02:27、02:32、02:37、02:41 的画面。

## 装配限制

原点在入口主路石球下，+Y 沿巷向西，+X 指向宿舍。以 NQ-007 南墙东端和朝向作平面参考。保留 NQ-006、NQ-007 及两楼间的路 902721291、902721294。原门阶约在 (−252.706, −484.179)。入口和尽端的地面高程不同，整校接入前还需分段贴坡、避开门阶，单独审查树木和车坪。脚本中的通道检查只覆盖石球之后的直线段及指定物件的顶点。

## 后台复建

在本目录使用 Blender 5.2.2 和新的输出目录。保留仓库内的 [几何工具](../house14/geometry.py)。

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P build.py -- out
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P verify.py -- out --preview
```

默认生成局部米制 `out/candidate.blend`。在第一条命令后加 `--campus-frame` 可按 [装配记录](assembly.json) 变换到 R74.4 估算坐标，仍是独立场景。第二条命令写出 check.json 及各机位预览，可加 `--optix`，省略 `--preview` 只复核几何。详见[检查记录](receipt.json)。脚本不写入整校文件，原样取件审计只用于校对参照物。

代码遵循 GPL-3.0-only。底图 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL 1.0。原始录像不随源码分发。
