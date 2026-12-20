# 华山 12、13 栋与内院

[HS-012、HS-013 分区核对表](../../../../docs/progress/districts/audit/huashan.md) · [依据和待核项](../evidence.md#华山-1213-栋与内院)

本目录从空场景复建两栋楼、圆形连廊、架空层和院子。可单独检查阳台、通道和高差。两栋楼暂按一组处理，不改整校底图、分区入口或网页。

[游戏里的华山东门](https://wushan.kw-aigc.cn/#huashan)。旧版使用单独的[整合层](https://github.com/KevinYoung-Kw/scau-four-seasons/blob/wushan-letters-archive-20261220/tools/site-geometry/README.md)。踏步、接地和植栽只在整合时调整。

## 在仓库根目录运行

用 Blender 5.3.1 测试，脚本只依赖 Blender 自带的 Python 模块。把最后一个参数换成新的本地输出目录。为保护已有工程，生成器遇到同名文件会退出。

```sh
blender --factory-startup -b --python-exit-code 1 -P src/districts/huashan/dorm_12_13/build.py -- ../hs1213
blender --factory-startup -b ../hs1213/huashan-12-13.blend --python-exit-code 1 -P src/districts/huashan/dorm_12_13/check.py
blender --factory-startup -b ../hs1213/huashan-12-13.blend --python-exit-code 1 -P src/districts/huashan/dorm_12_13/preview.py
```

第一条命令在保存前检查网格。第二条可对保存的文件复测。第三条在工程旁生成或覆盖 `383.jpg` 和 `388.jpg`。默认用 Cycles，支持 OptiX 的机器可在最后一条末尾加 `-- --cycles-device OPTIX`。

## 核对视角

下图直接从本目录生成的场景渲染，使用程序材质与日光。新建独立模型没有对应的同机位旧图。

**C_383**　从外廊望向分户阳台。按两间一组观察边梁和栏杆的浅弧，检查分户墙、空调外机与晾晒杆的关系。

![从外廊望向阳台](383.jpg)

**C_388**　从上层俯看内院。检查圆弧转角、树冠遮挡、红砖路与下沉庭院的衔接。

![俯看华山宿舍中庭](388.jpg)

工程还保留 `C_b1`（底廊）、`C_384`（楼梯）、`C_b6`（外廊）。机位按现场观察方向近似拟合。

## 脚本分工与开销

- `architecture.py` 按楼栋、楼层及用途组织网格，生成主体、门窗、洗台、楼梯、铺地和陈设。
- `trees.py` 用固定种子重建四株主要乔木，叶簇共享网格。`balconies.py` 细分阳台前缘，调整浅弧和外侧固定件。
- `check.py` 检查阳台门从关闭到外开 90° 的运动包络、洗台配对、左侧平通与右侧梯段、浅弧采样和底廊净空。通过表示模型内部一致，不能验证真实尺寸。
- 本次生成 14,350 个网格对象，按实例展开约 4,823 万三角面。枝叶、栏杆及生活陈设开销较大。网页接入前建议保留树干与主枝，将叶簇换成简化树冠，减少栏杆分段并剔除远处小件。尚未做网页导出。

脚本按仓库 Blender 脚本的 GPL-3.0-only 许可提交。没有打包相册原图、照片贴图、另行下载的车辆、外部字体或 UE 工程。
