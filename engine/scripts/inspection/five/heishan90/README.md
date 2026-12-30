# 黑山 12 栋南巷

本包沿用 [#90 的原稿与装配依据](../../../../../models/heishan_lane/README.md)及[适配记录](../../../../../docs/model-deviations/heishan-lane.md)。楼号由校方地图、地标和行进方向推定。尺寸与开间取自该稿及现有 NQ-007，不能作为现场测绘值。原始录像和 Blender 中间场景均不随游戏分发。

- 原点取 R74.4 路口石球下方。Blender `(x, y, h)` 对应游戏 `(x, h - 6.13, -y)`，单位为米。模型局部 +u 朝宿舍，+v 朝西，90.745632° 朝向已烘进顶点和实例。游戏只平移到 `[-224.38356,-4.897,485.64188]`。
- 保留 `campus.plot.693376767` 五层主体、连续楼板、屋顶、门廊和四级踏步。仅将南侧两翼原有独立窗格、阳台和细件按宿主及面号退役。新饰面在原楼板之上留 18 毫米。没有改造室内和高层通路。
- 铺面按在用地形每半米采样，树池留空，东口接道路 `854849171.0`。再裁剪实装 LOD0 地面与铺面的交集，在交集各顶点检查高度差，共用同一组修正后的顶点生成显示面和支撑面。四级踏步仍使用原支撑。树号 9600、13379 迁到对应树池，保留身份。
- 原稿的 212 辆拟合车辆中选用 28 辆静态展示车，避开已注册车辆、树池和穿行口。枝叶保留原分布和外缘轮廓，略去密集叶片与 4 毫米勾缝。使用顶点色、合批与 GPU 实例，节点附有 `sourceSpans` 或 `sourceIds` 及原件 `sourceNames`。车辆、栏柱、绿篱与棚体用简化边界阻挡。

## 复建与复测

在 `engine/` 运行。使用已安装的引擎依赖、Node 24 与 Blender 5.2.2。可设置 `BLENDER` 指向可执行文件。复建只更新本目录的 `site.json` 和 `public/models/heishan90.glb.gz`。设置 `OUT` 可重定向这两项输出。

```sh
~/.local/bin/kw-wushan-task --qa -- /bin/bash scripts/inspection/five/heishan90/rebuild.sh
```

用上级 `install.py` 统一装配后，在含 `district.heishan90.arrival` 的版本运行下列复测。它检查实际旅行、站位、树号、东侧道路到门前、向西至巷尾、门阶三条剖面和树池间通路。每条路线使用同一角色按输入连续往返，阻挡、失去支撑、自动救援或中途传送均判失败。

```sh
~/.local/bin/kw-wushan-task --qa -- node --import tsx scripts/inspection/five/heishan90/verify.mjs
```
