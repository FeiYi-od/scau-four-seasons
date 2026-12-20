# 用 Blender 做能放入、关上、再取回的柜子

在根目录装好 `npm ci`，准备 Blender 和 Chromium。运行下面这条命令会新建独立项目，只装银盐器材室和主角，无需校园资产。可用 `BLENDER`、`CHROME_PATH` 指定程序路径，npm 缓存齐全时可加 `--offline-install`。

```sh
node scripts/qa/blender.mjs --panels --keep
```

终端显示 `local/blender/qa-…` 本次目录。先打开 `project/dist/五山引擎.html`。按 C 切到第一人称，瞄准 08 号柜按 F。低头按 E 拿镜头箱，面向开口走近，双手伸入后按 G 放下。退到柜门外一米多，按 F 关闭。再开门，上前半步低头按 E 取回。站在门的扫过范围内会挡住它，让出空间即可继续。右侧的木格推窗也能按 F 操作。手机用画面上的开关、拾取和放入按钮。

## 在已有模型上标记

先读[集合、单位与只读导入](blender.md)。保持米制和真实尺寸，模型摆在关门位置。门板可以是网格或带子网格的空物体。把锁、铭牌、拉手挂到同一门板下。碰撞体可由可见网格包围盒生成，也可用显示类型为立方体的空物体明确指定。保持局部 Z 竖直，X 沿门宽，Y 沿厚度。旋转整个柜子时连同铰链一起转。区域仍须与世界坐标轴对齐。

| 对象 | Blender 自定义属性 | 作用 |
| --- | --- | --- |
| 门板 | `ws_id`、`ws_label`、`ws_role=panel`、`ws_gate` | 独立的手动运动学盒。`ws_gate` 引用同集合的操作区，玩家眼睛要在区域内 |
| 合页门 | `ws_hinge`、`ws_angle` | 前者引用竖轴上的未标记空物体。角度为绕 Blender +Z 的有符号弧度，左侧合页向外开 90° 用 `-1.5707963267948966` |
| 推窗 | `ws_end` | 引用全开时门板中心的未标记空物体。与合页二选一 |
| 两类门 | `ws_seconds` | 可省略，默认 0.6 秒。厚度至少 12 毫米，边角速度不超过 12 米/秒 |
| 储物柜 | `ws_pocket` | 可选，引用柜内可用净空间。它和操作区都是 `ws_role=zone` 的立方体空物体，两者用不同 ID |
| 托板、侧板、背板 | 分别设 `ws_role=fixed` 和各自 ID | 分件围出真实空腔。整柜一个实心盒会封住开口 |
| 可拿物 | `ws_role=dynamic`、`ws_mass`、`ws_reach` | 质量用千克，手持距离用米。物体须能实际通过开口 |

收纳区与门心齐高、正对关闭的门板，中心相距 0.05 至 1.4 米。底面贴在托板上。柜内有两层时各用独立区域和门板。门框处留出装配间隙。握持辅助只帮助对准开口，物件仍由 Rapier 模拟。松手后要真正落稳，才有 `zone.settled`。详情见[门板控制与事件](panels.md)。

在 Blender 里，引用属性直接选对象。也可以使用标记表，按原对象名指向同一集合内的对象。下面是本例的两个门板。完整可编辑版本在 `source/silver.blend`，`plain/silver.blend` 和 `plain/silver.json` 演示不改原模型的做法。

```json
{
  "schema": 1,
  "objects": {
    "器材柜门": {
      "ws_id":"silver.hatch", "ws_role":"panel", "ws_label":"器材柜门",
      "ws_gate":"柜门操作区", "ws_hinge":"下铰链轴心",
      "ws_angle":-1.5707963267948966, "ws_seconds":0.6, "ws_pocket":"器材层"
    },
    "冲印推窗": {
      "ws_id":"silver.shutter", "ws_role":"panel", "ws_label":"冲印推窗",
      "ws_gate":"推窗操作区", "ws_end":"推窗全开中心", "ws_seconds":0.72
    }
  }
}
```

## 预演、协作和回查

进入上面的 `project/` 再执行。`verify.json` 保存与玩家相同的普通操作。`--verify` 在临时世界逐步执行并用录像复算。预演满意后将 `preview` 改成 `apply`，加 `--expect` 和上一次返回的 `data.version` 就能锁定这次修改。

```sh
node --import tsx scripts/blender/import.ts preview ../source/silver.blend --collection '银盐 · 器材室' --verify verify.json
node --import tsx scripts/blender/import.ts preview ../plain/silver.blend --annotations ../plain/silver.json --collection '银盐 · 器材室'
node --import tsx scripts/blender/import.ts trace silver 下铰链轴心
printf '%s' '{"schema":1,"query":"下铰链轴心"}' | npm run -s agent -- atelier parts
npm run -s agent -- atelier replay < recording.json
```

- `data.checked` 会列出开门终点、全程采样数、托板支撑和可能阻挡的可移动物件。导入时使用运行时相同的转轴、位姿、角点位移上限和碰撞盒。单门最多 2,048 步，单次导入共 32,768 步。若预算不足，核对单位和行程，再拆分集合。
- `panel-obstructed` 报告撞上的实体、来源及行程比例。`blocked/silver.blend` 两个端点都空，但中途会撞支架。`pocket-obstructed` 表示净空中有固定实体。`pocket-unsupported` 表示底面中心或四个靠角采样点缺少固定支撑。`panel-gate-unreachable` 表示操作区即使无遮挡也够不到开门或关门位置。预检不会替玩家验证全部走位和视线，建议给每个新柜子录一次拿放验收。
- `parts` 可按铰链名、稳定 ID、把手名查到 `render.marker`、`host.panel`、源文件和组成网格。附上 `snapshot` 还能看到当前开合状态与姿态。浏览器可用 `wushan.pick(.5,.5)` 拿到视野中心命中的 ID，再按 ID 查回。
- `content/generated/silver.json` 由模型作者导出。`content/packs/receipt.json` 是玩法作者独立维护的规则，只在镜头箱于器材层落稳后给 `receipt.returns` 加一。验收会检查重新导出不改手写规则，关门后不能隔门拿取，再次开门取出的是同一个实体。
- `content/packs/desk.json` 是两位作者共同编辑的文件。第一位撤回开门提示后，第二位的拿取计数仍会响应两次。可用 `npm run -s agent -- atelier verify < combined.json` 检查[因果和次数](assertions.md)，也可以[继续预演撤回](inverse.md)。

`report.json` 记录压缩模型和离线文件字节数、重导增量、临时工程 CI 与回放结果，以及断网 Chromium 桌面和触屏视口各十帧的调用数、三角形数和采样耗时。`desktop/`、`phone/` 存图和事件。触屏视口在桌面浏览器上模拟，耗时不等于手机硬件帧率。
