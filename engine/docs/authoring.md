# 人和 Agent 共同修改世界

进入 `engine/`，先运行 `npm ci`。以下命令都在这个目录执行，标准输入和标准输出使用 JSON。成功返回 `{ok:true,data}`，错误返回 `{ok:false,error,detail?,issues?}` 并以非零状态退出。工具不会执行贡献者提供的脚本。

## 初次接手一张地图

```sh
npm run -s agent -- discover
npm run -s agent -- schema
npm run -s agent -- workshop discover
npm run -s agent -- workshop actor
echo '{"schema":1,"capability":"seat","around":{"center":"player","radius":10}}' | npm run -s agent -- workshop context
npm run -s agent -- workshop environment
```

第一条列出地图、工具和可安装模板，即使还没装地图也可以调用。第二条提供输入的 JSON Schema。只需一个格式时可用 `npm run -s agent -- schema --only=space`。目录的 `arguments` 说明哪一项跟在命令之后，`stdin` 指向输入格式或上一步的输出。后续命令用发现的地图 ID 替代 `workshop`。地图目录包括版本、存档兼容凭据、能力数量、可用命令、事件字段、包来源、依赖双方、模板端口、状态键和信号的读写方。通过 `context` 按 `id`、`pack`、`kind`、`query`、`writable`、`capability` 筛选。空间范围的中心可用 `player`、实体 ID、槽位 ID 或三维坐标。响应含 `source`、`parent`、`uses` 和 `usedBy`。可编辑对象的 `writeTarget` 指向所属实体或应用，不能直接修改时看 `restriction`。把 `next` 放入相同查询的 `cursor` 翻页。世界或过滤条件改变后重新查询。

若要安装跨图玩法，先读取 `content/addons` 中模板声明的 `ports`，按每个端口所需能力找对象，再把对应 ID 填进 `content/installs` 的 `bindings`，将对象所属的包列进 `requires`。模板、绑定和最终运行对象均可追溯。生成的安装包回到原模板或绑定文件编辑。验收见[陌生地图接入测试](../tests/authoring-integration.test.ts)，其中一张没有校园数据的小地图仅靠能力发现就装入了漫游手册并完成活动。

在物理工坊[创建一位能交谈和散步的同学](authoring-residents.md)，可用两个独立提案练习站位、回应、换装与撤回。需要捏脸、调整身高或撤回单个 NPC 的改动时，参见[编辑同学的身高与长相](portraits.md)。

## 接手空项目

如果要从玩家动作接到物理反馈，再由另一位作者接收结果，可先运行[双作者潮池采样验收](event-author.md)。其中包含角色落地、箱子碰撞和静置、涉水脚步、潜水、断点续验与跨包来源查询。

[观潮台](examples/authoring/haven.json)是一张完全由 JSON 定义的小地图，只需通用人物资源，无需 Blender 或已有场馆。下列验收会新建临时目录，安装依赖，先在没有地图时通过类型检查，再通过上面的目录发现样例。已有项目和内容保持原样。

```sh
node scripts/qa/new-world.mjs
```

本机 npm 缓存齐全时可加 `--offline-install`。默认仅在 `local/new-world/run-*/` 保存报告和命令日志，加 `--keep` 可保留可玩的 `project/dist/五山引擎.html`。需要 Chromium，浏览器设置见[构建验收](bundles.md)。脚本从玩家附近按能力找坐席和出发点，预演并安装漫游手册。另一位作者加一条访客计数规则，提交、回放和撤销后再跑 CI。最后在断网的普通 WebGL 页面按 P、点击活动、按两次 E，确认手机调用、入座、起身与活动完成。

移植自己的地图时，取 `discover.data.project` 给出的路径格式和 `schema.data.pack`。基础包保存为 `content/packs/<包 ID>.json`，每张图恰有一个包声明 `spawn`，坐标为脚底位置。基础包中承托出生点的固定盒体可以直接作为最底层台面。CI 仍检查重叠、落点、座位和其他物件的支撑。像样例中宽 14 米的台面超出小道具的编辑范围，应在地图源文件修改。

```sh
npm run -s agent -- haven discover
echo '{"op":"describe","point":[0,0,1.1]}' | npm run -s agent -- haven space
echo '{"op":"resolve","target":{"id":"cove.chair"}}' | npm run -s agent -- haven space
npm run -s agent -- ci
npm run build -- --map=haven
```

以上示例在保留的临时项目内执行。实际项目用 `inspect <出生点 ID>` 读坐标，用 `context` 找目标。通过 `space` 查看候选位置的支撑和接近方向，再用 `run` 或 `integrate` 验证实际操作。模板的 `source` 指向源 JSON，`ports` 声明所需能力，`installed` 列出当前查询范围内的安装地图。

## 完整试做

