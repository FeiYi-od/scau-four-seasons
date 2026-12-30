# 五山西南门至小五山宿舍

这是五山引擎 campus 地图的运行时补景。使用本地实拍和仓库原有地表、楼群、车辆模板及校园地块数据。没有另造整张地图，也没有改动原始测绘库。仅附游戏内对照小图，原始录像与完整图册留在本机。

## 游戏内同机位对照

两组画面均来自本地校园开发构建，左侧为此前未接入沿线补景的地图，右侧为本次接入蓝鲸号的版本。

| 地点 | 补景前 | 补景后 |
| --- | --- | --- |
| 校园导览牌 | ![校园导览牌原貌](preview/before-guardMap.jpg) | ![校园导览牌补景](preview/after-guardMap.jpg) |
| 步道与护栏 | ![步道与护栏原貌](preview/before-upSteps.jpg) | ![步道与护栏补景](preview/after-upSteps.jpg) |
| 宿舍门禁 | ![宿舍门禁原貌](preview/before-doorDay.jpg) | ![宿舍门禁补景](preview/after-doorDay.jpg) |
| 停车台 | ![停车台原貌](preview/before-newPark.jpg) | ![停车台补景](preview/after-newPark.jpg) |

[蓝鲸号近景](preview/after-streetBike.jpg) · [沿街标线与接地](preview/after-frontage.jpg) · [乙组膳堂匾额](preview/after-signDetail.jpg) · [校卫队门脸](preview/after-guardDesk.jpg)

## 路线和来源

| 实拍时间 | 路段及做法 | 仍需核对 |
| --- | --- | --- |
| 00:00–00:22 | 路东停车台、台阶、推车槽、绿篱，近景使用 10 辆蓝鲸号和 3 辆原版小黄 | 只拍到临路侧，按坡向摆一排 16 个车位和 13 辆静态展示车，位置与数量为估算 |
| 00:22–00:55 | 沿 887008130 道路坡面铺黄网格和边线，墙边补灯箱、禁停牌、锥桶、警戒带 | 临时设施间距、墙长和花槽配置为估算 |
| 00:46–01:10 | 保留乙组膳堂、庭院座椅与伞，补屋檐收口、匾额、红砖拼花和观赏草 | 外摆数量按原地图保留 |
| 00:56–01:24 | 两栋宿舍之间设置弧顶双扇铁门、门禁读头、蓝色牌、金属架、花箱和石球 | 门洞宽度约 5.2 米，两个门轴、开角及转速按地图通行需要估算。门禁读头为外观件 |
| 01:25–01:53 | 深色钢窗小屋、蓝绿独立四门柜和浅绿格柜，补亮屏、灯条与线管 | 柜数、图形、小字为示意，无真实条码或用户信息 |
| 01:53–03:03 | 复用 1021160080 和 1021160079 的落差和路面，补护栏、矮墙、石缘、路灯、绿篱和落叶 | 夜间未看清的岔路保留现状 |
| 03:04–03:35 | 粤汉路砖面和盲道，消防通道牌，按实拍版式和校园数据重绘平面图 | 图牌落位与尺寸估算，164 个编号为重新编排 |
| 03:36–04:01 | 保留校门石页、校徽、门区蒲葵、原西侧岗亭与五山站入口，补校卫队门脸、铜牌、门联、蓝棚和侧道横杆 | 反光遮住的联字及横批为暂拟，未新增巡逻车辆和临时行人 |

## 近景素材

