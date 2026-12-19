# 五山共建，怎样看一份投稿

[给维护者的 AI Skill](../.agents/skills/wushan-maintain/SKILL.md) · [贡献指南](../CONTRIBUTING.md) · [Web 共建](../web/CONTRIBUTING.md) · [分区接口](../src/districts/CONTRACT.md) · [发布办法](../tools/release/USAGE.md)

**能说清改了什么、怎样看见、哪里还没测，就可以开始审。** 想改一栋楼、一段校道或一个玩法，都可以直接准备 PR。无需先认领，也不用先开 Issue。独立游戏和个人改编可以留在 Fork，欢迎到[五山作品展](showcase/README.md)分享。

## 给其他维护者的 AI Agent

仓库自带 [`$wushan-maintain`](../.agents/skills/wushan-maintain/SKILL.md)。在可信的仓库副本中使用。能发现仓库 Skill 的工具可直接调用，其他 Agent 可从 [AGENTS.md](../AGENTS.md) 读同一文件。无需作者的电脑、聊天记录或模型账号。

> 用 $wushan-maintain 只审我指定的投稿。先说值不值得合，再给出复现方法、证据和还缺什么。给我一页说明，先别动远端。

| 谁 | 交给下一位的内容 |
| --- | --- |
| 作者和自己的 Agent | 作者看过最后的差异，保留解决同一个问题的改动。写明目的、复现步骤、实测和待核项。可以先交草稿 |
| CI | 按文件范围跑可复现的检查，区分已测、未涉及和失败 |
| 维护者和自己的 Agent | 对着最新提交看证据，必要时自己复现，给出建议合入、需要修改或暂缓的理由 |
| 有权限的维护者 | 决定是否合入。发包、部署和整校渲染分别安排 |

请 Agent 找改进点，它就先交一份本地建议。多人或多个 Agent 讨论同一个问题，归到一份说明里。**没有得到相应授权时，Agent 不替人推送、开 PR、发评论、批准、合并或发布。** 要更新已有投稿，优先在原分支补改，先确认作者没有推来更新。

## 先看这四件事

1. **用户得到什么**　用一句话说清变化。标题可以写「泰山 · 7 栋 · 调整西入口台阶」或「五山 · 骑行 · 修正分享时刻」。
2. **从哪里复现**　写机位、地点、操作路线或最短命令。关联前一个 PR 时注明依赖，说明这次新增哪部分。
3. **证据够不够**　对照同一底本的前后差异，写明实测环境。没有跑过的项目标待测，截图和日志先去除隐私。
4. **有什么代价**　检查旧入口、其他片区、加载体积、依赖和许可。影响不清楚时，先缩小改动或请作者补证据。

**一份可读的审查示例**（虚构场景）

> **需要修改**。新入口从宿舍向外骑能通过，反向进门时前轮卡在台阶。
>
> 从西侧校道沿门廊中线慢骑进楼，比较修改前后的同一视角。分区生成通过，手机端未测。请补入口坡口和双向试骑结果，保留现有站点 ID。

## 自动检查管到哪里

在 PR 的 **Checks** 查看具体作业，进入本次 **Actions → 五山共建 → Summary** 看摘要。先核对投稿提交号。作者更新或目标分支变化后，旧结果只能作为对照。

