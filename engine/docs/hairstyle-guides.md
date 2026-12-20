# 用毫米发束制作短发

在 [sweep.json](../src/content/hairstyles/sweep.json) 或 [fringe.json](../src/content/hairstyles/fringe.json) 中按发束的 `id` 找到要改的线条。斜分用偏向一侧的发根和较高的额前弧线露出额头。碎盖保留眉上空隙，各束末端的高度和方向错开。先调大束的轮廓，再补细丝。发色、头围和分缝等个人参数仍由角色的 `appearance` 控制。

[crop.json](../src/content/hairstyles/crop.json) 和 [wave.json](../src/content/hairstyles/wave.json) 分别以阿骏和林澈的三视图为底稿。前者额前有四个短转折，耳后向内收。后者从分缝向两侧形成长弧，在后脑用不对称的弯曲衔接颈部。发型可独立于人物使用，`source` 表示创作时对齐的头型。

## 四款造型的修改入口

| 发型 | source | 建议先调 | 发束数 | 细版与粗版发束三角面 |
| --- | ---: | --- | ---: | ---: |
| [三七逗号](../src/content/hairstyles/part.json) | 1 | `hook` 和 `swoop` 绕向眉心，`bay` 在另一侧露眉 | 89 | 22,964 / 10,220 |
| [纹理前刺](../src/content/hairstyles/quiff.json) | 3 | `lead` 定最高点，`fore-tip` 和 `fore-pike` 向前压出错开的尖端 | 93 | 22,988 / 9,756 |
| [中分弧卷](../src/content/hairstyles/curtain.json) | 1 | `left-curtain`、`right-curtain` 和 `loose-arc` 留出眉间空隙。延长 `right-curl` 时从斜前方确认眼尾无遮挡 | 89 | 23,784 / 10,248 |
| [低渐变寸头](../src/content/hairstyles/fade.json) | 3 | `line-*` 顺着额角收尖，`brush-*` 沿头顶向前铺。剪短时保留发根在发帽内 | 80 | 14,400 / 4,800 |

上表只统计发束。另有细版 2,048 面或粗版 800 面的发帽。每个版本在游戏里还可以按镜头距离减少绘制的面数。

## 从一束开始

下例包含一条从发根向右前方收尖的曲线，可交给 `readCut` 检验。做完整发型时还需要覆盖两鬓、头顶和后颈。

```json
{
  "schema": 1, "id": "new-part", "source": 1, "unit": "mm",
  "locks": [
    {"id":"arc","seed":2.3,"bias":0.3,"pins":[
      [0,86,-36,3,2],[7,104,12,11,6],[22,74,37,9,5],[39,31,30,0,0]]}
  ]
}
```

每个控制点是 `[x, y, z, w, d]`，五个数都以毫米为单位。用正视图放置横向和高度，用侧视图确定前后。眼平线是 y = 0，正视图向右为 +X，向上为 +Y，鼻尖方向为 +Z。w 和 d 分别是截面宽度和厚度的**半径**。根部放进发帽，留出中段的抬升空间，最后一段顺着发势逐渐收尖。

| 字段 | 约束与含义 |
| --- | --- |
| 文件与发束的 `id` | 小写英文字母起头，后续可用小写字母、数字和连字符，共 1–40 位。文件内发束编号唯一 |
| `locks` 与 `pins` | 每款 1–108 束，每束 4–11 点，相邻点距离 0.5–100 mm |
| x、y、z | 分别在 −135 到 135、−130 到 169、−220 到 80 之间 |
| w、d | 除末点外均为正，最大值分别为 29、23。末点两者均为 0 |
| `seed` | −64 到 64，控制纹路相位。移动或重排发束时保留原值 |
| `bias` | −1 到 1，截面随头皮转向，正值偏前，负值偏后。先用 0，额前束可试 0.3 |

## 预算与协作

在 `engine/` 目录运行下列命令，替换路径即可核对自己的文件。只接受上述字段和有限数值。校验在创建几何体前完成，返回的绘制函数使用已校验的独立坐标副本。

