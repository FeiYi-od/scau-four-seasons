---
name: wushan-game-pack
description: 在华农四季数字校园的公开五山引擎运行版里开发、调试和审查 JSON 玩法包。适合添加座椅、地点、区域、导航、活动、手机入口、事件或计数，也可指导独立 Fork 预览和 PR 投稿。建筑模型用 wushan-site-edit，底层物理与渲染在引擎源码仓库开发。
---

# 五山引擎玩法共建

先读[开发指南](../../../game/README.md)和[数据格式](../../../tools/gamekit/PACKS.md)。在可信的仓库根目录工作，了解已有改动和目标地点。使用安装此 Skill 的可信工作树里的构建器，审查外部投稿时只导入数据包。

1. 选一个能亲自操作验证的小目标。查 [base.json](../../../game/base.json) 的 `gamekit.names` 和已合入的包，找可以复用的地点、实体 ID 与所属包。人物、区域、事件、应用按钮分别有独立 ID。
2. 在 `game/packs/` 创建独立文件。可从[长椅](../../../game/examples/plaza-rest.json)复制，替换所有本包前缀及信号，再换位置和标题。把外部依赖放进 `requires`。坐点和碰撞用米，先核对地面与前方落脚处。避免把演出写成强制行为，让人能自由抵达、离开。
3. 运行 `python3 -I tools/gamekit/build.py --check`，按文件、JSON 指针或 ID 修正报错。用 `python3 -I tools/gamekit/build.py --serve` 走一遍。只跑原始演示时才额外加 `--example`。服务仅绑定本机，改数据后重启。
4. 在浏览器检查 `window.wushan.inspect(id)` 的来源与引用、`window.wushan.events().events` 的因果顺序。站在区域内外看手机入口，实际走近、绕开、重复触发、退出。核对桌面与触屏，不把静态通过当成可通行。要预演运行时变化，打开游戏内手机暂停，按指南用 `author.status → preview → commit → rollback`，记录恢复结果。
5. 只提交可复建的包与必要说明。写清地点、操作、预期事件和未测项。不要提交 `_site`、缓存、密钥或本机路径。预览包可由自己的 Fork 生成，发布到该 Fork 的 Pages 需在默认分支主动选择发布。向上游提 PR 后由维护者复测、发布官网。

不改压缩脚本、底图索引或线上文件。若缺少组件，给出实际点位、预期能力和最短复现。涉及模型另走[局部建模](../wushan-site-edit/SKILL.md)。
