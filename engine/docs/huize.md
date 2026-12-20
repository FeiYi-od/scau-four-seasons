# 惠泽亭 LS-029 的测量和独立试装

这是一组只读复核。它不重写原始 .blend、WSP、接触包或地图。即使没有 Blender 或原项目，也能在 `engine/` 目录复走现状。需要已经安装的 npm 依赖。报告写到新文件。

```sh
mkdir -p local/huize
node --import tsx scripts/inspection/huize/witness.ts . local/huize/before.json
```

## 基线和结论

实测使用 054cab1 的运行时和独立组装的六接触层版本 57c49a3777a2。地图仓根目录只有前两层时整图版本号不同。坐标按米，Blender [X,Y,Z] 到引擎 [X,Z−6.13,−Y]。不对任何轨迹应用额外吸附。

| 项目 | 复核结果 |
| --- | --- |
| 上游版本 | d6991615be2ba2b407329827e34f15ae2f6de513 |
| WSP | e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2 |
| 接触层 | ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236 |
| 试装使用的结构层 | 673d85c4eeffb79b22378e5db1184f2210c07aebc68c7dba23cde7876ad96647 |
| 整校 Wushan-R74.4.blend | a22ff9d07ed34ee95fd949c283d72af15378fb68949fef64959cbf5484ba3178 |
| 单件 Huize-Pavilion.blend | 6936cefda8e58f78bcb84f921ee17c2cc7215f0b0c8fb1801e766e01def52bdb |

两份模型的 147 件、47 种几何、147 组材料逐一配对。独立件以本地原点建模，整体平移到 Blender [-820.98,-209.38,-3.35]，无旋转，比例 1。八角点最大残差 0.031 毫米。引擎锚点 [-820.98,-9.48,209.38] 位于台身内。真实铺装在 -8.87，石案面在 -8.113。原地形正中在 -9.4541，相差 58.41 厘米。离入口方向 1.11 米原脚底 -9.445，含控制器间隙，不能拿它反推建模高程。

三份来源同时可见。上游 src/seasons/places.py 的 H 和 build_pavilion(False) 对应旧亭。水岸 pond 有 17,731 面落在旧亭原始或求值表面 0.88 毫米内。urban 和 urban_near 另有 19,603 和 10,466 面对应 HZ55，简化后的最大偏差各 99.0 和 70.7 毫米。逐面核对同色原始网格、三顶点和重心。16 个分块都有可追踪的连续片段。原楼体归属 26,652 面只涵盖部分新亭，若只按地块去重，旧栏杆和残片还在。重心的最近部件是几何证据，遇到接缝或同材质交界，不能当作唯一原对象 ID。不能从对齐结果断言是 Blender 作者删了桌子或哪个导出步骤删了面。

现有 4,403 面结构补充只有屋顶，亭内没有铺面支撑。用同一 web 投影和原障碍记录重放，按厘米级完整顶点三元组确认 980 + 240 个可替换墙面。未配对的近岸地物保持原状。西阶从心外 6.5 米处起步，中央和左右各 24 厘米三个偏移。每条只在起点放置一次，走 183 帧、停 18 帧、倒退 179 帧、停 25 帧。原图三次只能进到距中心 2.995 米，退出时卡在 3.858 米附近。脚底最高单帧跳差约 21.3–25.4 厘米。独立试装可至石案旁 0.98–1.013 米，退回 6.81 米以外，最高单帧跳差 3.7–4.0 厘米。六个圆凳各自从邻近站点试坐并起身，不代表已从校门导航到每个座位。只有加上 `--expect-installed` 才要求该组阈值和六席通过。

## 从签名输入重跑

在上游工具仓用 tools/site_patch 的 extract 和 anchor.py 从上述两份未编辑底本制作 LS-029 两份选区和 anchor.json。两边集合都是“惠泽亭 · 洪泽湖西岸 HZ55”。整校场景“春 · 五山”。独立模型的原点不能直接用作世界坐标。12 米参照可保留，整校复测曾排除“06　常绿乔木 · 链接网格”“16　常绿冠层补植与林下过渡”和“07　沿湖 · 杉林”三大树组。启用 Blender 5.2.2 的 --disable-autoexec。脚本复核两份清单指纹、锚点以及从全校提取的未修改网格和求值结果。用于重建旧原型的两段 Python 只从上游指定 Git 对象抽取，并先核对源码 SHA。

在 `engine/` 目录，用现有 scripts/campus/decode.mjs 的 local/survey 和审计副本，及与当前结构编译器匹配的几何追踪缓存。缺缓存时选一个尚不存在的目录重建。Python 需 NumPy 与 Shapely。ASSEMBLY 是具有 content、public 和 src 的待测引擎项目，可取当前目录。PAIR 需要 unassembled 和 split。

```sh
python3 -B scripts/inspection/huize/test_proof.py
python3 -B scripts/inspection/huize/provenance.py --assembly "$ASSEMBLY" \
  --pair "$PAIR" --cache "$CACHE" --upstream "$UPSTREAM" --blender "$BLENDER" \
  --local "$JOB/standalone" --world "$JOB/take" --anchor "$JOB/check/anchor.json" \
  --out local/huize/provenance
```

proof.json 记录原件、锚点、结构层、材质匹配数、距离分位数（50、95、99、100）、各版原对象的重心最近面计数、分块与碰撞区间。render 和 physical 里的 drop 为零起始的 [首面,数量]。只在源图、几何、结构和接触指纹均核对后用于独立安装，结构层更新要重跑。中间工作文件含上游网格和旧建模代码，留在 local，不随脚本发布。
