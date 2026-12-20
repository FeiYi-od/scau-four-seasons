# 自己做一个玩法 · 夜航交班

末班船快开了。玩家在手机接班，拿起引航灯，走进甲板上的白框，轻轻放下。灯还在手里、落在框外、或者还在滚动，都不能交班。灯一停稳，手机显示的目标就会完成，值班次数加一。

这个例子可以从两处开始。美术作者在 Blender 里改灯具、提手和交接区。玩法作者直接改[夜航交班](examples/authoring/watch/nightwatch.json)，同一份玩法能接引航灯，也能接另一张地图上的木箱。

## 从空项目跑起来

在 `engine/` 目录使用锁文件安装依赖。需要 Blender 和支持 WebGL2 的 Chromium。macOS 默认查找应用程序里的 Blender，其他系统默认用 PATH 中的 `blender`。可设置环境变量 `BLENDER` 和 `CHROME_PATH` 指定可执行文件。

```sh
npm ci
node scripts/qa/watch.mjs --keep
```

两个安装步骤都可以用本机缓存。已有完整缓存时用 `npm ci --offline` 和 `node scripts/qa/watch.mjs --keep --offline-install`。脚本会在 `local/watch/` 新建一次性的 `qa-*` 目录。每次都从没有地图的独立 SDK 开始，保留通用角色、动作、物理和音效。原仓库的地图与存档保持不变。

打开这次输出的 `project/dist/worlds/tide/五山引擎.html`。按 **P** 打开手机，选「夜航交班」和「到领灯处接班」。按 **E** 提灯，按 **W** 向前，灯进入白框后停步，按 **G** 放下。按 **C** 可切第一人称看灯的位置。用另一个文件 `project/dist/worlds/haven/五山引擎.html` 试同样的操作，搬的会是观潮台上的木箱。两份单文件都可以断网打开。

## 改些什么

| 想改的部分 | 在这次输出的 project 里打开 |
| --- | --- |
| 灯罩、提手、质量和领灯点 | `art/watch.blend` 的「夜航 · 交接灯」集合。选「一号引航灯」查看自定义属性，选「木柄」修改几何 |
| 完成条件、提示、计次 | `content/addons/nightwatch.json` |
| 同一玩法接到别的物件 | `content/installs/tide.nightwatch.json` 或 `haven.nightwatch.json` |
| 纯 JSON 的领货点和白框 | `content/packs/harbour.json` |
| 自动试玩时按什么键、走多久 | `docs/examples/authoring/watch/play.json` |

先试一个小改动。在 `nightwatch.done` 里给 `do` 列表追加下面的动作，交班成功时就会起雾。用 `node scripts/build.mjs --map=tide` 重新打包，重新打开单文件。要让另一个单文件也生效，再运行 `node scripts/build.mjs --map=haven`。

```json
{"op":"weather","mode":"mist","seconds":5}
```

换地图时，模板里只保留三个名字。把 `$desk` 接到可到达的旅行点，把 `$light` 接到能拿的实体，把 `$pad` 接到检测区域。挂载文件中的 `requires` 列出这些实体所在的内容包。先用 `context` 查能力，再用实际操作跑一遍。挂载文件负责绑定，行走方向、距离和摆放仍然取决于地图。

## 物件怎样触发游戏规则

1. `grip.taken` 确认拿的是指定物件。活动第二步同时检查 `zone.entered` 和 `holding`，人空手走过去不算。
2. `grip.released` 打开交接条件。物理系统发出该物件在该区的 `zone.settled` 后，规则清掉条件，发出 `custom.nightwatch.safe`。
3. 活动收到自定义事件后完成。另一条规则监听 `activity.completed`，写入 `nightwatch.shifts` 并弹出提示。这样计次和物理判定就可以由不同作者维护。

这是一套单人物件交接规则。示例保留了搬过的物件所在的位置，再玩时可以用手机标记找回。新地图的可拿物体仍需有碰撞和可达位置。扩展范围可用 `npm run -s agent -- schema --only=addon` 查询。JSON 可以组合已有事件、条件与动作。全新的物理解算或输入动作需要在引擎扩展接口，不会执行包里塞入的任意脚本。

## 让 Agent 查来源、验证和撤销

以下命令在这次生成的 **project** 目录中运行，使用刚生成、尚未改过的地图。预演文件包含地图版本。修改了地图后要先重新核对目标和版本，不能拿旧收据覆盖别人的工作。

```sh
npm run -s agent -- discover
npm run -s agent -- tide inspect keeper.lamp
node --import tsx scripts/blender/import.ts trace keeper 木柄
npm run -s agent -- tide inspect nightwatch.rest
echo '{"schema":1,"capability":"grip"}' | npm run -s agent -- tide context
npm run -s agent -- tide run < docs/examples/authoring/watch/play.json
npm run -s agent -- tide verify < proof/tide-verify.json
```

`proof/tide-sources.json` 保留物件和规则的来源。故意把领灯物件接到检测区时，`proof/tide-diagnosis.json` 会指出哪位作者把需要 `grip` 的接口错接了，以及要查哪份文件。打开 `proof/tide-run.json`，从 `state.changed` 里的值班次数沿着 `cause` 往回查，可以追到物理系统发出的停稳事件。

再请第二位作者加一本值班簿。下面的预演要求交接成功后 `logbook.pages` 也变成 1。先读计划，再提交和回放。每笔提交都要新编号，撤销后也不能重用。示例用时间生成新编号，在新目录里保存收据。

```sh
work=$(mktemp -d ./proof/review.XXXXXX)
tx=mine.$(date +%s)
node -e "const p=require('./proof/proposal.json');p.id=process.argv[1];console.log(JSON.stringify(p))" "$tx" > "$work/edit.json"
npm run -s agent -- tide preview < "$work/edit.json" > "$work/plan.json"
npm run -s agent -- tide commit < "$work/plan.json" > "$work/receipt.json"
npm run -s agent -- tide replay < "$work/plan.json"
npm run -s agent -- tide history "$tx"
npm run -s agent -- tide rollback < "$work/receipt.json"
npm run -s agent -- tide validate
```

最后的版本应与上一级 `report.json` 里的 `revision.version` 相等。撤销的是这一笔内容包变更。已导出的 HTML 需要重新构建才能反映源码变化。

## 再导入 Blender

修改前另存一份源文件。保留集合上的地图、包名与依赖，保留物件的 `ws_id`。先预览，检查 `data.version`、兼容性和变更范围，再将预览版本填到下一条命令。手写玩法放在 `content/addons`，不要直接改生成文件。

```sh
node --import tsx scripts/blender/import.ts preview art/watch.blend --collection '夜航 · 交接灯'
node --import tsx scripts/blender/import.ts apply art/watch.blend --collection '夜航 · 交接灯' --expect '把这里换成预览版本'
npm run -s agent -- tide verify < proof/tide-verify.json
node scripts/build.mjs --map=tide
```

栈桥来自仓库内的 `scripts/blender/sample.py`，观潮台来自[原有空图示例](examples/authoring/haven.json)。[灯具生成脚本](examples/authoring/watch/lamp.py)只在 Blender 后台生成可编辑源文件，游戏运行时无需 Blender。更多接口见[作者工作流](authoring.md)、[Blender 导入](blender.md)和[事件示例](event-author.md)。