```sh
node --import tsx --input-type=module -e '
  import {readFileSync} from "node:fs"
  import {readCut} from "./src/view/atelier/guides.ts"
  const cut=readCut(JSON.parse(readFileSync(process.argv[1],"utf8")))
  console.log(cut.id,cut.stats)
' src/content/hairstyles/sweep.json
node --import tsx --test tests/atelier-guides.test.ts
```

每款发束近景最多 24,000 个三角面，远景最多 11,000 个，另计共用发帽。用一束最大的 w 乘以对应三视图的像素比例，得到下表的 W。按相邻控制点之间的段数计费。

| W | 每段近景三角面 | 每段远景三角面 |
| --- | ---: | ---: |
| W < 5.8 | 32 | 0 |
| 5.8 ≤ W < 24 | 60 | 20 |
| W ≥ 24 | 60 | 28 |

这里计算的是 `groomPath` 在两档建模精度下生成的面数。细丝沿每段细分四次，在低精度建模时省略。主轮廓应由中宽束或大束承担。游戏还会用 `hairLod` 精简远处角色的绘制索引，两个精度都要检查切换。预算不足时先从不同角度检查埋在内部的束，删去不影响转折的点。保留无关发束的编号和顺序，方便分头编辑与审查。

## 从三视图量取坐标

使用同一套正面、侧面和背面拼图的像素坐标。眼平线均在第 310 像素，标定数据见 `art/atelier/{lin,jun}.guides.json`。设比例为 s。正视图给出 x = (横坐标 − 正面中线) / s，所有视图共用 y = (310 − 纵坐标) / s，侧视图给出 z = (侧面原点 − 横坐标) / s。背面对照时反转左右方向，用 x = (背面中线 − 横坐标) / s。

| source | 参考图 | 正面中线 | 侧面原点 | 背面中线 | s，像素/mm |
| --- | --- | ---: | ---: | ---: | ---: |
| 1 | lin.png | 397 | 965 | 1800 | 2.11 |
| 3 | jun.png | 370 | 962 | 1802 | 2.07 |

## 接入与验收

1. 复制一份 JSON 到 `src/content/hairstyles/<id>.json` 并改文件内的 `id`。在 [guides.ts](../src/view/atelier/guides.ts) 静态导入，把同名键和 `readCut(文件内容, source)` 加进 `cuts`。文件落盘不会自动注册。
2. 在 [portrait.ts](../src/content/portrait.ts) 的 `styles`、发型选择器和 [hair.ts](../src/view/atelier/hair.ts) 的分支中注册新款。保持旧编号不变。八款共用 `capGuide()` 的基础轮廓。`crop`、`quiff`、`fade` 使用 `source=3`，其余五款使用 `source=1`。调用 `drawCut(p.style,metric(trace,source))`，毫米坐标只转换一次。
3. 除 `sweep` 和 `fringe` 外，其他六款都需要 `seatCap(style,q)`。它只调整发帽顶点（`tag===3`）的位置，在 `scalp` 的人物头型适配前调用。请保留各款的前后偏移和额角净空，发束本身无需再收一次。
4. 给测试补上新发型的额前净空和轮廓预期。围绕头部每 45° 检查一次近景和远景，侧面看发根与耳朵，后面看后颈和衣领。四种基础脸型都试一遍最长刘海和默认刘海，再核对实际全身角色与行走中切换细节时的外轮廓。

## 低渐变寸头的发际线

发帽先于发束写入。在计算顶点法线并合并缝线后，只对 `fade` 调用 `taperHair(cavity,points,chart,p.headSize,N0.array)` 处理连续的发帽顶点。后颈露肤区域的法线逐步贴合头颈曲面，避免低头时发帽内收的边缘形成暗线。它在毫米坐标里按后颈和两鬓的相对高度计算露肤程度，先还原头围缩放，避免改变头围时色带漂移。发帽的最小值 0.001 标记需要贴头的帽壳，其他发型维持原来的零值。游戏和 Blender 导出烘色都在 `wsHair` 中使用 `fadeShade`，不需要额外贴图。

粗版发帽保留全部 800 面。再减一次会让曲面穿进头部，后脑露出皮肤。验证时除了八个方向，还要在人物抬头和转身的动作中对比远近两档，尤其留意耳后和颈部。导出到 Blender 时检查发型是否仍随头转动，贴图里是否仍有从发色向肤色的过渡。