| 触发场景 | 自动做什么 | 人再确认什么 |
| --- | --- | --- |
| 草稿 | 比较合并预览，只做静态检查 | 还缺哪些证据。转为待审会重跑 |
| 分区建模 | 按受影响的已登记入口生成模型并跑对应测试；Blender-only 嵌套贡献（教三、华山 12、13 栋、泰山 13 栋精装）标为“需人工”，未登记/未覆盖入口标为异常；核对网页网格 | 参考来源、估算、地坪、遮挡、同机位前后图和第二个角度 |
| Web、网页工具 | 四种页面构建、源码包复建、几何和碰撞样例、离线单文件 ≤100 MB 体积校验、Chromium 入口与错误状态 | 真实骑行、触屏手感、旧链接、断网和恢复后流量 |
| 综合体育馆（arena） | 改到 `tools/arena/**`、`src/campus/arena/**`、`web/source/web/src/arena*`、`arena-client.js`、`arena-*.gz`、`arena-*.json` 或 `pack_arena*.py` 时，随 Web 复测追加：客户端打包可复建且与提交一致、内景图层与灯光校验、校园侧步行路线 | 内景建模与 HD 外壳（Blender）、馆内浏览器实测、导览与练习效果 |
| 站点几何与步行（site-geometry） | 改到 `tools/site-geometry/**`（文档除外）、`web/source/web/site-*`、`web/source/web/src/site-walk.js` 或 `web/source/web/tools/check_contacts.cjs` 时，网页检查（`web-static`）运行 55 条站点路线与北门/门洞检查（该步骤对所有触发网页检查的改动都会运行） | 布局与生成器的 Blender/NumPy/Shapely 重算、`browser.py` 真实 WebGL 旅程、配准与素材许可 |
| 共建规则和工作流 | 规则自测，工作流变动按影响追加复测 | 权限有没有扩大，测试能否识别错误样例 |
| 合入 main | 对实际推送范围重新检查 | 记录合并提交和结果，决定何时发布 |

[五山共建](../.github/workflows/contributions.yml)支持手动复测。工作流用第一父提交比较文件差异，复测共建规则、已登记的分区入口和[网页](../.github/workflows/web-qa.yml)，包括场馆打包、图层灯光、校园步行、站点路线和门洞。请在本机补跑 `walk-check.mjs` 和浏览器里的 `test-arena.mjs`。自动检查不启动整校 Blender 渲染。视觉效果、素材许可和未验证的设备仍需人工确认。合并冲突、等待 Fork 运行授权和缺少本次运行结果都记为待核。

#### 分区结果怎么看

- 教三 `history/jiaosan`、华山 12、13 栋 `huashan/dorm_12_13`、泰山 13 栋精装 `taishan/shop_super62` 已在 [分区检查脚本](../tools/ci/check_districts.py) 的 `NESTED_MANUAL` 中登记。CI 没有 Blender，摘要会把这些模块列为「需人工」。例如，`shop_test.py` 没有读取泰山 13 栋的精装模型，仍需用 Blender 运行 `shop_verify.py` 或 `facade78/assemble.py`。
- 新增嵌套测试时，在 `EXTRA_TESTS` 中登记相对分区的路径，如 `nested/test.py`。测试文件存在且已从 `NESTED_MANUAL` 移除后，自动检查才会计入。若原有入口已覆盖整个子目录，可在 `NESTED_COVERED` 中登记并注明依据。
- 工作流用 `--all --base "$BASE"` 同时复核完整清单与本次变更。独立运行 `--all` 只查工作区，无法识别本次新改的进度记录。未登记的分区、未覆盖的嵌套模块、没有可运行入口或检查记录缺失都要处理。同区 Blender 投稿附带的 `status.json` 随该投稿人工复核。

## 本地怎样复核

在仓库根目录用 Python 3.13。先看范围，这两条命令只读取暂存区。

```sh
python3 -I tools/ci/review.py --staged
python3 -I tools/ci/check_contributions.py
```

检查已经提交的分支，先确认本地 `origin/main` 是要比较的版本。合并预览则使用它的第一父提交作为基线。下面的 `--list` 只列出分区计划。

```sh
base=$(git merge-base origin/main HEAD)
python3 -I tools/ci/review.py --base "$base" --head HEAD
python3 -I tools/ci/check_contributions.py --base "$base" --head HEAD
python3 -I tools/ci/check_districts.py --base "$base" --head HEAD --list
```

