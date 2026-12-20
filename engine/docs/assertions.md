# 两位作者怎样证明奖励只发一次

甲写托板和柜门。乙写归还登记。两包各发出一次奖励，或者乙把「拿起」误当成「放稳」，普通的事件存在性检查仍可能通过。验收要同时说明数量、时间、因果和结束时的实物状态。

```sh
npm run -s agent -- schema --only=verification
npm run -s agent -- workshop verify < docs/examples/authoring/verify.json
```

第一条命令返回机器可读格式。第二条在初始世界执行普通命令，自动重放输入并核对完整快照和事件摘要。可将成功输出直接传入 `npm run -s agent -- workshop replay`。换地图时改命令里的地图 ID。`verify` 用独立世界，只读项目。输出中 `proof` 是快照与事件的摘要，调整验收条件但保持相同结果时，摘要不变。

## 复用同一份验收

将同一 JSON 放入单包提案的 `verify`、Blender 导入器的 `--verify` 或浏览器 `wushan.author.preview` 的操作字段。跨包时给这份 JSON 加一个唯一 `id` 放进 `integrate` 或项目 CI 的 `checks`。合并验收会在完整候选内容上运行每位作者的测试，各自从新世界开始。一个测试里的多个步骤共享时间线。浏览器预演从当前快照开始，不写项目。

## 同一物理步内的输入

`steps` 中每项可用 `cmd` 发一条命令、用非空 `cmds` 数组同时发多条，或仅用 `ticks` 等待。每秒 90 步，省略 `ticks` 时默认推进 1 步。组内命令按数组顺序进入同一队列，全部在首个物理步执行一次。后续步骤保留按住的移动等状态，直到另发命令改变它。

下面的验收会在同一步设为下午五点并开始下雨，共模拟 4 步。把它作为 `verify` 的输入，或作为提案中的 `verify`。回放中每条命令单独记录，拥有相同的 `tick` 和原始顺序。

```json
{
  "steps": [{"cmds": [
    {"type":"time","hour":17},
    {"type":"weather","mode":"rain","seconds":0}
  ], "ticks":4}],
  "assertions": [{"kind":"order","within":0,"events":[
    {"type":"time.changed","where":{"hour":17}},
    {"type":"weather.changed","where":{"mode":"rain"}}
  ]}]
}
```

一次验收最多 128 个步骤、合计 128 条命令和 1,800 个物理步。每个数组成员单独计入限额。`run` 只读入输入步骤，最多 10,000 个步骤、合计 10,000 条命令和 162,000 个物理步，每一步骤最多 18,000 个物理步。同一物理步的队列上限为 256 条，包含浏览器已排队的玩家复位输入。

验收中任一命令被拒都会令预演失败。若要核验预期的拒绝，给单条 `cmd` 所在步骤加上 `"reject":"not-in-reach"`。它必须对应这条命令、目标、时刻和原因。`cmds` 不能与 `cmd` 或 `reject` 混用。错误中的 `step` 和组内 `command` 下标从 0 开始。若无法唯一归因，会列出 `candidates`。普通 `run` 会把实际拒绝保留在事件历史中。

## 核验结果

`expect` 保留原先的「每个选择器至少匹配一次」。`assertions` 使用普通的事件选择器，支持 `type`、`subject`、`target`、`origin` 和针对事件数据的 `where`。可为每项写唯一 `id` 以便在日志中识别。

| kind | 字段 | 条件 |
| --- | --- | --- |
| `count` | `on`，`equals` | 事件出现的精确次数，包括零次。事件名和筛选字段必须存在于该图的事件目录 |
| `order` | `events` | 2 至 8 个不同事实按事件 ID 依次出现，中间允许其他事实 |
| `cause` | `events` | 各事实沿真实 `cause` 祖先链依次出现，中间可经过其他原因。相邻但来自另一分支的奖励不能通过 |
| `flag` | `key`，`equals` | 结束时该状态为给定布尔值或数字，`null` 表示不存在 |
| `held` | `equals` | 结束时主手持有指定物体，`null` 表示主手为空 |
| `inBasket` | `vehicle`、`item`、`equals` | 校验[车辆与球的实际关系](baskets.md)。`equals` 为布尔值，物体、车辆或筐口尺寸不匹配会报错 |
| `gate` | `entity`，`open` | 结束时指定门板已完全打开或关闭，并且不再移动、未被阻挡 |

前三种可加 `"ticks":[开始,结束]`，包含两个端点，区间相对本次试验，从第 1 步算起。`order` 和 `cause` 可加 `within`，限制首尾相隔的最大物理步数。0 允许同一步内的不同事实。等待步数应覆盖预计的延迟、冷却和重复触发窗口。零次断言只证明已运行区间内没有发生。

## 可直接复现的跨包案例

