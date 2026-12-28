<!-- SPDX-License-Identifier: MIT -->
# 五山 · 雪风号湖上列阵

打开本地生成的 `build/雪风号湖上列阵.html`，默认看到洪泽湖并排停泊的四艘打码旗雪风号。选湖后可拖动环视、滚轮或双指缩放。「俯看湖岸」查看整片水面，「近看舰艏」移到第一艘船上方。「隐藏舰队」保留机位，便于和空湖对照。

![昭阳湖四艘并排，展示比例 95%](preview.jpg)

这里只摆放静止模型。页面不读写游戏存档，不添加角色、驾驶、碰撞或作战交互。五山引擎内的可选加载示例见[校内预览](../校内预览/)。独立试航见[上级说明](../README.md)。

## 七处水面

按[主仓 062da711](https://github.com/KevinYoung-Kw/scau-wushan/tree/062da711da435486f125fe7fd8e1a6acab1e8f7e)的校园水面、地形及场景网格计算。表中岸距为全舰外包矩形到水面边界的最小平面距离，单位为米。两舰之间预留 5 米。自动模式优先保留四艘，核验模式固定原比例并逐艘减员。零艘表示本次搜索未找到满足条件的位置。

| 水面 | 键 | 四舰比例 | 四舰最近岸距 | 1∶1 艘数 | 1∶1 最近岸距 |
| --- | --- | ---: | ---: | ---: | ---: |
| 洪泽湖 | `hongze` | 55% | 4.23 | 2 | 8.44 |
| 宁荫湖 | `ningyin` | 50% | 4.20 | 1 | 5.75 |
| 昭阳湖 | `zhaoyang` | 95% | 3.24 | 3 | 4.47 |
| 西湖 | `xihu` | 40% | 4.41 | 0 | — |
| 鄱阳湖西片 | `west` | 75% | 4.62 | 2 | 5.73 |
| 竹园宾馆北侧 | `north` | 45% | 4.38 | 1 | 8.85 |
| 鄱阳湖湿地 | `marsh` | 60% | 3.22 | 0 | — |

引擎的 `p153.m330` 写作「邵阳湖」。页面沿用[湖底脚本](../../../src/campus/terrain743/lakebed.py)的「昭阳湖」和鄱阳湖各片暂定名。竹园宾馆北侧和湿地共用 `m304.p276`，分别截取 −8.63 米和 −11.83 米的静水，排除连接溪流。小池塘与车陂涌不参加布列。

## 复建与检查

请保留同版 `engine/content/campus/` 与 `engine/public/campus/`。先在 `models/yukikaze` 执行下列命令，已有配套的雪风号 GLB 可跳过首行。测试使用 Python 3.12、Node.js 26 和 Chrome。GLB 的制作环境见上级说明。

~~~sh
python build.py --model-only
python -m pip install numpy==2.3.5 shapely==2.2.0
npm install --no-save --no-package-lock three@0.180.0 esbuild@0.25.10 playwright@1.57.0
cd 湖上列阵
python -B build.py
python -B verify.py
node test.mjs
~~~

- `build.py --layout-only` 只生成 `build/fleet.json`，不需要 Node。省略该选项时还会生成可离线打开的 HTML。指定 `--count 2` 至 `--count 6` 更改目标艘数。输出会覆盖同名本地文件。
- 两个 Python 脚本都支持 `--engine`、`--ship`、`--out` 指定引擎目录、同坐标约定的雪风号 GLB 和输出目录。更换底图或模型后重新计算并核验。改变输出目录时给 `node test.mjs` 传入同一目录。
- `verify.py` 检查底图和模型摘要，复算舰体投影、水面包含、间距、对齐和场景网格交叉。本版从 2 艘到 6 艘均已检查，共 60 个非空组合。默认配置有 12 个非空组合。
- `test.mjs` 用断网 Chrome 验证切换七处水面、两种比例、三种视角和显隐，检查面板、模型摘要、实例变换、资源卸载并输出截图。已测桌面 1680 × 960 和触屏模拟 390 × 844。未在手机真机测帧率。

## 在现有场景按需加载

调用方提供未播放动画的 GLB 根节点、同次生成的 `fleet.json` 数据和五山世界坐标下的父节点。模块不会自行请求资源。每次 `show` 更换当前一排，要同时显示多湖可为各湖分别挂载并共用同一模型。

~~~js
import {mountFleet} from './fleet.mjs'

const display = mountFleet(scene, gltf.scene, report)
display.show('hongze', 'fit')
display.show('zhaoyang', 'actual')
display.hide()
display.dispose()
~~~

`show` 返回选中的布列记录或 `null`。记录含 `centers` 平面坐标、`yaw` 绕 Y 轴弧度和 `scale` 统一比例。水线用水面的 `level`，舰艏朝局部 −X。各艘共享网格、材质和贴图。`dispose` 只移除本次挂载的实例，原始 GLB 仍由调用方管理。

## 放置依据与范围

1. 从[水面三角形](../../../engine/content/campus/hydrology.json)按[引擎坐标变换](../../../engine/src/content/water.ts)恢复 XZ 多边形，等高容差 5 毫米。保留凹岸和孔洞。按[地表网格](../../../engine/src/content/surface.ts)剔除干点、高于水面 17 厘米的网格和近岸树冠投影。
2. 按[分块格式](../../../engine/src/view/pageGeometry.ts)解码校园 `scene.wsp` 三档网格。核验所有材质中顶点高出水面 17 厘米的三角形，包含桥面、桥墩和悬挑物。未覆盖运行时增补的对象、移动物体或未入库的现场设施。
3. 根据 GLB 默认姿态下的实际顶点和层级变换取对称外包矩形，打码版含舷外件和 1 厘米余量约 118.51 × 11.76 米。整排等距、同向，离岸至少 3 米。按 2.5 米网格和 3° 角步长查找，自动模式从 100% 至 30% 每次降 5 个百分点。对候选整排矩形和逐舰矩形做完整包含与距离检查。离散搜索未证明理论最大比例或最大艘数。
4. 这是地图上的水平投影检查。未验证水深、吃水、湖底净空或通航能力。独立页只取湖区附近两档简化建筑网格、俯视底图和按树位生成的树冠，局部下压预览副本的水下地表以免穿出水面。保留源地图、导航和存档。

校园模型来自[《游历五山》贡献者](https://github.com/KevinYoung-Kw/scau-wushan#contributors)，详见[校园来源与署名](../../../engine/content/campus/CREDITS.md)、[引擎许可](../../../engine/LICENSING.md)及[雪风号来源](../README.md)。地图数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，遵循 ODbL 1.0。单文件页面的「署名」保留原校园署名、GPL、MIT 与 Three.js 许可。
