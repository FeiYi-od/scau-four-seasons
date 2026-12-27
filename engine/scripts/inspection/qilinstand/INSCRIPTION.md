# 启林南运动场西侧主席台的校训与校徽

从跑道面向主席台，自左向右为「修德　博学」、圆形校徽、「求实　创新」。手持录像可见紫红墙、金字暗边和金底绿徽。文字采用近似的毛笔字形。按墙高 1.20 米估算，字高 45 厘米，字厚 4.1 厘米，徽盘直径 70 厘米。字距、金属色和浮雕厚度未经实测。

## 来源与许可

- [letters.json](letters.json) 只含八字的简化轮廓，保留字腔。字体为 [Ma Shan Zheng](https://github.com/googlefonts/mashanzheng)，Copyright 2018 The Ma Shan Zheng Project Authors。轮廓沿用 [SIL Open Font License 1.1](../../../content/authoring/districts/licenses/OFL-MaShanZheng.txt)。
- 徽盘使用仓库[校徽与校名标准组合](../../../content/campus/scau-logo-green.svg)左侧圆徽。按原图的内圈裁剪五道线条，将双环、图案和文字铺在金色底盘上。校徽归华南农业大学所有，来源见[校园署名](../../../content/campus/CREDITS.md)。脚本的 MIT 许可仅适用于生成代码。

## 复建

在 `engine/` 下执行，使用 NumPy 2.5.5、Shapely 2.2.0、fontTools 4.69.1。日常复建只读仓库里的轮廓与 SVG。

```sh
python -B scripts/inspection/qilinstand/inscription.py
```

从 [Google Fonts 的字体源文件](https://github.com/google/fonts/blob/main/ofl/mashanzheng/MaShanZheng-Regular.ttf) 重新提取轮廓时，在上述命令后加 `--extract /path/to/MaShanZheng-Regular.ttf`。脚本校验字体 SHA-256 后写入 `letters.json`。本次使用的字体摘要为 `6d2546bb189c732a8ca29af9e22457b152387d158aa459e4ac2ce1e51788b7fb`。
