# 编辑同学的身高与长相

[人物工坊、五官配方、导入与外部角色](character-models.md)

在 `engine/` 目录运行以下命令。查询会列出等待上场的同学，`active` 表示此刻是否在场。

```sh
npm run -s agent -- campus portraits
npm run -s agent -- campus portraits town.jun
npm run -s agent -- schema --only=portraitPatch
```

每行的 `authored` 是内容包中的 `resident.appearance`，`overlay` 是这份存档里的个人改动，`appearance` 是合成后的完整参数。先按当前 `look` 取预设，再依次应用作者字段与个人改动。换基础脸会保留显式指定的字段。衣服、姓名、台词和路线继续由原配置管理。

| 字段 | 范围 |
| --- | --- |
| `height` | 145 至 205 的整数，单位为厘米 |
| `build`、`headSize` | 体型 0.84 至 1.14，头部大小 0.88 至 1.15 |
| `look` | qiao、lin、ning、jun |
| `style` | 32 款发型，标识见 `window.wushan.portraits.catalogue().styles` |
| `dye` | 14 个色板，标识见 `window.wushan.portraits.catalogue().dyes`。自选色用 `hairColor`，恢复色板时设为 `auto` |
| `frame`、`tone` | 0 至 1 |
| `lipCurve`、`lipBow`、`lipSpan`、`lipRatio` | 嘴角、唇峰起伏、唇峰间距、上下唇比例，均为 −1 至 1 |
| `lipLine`、`lipEdge`、`lipDepth`、`lipHeight`、`lipShine` | 唇线弧度、清晰度、前突、位置和光泽，均为 −1 至 1 |
| `lipColor` | `auto` 随肤色，或六位色值如 `#BB7266`。局部随机保留自选唇色 |
| `hairWave`、`flyaway` | 发束弯度、碎发松散度，均为 −1 至 1，发根固定 |
| `jaw`、`cheeks`、`length`、`chin`、`brow`、`eyes`、`spacing`、`tilt`、`bridge`、`nose`、`mouth`、`lips`、`warmth` | −1 至 1 |

修改对象至少包含一个字段。未知字段、非有限数字和单个字段的 `null` 都会被拒绝。新角色宜显式填写身高。作者与存档均省略身高时，预设值只供编辑参考，物理沿用旧胶囊和原握点。体型和头部大小不会改变碰撞半径。

## 在存档中试改外观

```sh
echo '{"id":"town.jun","appearance":{"height":183,"style":"wave"}}' |
  npm run -s agent -- campus portrait |
  npm run -s agent -- campus portraits town.jun --snapshot
```

`portrait` 只在隔离世界运行一次命令，返回 `portrait`、`snapshot`、`history` 和 `recording`。再次编辑时可把上次的 `data.snapshot` 放进输入的 `snapshot` 字段。也可以将整份响应交给 `campus replay` 复演。多步编辑用 `campus run` 或浏览器的同一队列。

```js
wushan.portraits('town.jun')
wushan.command({type:'portrait',id:'town.jun',appearance:{jaw:.25,dye:'walnut'}})
wushan.command({type:'portrait',id:'town.jun',appearance:null})
```

`portraits()` 返回独立副本。每条命令在下一模拟帧生效，未传字段保持原值。最后一条命令清空该人的存档改动，恢复作者配置。成功后 `portrait.changed` 的 `subject` 为同学 ID，`data` 包含完整字段及 `reset`。浏览器内可通过 `wushan.author.preview`、`commit`、`rollback` 预演并撤回一次操作。

身高会同步改变命中范围、目光高度和握点。遇到 `portrait-blocked`，等同学走出低梁后再增高。遇到 `portrait-busy`，等交接、系鞋带或跳跃结束。一次请求中身高被拒，其他字段也不会落地，单独改脸仍可用。

## 修改作者预设并撤销

用 `campus context` 查询 `{"schema":1,"capability":"portrait","writable":true}`，核对所属包和 `allowedEdits`。将以下提案交给 `campus preview`。

```json
{
  "schema": 1,
  "map": "campus",
  "pack": "campus.people",
  "id": "jun.review",
  "author": "editor",
  "edits": [
    {"op":"portrait","id":"town.jun","appearance":{"height":183,"dye":"walnut"}}
  ]
}
```

`op: "portrait"` 只编辑该角色的外观，默认合并。传 `replace: true` 可换掉整组作者字段，传 `appearance: null` 可清除作者预设。预演不写内容包。使用[协作编辑流程](authoring.md)提交审阅后的计划。原文件未再修改时可用回执执行 `rollback`。若其他同学已被改动，以 `inverse` 预演选择性撤销，再提交新计划。多人修改同一角色时需先处理冲突。
