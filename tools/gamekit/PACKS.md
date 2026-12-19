# 用 JSON 给广场加一张长椅

在仓库根目录试跑[广场小憩](../../game/examples/plaza-rest.json)。第一条离线检查，第二条启动本机试玩站。

```sh
python3 -I tools/gamekit/build.py --check --example
python3 -I tools/gamekit/build.py --serve --example
```

进入西北广场，打开手机的「广场小憩」→「找长椅坐下」。沿导航往南走约 5 米，靠近木长椅，在任一位置坐下再起身。每次坐下都会让 `plaza.rest.visits` 加一并发出 `custom.plaza.rest.checked`，起身完成活动。只想找地方休息时，点「只标记长椅」即可。

## 做自己的包

复制示例到 `game/packs/my-rest.json`，全文把 `plaza.rest` 换成自己的前缀，改标题、位置和提示。之后**去掉 `--example`**，避免两张椅子重叠。用 `--check` 自查，`--serve` 试玩，`--out my-site` 导出完整站点到空目录。部署步骤见[开发指南](../../game/README.md)。

- 每包使用 `schema: 1`、`map: "campus"`、唯一的 `id`、`title` 和 `entities` 数组。新增内容的 ID 用 `包名.名称`，每个座位和手机按钮只写局部名。ID 以小写英文字母开头，可用英文字母、数字、短横线、下划线和分段点号，拼接后不超过 100 位。
- 跨包引用须将来源包加入 `requires`。可在 [base.json](../../game/base.json) 的 `gamekit.names` 按包名和能力查地点。每包不超过 256 KiB，合计至多 32 个。路径用英数字、点、短横线、下划线和目录斜杠。文案限 80 字普通文本，不接收网址、脚本、HTML、外部文件或任意命令。
- `p` 是米制中心坐标，X 向东，Y 向上，Z 向南。`body.size` 为全宽、高、深。示例地面来自 `arena.floor`，高 0.10 米。椅高 0.48 米，所以中心 Y 为 0.34，椅面相对中心的 Y 为 0.24。`yaw` 用弧度，默认朝北。

## 可组合的内容

| 字段 | 支持范围 |
| --- | --- |
| `entities` | 每项填 `id/name/p`。可选带 `anchor.target` 的定位点、带 `zone.size` 的感应区或示例的固定长椅。 |
| `seat.slots` | 椅宽 0.75–4 米，高 0.35–0.55 米，深 0.32–0.70 米。坐点位于椅面中线，距端头至少 22 厘米，间距至少 46 厘米。`height/depth` 与碰撞体相同。 |
| `actions[].steps` | 每步填 `label` 和 `on`，可用 `guide` 标记导航目标。座位事件用 `seat.occupied`、`seat.vacated` 和 `where.host`。进出感应区用 `zone.entered`、`zone.exited`，指定 `subject` 为 `player`、`target` 为区域 ID。 |
| `rules` | 监听上述事件，或用 `activity.completed` 和 `subject` 指定完成的活动。`do` 可提示、增加本包计数或发出 `custom.包名.事件`。计数器和信号各自只有一个写入处，信号供外部订阅。 |
| `apps[].entries[].cmd` | `action` 启动活动，`mark` 标记地点、区域或长椅，`travel` 仅限底图已开放的旅行点。应用可用 `zone` 限定出现的区域。 |

`--check` 会检查长椅和前方 1.22 米是否在同一已知水平支撑面上。支撑面见 `gamekit.tops`，每行依次为 ID、中心 X、顶面 Y、中心 Z、半宽、半深、朝向。地形网格、行人净空和通路仍须试玩，至少试过迎面碰撞、绕行、每个位置的坐下与起身。

合成只改地图副本。`index` 按 ID 记录来源文件和 JSON 指针，`refs` 从目标反查使用者。底图版本、包的相对路径或内容改变都会生成新版本，旧版本的存档不自动迁入。
