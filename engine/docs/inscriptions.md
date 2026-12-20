# 让建筑上的一整组题字按可读尺寸出现

牌坊六字是上游 Blender 里 `src/seasons/architecture.py` 的 `inscription` 字形网格。上游以马善政体近似原题字。本次复用 WSP 中原有的 4,189 个金漆面，未另排文字或替换书法。对照开关为 `?inscriptions=0`。

## 作者接入

将 [gateInscription.json](../src/view/gateInscription.json) 格式的配置和渲染画布传给 `Landscape` 的可选参数 `{lettering,screen}`，接线示例见 [campusView.ts](../src/adapters/campusView.ts)。

- `geometry` 是目标几何包的 SHA-256。每组写稳定的 `id`、上游 `source`、单个源页 ID `page`、实际米制世界包围盒 `bounds` 与朝外法向 `front`。包围盒顺序为 xmin、ymin、zmin、xmax、ymax、zmax。
- `height` 取典型单字高度（米），`minPixels` 取该字开始值得辨读的最小像素数。透视估算采用实际渲染缓冲高度、相机投影、观察距离与正面夹角。在正面且位于视锥内，进入时要求达到阈值，离开时保留 2 像素余量，提前半像素允许装入整组所属的原页。这里的可读尺寸是调度依据，树冠、前车和墙体仍会真实遮挡。
- `spans` 每行依次为源分块序号、原有面数、首面序号与面数，序号从零开始。把同一块中的字面排成连续区间，优先放在首部或尾部。两端位置只切换绘制区间。若在中部，追加顶点索引并保留原面地址。
- 每组共用同一个细节页（第 2 层）。一个分块只归一个组，不能同时用于独立物件远景。字面和建筑本体共用顶点、颜色和原材质，已显示的本体不会再叠画一层字。源页不匹配时保持原有层次，更新模型后需从新包重新核对源面。

本机采用 9 像素进入、7 像素退出。正对题字、56° 垂直视角，每 2 米采样，600 像素高画面约 58 米进入、78 米退出，844 像素高画面约 82 米进入、108 米退出。全组共用一个 572,934 字节的原页。已加载时不重复请求。若该页仅为题字提前装入，原页解码额外驻留约 2.2 MiB，远景至多增加 2 次绘制，近景不增加绘制。

## 复验

```sh
node_modules/.bin/tsx --test tests/inscription.test.ts
export WUSHAN_URL=http://127.0.0.1:4187/
node scripts/qa/inscription.mjs
MOBILE=1 node scripts/qa/inscription.mjs
```

两端分别输出到 `local/inscription/desktop` 与 `local/inscription/touch`。报告保留原页请求、四组机位采样、实画面数与六个字的源面射线。远处树叶会占满射线结果，故采用实际绘制调用判定是否齐全，同时在 52 米内逐字核对射线命中。
