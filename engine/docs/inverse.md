# 撤回自己的改动，保留后续作者的作品

`rollback` 恢复上一次提交的原文件，要求整张地图版本和该文件字节都没变。后续有人继续开发时，用原收据向 `inverse` 申请一次反向预演。它只读当前分支和本机日志。审阅后再交给已有的 `commit`。这次反向提交也有自己的收据。

## 在独立工程里试用

执行[摄影室样例](blender-panels.md)并进入新项目的 `project/`。灵创建 `desk` 包，开柜时发出提示。宇随后在同一文件里增加拿取计数。自动验收已让灵撤回她的提示，保留宇的两次计数和另一个包的一次归还登记。

下面先用宇的收据预演，查看移除计数后开合和取物能否正常运行。`history` 返回原始收据。`id` 是本次反向操作的新 ID。`verify` 应描述撤回后仍需保留的行为。可以省略，默认只运行三个物理步。

```sh
mkdir -p local/review
npm run -s agent -- schema --only=inverse
npm run -s agent -- atelier history yu.visits > local/review/owner.json
node --input-type=module > local/review/request.json <<'JS'
import {readFileSync} from 'node:fs'
const read = file => JSON.parse(readFileSync(file, 'utf8'))
const {receipt} = read('local/review/owner.json').data
const verify = read('verify.json')
verify.assertions.push({kind:'flag',key:'desk.handled',equals:null},
                       {kind:'flag',key:'receipt.returns',equals:1})
console.log(JSON.stringify({schema:1,id:'yu.remove',author:'yu',receipt,verify}))
JS
npm run -s agent -- atelier inverse < local/review/request.json > local/review/reverse.json
```

查看 `data.plan.inverseOf`、`data.plan.proposal.edits`、`data.inverse`、`data.impact` 和 `data.assertions`。`inverse.exact` 表示能逐字节恢复原文件。`inverse.removePack` 表示将移除原事务创建且其后未改动的整个包。目标文件里已有其他改动时，只恢复原事务涉及的逻辑行，保留后续作者的行。被删除的规则按原来相邻的规则重新插入。增删行可能让 JSON 重新排版。

下面两条命令在生成的独立项目中先发布反向变更，再恢复宇的计数。

```sh
npm run -s agent -- atelier commit < local/review/reverse.json > local/review/published.json
npm run -s agent -- atelier rollback < local/review/published.json
npm run -s agent -- atelier verify < combined.json
```

## 发生冲突时

- 版本过期但目标没变，可将原计划交给 `rebase`，重新检查结果再提交。文件也可能已改变到需要保留整个包，复核 `removePack`。
- 同一 ID 或同一宿主上的座位被后续作者改过，得到 `target-conflict`。即使有人后来把值写得和以前一样，仍会检查本地未撤销的写入记录。对编辑器直接保存的文件，只能比较当前源与已提交的目标内容。
- 删除依赖项、最后一个状态写入者或托住其他作者物品的平台，可能报 `missing-pack`、`missing-reference`、`missing-provider` 或 `support-conflict`。先迁移依赖方或为物品准备替代支撑。
- 多作者 `integrate` 的 `changes` 可接收整份 `data.plan`，同一包一次最多一份反向计划。它会读取本地原收据，先还原步骤，再验证其他作者的独立改动。整包移除不能和该包的其他修改放在同一次合并中。
- 反向提交本身用 `rollback` 撤销，不支持嵌套反向计划。原始版本和日志由本机 `local/authoring/` 保管。另一台工作机没有这份日志时，请用 Git 审阅变更和重跑 `ci`。作者字段用于记录贡献，身份认证仍由项目托管平台负责。

`tests/authoring-inverse.test.ts` 在没有校园数据的新世界里启动两个独立 CLI 进程争写，检查只有一份发布成功，另一位能重新预演再提交，随后任一提交者都能单独撤回不冲突的操作。
