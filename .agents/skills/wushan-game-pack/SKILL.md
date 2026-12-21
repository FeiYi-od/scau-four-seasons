---
name: wushan-game-pack
description: 在五山开源引擎里开发、调试和审查 JSON 玩法包。适合地点、座椅、球和箱子、区域、导航、手机入口、事件、计数或五山足迹成就。支持同仓扩展物理与渲染、Fork 预览和 PR 投稿。建筑模型用 wushan-site-edit。
---

# 五山引擎玩法共建

先查[共用能力](../../../docs/REUSE.md)。能用原实体、对话、输入和事件就沿用。分别确认引擎支持与 JSON 校验器开放范围。缺接口时先查 Issue，再按[特性模板](../../../.github/ISSUE_TEMPLATE/engine.yml)整理缺口，获授权后提 Issue。

先读[开发指南](../../../game/README.md)和[数据格式](../../../tools/gamekit/PACKS.md)。在可信的仓库根目录工作，了解已有改动和目标地点。使用安装此 Skill 的可信工作树里的构建器，审查外部投稿时只导入数据包。

1. 选一个能亲自操作验证的小目标。查 [base.json](../../../game/base.json) 的 `gamekit.names` 和已合入的包，找可以复用的地点、实体 ID 与所属包。人物、区域、事件、应用按钮分别有独立 ID。
2. 用 `python3 -I tools/gamekit/new.py --list garden` 查候选地点，或执行 `python3 -I tools/gamekit/new.py --id my.walk --title 亭边小坐 --place garden.zone.pavilion --place garden.seat.1 --preview` 检查例子。确认目标后用自己的 ID 和地点，去掉 `--preview` 生成文件。也可改写[长椅示例](../../../game/examples/plaza-rest.json)，替换本包前缀、依赖和标题，核对米制坐标、朝向和落脚空间。
3. 跑 `python3 -I tools/gamekit/build.py --check`。固定运行版支持所用字段时用 `--serve`。测试足迹或本分支源码时先执行 `npm --prefix engine ci`，再用 `--source --serve` 联调。服务仅绑定本机，保存后重启。只选演示时才加 `--example`。
4. 在浏览器检查 `window.wushan.inspect(id)` 的来源与引用、`window.wushan.events().events` 的因果顺序。站在区域内外看手机入口，实际走近、绕开、重复触发、退出。核对桌面与触屏，不把静态通过当成可通行。要预演运行时变化，在游戏手机进入「进度」并确认 `window.wushan.author.status().paused` 为 `true`，按指南用 `author.status → preview → commit → rollback`，记录恢复结果。
5. 只提交可复建的包与必要说明。按[玩法声明](../../../CONTRIBUTING.md#玩法声明)填写 PR，注明预期事件、实测和未测项。不要提交 `_site`、缓存、密钥或本机路径。预览包可由自己的 Fork 生成，发布到该 Fork 的 Pages 需在默认分支主动选择发布。上游审查与接入统一走 [wushan-maintain](../wushan-maintain/SKILL.md#逐项接入声明的玩法)。

添加成就先看[五山足迹](../../../game/FOOTPRINTS.md)和[成就字段](../../../tools/gamekit/PACKS.md#成就字段)。用 `--footprints --check` 和 `--source --footprints --serve` 试「树梢来信」，测试自己的包时去掉 `--footprints`。按 `milestones[].on` 监听实际结果，核对依赖与主客体，别把内置 `proof` 写进共建包。用真人操作复测未达标、达标、重复和读档，比较 `window.wushan.footprints()` 与事件来源。隐藏项解锁前查线索，解锁后查 ID 和首次获得时间。Agent 命令、调试和回放不能代替玩家获奖验证。

处理跨包事件时，先跑 `python3 -I tools/gamekit/build.py --duet --check`，再以 `--duet --serve` 试两个作者的飞索示例。改示例时把两个 JSON 复制到 `game/packs/` 并去掉 `--duet`。发布者用本包前缀，订阅者在 `requires` 直接声明来源。查看实际挂稳、落地与成绩变化的因果链，验证只挂一手、两手交替但未同时挂稳、两手同时挂稳三种情况。改变加载顺序也应通过，移除依赖应明确报错。保留自由操作，只有选择活动才计任务次数。

跨系统活动可用 `--errand` 试「顺路带球」。先检查主客体方向和实体所属包。用 `holding`、`inBasket`、`inside`、`riding` 观察真实结果。至少复测持球上车与空车、主动取回与颠出筐，验证不会复制物体。不要用瞬移、自动拿球或强制停车代替这些输入。

新增物件时先试 `--props --check` 和 `--props --serve`。用 `game/examples/courier.json` 建立物件与动作信号，`observer.json` 订阅信号并做应用。检查支撑面所属包、米制全尺寸与中心、手持距离、表面材质和质量。检查普通放下、主动抛出和触地反弹三种事件，沿 `cause` 回查，别把同一抛的多次触地当成多次出手。完整构建复查物件、座位和出生点冲突。用组合后的示例做一次键鼠和触屏实测，确保拾取目标可见、移动不受挤压。去掉 `--props` 后仍可漫游。

球和物体可作为 `zone.entered`、`zone.exited`、`zone.settled` 的主体。复测空手、持物经过、放下、从另一方向进入和停稳。判断完整过线、触球冲量等新机制时，直接在同仓 [引擎](../../../engine/README.md) 的内核、命令和事件目录扩展。补[最小回归](../../../engine/tests/contributions.test.ts)、[公开包校验器](../../../tools/gamekit/packs.py)与示例。区分区域触发和完整的得分判定。不要手改已发布文件或固定索引。放置物件或选活动落点时，若道路和楼层重叠，先按[地形与通行](../wushan-terrain/SKILL.md)确认支撑的宿主和高度。涉及模型另读[局部建模](../wushan-site-edit/SKILL.md)。