下列命令会创建一个工坊扩展包，在当前本地工作区验收并撤销它。每次正式提交使用新的事务 `id`，避免意外重放历史写入。示例中的 `reading.first` 在同一工作区只可提交一次。

```sh
mkdir -p local/review
npm run -s agent -- workshop schema > local/review/schema.json
npm run -s agent -- workshop inspect workshop.bench.left
echo '{"p":[4.12,0.1,-13.5],"radius":3}' | npm run -s agent -- workshop probe
npm run -s agent -- workshop preview < docs/examples/authoring/reading.json > local/review/plan.json
npm run -s agent -- workshop commit < local/review/plan.json > local/review/receipt.json
npm run -s agent -- workshop replay < local/review/plan.json
npm run -s agent -- workshop history reading.first
npm run -s agent -- workshop rollback < local/review/receipt.json
```

[休息角](examples/authoring/reading.json)给工坊增加一张双人座椅、一个传送点、一项活动和一条计数规则。预演通过实际玩家命令完成 284 步验收，依次检查入座、活动完成、计数和起身。审阅 `data.impact` 的来源、依赖和成本，再核对 `history.events` 与 `recording`。需要在游戏中体验时，在提交后、撤销前运行 `npm run build && npm start`，进入工坊。撤销后重新构建可更新浏览器版本。

另有两份独立练习。用 `campus preview` 读取[固定器材凳](examples/authoring/freight.json)，观察动态刚体和座位数各减少一个。用 `workshop preview` 读取[重叠反例](examples/authoring/conflict.json)，核对 `space-conflict` 返回阻挡物 `workshop.bench` 与 JSON 来源。预演不会写文件。

## 提案 v1