实际生成模型会运行投稿代码。先读差异，在无凭据的隔离环境检出待审提交，再去掉 `--list`。本地全量检查用 `python3 -I tools/ci/check_districts.py --all`。独立地标、手工模型或没有入口的分区，按[模块复建](REBUILD.md#按模块共建)验证。

改到综合体育馆时，CI 会在 Web 复测中追加 `node tools/arena/check-arena-layer.mjs`、`node tools/arena/walk-campus-check.mjs` 和打包一致性检查；本机可单独运行它们。需要 Blender 外壳或馆内浏览器实测时按 [tools/arena/USAGE.md](../tools/arena/USAGE.md) 准备；`walk-check.mjs`、`test-arena.mjs` 不在自动检查内。

网页检查的 `web-static` 会运行 `node tools/site-geometry/check.cjs` 与 `node tools/site-geometry/portal.cjs`（只要触发网页检查就执行；改到 `tools/site-geometry/**` 非文档、`web/source/web/site-*`、`web/source/web/src/site-walk.js`、`web/source/web/tools/check_contacts.cjs` 会确保触发）。只改 `models/xiyuan/**` 不触发网页检查。教三、华山的 `src/districts/` 建模脚本会触发分区和网页检查。网页检查使用已提交的模型包，改动单楼后要重新生成并替换 `site-*` 才能看到效果。布局/生成器的 Blender、NumPy、Shapely 重算和 `browser.py` 的真实 WebGL 旅程仍按 [tools/site-geometry/README.md](../tools/site-geometry/README.md) 在本机执行。

## 从源码到上线

- **模型**　Python 是生成步骤，`.blend` 是可编辑工程。脚本还需要对应输入和底本。可重建部分交脚本及必要数据。手工内容另附有权分发的工程、固定 Release、校验值和导入办法。片区试装与整校验收分开登记。
- **网页**　用当前代码运行 `python3 web/pack.py` 或 `python3 wushan.py web --checkout . --out 新目录`。改 Blender 后按[网格导出说明](../web/复建.md)更新相应网页数据。重新打包旧网格无法验证新模型。
- **交付**　在 Actions 的「五山共建」选择主分支手动运行，按需勾选「离线候选包」。检查通过后，可在该次运行的 Artifacts 下载离线网页、提交号和 SHA-256 清单，保留 3 天。发布要记录来源提交、校验值和上个可用版本。对外分别说明已合入、已发包和已上线，保留可回退的版本。CI 不持有部署密钥，不会自动修改站点。

## 更新游历五山的共建内容

[玩法指南](../game/README.md)中有投稿者和 Fork 的操作。普通 PR 只读检查，Game Preview 只提供下载和个人 Fork 部署。官网仍由维护者核对后从 `gh-pages` 发布，无需给投稿者仓库写权限或部署令牌。

1. 在可信的 `main` 版本审查新包及依赖。检查站点、署名、信息与隐私，对照 [Game Check](../.github/workflows/game-check.yml) 的结果。工作流或工具本身有变化时单独复核，避免把 PR 的脚本交给有发布权限的环境。合入后用最新干净 `main`，运行 `python3 -I tools/gamekit/build.py --check` 和 `python3 -I tools/gamekit/build.py --serve`。不加 `--example`。
2. 用独立的干净目录检出最新 `gh-pages`。在 `main` 根目录运行 `python3 -I tools/gamekit/stage.py --pages ../scau-pages`，把末尾路径换成该目录。工具核对两端公开分支、运行版清单和来源，始终从基准图重建所有已合入的共建包。只准备 `play.html` 和一个新版本地图文件，不会自动暂存、提交或推送。重复版本或基础引擎变化会停下提示。
3. 在该 Pages 目录启动本机 HTTP，检查首页、进入游戏、来源、路线、交互、手机与旧存档兼容性。换包会产生独立存档版本，需要先说明兼容结果。检查 `git status --short`，只暂存入口和工具列出的地图，保留旧资源。记录 `main` 版本与上一个 Pages 提交，确认授权后一并提交，正常推送 `gh-pages`。有并发变更时基于最新分支重新准备。核对部署结果及[公网入口](https://kevinyoung-kw.github.io/scau-four-seasons/play.html)。若需回退，复核并还原该次入口改动，保留已被浏览器引用的资源。
4. 更新引擎或整校底图时，先留一份可核验的纯基础发布版本，不能把已叠包的图作为新基准。运行 `python3 -I tools/gamekit/pin.py --source ../scau-pages` 生成 `game/runtime.lock.json` 和 `game/base.json`。复测现有包及示例，复核两个文件的差异再合入。随后按上述步骤叠加共建内容。不要把私有引擎工程、源映射或测试数据放入公开站点。
