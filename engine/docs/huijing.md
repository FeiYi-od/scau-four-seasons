# 汇景北路跨线桥

## 复现与来源

旧版从 `[72.59845,-0.157,553.962585]` 朝向 `3.117856176` 弧度步行，先能看见桥面交叉，继而在 `[69.11,0.65,592.75]` 被护栏挡住。以 1344 × 792 的画面为例，像素 (705,237) 命中旧 WSP 的 0/0/4 页、第 11 块、第 204 面，对应解码后 ground 145 组第 10146 面。原始 area 已将左右两幅 8.42 米的道路从同一点斜向展开，网格细分和调坡继承了重叠。旧接触层在桥中央只有桥下道路的高度。

用 `scripts/campus/decode.mjs` 读取来源 `d6991615be2ba2b407329827e34f15ae2f6de513`。复查原始导出可加 `--audit-pair` 保留 unassembled、split、elevated 与 detailed。以下均为从零计数的半开区间。

| 解码阶段 | 组 | 旧桥面、台身、标线及栏杆范围 |
|---|---:|---|
| unassembled | 144 | 96–674，696–1280 |
| unassembled | 145 | 511–813，963–1283 |
| ground | 144 | 4849–6275，6603–9627 |
| ground | 145 | 7041–7791，9484–11028 |
| ground | 437、438 | 0–858，510–1538 |

后两组来自旧网页 pavement 细分。438 组开头 510 面属于相邻道路，必须保留。导入器核对组大小、厘米坐标指纹和材质才退役原始 8,630 面。用旧面投影边端点及最高最低标高匹配 370 个旧接触记录，厘米量化后其中 341 面有非零面积。没有按矩形删除周边道路或草地。

## 同源显示和接触

`scripts/campus/huijing_span.py` 读取 base.json 的路段 283585449 和 653664023，以同一来源的 `src/campus/terrain743/decks.py` 与 `profiles.py` 中的分流、宽度与标高控制点为依据。中间标高是上游建模估计。工程实现保留两幅桥与下穿三条道路，公共起点 `[68.905,584.782]` 处分成两幅 5.6 米的路，渐展到各 8.42 米。进入 24 米后按原路段曲线过渡。桥墩位置避开原有下层沥青面。

适配当前已安装的横坡与高程基准，端面埋入约 2.5 厘米，沿前 3.8 米平滑接回原纵坡。早期候选若使端面高于地面约 2 厘米，小蓝高速通过会短时离地约 22 厘米。桥面、缘石及中分带由同一套顶点形成可支撑的 deck 层，梁底、侧板、桥墩与栏杆另有对应的 wall-viaduct 实体接触。标线无单独碰撞。地图南边界仍是 z=832，面向南侧的测试止于 z≈820。桥下地面连续保留。本轮没有改动自动导航图或增加导航捷径。

## 独立编译

用项目原有 Python 依赖与已解码的调查资料。在引擎目录运行，输出位置须为新目录。

```sh
python -B scripts/campus/huijing.py --input . --survey local/survey --output local/huijing-candidate
python -B scripts/campus/huijing.py --input . --verify local/huijing-candidate
```

脚本在临时目录运行 surface.py 与 mesh.py 的完整编译流程。它逐字节核对地形、水、树、其他接触页和旧车遮罩引用的所有 WSP 页，验证全卷与分页签名。遇到其他区域变更会失败。验证须以同一输入版本执行。输出目录中的 changes.json 供核验，列出新旧页完整 SHA-256、三角面数与整包签名，页面引用值为对应 SHA 的前 16 位。输出的四件数据应在同一版本一起替换。

- `content/campus/atlas.json` 和 `public/campus/scene.revision.wsp`
- `public/campus/surface.bin.gz` 和 `content/vehicles/stock.json`

原有 220 辆车共 324,006 个网格面占用的 79 页保持不变，只换索引里的 geometry 引用。stock 原有 contact、fittedContact 留作最初配准证据。其他独立索引还应对自己的页面引用逐条校验，页内容有变化必须重建对应索引。

## 回归

在使用候选数据的测试树内运行。第一条生成 20 路真实移动记录，第二条解码并重放全部车辆遮罩。

```sh
node_modules/.bin/tsx scripts/qa/huijing.ts
node_modules/.bin/tsx scripts/inspection/stock-mask.ts
npm run build
PORT=4187 node scripts/serve.mjs
```

再从另一终端运行 `WUSHAN_URL=http://127.0.0.1:4187/ node scripts/qa/huijing.mjs`。这会在本机 Chromium 分别用键盘和模拟触屏的摇杆复现原视点，输出 `local/huijing/{desktop,touch}` 下的四帧、射线取样和输入录像。触屏样本来自浏览器设备仿真。

基于 e8cd2bf 的验证中，两幅桥均从 z=560 到 z≈820，另有三条桥下横向道路，各测步行、骑行、往返。每条路只设置最初起点。步行单个物理帧最大高度变化 1.73 厘米，骑行 0.98 厘米。每 12 帧取样，角色或轮胎参考点到支撑面的最大高度差分别为 2.60 与 1.20 厘米。与旧档的接触签名迁移由引擎版本管理负责。