- 按录像 03:13–03:25 的扫视重画总平面图，保留左上角学校标识、右上角指北针、左下阶梯状索引和西南门标注。沿用引擎的校徽校名矢量图，标识权利归原权利人所有。底图读取 terrain74/inputs/geo、plots、hydrology 和 locations。为适配实物牌面，横纵方向分别缩放。索引从项目已命名地点选取并重新编号，图上和表内一一对应。部分楼栋和小字无法从视频确认，图牌仅供游戏内浏览。
- 地图数据与版本见 [校园数据署名](../../engine/content/campus/CREDITS.md) 和 [输入记录](../../engine/content/campus/upstream.json)。© [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。补充建筑来自 Shi 等 East Asian Buildings（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）及 [Overture Maps](https://overturemaps.org/)。
- 在校园构建阶段只提取导览图用到的轮廓和标注，作为独立的 `campus/southwest-plan.json.<压缩包 SHA-256 前 12 位>.gz` 存入带校验的资源目录。到达沿线再读取，离线版本走同一目录。桌面默认 4096 × 2048，`?quality=clear` 可用 8192 × 4096，触屏、快速画质和软件渲染上限为 2048 × 1024。标牌使用本地系统字体和程序绘制的漆木、铜面、反光底与金箔。
- 绿篱、花箱和林下草本共用叶片图集和底层阴影。停车台、台阶与推车槽共用混凝土材质，并在草根采样时排除硬铺面。
- 小蓝车位复用 [蓝鲸号 v1.1.0](https://github.com/FeiYi-od/scau-four-seasons/releases/tag/blue-whale-v1.1.0) 加厚前挡版。近景共享原几何和贴花，整排离镜头 24 米后切换简化索引，108 米外隐藏。只替换此区域的展示车，不改租车模板、可骑车辆或小黄。模型文件不随源码提交。

## 复建和操作

在仓库 engine 目录安装依赖，使用校园开发构建。

```sh
npm ci
npm run typecheck
node --import tsx --test tests/southwest-walk.test.ts tests/southwest-gate.test.ts tests/door-sweep.test.ts tests/grass-stream.test.ts tests/entry.test.ts
WUSHAN_OUTPUT=dist node scripts/build.mjs --map=campus --dev --blue-whale="/path/to/blue-whale.glb"
node scripts/serve.mjs
```

上面是 sh 命令。PowerShell 中先执行 `$env:WUSHAN_OUTPUT='dist'`，再从 `node scripts/build.mjs` 开始运行。GLB 路径指向 [原始文件](https://github.com/FeiYi-od/scau-four-seasons/releases/download/blue-whale-v1.1.0/blue-whale.glb)，SHA-256 为 `bd0864abbd4caf37feb0e0c44cee53037d481a01bc16260e00ca16954b98801d`。来源为 [FeiYi-od 的固定版本](https://github.com/FeiYi-od/scau-four-seasons/tree/4f26c002f8a3206f455365b9bcaebed6d6e3f996/models/blue-whale)，建模脚本按 GPL-3.0-only 提供，标识归原权利人所有，详见其来源与许可。

构建时指定 `--blue-whale` 会验证原件，生成远景索引，将两份资源按内容散列写进引擎清单。到达该区域时走引擎原有的资源读取和校验，不访问外站。省略整个 `--blue-whale=...` 参数即可使用仓库内置小蓝，不请求未安装的文件。

在服务器根地址后接以下任一入口。使用 WASD 走动，靠近铁门按 E 或点击屏幕按钮。再次操作可以中途反向。

- 西南门 `?quality=clear#here_-6834_-4910_0_0_927`
- 导览牌 `?quality=clear#here_-6907_-4086_99_0_927`
- 停车区 `?quality=clear#here_-5360_-3476_337_0_927`
- 宿舍门外 `?quality=clear#here_-6015_-3508_180_0_927`
- 宿舍院内 `?quality=clear#here_-6015_-3598_0_0_927`
- 宿舍傍晚 `?quality=clear#here_-6015_-3508_180_0_1113`

门扇与两套控制器的 Rapier 查询共用铰链角。人物进入转动范围时暂停，离开后续转。穿过开口的旧位置首次载入时会让门保持开启。手持物品、乘车、对话或附近有其他主要交互时优先保留原操作。门状态仅在本局本地保留，未接联机同步或存档。支路横杆保持静态。停车台和台阶接触面局部添加，既有道路和林间台阶继续使用主地图碰撞。未重烘导航、航拍远景或全校地形包。

用带 `--movement-web` 的本地整站复测两种控制器、触屏和图牌。在仓根执行 `BASE=http://127.0.0.1:4187/play.html node models/southwest-walk/check.mjs`，将地址换成实际预览入口。可在命令末尾传入 `desktop`、`classic`、`touch` 或 `plan` 单测。

## 开发构建实测

在实际地图中分别由西南门和停车台起步，每个方向连续经过 21 个目标点。沿途检查粤汉路、林间两段台阶、平台转角、宿舍外路口、消防通道和停车台。门闭合时，人物沿 z 方向从两边接近，分别止于 354.99 米和 355.71 米，门轴 z 为 355.35 米。开门后通过，停在转动路径中间能触发暂停，走离后门正常合拢。
