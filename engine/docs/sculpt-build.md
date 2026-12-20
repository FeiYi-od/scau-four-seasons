# 从原始网格重建人物头部

`scripts/atelier/sculpt/build.py` 从原始数据生成一份新的 WSFC v6 资源。它按脚本位置定位仓库，按调用者的工作目录解析输出路径。构建不读取现成的 `public/models/atelier.bin.gz`。

## 离线复现

先备好仓库的 Node 依赖、Chrome、uv 及其本地 Python 和依赖缓存。脚本固定 Python 3.12、NumPy 2.5.5、SciPy 1.18.1。实测环境为 Apple Silicon、Python 3.12.14、Playwright Core 1.64.1、Chrome for Testing 156.0.8078.4。可用 `CHROME_PATH` 指向本机浏览器。

在 `engine/` 目录执行下面的命令。用 `--node /绝对路径/node` 选择 Node，省略时用 PATH 中的 `node`。从其他目录调用时，把脚本路径换成绝对路径。

```sh
mkdir -p local
run=$(mktemp -d local/sculpt.XXXXXX)
uv run --offline --script scripts/atelier/sculpt/build.py "$run/atelier.bin.gz" --check > "$run/summary.json"
cmp "$run/atelier.bin.gz" public/models/atelier.bin.gz
```

`--check` 逐项核对[基线摘要](../scripts/atelier/sculpt/baseline.json)。原始基线在官方 macOS arm64 Node 22.11.0 和 24.21.0 上均逐字节复现。Homebrew Node 26.13.0 链接系统 zlib 1.2.12，实际压缩流不同。若仅 `packedSha256` 和字节数不同，先核对 `node -p 'process.versions.zlib'`，再选用已验证的 Node 重建。脚本在这种情况下仍拒绝通过基线检查。

输出目录需支持硬链接。中间文件都在同一文件系统的新临时目录里，验证完成后才原子创建目标。已有文件、悬空符号链接或另一进程抢先创建的同名条目都会保留，命令以非零状态退出。

## 修改与复核

1. `topology.py` 对照[来源清单](../art/atelier/upstream/sources.json)校验三个压缩包、解压原文和许可。它读取 hm08 的 body 和眼关节，先分别施加两个目标，再把坐标转为毫米。
2. `measure.mjs` 用 Canvas 从两张白模图及 `sculpt.json` 得到轮廓。`fit.py` 读取四份 `*.guides.json`，依次拟合乔一、林澈、小宁和阿骏。每份标注的 40 个侧面和 30 个下颌、面部地标都须匹配 `landmarks.json` 中从原始顶点到裁切网格的映射。
3. `refit.py` 和 `cage.py` 共同生成四套同拓扑网格，验证顶点顺序、标签、面索引，保留七圈可动颈部与闭眼偏移。`horizon.mjs` 计算顶点遮蔽，`pigment.mjs` 用同批四张三视图烘焙颜色并压缩。图像测量与采样均由 Node 调用浏览器完成。
4. 有意改变几何或绘制时，在新目录生成候选文件，去掉 `--check`。标准输出就是完整的新摘要，可以直接和旧摘要比较。

```sh
run=$(mktemp -d local/sculpt.XXXXXX)
uv run --offline --script scripts/atelier/sculpt/build.py "$run/atelier.bin.gz" > "$run/baseline.json"
diff -u scripts/atelier/sculpt/baseline.json "$run/baseline.json"
```

`formSha256` 分别覆盖四套坐标及闭眼偏移。`geometrySha256` 覆盖未压缩的 v4 几何块及公共拓扑。`visibilitySha256`、`pigmentSha256` 分别定位遮蔽和颜色变化。`payloadSha256` 覆盖整个 v6 载荷。核对[正交视图](atelier-turnaround.md)和颈部测试后，将通过验收的资源与 `scripts/atelier/sculpt/baseline.json` 一起更新。单纯重雕无需更改上游清单。

## 原始资产

[MakeHuman Community 固定版本](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482)的 [base.obj](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/3dobjs/base.obj)、[女体目标](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/targets/macrodetails/asian-female-young.target)与[男体目标](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/targets/macrodetails/asian-male-young.target)按原字节压缩保存，保留原作者与权利说明。三份上游数据附带 [CC0 1.0 原文](../art/atelier/upstream/LICENSE.ASSETS.md)。项目原画、标注和脚本各自沿用原有许可。