执行[银盐器材室验证](blender-panels.md)并进入生成的 `project/`。`verify.json` 是模型作者的基本验收。`combined.json` 还验证玩法作者的登记规则，包含以下两项。

```json
[
  {"id":"owner","kind":"cause","events":[
    {"type":"zone.settled","subject":"silver.lens","target":"silver.slot"},
    {"type":"state.changed","subject":"receipt.count","where":{"value":1}}
  ],"within":1},
  {"id":"returns","kind":"flag","key":"receipt.returns","equals":1}
]
```

```sh
npm run -s agent -- atelier verify < combined.json
```

成功结果的 `assertions[].facts` 保留事实 ID、实际物理步、直接原因和责任规则。`sources` 指回包、文件和 JSON 位置。大量重复事实只展示前四条和末四条，`actual` 仍是完整计数。若因果验证失败，先看 `missingIndex`、`missing` 和已有的 `prefix`，再按 `traces` 查相似事件的真实上游。缺失环节从 0 编号。合并诊断还会提供关联的 `packs` 与 `authors`。其中包括申请验收的作者和涉及内容的作者。

`tests/authoring-assertions.test.ts` 覆盖两个包各自发出正确事件但因果接错、第三个包误发重复奖励、错写事件名、定时窗口错位、目标错误和浏览器快照预演。测试世界临时定义，无需校园内容。

## 读档后验证同一条因果链

浏览器的 `wushan.author.preview` 从当前状态出发。命令行 `verify` 也可在验收 JSON 顶层加入 `snapshot`，取自同版本的 `run`、`replay` 或 `wushan.data()`。机器格式可用 `npm run -s agent -- schema --only=verifyRequest` 获取。合包、CI、提交提案仍从候选世界的初始状态验收，不能注入存档。

例如甲在角色下潜后存档，乙等待规则写入采样结果。将存档放进下面 JSON 的顶层 `snapshot` 字段，再传给 `verify`。

```json
{
  "steps":[{"ticks":120}],
  "assertions":[
    {"kind":"cause","from":"checkpoint","within":90,"events":[
      {"type":"dive.started","origin":"physics"},
      {"type":"custom.tidelog.reading","where":{"rule":"tidelog.dip"}},
      {"type":"state.changed","subject":"recorder.save","where":{"key":"recorder.samples","value":1}}
    ]},
    {"kind":"count","on":{"type":"dive.started"},"equals":0}
  ]
}
```

只有 `cause` 支持 `"from":"checkpoint"`。指定后，保存下来的祖先可以解释本轮新事件。终点必须在本轮发生，旧事实会在返回值里标上 `from`。时间窗口 `ticks` 仍只筛选本轮事件，`within` 计算从原始祖先到新结果的完整耗时。默认 `cause`、`order`、`count` 和 `expect` 都只检查本轮。若存档没有保留必要祖先，验收会报告缺失环节。成功仅证明给定输入和快照能复现，快照本身的可信性仍取决于其出处。

## 查清规则为何停下

`discover.ruleLimits` 给出两种现有运行上限。单条因果链最长 16 层，计量水深的 `data.depth` 不消耗规则层数。等待执行的效果最多 512 个。超过上限时，世界仍在下一物理步发布 `rule.limit`，其 `subject` 指向被拦截的规则，`data.reason` 分别为 `depth` 或 `timers`，`cause` 指回实际触发事件。预演失败时可沿 `detail.trace.path` 找出从输入到反馈的每一环，再按 `sources` 追到规则文件。

存档格式仍为 1。在达到限制和报告限制之间保存时，`transient.causes.rule` 记录触发事件 ID 与原因。读档会检查该事件的物理步、监听条件和实际限制。旧存档若只带 `transient.ruleFault`，仍按原时机上报被拦截的规则，不会凭空补写事件来源。

## 区分转发、节拍和意外回写

事件同名并不代表会回到发送者。比如甲发布 `custom.a`，乙仅监听 `where.rule` 为甲的那一条，再把同名信号转发出去。乙自己的输出不能重新唤醒乙。检查也会核对主体与目标。直接无保护的信号自激仍会报 `event-cycle`，跨规则无保护的信号环仍会报 `signal-cycle`。

`rule-feedback` 是提醒，允许继续预演和合入。它列出规则链、文件位置、每条边的延迟与冷却，以及走一圈需要的物理步数。比如甲乙互相转发，各延迟 0.06 秒，在 90 Hz 下各为 5 步。整圈 10 步时，冷却 10 步的规则已经可以再次触发。改为 11 步后，同一圈的回传会被冷却挡住。

静态提醒关注自定义信号和状态回写，不预测外部输入、复杂条件、所有可能路径或全部物理联动。设计计时互动时，可让试验覆盖多圈并核对准确次数。运行到已有上限时，验收仍按真实 `rule.limit` 失败。复现用例见[规则回归测试](../tests/rule-feedback.test.ts)。
