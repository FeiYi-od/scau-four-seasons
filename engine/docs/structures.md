# 按建筑原件保留可见轮廓

校园 WSP 按单个面的面积和跨度分层。足够长的石梁在远景层，屋面、抱鼓石和柱头拆成的短面却在中景层。从校内道路看，原本 64 米或 90 米外只剩梁和墙。现在可按建筑部件选择需跟随主体的中景面。对照开关为 `?structures=0`。

## 为新作品登记

在 [Landscape](../src/view/campus.ts) 最后一个参数传入 `{structures,screen}`，需要题字时可同时传 `lettering`。参考 [gateStructure.json](../src/view/gateStructure.json) 与 [campusView.ts](../src/adapters/campusView.ts)。

- `geometry` 绑定整包 SHA-256，几何更新后要重新生成并校验。旧签名在新包不生效。
- 每组写稳定的 `id`、可追溯的 `source`、世界米制包围盒 `bounds`（xmin、ymin、zmin、xmax、ymax、zmax）及竖向投影像素阈值 `minPixels`。超长建筑宜按翼楼或独立轮廓分组，确保支撑层能在相机覆盖范围内完整加载。
- `base` 为远景层原支撑部件，`pages` 为中景层需延长显示的片段。两者均从原页哈希映射到四列整数，依次为原分块序号、原分块面数、首面序号及连续面数，序号从零开始。限非索引、不透明原件，一个分块只归一组，跨分块或跨页可组成一组。题字、玻璃和停放车辆单独调度。
- 按实际绘图缓冲高度和镜头计算组高。牌坊在 52 像素进入、约 45 像素退出，预取提前 6%。不在视锥内、整个包围球超出远景预算或只剩少量像素时不额外请求。远景层仍按原规则加载。
- 原有分区队列负责下载、解压、缓存和释放。同一页的原件继续使用同一个网格、顶点、材质、拾取及掩码。只有支撑页和中景页全部到齐、视野内支撑分块正常显示，才对缺席分块缩短绘制区间并启用。近景随常规通道恢复整块，额外绘制归零。预算不足时不拆组补画。诊断在 `metrics.campus.stream.structures`，记录附加绘制、三角面、首次上传字节、等待上传与预算或支撑不足的组数。

## 牌坊原件与复验

源版本与作者脚本哈希固定在 [gate_structure.py](../scripts/campus/gate_structure.py)。从原解码结果 built 第 14 组、fine 第 38 和 41 组读取实际面，重新分层后按目标块量化框、三角形三点、颜色与种类逐一匹配 22 字节原记录。6 段支撑共 1,702 面，12 段中景共 8,224 面。任何歧义、缺失或不连续都停止生成。不写入地图、接触层或场景几何。

```sh
python3 -B scripts/campus/gate_structure.py --upstream /path/to/checkout --survey /path/to/decoded --check
node_modules/.bin/tsx --test tests/structure.test.ts
export WUSHAN_URL=http://127.0.0.1:4187/
node scripts/qa/structure.mjs
MOBILE=1 node scripts/qa/structure.mjs
```

去掉 `--check` 可重建签名索引。浏览器验证使用同次构建的本地 `dist` 分页头和同机服务，输出 `local/structure/{desktop,touch}/report.json` 和对照截图。沿 x = −134.45、z = 426 至 470，按原接触层每 12 米的采样值插值，加 1.65 米镜头高度，每米检查一次，往返各 45 帧。这是镜头巡检，不涉及玩家控制器。

本机 1064×600 与 390×844，固定 8.6 时、垂直视角 56°。12 段齐全的帧数从 38 和 0 均增至 90，每端三根射线共 270 次命中。从 114 米处看，中景额外 12 次绘制、8,224 面。此处竖屏提早请求两页，共 221,364 字节压缩数据，解码驻留增加 740,160 字节。桌面常规路径已请求两页。两端每页都只请求一次，近景绘制量保持原值。测量是本机浏览器的两种视口，不代表独立移动设备帧率。