- `schema` 命令返回 JSON Schema、普通玩家命令与限额。每个提案写明 `schema:1`、地图 `map`、目标包 `pack`、事务 `id`、`author` 和最多 64 项 `edits`。传入 `version` 可要求严格基线。新包附 `create:{title,requires}`。跨包引用必须声明依赖。
- `add`、`replace` 使用 `section` 和完整的 `value`，`remove` 使用 `section` 和 `id`。支持 `entities`、`rules`、`actions`、`paths`、`apps`。物件可用 `move`、`physics`、`seat.add`、`seat.replace`、`seat.remove` 局部修改。座位的 `id` 指宿主，局部键由 `slot.id` 或 `slotId` 给出。
- 通过 `inspect` 查看 `source`、`references` 和 `authoring.writable`。生成数据、GLB 节点和基础碰撞由源模型维护。可编辑物件采用内置原型，米制，Y 向上，角度用弧度。单轴尺寸介于 0.08 与 10 米，抓取距离至多 3 米。座位以宿主局部坐标指定接触中心和面向。
- 可选 `budget` 限制整张地图的 `dynamic` 动态刚体、`props` 原型物件、`slots` 座位以及每步 `zonePairs` 区域配对次数。这些是静态计数，帧率和实际加载时间需另外实测。
- 可选 `verify` 接受 `steps`、`expect`、`assertions`。省略时模拟 3 步。单个步骤使用 `cmd` 或[同一时刻的 `cmds` 数组](assertions.md#同一物理步内的输入)。每次最多 128 个步骤、合计 128 条命令、1,800 个物理步、1,024 条事实、32 项存在性检查和 16 项[次数、顺序、因果或结束状态断言](assertions.md)。非预期的拒绝、缺少预期事件、无效存档或规则超限都会使提案失败。

## 交接与回滚

一个事务只替换一个 `content/packs/<pack>.json`。提交时持工作区写锁，重新编译、检查 Rapier 净空与规则、运行验收并比对地图版本、源文件字节摘要和预演结果。遇到 `version-conflict` 或 `source-conflict` 时，执行以下命令并重新审阅输出。

```sh
npm run -s agent -- workshop rebase < local/review/plan.json > local/review/rebased.json
```

不同目标可以重新预演，同一物件及其所有座位共用一个冲突单元。`target-conflict` 需要两位作者对照最新定义重新拟稿。合并时将内容包和验收用例交给 Git。摘要校验只发现变化，作者名由提案填写，身份与权限依赖代码托管平台。工作区写锁只协调使用同一协议的进程。

收据及原始文件保存在 Git 忽略的 `local/authoring/`。可把 `history <id>` 的输出直接交给 `rollback`。它要求提交后的地图版本和文件字节都未变化，能恢复全部字节或移除该事务创建的新包。多人已继续提交时，可用 [inverse 选择性撤回](inverse.md) 保留后续作者的独立改动。进程异常退出时先检查 `write.lock` 的进程与日志中的 `preparing` 或 `reverting` 状态，保留恢复副本再处理。

## 多作者合并前检查

```sh
npm run -s agent -- workshop integrate < docs/examples/authoring/cooperate.json
echo '{"schema":1,"disabled":["roam"]}' | npm run -s agent -- workshop integrate
```

[双作者样例](examples/authoring/cooperate.json)中，一位作者提供天气观测活动和计数规则，另一位作者提供手机入口。两者在同一模拟里完成四次普通手机操作。即使提交顺序颠倒，工具也会先处理依赖，再给出同一候选版本。查看 `order` 的包顺序和作者、`impact` 的版本与资源差异、`checks[].evidence` 的因果链及 `recording`。每项验收在全新世界里运行并独立回放，快照与事件必须一致。

- `integrate` 全程只读。输入写 `schema:1`，可用 `base` 固定当前版本，用 `expected` 固定预期结果。可在 `changes` 中混用提案、已审阅的 `data.plan`、含完整新包的 `{schema,id,author,package}`，或含模板与绑定的 `{schema,id,author,addon,mount}`。用 `disabled` 预演卸载，`checks` 是带独立 `id` 的验收脚本。
- 同一 ID 或同一宿主的并行写入会被拒绝。合并检查还覆盖跨包引用、能力绑定、已有状态或信号失去提供方、相同条件写入相反状态、未加保护的信号循环、物件重叠、座位可达和落点净空。空间检查覆盖手写包的内置物件和锚点。Blender 整体建筑、任意运动轨迹、真实帧时仍需专项测试。
- 每批最多 16 份变更、256 个编辑操作、8 项额外验收和 7200 个模拟步。单图主动检查至多 1024 个可编辑的物件及锚点。超过限制会明确失败。问题可从 `issues[].code`、`id`、`related`、`authors`、`sources`、`files` 或 `detail` 定位。
- 在隔离分支按 `order` 从依赖方的上游开始逐包执行 `preview` 与 `commit`，完整包与模板按源码文件交给 Git。保留每次收据。把合并结果的 `version` 交给 `expected`，在实际检出的候选分支上重新验收。单次本地提交的原子边界是一份内容包。多个文件由 Git 合并与回退，同一工作区可按逆序执行 `rollback`，或单独预演 `inverse`。

## CI 与更新成本

先在可信目标分支保存清单，随后把该清单作为 CI 构件交给候选分支。两个环境均运行 `npm ci`。

```sh
npm run -s agent -- manifest > baseline.json
npm run -s agent -- ci --baseline < baseline.json
```

`ci` 会独立编译、预演和复核每张地图。缺少目标分支已有地图会报错。针对有意卸载或各图不同的验收要求，使用 `ci --config`。输入的 `baseline` 取上一步清单的 `data`，也可省略。顶层 `allowRemoved` 明列允许卸载的地图，`maps` 按地图 ID 配置与 `integrate` 相同的策略。单图可用 `<map> manifest` 生成单图 `baseline`。无基线时只校验当前检出和本次变更。

```json
{
  "schema": 1,
  "maps": {
    "workshop": {
      "schema": 1,
      "requireCompatible": true,
      "budget": {"dynamic": 8, "deltaPages": 0, "deltaBytes": 20000}
    }
  }
}
```

`requireCompatible` 要求旧存档仍可使用。回放始终要求精确版本一致。`logicBytes` 是地图定义的生产 gzip 大小，`coreMapBytes` 再纳入 GLB、接触、导航和气候遮蔽文件。`assetBytes` 还包括纹理与按缓存键去重的几何页。`deltaBytes` 统计原清单里没有的新文件和新页，`deltaPages` 只统计新增缓存页。这些数字不含引擎脚本、通用人物和额外细节附件，也不代表首屏流量、显存或 GPU 时间。

## 暂停中的实机

步行时手机首页允许继续移动。按 **P** 打开手机，进入「进度」，在浏览器控制台确认 `window.wushan.author.status().paused` 为 `true` 后再操作。一次最多保留四份预演，只能撤销最近一次仍未继续游戏的提交。

```js
const a = window.wushan.author
const plan = a.preview({
  schema: 1, id: 'tour.light', author: 'lin', base: a.status().base,
  steps: [{cmd: {type: 'time', hour: 17}, ticks: 3}],
  expect: [{type: 'time.changed', subject: 'world'}]
})
console.log(a.seats(6), plan.history, plan.changes)
const receipt = a.commit(plan)
a.rollback(receipt)
```

预演用隔离的同版本世界，现场只接收通过验证的内部快照。提交、撤销各开始一条新事件时间线，并分别发布 `author.committed`、`author.rolled-back`。完整预演事实和回放在 `plan.history` 与 `plan.recording` 中。继续游戏、读档或排入新命令会使旧票据失效。浏览器操作不写仓库。

构建并启动服务后，用 `node tests/authoring-browser.mjs` 检查桌面按键和窄屏触摸的暂停、预演、提交和撤销。设置 `WUSHAN_URL` 可指定服务地址，浏览器触屏模拟不能代表实体手机性能。
