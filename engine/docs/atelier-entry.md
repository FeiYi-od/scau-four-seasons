# 人物工坊

在校园内按 P 打开手机，进入「衣橱」，点试衣镜上的「人物工坊」。手机上直接点手机图标。也可以打开 `play.html#atelier`，或用 `play.html?portrait=town.lin#atelier` 选中林澈。

打开工坊会暂停游戏并释放视角控制。关闭后回到进来的地方，保留衣橱中的试穿、屏幕方向和角色位置。试衣镜右上角可以一键试穿织跃套装，再点一次换回上一次试穿的衣服。点「换好出发」才会换上。

## 查看和撤销

游戏与离线工坊提供同一套浏览器接口。先查看角色及候选方案，以下代码不会修改人物。

```js
const p = wushan.portraits
const id = 'town.lin'
p().map(({ id, name, outfit }) => ({ id, name, outfit }))
p(id)[0]
p.preview(id, { eyes: 0.18, fringe: -0.1 })
const candidate = p.variation(id, 790, 'hair')
p.open(id)
```

`variation` 接受整数种子和 `face`、`hair`、`body`、`cast` 四种范围。用相同的输入造型、种子和范围可以重现候选方案。复核候选方案后再执行更改。

```js
p.apply(id, candidate.appearance)
p.apply(id, { lips: 0.12 })
if (p.canUndo(id)) p.undo(id)  // 仅撤回这位同学最近一次修改
p.reset(id)                   // 清空个人改动，恢复内容包原稿
p.undo(id)                    // 撤回「恢复原稿」
```

也可用 `p.vary(id, 790, 'hair')` 直接生成并应用。省略 `undo` 的角色参数可撤回所有人中最近的那次修改。历史最多保留 64 笔，换存档会清空游戏中的撤回历史。若角色已被另一条命令改动，工坊会拒绝用旧记录覆盖。游戏中用 `p.close()` 退出工坊。

游戏内每次有效应用或撤回都通过一条真实的 `portrait` 命令，推进一帧并进入操作记录。预览和等待不推进游戏。身高改变须通过现场净高和动作检查，遇到拒绝可先只调整脸部。游戏中的改动随游戏进度保存。字段范围、命令行与可审阅的内容包编辑见[角色编辑](portraits.md)。

## 打包与断网复核

在 `engine/` 目录运行，输出文件由第二个命令直接通过 `file:` 打开。默认路径为 `local/atelier/index.html`，同名文件已存在时会停止，请另取文件名。

```sh
node scripts/atelier/build.mjs local/atelier/人物工坊.html
node scripts/atelier/check.mjs local/atelier/人物工坊.html
node --import tsx --test --test-concurrency=1 tests/portrait-desk.test.ts tests/atelier-storage.test.ts tests/portraits.test.ts
```

若本机已启动校园游戏站点，可运行双端入口回归。检查程序使用独立浏览器会话，验证从地址和衣橱进入、暂停、编辑、恢复屏幕方向与试穿。

```sh
WUSHAN_URL=http://127.0.0.1:4187/ node scripts/atelier/check-game.mjs
```

一个 HTML 内含校园的 12 位同学及基础模型、网格、服装和授权说明。用支持 WebGL 和 gzip 解压的新版本浏览器打开。可在文件地址后加 `#town.qiao` 选择乔一，加 `#credits` 后重新打开可查来源，也可执行 `wushan.credits()`。

离线版只写当前浏览器的 `wushan.atelier.offline.v1` 记录，含角色改动和撤回历史。它不会修改游戏进度。浏览器可能按本地文件路径隔离存储，换设备、改文件名或清理浏览器数据前请先导出造型。存储被禁用、记录损坏、空间不足或另一个窗口先写入时，原记录会保留。可用 `wushan.warning` 检查启动时的存储异常。

把选中的造型保存为 `{schema: 1, id, appearance}` 格式的 JSON 后，可继续[导出 Blender 模型](atelier-export.md)。
