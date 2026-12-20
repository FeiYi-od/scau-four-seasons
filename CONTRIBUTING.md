# 一起建华农

**想改哪儿就从哪儿开始。** 可以直接提 Pull Request（PR），无需提前登记。只做完一侧立面也欢迎发草稿。

[按片区找楼和投稿](docs/progress/districts/README.md#各片区还缺什么) · [找建模脚本](docs/REBUILD.md#按模块共建) · [给编程助手的说明](AGENTS.md) · [五山作品展](#五山作品展)

**用 AI 一起改？** 请先亲自看过最后的差异，写下别人怎样看到效果、测了什么、还有哪些不确定。只让 Agent 找改进点时，先保留为本地建议。维护者可用[共建审查 Skill 和 CI 指南](docs/MAINTAINERS.md)复核。

## 改五山引擎

从 [engine/](engine/README.md) 对应模块开始。给新能力提交最小复现、测试和来源说明，改动玩家操作时附键鼠和触屏结果。引擎和建模使用同一个仓库，同样向 `main` 发 PR。无需先要求维护者开放接口。

## 给《游历五山》写玩法

先看[五山引擎开发指南](game/README.md)。从可玩的[广场小憩](game/examples/plaza-rest.json)起步，把新包放入 `game/packs/`，运行 `python3 -I tools/gamekit/build.py --check`。在自己的 Fork 用 **Game Preview** 做下载包或发到自己的 Pages。提 PR 时写出怎么走到现场、怎样触发、怎样退出、还有哪些没测。合入后由维护者复测并单独发布到官网。无需官方 Actions 写权限，别把生成的站点、缓存或令牌提交上来。

## 完善校园模型

### 补一条校园线索

记得三角市两家店的左右顺序，或知道宿舍哪一侧有坡道？[发一条线索](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=campus.yml)，写清地点、大概年份和观察方向。没照片也行。有照片请去掉定位，遮住人脸、车牌和学号。想找人一起核对，也可以在 Issue 里讨论。

### 修改模型

用 Blender 精修现有楼栋，先[单独取出这一块](tools/site_patch/README.md)，把周围道路、底座和邻楼留作锁定参照。编辑后放回同版底本的副本，复开核对改动范围。发现偏差请[写进项目](docs/model-deviations/)，标清哪处、偏了多少、为什么、怎么核实。可让 Agent 使用 [wushan-site-edit](.agents/skills/wushan-site-edit/SKILL.md)。用脚本建模的同学仍沿用原来的分区入口。

1. **用大家熟悉的地名。** 标题建议写「片区 · 地点 · 改动」，例如 **泰山 · 7 栋 · 调整西入口台阶**。十区地图按标题里的片区名查找投稿。楼号拿不准就写地标，跨区改动用「五山」，例如「五山 · 骑行 · 调整过桥时的镜头」。
2. **在自己的分支上改。** [Fork 仓库](https://github.com/KevinYoung-Kw/scau-four-seasons/fork)，从最新的 `main` 建分支，一次集中改一个地点或功能。先看所在片区的地图和现有代码，别在原楼上再叠一栋。
3. **把分支推到自己的 Fork，向本仓库的 `main` [提 PR](https://github.com/KevinYoung-Kw/scau-four-seasons/compare)。** 还在做就选 **Create draft pull request**，写下希望大家帮忙看的地方。继续推同一分支就能更新。准备好后点 **Ready for review**，由维护者复核、合并。

<details>
<summary>第一次用 Git？以泰山 7 栋为例</summary>

先在 GitHub 上 Fork。把第一行的 YOUR_NAME 换成自己的 GitHub 用户名。分支名可以自取。

```sh
git clone https://github.com/YOUR_NAME/scau-four-seasons.git
cd scau-four-seasons
git switch -c taishan/dorm-07
```

[泰山 7 栋](docs/progress/districts/audit/taishan.md)在逐栋清单里是 `TS-019`，在[泰山分区](src/districts/taishan/)里是 `ts-dorm-07`。改完后，在仓库根目录用 Python 3.13 跑下面两条命令。它们检查局部网格和泰山区的测试，无需 Blender。

```sh
python3 -B src/districts/scene.py taishan
python3 -B src/districts/taishan/test_model.py
```

只添加自己改过的文件。下面假设改了模型和参考记录。

```sh
git add src/districts/taishan/model.py src/districts/taishan/evidence.md
git diff --cached --stat
python3 -I tools/ci/check_contributions.py
git commit -m "泰山 · 7 栋 · 调整西入口台阶"
git push -u origin taishan/dorm-07
```

回到自己的 Fork，点 **Compare & pull request**，确认左侧是 `KevinYoung-Kw/scau-four-seasons` 的 `main`。想让 GitHub 正确显示你的[代码贡献](https://docs.github.com/en/repositories/viewing-activity-and-data-for-your-repository/viewing-a-projects-contributors)，提交前确认 Git 使用了关联该账号的邮箱或 GitHub 提供的 noreply 地址。

</details>

### 交 Python 还是 Blender 工程

| 你手里的东西 | 怎么交 |
| --- | --- |
| Python 能完整生成的模型 | PR 里放生成脚本、必要输入和复现命令。生成的 `.blend` 留在本地。 |
| 在 Blender 里手工改过，脚本还原不了 | 把工程和有权分发的贴图放到[自己 Fork 的 Release](tools/release/USAGE.md)。在 PR 里交接入说明或导入脚本，附固定版本链接、所需底本、SHA-256、来源与许可。 |
| 只有效果图、视频或独立玩法 | 可以直接参加[五山作品展](#五山作品展)，无需合并代码。 |

**只看一栋楼**也能开始。在仓库根目录用 Blender 5.2.2 LTS 运行下方命令，直接从当前[地标脚本](src/campus/landmarks/landmarks.py)生成华南农业博物馆。换成 `geo` 看五号楼，`aud` 看红满堂。无需整校底本。

```sh
blender --factory-startup -P tools/preview_landmark.py -- exhibit
```

[单楼工具](tools/preview_landmark.py)保留校园平面坐标，地坪设为 0 米。接地和周边通行还要在整校副本里看。其他建筑和道路请查[分区接口](src/districts/CONTRACT.md)与[复建手册](docs/REBUILD.md)。

### 怎么验收

- **让别人看得出变化。** 写上参考来源和估算部分，附同机位前后图，新建模型可用参考链接和预览图。再换个角度看门窗、接缝和遮挡。改到路面时，从两个方向走或骑一次。
- **让别人跑得出来。** 写上版本、命令、机位和测试结果。还没测的地方直接列出来。三角面数用来说明性能开销，画面和通行效果要单独看。
- **合并和发布分开。** [自动检查](.github/workflows/contributions.yml)检查改动文件里的 Python 语法、JSON、分区入口与记录，拦截误传的工程、常见构建产物和疑似凭据文件名。[网页检查](.github/workflows/web-qa.yml)另测构建、几何和页面入口。维护者再看源码、[素材许可](README.md#使用与商用)和实际效果，安排整校试装、网页导出和发布。提交 PR 不会自动启动整校渲染或更新网站。
- **分区与单楼。** 在 [分区检查脚本](tools/ci/check_districts.py) 登记新入口。纯 Python 测试写入 `EXTRA_TESTS`，需要 Blender 的模型写入 `NESTED_MANUAL`，现有入口已经覆盖的子目录写入 `NESTED_COVERED`。见[分区结果说明](docs/MAINTAINERS.md#分区结果怎么看)。
- **综合体育馆。** 改到场馆（`tools/arena/`、`src/campus/arena/`、`web/source/web/src/arena/` 等 arena 路径）时，[网页检查](.github/workflows/web-qa.yml)会追加客户端打包一致性、内景图层灯光和校园侧步行路线（`walk-campus-check.mjs`）检查；[tools/arena/USAGE.md](tools/arena/USAGE.md) 里的 Blender 外壳、`walk-check.mjs`、`test-arena.mjs` 仍需本机按说明运行。
- **站点几何与步行。** 每次网页检查都会运行 `check.cjs` 和 `portal.cjs`。调整布局后，按[建筑接入说明](tools/site-geometry/README.md)更新 `site-*` 文件并实走。教三和华山的分区脚本会触发网页复测，单改 `models/xiyuan/` 不会。

## 用模型做点好玩的

[五号楼](README.md#五号楼)可以独立运行，[小黄和小蓝](models/)可以追加到自己的 Blender 场景。想做游戏也可以复用[网页渲染工具](tools/wushan-render/USAGE.md)，或从仓库的 [`web/`](web/README.md) 开始改校园网页版。

### 试着加一段自己的上课路

在 [Web 共建指南](web/CONTRIBUTING.md) 里，用三条命令就能从图书馆出发。想[新增一处起点](web/README.md#加一个骑行起点)，或改进骑行、光影、地图和加载体验，可以直接提 PR，附上复现路线和实测结果。

### 五山作品展

希望保留独立玩法或单独维护 Fork，可以[直接参展](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=showcase.yml)。贴一张图或一个链接，说说你做了什么。后续在同一条 Issue 里更新，浏览者就能看到作品的变化。

## 遇到问题

《游历五山》遇到问题时，请写明地点、怎么到达、视角和出错时的操作，附浏览器版本和截图，提交到[网页问题反馈表单](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=bug.yml)。

如果用的是旧版《五山来信》，可以按下面的步骤排查。

- **复制诊断信息。** 出错页面的操作区有「复制诊断信息」按钮，复制后粘贴到[网页问题反馈表单](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=bug.yml)。诊断信息列出构建版本、打开方式、浏览器大版本、视口、网络状态、可用功能和错误摘要。复制只在本机进行，不记录完整网址或本地路径。提交前请检查内容，删掉不想公开的部分。
- **网络不稳或想离线使用。** 下载[《五山来信》离线存档](https://kevinyoung-kw.github.io/scau-four-seasons/wushan-ride.zip)（约 62 MiB），解压后打开 `wushan-ride.html`。
- **提示浏览器不支持。** 提示无法使用 WebGL 2 或版本过旧时，换用新版 Chrome、Edge 或 Safari；微信 / QQ 内置浏览器可点右上角「在浏览器打开」。离线版同样需要 WebGL 2 和本地解压能力，无法绕过。

校园模型、建筑和店面的纠错请用[校园纠错表单](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=campus.yml)，不要混在网页故障里。
