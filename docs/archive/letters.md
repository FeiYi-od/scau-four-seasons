# 《五山来信》历史存档

2026 年 12 月 20 日封存。新游戏、引擎和玩法在 [main](https://github.com/KevinYoung-Kw/scau-four-seasons) 同仓开发。[进入《游历五山》](https://kevinyoung-kw.github.io/scau-four-seasons/play.html) · [读引擎代码](../../engine/) · [写玩法](../../game/)

- [旧网页源码、开发指南和复测工具](https://github.com/KevinYoung-Kw/scau-four-seasons/tree/wushan-letters-archive-20261220/web)
- [完整快照](https://github.com/KevinYoung-Kw/scau-four-seasons/tree/wushan-letters-archive-20261220) · [下载快照 ZIP](https://github.com/KevinYoung-Kw/scau-four-seasons/archive/refs/tags/wushan-letters-archive-20261220.zip)
- [旧作离线版](https://kevinyoung-kw.github.io/scau-four-seasons/wushan-ride.zip) · [旧版署名](https://github.com/KevinYoung-Kw/scau-four-seasons/blob/wushan-letters-archive-20261220/web/README.md#资料与署名)

归档标签 `wushan-letters-archive-20261220` 指向 `00b1688074f056768bd9d0c9e4ae43ab14434a61`，保留当时的 WebGL 客户端、旧启动器、网页测试、模型和装配脚本。旧离线包有独立版本，构建结果可能不同。

## 单独复建旧网页

```sh
git clone --depth 1 --branch wushan-letters-archive-20261220 https://github.com/KevinYoung-Kw/scau-four-seasons.git wushan-letters
cd wushan-letters
git rev-parse HEAD
python3 web/pack.py
```

只在该快照里按旧版说明操作。现行首页仍可观看四季影集和短片，进入游戏指向五山引擎。部分地形导入器核对更早的网格签名，重做烘焙时请按 [上游清单](../../engine/content/campus/upstream.json) 取得对应提交的独立副本。日常编译直接使用随引擎提供的运行输入。
