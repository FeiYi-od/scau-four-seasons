# 在工坊遇见陈晓禾

[第一个提案](examples/authoring/classmate.json)新增一位同学、一个碰面点和一条对话计数规则。她会在附近散步。按 E 时，她停下来回答，片刻后再继续走。整个示例只写独立包 `workshop.classmate`，可在工程副本中运行。

## 创建并进游戏

在 `engine/` 安装依赖后运行。先确认包名和事务 ID 都未使用。每个新事务需要唯一的 `id`，重做练习时按需更换。

```sh
run=$(mktemp -d)
npm run -s agent -- workshop preview < docs/examples/authoring/classmate.json > "$run/add.json"
node -e 'const d=JSON.parse(require("node:fs").readFileSync(0,"utf8")).data; console.log(d.impact.placements,d.history.events.filter(e=>e.subject?.startsWith("classmate.")))' < "$run/add.json"
```

预演在隔离的世界里执行一次 `travel` 和一次 `use`。检查 `impact.placements`，三段路包含最后的返程。用 `history.events` 中的 `cause` 回看谁触发了反应。此例中 `resident.replied` 同时触发 `resident.intent` 的 `reply` 和计数规则的 `state.changed`。提案还断言 `classmate.chats` 恰好加到 1。

```sh
npm run -s agent -- workshop commit < "$run/add.json" > "$run/created.json"
npm run -s agent -- workshop inspect classmate.chen
npm run -s agent -- workshop portraits classmate.chen
npm run -s build -- --map=workshop --no-cast
```

用浏览器打开 `dist/worlds/workshop/五山引擎.html`，在地址末尾加 `#classmate.corner` 并刷新。看到陈晓禾后按 E，或在触屏上点交谈。工坊默认出生点旁边有球，在那里按 E 会先捡球。需要从程序发问时，靠近后可用 `{"type":"talk","id":"classmate.chen"}`。距离和遮挡检查照常生效。

游戏中可在控制台临时试造型，逐行执行。也可通过[同学编辑命令](portraits.md)在存档副本里试改。

```js
wushan.portraits.apply("classmate.chen", {style:"bob", height:171})
wushan.portraits.undo("classmate.chen")
```

## 修改、检查并撤回

[第二个提案](examples/authoring/classmate-edit.json)保留身份，改成球场穿搭、短发、新回应和一段往返路线。预演实际发出 `talk`，再等到她出发并迈步。

```sh
npm run -s agent -- workshop preview < docs/examples/authoring/classmate-edit.json > "$run/edit.json"
npm run -s agent -- workshop commit < "$run/edit.json" > "$run/edited.json"
npm run -s build -- --map=workshop --no-cast
```

重新打开构建结果即可查看。要原样撤回本次练习，按提交的逆序执行。后续已有其他作者提交时，请用[选择性撤回](inverse.md)。

```sh
npm run -s agent -- workshop rollback < "$run/edited.json"
npm run -s agent -- workshop rollback < "$run/created.json"
npm run -s build -- --map=workshop --no-cast
```

更改角色名单、路线或作者预设会改变模拟兼容凭据。保留原存档和原包，回放使用原版本。游戏内个人外观覆盖随存档保存，可用 `wushan.portraits.reset("classmate.chen")` 恢复作者设定。

## 自己编写一个人

- 先用 `inspect` 或 `context` 查 `source`、`usedBy` 和 `allowedEdits`。在自己的命名空间下取全图唯一 ID，声明跨包依赖。普通同学可新增、移动、完整替换和删除。剧情、会面点、活动、送餐或器材已绑定的同学保留 `portrait` 外观编辑。生成数据仍由原作者维护。
- `p` 是脚底的世界坐标，单位为米。用 `space` 或 `probe` 核对落脚面。按地面高度加 0.014 米放置，`yaw` 使用弧度。使用 `resident`，由引擎生成专用碰撞体。要在独立小地图上启用捏脸，填写 `resident.appearance` 中的预设和身高，构建时会自动带入头模。
- `resident.walk` 是最多 12 个绝对脚底坐标，最后自动回到 `p`。预演检查支撑并扫过各段净空。遇到 `resident-path-blocked` 时按从 0 开始的 `segment`、`point`、`blockedBy` 与 `source` 调整转角。移动物件和行人在运行时另行交互。
- `{"op":"move","id":"classmate.chen","p":[1.9,0.114,-6.9],"yaw":0.3}` 平移原路线，`yaw` 只改起始朝向。用 `replace` 提交完整一行可重画路线、改穿搭与台词。仅改脸用 `portrait`。规则可以观察同学的事件。删除角色前需解除引用，同一提案可同时删除相应规则。
- `lines` 按交谈次数轮换。可用 `resident.replied` 的 `where.line` 匹配从 0 开始的台词序号，或按 `resident.intent` 的 `where.reason` 查询决定原因。散步会在交谈和避让时暂停，玩家远离 48 米后停止模拟。这里支持局部散步和已注册的动作、事件及规则效果。按钟点排班、自定义动画和任意事件脚本尚未开放。需要分支问答时使用现有 `actions[].story`。
