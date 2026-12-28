# 给五山加玩法，先找能复用的部分

想让一位同学在球门边招呼玩家，先去看送餐和宿舍社团怎么对话。两边都要处理字幕、回应、鼠标释放和触屏。共用一处，以后调字号、修焦点、接字幕事件，所有使用者都能受益。

## 先决定什么随校园一起加载

判断一项改动放在哪里，可以先试着关掉这场活动。玩家骑车过桥、上下车、走进教室和与同伴交流时仍需要的部分，留给校园或引擎。活动自己的规则、装备、地图和界面交给选装 Mod。

| 一份投稿涉及的内容 | 校园和引擎共用 | 玩家选择启用 |
| --- | --- | --- |
| 清运和搭乘 | 清运车、普通桶、挂点、座位和物理拖挂 | 乘桶编队、急弯挑战和专属提示 |
| 人物动作和比赛 | 步态、受力、触碰判定、通用输入 | 行动目标、计分、专属道具和结算 |
| 载具与独立场景 | 驾乘、操控、灯光和地面支撑 | 专属载具、独立场地和玩法规则 |

有多个玩法用到物品管理时，共用一份物品记录。关掉其中一个，另一个仍然能打开它需要的物品。PR 里写清楚提供哪些能力、需要哪些依赖，以及关闭后道具、座位、按键和玩家进度分别归谁。保留原作者、模型来源和许可。

复测时先用未安装的客户端进校园，检查有没有多下载专属资源或出现额外按钮。再依次试启用、重进、使用中停用和重装。联机还要让一位没装的朋友加入，核对双方看到的状态、邀请与退出，并检查普通同乘和读档。

## 从玩家动作找到源码

| 想做的事 | 先看已有能力 | 新内容通常放哪里 |
| --- | --- | --- |
| 选地点、注册物件、手机发任务 | [实体和入口](../game/base.json) · [玩法包规范](../tools/gamekit/PACKS.md) · [跨包示例](../game/examples/air-duet.json) | [玩法包](../game/packs/) 内声明稳定 ID 与 `requires` |
| 给手机加应用或操作 | [任务与进度](../engine/docs/app-space.md#手机里的任务与进度) · [手机页面](../engine/src/ui/phone.ts) · [同行列表与分组](../engine/src/ui/nearby.ts) | 沿用桌面入口、标题、返回和选中行为。长列表共用滚动区，保留摇杆位置与手柄焦点 |
| 与角色交谈、选择分支 | [共用对话](../engine/src/ui/exchange.ts) · [校园人物](../engine/src/ui/community.ts) · [字幕通道](../engine/src/ui/subtitles.ts) | 写登场条件、说话人、台词和选项对应的命令。参见[六一场边对话](../engine/src/systems/football/dialogue.ts) |
| 给朋友发起一场联机活动 | [同行接入](../engine/docs/multiplayer.md#接入新活动) · [场地邀请](../engine/src/online/dialogue.ts) · [房间对局](../engine/src/online/room.ts) | 复用校园快捷栏、对白、摇杆与比分牌。邀请只展示一次，房内保留报名入口，结算由房间服务判定 |
| 球友从座位走到场上，再回原座 | [坐起与步行](../engine/src/systems/benchReturn.ts) · [单打入口](../engine/docs/badminton-singles.md) · [中途取消与读档](../engine/tests/bench-return.test.ts) | 在地图登记座位、场心和球友，按实际位置推进对局阶段 |
| 导航至多层场馆 | [路线](../engine/src/systems/route.ts) · [到门厅后上楼](../engine/content/packs/campus.shuttles.json) | 在楼层锚点的 `transfer` 里登记入口和操作名，校验门厅与终点 |
| 运营车辆、路边叫车、选站 | [线路](../engine/src/systems/shuttleLines.ts) · [调度](../engine/src/systems/shuttleCall.ts) · [乘客](../engine/src/systems/shuttleFoot.ts) | [先在已有线路上复测上下车](../engine/docs/zijing-loop.md)，沿道路检查净空 |
| 物品上手、放进车筐、坐下 | [抓取](../engine/src/systems/grip.ts) · [运输](../engine/src/systems/freight.ts) · [上下车和坐起](../engine/src/systems/transfer.ts) | 先定义物体的抓点、容积、支撑面和座位，沿用物理实体与占用关系 |
| 新增输入、进球或其他判定 | [输入](../engine/src/app/input.ts) · [命令](../engine/src/kernel/protocol.ts) · [事件](../engine/src/kernel/catalog.ts) · [回放](../engine/src/kernel/replay.ts) | 在模拟里判定，画面、音效和任务订阅同一结果。设备按键留在客户端 |
| 复用校园模型、树木、铺装或传送底图 | [校园美术库](../engine/docs/campus-art.md) · [文件登记表](../engine/docs/art-inventory.md) · [地表装配](../engine/docs/map-assembly.md) | 按文件或地点查宿主与来源。独立工程查[共建工程索引](../engine/docs/campus-art.md#共建工程与装配版本)。旧资产退场时核对所有使用位置和替代分区 |
| 换造型、导入模型或替换建筑 | [人物](../engine/docs/character-models.md) · [分区规范](../src/districts/CONTRACT.md) · [模型回装](../.agents/skills/wushan-site-edit/SKILL.md) | 尽量沿用骨架、挂点、坐标、来源 ID 与原有加载路径 |

表中的 TypeScript 能力供引擎源码开发使用。外部 JSON 包可用的命令和事件以[玩法校验器](../tools/gamekit/packs.py)为准，例如用 JSON 调用 NPC 问答的需求在 [#39](https://github.com/KevinYoung-Kw/scau-wushan/issues/39) 跟踪。

拿六一运动场举例，[场地与队员](../engine/content/packs/campus.football.json)由地图数据声明。球门口的约球和送餐共用对话选项，球场借用物品抓取与载运，五人制自己的规则放进[足球系统](../engine/src/systems/football/)。[用法与复测](../engine/docs/football.md)包括键盘、触控、无画面测试和 Agent 命令。

## 做一次小改动

1. **找一个最接近的例子。** 在仓库根目录查地点和示例。再跟着命令查运行时与测试。
   ```sh
   python3 -I tools/gamekit/new.py --list garden
   git grep -n 'seat.occupied' -- game/examples engine/src engine/tests
   ```
2. **先试现有入口。** 只换地点、人物或文案，就改数据。需要新行为时，把共用的部分补在原系统里，让现有玩法也能使用。相似的外观未必需要相同的规则，例如篮球和足球可以共用弹球物理，各自保留得分判定。
3. **复测新旧场景。** 换一套设备操作，再试取消、离开、读档或移除玩法包。源码改动用本分支构建。把复用了什么、哪里仍有差异写进 PR，方便下一位作者沿用。

## 找不到合适的能力

先[查已有 Issue](https://github.com/KevinYoung-Kw/scau-wushan/issues?q=is%3Aissue)。相同需求在原帖补充。有新的共用能力缺口，请[提引擎特性 Issue](https://github.com/KevinYoung-Kw/scau-wushan/issues/new?template=engine.yml)，写出场景、现有做法卡在哪、如何验证。暂时只想试玩法，可以在自己的 Fork 做实验并关联讨论。已有接口够用时直接提 PR。

[返回贡献指南](../CONTRIBUTING.md) · [从源码启动](../engine/README.md) · [开发玩法包](../game/README.md)
