---
name: wushan-item
description: 在五山引擎源码仓用 JSON 新增或调试可手持的普通道具、握点与换手、双持配对、device.used 事件和可移植活动，验证 Agent 预演及撤销。用于引擎内 Pack 与 Addon，公开站点的 game/packs 共建格式另有约束。
---

# 五山手持道具

先按[复用指南](../../../../docs/REUSE.md)找相似道具的抓点和交互。缺少共用行为时，查找或提交引擎特性 Issue。

先分清对象和玩法。只需拿放的箱子用普通 `grip`。需要主动使用、独立使用次数或换手的道具用 `grip.tool="prop"`。让活动监听真实发生的事件。给普通道具取一个名称不会自动获得拍照、照明、发声或新动画。

## 先跑通一对实物

[双色节奏棒](assets/duet.json) 是一份可直接交给 Agent 的集成请求。请先在 `engine/` 执行 `npm ci`，下列命令也在这里运行。

```sh
npm run -s agent -- workshop integrate < .agents/skills/wushan-item/assets/duet.json
node --import tsx --test tests/author-item.test.ts
```

第一条仅在内存里合成候选地图，查 `data.checks[0]` 中的证据、断言和回放。第二条还验证错误绑定、中断、单手放下、保存关系与撤销。示例按左青右橙完成一轮，`duet.rounds` 加一，发出 `custom.duet.finished`。

要新增内容，沿用这份请求的结构。先查 `npm run -s agent -- <地图> discover`，根据目标地图调整 ID、落点、依赖与验收命令。若要落盘，按下表分别保存三个对象，先排查重名。一个集成请求可以验证三份文件，单包编辑事务只能写一个包。

| 请求里的对象 | 示例安装位置 | 职责 |
| --- | --- | --- |
| `changes[0].package` | `content/packs/workshop.beats.json` | 地图名、真实实体、碰撞、握点与外观 |
| `changes[1].addon` | `content/addons/duet.json` | 可跨图复用的端口、活动、规则和手机应用 |
| `changes[1].mount` | `content/installs/workshop.duet.json` | 把端口绑到具体实体，`requires` 声明实体所在的包 |

`addon.content` 不接收实体。用完整字符串 `"$first"` 引用端口。能拿起用 `grip`，需触发普通道具事件用 `tool.prop`，需两件可配对的普通道具用两个 `pair.prop` 并绑定不同 ID。安装后原请求会尝试重复安装，可把 `checks[0]` 去掉 `id` 后送给 `npm run -s agent -- workshop verify` 单独复测。

## 调整拿法

- **必填**　实体填 `id/name/p`，`body` 为 `dynamic` 的 `box`，`size` 是米制全长。给 `grip` 填正数 `reach`、`tool: "prop"` 和 `sockets.right`。普通道具不能同时声明座位、运球或装填。可见原型用 `view.kind="box"` 和颜色，`prop` 是行为名。
- **握点**　`p` 相对刚体中心，`fingers` 从腕部指向指根，`back` 指向手背外侧，两个方向独立且非零。`shape="wrap"` 适合握棒，`radius` 可选。用 `trigger` 或 `shutter` 时须给可触及的 `button`。握点与按钮都在盒内。
- **可选**　单件需要两手支撑时给 `sockets.left`，长款 `handling.stance="long"` 必须有左手支撑。两件独立持有时两件均用单手握点并设 `handling.paired=true`，左持自动镜像。用 `handling.carry/sight` 调整站立平视时放低与举起的物体中心，坐标相对玩家脚下，+Y 向上、−Z 向前。详见 [schema](../../../src/content/schema.ts) 与 [握点校验](../../../src/systems/palmSockets.ts)。
- **取物**　验证地面摆放时从附近 `grab` 青棒，等取物结束后 `swap`，交接完再 `grab` 橙棒。示例要求两次 `grip.taken`、零次 `item.served`。验证直接装备时可用 `equip` 指定 `hand`，同时传 `partner` 可一次配齐。装备可调取远处道具，不能凭此证明玩家走得到。
- **使用**　用 `activate` 指定 `hand`，省略时双持会轮换可用手。`device.triggered` 表示已按下，`device.used` 才算成功。后者的 `subject` 为 `player`、`target` 为道具 ID，`data.hand/index/at` 记录哪只手、第几次和实际位置。中断检查 `device.interrupted`。等待时长以事件和关系为准，示例 tick 数只针对这次预演。

## 查错和撤销

已安装时用 `context` 查 `source`、`uses`、`usedBy` 与 `writeTarget`，用 `inspect` 核对实体定义或模板的安装来源。重新绑定改安装文件，改玩法找模板。

```sh
printf '%s\n' '{"schema":1,"capability":"pair.prop"}' | npm run -s agent -- workshop context
npm run -s agent -- workshop inspect beats.mint
npm run -s agent -- workshop inspect duet.round
node -e 'const {id,...trial}=require("./.agents/skills/wushan-item/assets/duet.json").checks[0]; console.log(JSON.stringify(trial))' | npm run -s agent -- workshop verify
```

实机用 `window.wushan.equipment()` 查询 `held/side/hands/partner/uses/pending`，用 `events`、`trace` 查使用因果。`paired` 表示支持配对，实际同持另一件时才有 `partner`。`actor.held` 只记录主件。

- **运行态**　取 `window.wushan.author.status().base`，连同 `schema: 1`、作者和 `checks[0]` 交给 `author.preview`。检查预演返回的 `history` 和 `changes`。暂停且状态未变时才可 `author.commit(preview)`，用返回的凭据 `author.rollback(receipt)`。预演事件不会重新广播到实时事件流。
- **内容文件**　单包改动走 [作者工作流](../../../docs/authoring.md)，先 `preview`，核对后交 `plan`，保留 `receipt` 用于回滚。版本冲突时重新读取，同一实体有竞争编辑时核对差异。两个层次的凭据互不通用。[可执行测试](../../../tests/author-item.test.ts) 展示两条完整路径。
