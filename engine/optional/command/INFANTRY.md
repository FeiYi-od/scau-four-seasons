# 校园地面导航数据

选装包使用同一套校园碰撞、路网和步兵图。[入口](entry.js) 从包内取出三个文件，用 [unpackCampus](src/campusCodec.js) 还原地形和接触面，再交给模拟器。导航只覆盖可行走的地表。屋顶、室内和楼层之间的通路不在这张图中。

| 文件 | 记录内容 | 当前数据 |
| --- | --- | --- |
| `assets/campus.dat` | 经过无损编码的校园采样，作为本次复建输入 | 3,201 × 1,985 个格点，1,623,997 个接触三角面 |
| `assets/path.bin` | 由原始通行栅格生成的分层路网 | 7,032,368 字节 |
| `assets/foot-campus.bin` | 步兵候选节点及邻接表 | 4,207,020 字节，100,252 个节点，650,730 条有向连接 |
| [walkWalls.js](src/walkWalls.js) | 依据原始接触面修正步行栅格的格点索引 | 2,454 项 |
| [walkLinks.js](src/walkLinks.js) | 按修正后的栅格复核，停用的候选边偏移 | 1,640 项 |

数据来源和署名见 [NOTICE.md](NOTICE.md)。下面的工具以当前选装包内的 `campus.dat` 为起点。整校模型装配、原始碰撞采样和俯视图制作不在这组命令中。

## 生成顺序

1. [路网工具](tools/bakePaths.cjs) 解码原始地形，用 [campusRoute.js](src/campusRoute.js) 计算 40、140、165 厘米三个通行阈值的分层路网。
2. [步兵图工具](tools/bakeInfantry.mjs) 使用原始步行栅格。按 400 米划分 8 × 5 个区块，边缘额外采样 12 米。Recast 生成多边形中心与公共边通道，脚本补充窄路、区块边界和两处桥面上的候选连接。水平坐标精度为 2 厘米，V2 图使用 32 位节点索引。每条连接都要经过地表和近地射线检查。
3. [墙面工具](tools/bakeWalkWalls.cjs) 从原始碰撞数据提取穿墙格点。[步行遮罩](src/walkMask.js) 对匹配的地图应用这些修正。
4. [候选边工具](tools/bakeWalkLinks.cjs) 用修正后的地表复核步兵图。它通过 [physical.js](src/physical.js) 读取源码树中的 `src/walkWalls.js`，以及输入目录内的三个二进制文件。先核对墙面表和路网，再检查候选边。

## 用当前地图复建

使用 PowerShell 7 和 Node.js 24。将 `$commandRoot` 设为 `engine/optional/command/` 的绝对路径，进入仓库外新建的空目录。以下命令将新文件保存在当前目录。步骤相互独立的部分直接读取包内基线，省去复制校园数据。

```powershell
$tools = Join-Path $commandRoot 'tools'
$assets = Join-Path $commandRoot 'assets'
npm install --prefix . --ignore-scripts --no-audit --no-fund --no-save recast-navigation@0.44.0
if ($LASTEXITCODE) { throw '导航工具安装失败' }
node "$tools/bakePaths.cjs" "$assets/campus.dat" ./path.bin
if ($LASTEXITCODE) { throw '路网生成失败' }
node "$tools/bakeInfantry.mjs" "$assets/campus.dat" ./foot-campus.bin
if ($LASTEXITCODE) { throw '步兵图生成失败' }
node "$tools/bakeWalkWalls.cjs" "$assets/campus.dat" ./walkWalls.js
if ($LASTEXITCODE) { throw '墙面表生成失败' }
Get-FileHash ./path.bin,"$assets/path.bin",./foot-campus.bin,"$assets/foot-campus.bin"
Get-FileHash ./walkWalls.js,"$commandRoot/src/walkWalls.js"
```

确认以上三个输出与包内文件一致后，使用这套已核对的基线复建候选边表。文本文件先排除 LF 和 CRLF 的差异。

```powershell
node "$tools/bakeWalkLinks.cjs" $assets ./walkLinks.js
if ($LASTEXITCODE) { throw '候选边复核失败' }
Get-FileHash ./walkLinks.js,"$commandRoot/src/walkLinks.js"
```

如改动地图或生成参数，请在独立工作树中同步更新三份数据和墙面表，再生成候选边表。不要把不同基线的输出拼到一起。[导航加载器](src/infantry.js) 核对范围、地表采样、长度和校验值。表与当前图不匹配时会跳过候选边修正，步兵图不可用时回退到基础栅格。能够进入游戏不能单独证明新图生效。

## 工具来源

离线生成使用 Isaac Mason 的 [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) [0.44.0](https://www.npmjs.com/package/recast-navigation/v/0.44.0)（MIT）及底层 [Recast Navigation](https://github.com/recastnavigation/recastnavigation/blob/main/License.txt)（zlib）。生成参数见脚本中的 `cfg` 和 [rcConfig 参数单位](https://recastnav.com/structrcConfig.html)。选装包运行时读取生成的数据，无需加载 Recast、Detour 或相应的 WebAssembly。
