# 两位作者如何接入同一组物理事件

甲写[潮池采样](examples/authoring/tidelog.json)，从手机启动五步活动。乙写[水文记录仪](examples/authoring/recorder.json)，接收甲发布的读数，计数并显示消息。两份模板可以换地图。跳台、托盘、采样匣和水体的实际 ID 由每张图的安装文件提供。

## 跑一次完整验收

在装好依赖和 Chromium 的 `engine/` 目录执行以下命令。浏览器设置见[构建验收](bundles.md)。

```sh
node --import tsx scripts/qa/event-author.mjs --keep
```

如本机 npm 缓存完整，可追加 `--offline-install`。脚本在 `local/event-author/run-*/project/` 建一个全新的项目，安装依赖，通过类型检查和无画面测试，再用公共 CLI 添加临时水池、两份模板和绑定。全程不读取任何原地图。默认只保留 `report.json`，加 `--keep` 后保留项目、输入 JSON 和可双击的 `dist/五山引擎.html`。

桌面和模拟触屏浏览器都在断网状态运行该单文件。脚本用真实按键或点击从手机启动活动并起跳，核对玩家操作、物理落地、规则回应。另在新页面把无画面的完整录制送入同一个物理世界，逐个核对事件 ID、物理步、类型、来源、主体、目标和直接原因。项目只提供最小试验几何，旨在复现事件。

进入脚本打印的 `project/` 目录，下面这些命令可以分别检查整段、从潜水存档继续、追溯另一作者的来源和复验合包结果。

```sh
MAP=$(node -p 'require("./review.json").map')
npm run -s agent -- "$MAP" verify < check.json
npm run -s agent -- "$MAP" verify < continuation.json
npm run -s agent -- "$MAP" inspect recorder.save
npm run -s agent -- "$MAP" inspect tidelog.dip
npm run -s agent -- ci --config < ci.json
```

`review.json` 是安装前的合包请求，包含当时的基础版本。安装后重复提交这份请求会产生版本冲突。上述只读检查可以重复运行。

## 选择合适的物理事实

| 目标 | 监听事件 | 关键条件 |
| --- | --- | --- |
| 跳台落地 | `actor.landed` | `target` 是支撑体，`speed` 是着地速度 |
| 采样匣撞到跳台 | `body.impact` | 匣子是 `subject`，跳台是 `target`。用 `normalSpeed` 和 `impulse` 排除轻弹，`surface` 和 `otherSurface` 区分接触两侧 |
| 匣子真正放稳 | `zone.settled` | 检查释放标志、指定物件和托盘区域。仅手持穿过区域、碰了一下或发生反弹都不算交付 |
| 在指定浅水中行走 | `actor.footstep` | `target` 是脚下碰撞体，`where.water` 是水体 ID，`depth` 是浸水深度，单位米。干地没有 `water` 字段，雨天的湿地也不等于涉水 |
| 下潜、上浮 | `dive.started` 和 `dive.ended` | `target` 为水体。下潜只代表越过潜水阈值，延迟读数的示例没有要求必须连续潜水 0.8 秒 |
| 接收他人读数 | `custom.tidelog.reading` | `origin` 为 `rule`，`where.rule` 指明生产者 `tidelog.dip`。后者和接收者分属两个包 |
| 确认活动完成 | `activity.completed` | `subject` 是活动 ID。最后一项因果断言追踪浮出水面到活动完成及计数 |

`origin` 描述发出当下事实的一方。人手动画面操作属于 `player`，Agent 预演输入属于 `agent`，二者都能引起 `physics` 事件。落地和冲撞是物理事件，后续规则写入属于 `rule`。事件目录在可确定时提供 `origins`。普通行走输入不会每步写入命令日志，脚步可成为独立的因果起点。碰撞和放稳都可能来自同一次释放，它们有先后顺序，但不能把前者当作后者的直接原因。

## 在另一张图安装

1. 把两个模板作为新文件放入 `content/addons/`。用 `agent discover` 查看可安装模板和地图，用 `agent <map> discover` 查询事件字段和能力数量。文中 `agent` 代表 `npm run -s agent --`。
2. 按 `ports` 逐项查询 `context`，例如 `{"schema":1,"capability":"water","around":{"center":"player","radius":18}}`。临时水池用 `probe` 找出生位置的承托体。换成真实地图时，确认该承托体能作为跳台，托盘区域能完整容纳可拿物，近岸可涉水，深处允许下潜。
3. 给第一份模板提供 `deck: body`、`sample: grip`、`tray: zone`、`pool: water` 对应的实际 ID，`requires` 写这些对象的归属包。第二份模板没有空间端口，在 `requires` 声明 `tidelog`。
4. 参考 `review.json`，把两位作者的 `addon` 和 `mount` 一并传给 `agent <map> integrate`。按新地图真实路线调整普通输入和材料断言。相同模板可以使用不同的输入录制。错误绑定、错误事件来源、跨包漏依赖和错误的发布规则应在此处处理。
5. 预演通过后在自己的 Git 分支新增 `content/installs/<map>.<addon>.json`。用 `validate` 确认版本等于预演结果，再跑 `verify` 和 `ci --config`。多文件合入由 Git 管理，`integrate` 自身不写入文件。要卸载时先以 `disabled` 预演两包一起停用，检查其他包的依赖后再移除绑定。

`inspect recorder.save` 的 `uses` 可追到 `tidelog.dip`，后者再追到实际水体。`source.file` 和 `source.pointer` 定位模板中的规则，`source.origin` 定位本图绑定。事件来源错误看 `unknown-event-origin`，规则存在但不能发布所声明的事实看 `invalid-event-source`。有关检查点前缀和延迟后果，见[断点因果验收](assertions.md)。
