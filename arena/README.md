# 南区 · 综合体育馆

从校园骑到北门，在门厅、竞赛馆、东侧训练区和西侧泳馆间步行。选目的地会在地面标出路线，到了场地才能开始运动。结束后回到刚才站的位置。

![北侧门厅和通往竞赛馆的步行箭头](preview/lobby.png)

## 构建和试玩

在仓库根目录运行。需要 Python 3.13、Node.js 22 或更新版、npm、可从命令行调用的 Blender 和一种中文字体。首次安装 npm 依赖需要联网。体育馆入口使用当前工作区的网页源码和模型。无需下载整校工程。

```sh
npm ci --prefix arena --ignore-scripts
python arena/build.py
```

打开 `arena/dist/Wushan-Web.html`，也可选 `Wushan-HD.html`。两者都是离线单文件，浏览器需要 WebGL 2 和 DecompressionStream。两版共用同一套空间和操作，高清版保留更多细部，外壳按毫米量化。Web 版按厘米量化，省略小构件并检查文件不超过 100 MB。`Gym.blend` 是可继续编辑的三馆高清工程。

- 找不到 Blender 或中文字体时，用 `--blender` 和 `--font` 指定可执行文件和字体的路径。默认输出为 `arena/dist`，可用 `--out` 另选目录。
- 只改交互时可运行 `python arena/build.py --shell arena/dist/shell --edition web` 复用外景。场馆外壳有变化时请重新完整构建。
- `python wushan.py web --checkout . --out Wushan-web` 构建原有校园页面。只有上述体育馆入口启用离线扩展。它在本次构建中使用站点 `arena` 的北侧近景，不改写校园配置或线上入口。

| 想做什么 | 操作 |
| --- | --- |
| 入馆 | 从馆前出发，出现提示后按 E 或点提示。离开北侧入口区域后隐藏提示。 |
| 步行 | WASD 或方向键移动，拖动转向，Shift 加速。手机用左下摇杆，滑动画面转向。 |
| 找场地 | 按 M 或点场馆导览。自己走或按住空格跟随箭头，手机按住跟随。Esc 取消。 |
| 开始、暂停、离场 | 到场按 E，按项目说明操作。Esc 暂停，选择返回场馆。点出馆可引导回北门。 |

![在竞赛馆定点投篮](preview/basketball.png)

默认提供 16 项练习。竞赛馆和训练区有篮球、排球、羽毛球、网球、乒乓球，西馆有 50 米和 25 米自由泳。其余项目为滑板绕标、单车配速、攀岩横移、台球、瑜伽、健美操、武术、跆拳道和折返跑。练习按计分或计时规则进行，未模拟完整正式赛制。

`--sports` 可选接入开发者本地已有的兼容 `stick-sports` 工程。此模式改用其五项球类对战和人物，在门厅另加三个虚拟项目。适配器依赖特定的源码结构，缺少匹配版本时用默认练习模式。仓库不包含外部游戏源码、模型、音频或其安装目录。请勿把本地扩展构建物当作可公开分发的素材。

## 哪些有资料，哪些待核实

| 部位 | 依据和限制 |
| --- | --- |
| 三馆与广场 | 沿用 [三馆外景生成器](../src/campus/arena/gym.py) 及[楼栋清单](../docs/progress/districts/buildings.csv)中的 NQ-016 至 NQ-018，对应地图轮廓 1492101743 至 1492101745。 |
| 竞赛馆 | [学校启用公告](https://www.scau.edu.cn/2024/0704/c1300a379886/page.htm)给出 7,570 席。模型按总数校准。三面看台与东侧舞台参考实景，座次、排距、看台收放和计分显示为推定。 |
| 训练馆和泳馆 | [设计团队的图纸及实景](https://www.gooood.cn/en/south-china-agricultural-university-gym-by-scut.htm)用于确定篮球训练场、上层羽毛球区、上下两层网球场、标准池和训练池的相对位置。羽毛球场数量、训练池宽度、泳道和用色待实测。 |
| 入口、树伞和室内交通 | [设计说明](https://www.archiposition.com/items/9628ce9147)区分校内北侧入口和观众平台。按公开平面和相对楼层连接门厅、连廊、楼梯与泳馆。门洞、转角、标高、导视和碰撞范围为游戏近似，不能作为现场导航。 |
| 教学及体能活动 | [早期设计任务书表 2.5.1](https://gf.gzggzy.cn/gz1/M00/0C/A1/CsUnsV_PJw-AHmMEAA0zunMcmpU815.pdf#page=9)仅作项目选择参考。器械、球台、教学室轮换布场和挑战项目不代表学校实际配置或开放安排。 |

## 复用室内构件

1. 在 [model.py](model.py) 登记空间。使用米制，X 向东、Y 向北、Z 向上。`origin` 依次为东、北、高和绕 Z 轴的角度。`world` 包含相对地面高差，东馆仅叠加一次。保留 `note` 说明依据与估算。
2. 在 [kit.py](kit.py) 定义重复构件和材质，通过 `Parts.use` 引用。墙面放在 `building`，门套和导视放在 `access`，器械按独立图层组织。小构件设 `fine=True` 可在 Web 版省略。不要省略通行边界、场线或指引。
3. 在 [circulation.py](circulation.py) 定义门洞、平台和楼梯。`walk` 是人物中心允许到达的范围，`target` 必须在可走地面上。用 [walk.mjs](client/walk.mjs) 描述设备占地。移动和寻路共用通行规则，楼梯按坡度连续改变高度。
4. 比赛从房间内启动，不改步行坐标。放置新器材时同时维护移动范围与比赛布场。Blender 和浏览器都读取上述构件、图层和通道定义。

用 `python arena/model.py --web` 查看模型摘要。需要复查关键路线时，在本机安装 `playwright-core` 并使用 Edge。`node arena/test-browser.mjs` 在离线窗口验证北门、导航、投篮、返回场边，将截图写到 `arena/dist/review`。可用环境变量 `WS_BROWSER` 选择已安装的 Chromium 浏览器通道。

模型脚本和客户端采用各文件的 SPDX 声明，详见 [GPLv3](../LICENSE) 和 [MIT](../LICENSE-MIT)。Three.js 使用 MIT 许可。页面保留[地形和地图署名](../src/campus/terrain74/CREDITS.md)及所用库的许可。建筑资料仅作参考，未打包原图。
