<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/cover-dark.jpg">
  <img src="docs/cover.jpg" width="100%" alt="华南农业大学 · 四季数字校园。Blender 与 Python 重建的行政楼花径、宁荫湖荷花、牌坊门和洪泽湖。">
</picture>
</p>

<p align="center">
  <a href="#使用与商用"><img src="docs/badges.svg" alt="Blender 5.2 LTS · Python 3.13 · 脚本 GPLv3 · 独立工具 MIT · 提示词 CC BY 4.0"></a>
</p>

<p align="center">
  <a href="#从一朵荷花开始">荷花示例</a> ·
  <a href="#建模进度">进度</a> ·
  <a href="#复刻自己的校园">提示词</a> ·
  <a href="PROMPT.md">十章原文</a> ·
  <a href="#一起改进华农">共建</a>
</p>

**SCAU Four Seasons** 用 Blender 和 Python 重建华南农业大学五山校区。我们想让相机从行政楼前的花径出发，一路走到宁荫湖边，最后停在一片荷叶下面。

**整体进度 · 正在精修地标近景。** 10 个片区都已有基础外景，原计划的 8 组外景都有代表性渲染。普通楼体多按轮廓和估计楼层搭建，部分建筑还没有独立模型。门厅和橱窗有局部布景，室内尚未系统建模。

这里公开建模脚本、工具和提示词。荷花与机位校准示例可以独立运行。整校工程、素材库、地图快照和成片未随仓库发布。

## 从一朵荷花开始

![宁荫湖荷花的抽稀网格、材质和六组部件。默认开放花有 34,764 个顶点、65,853 条边和 31,115 个面。](docs/lotus.jpg)

同一朵花，左图对齐网格和渲染结果，右图把花托、雄蕊与四轮花被分开。线框为便于观察做了抽稀。图中使用的是 [`lotus(0, 0)`](src/seasons/aquatic.py#L357) 的默认开放花。

安装 [Blender](https://www.blender.org/download/) 后，在终端运行以下命令。示例用 Blender 5.2.2 LTS 验证过，不需要另装 Python 包。

```sh
git clone https://github.com/KevinYoung-Kw/scau-four-seasons.git
cd scau-four-seasons
blender --factory-startup -P src/seasons/demo_lotus.py
```

也可以[下载 ZIP](https://github.com/KevinYoung-Kw/scau-four-seasons/archive/refs/heads/main.zip)，解压后在仓库根目录执行最后一行。找不到 `blender` 命令时，请换成 Blender 可执行文件的完整路径。

打开后按空格看花朵随风摆动，按 F12 渲染。想改花型，打开 [demo_lotus.py](src/seasons/demo_lotus.py)，替换创建花朵的那一行，再运行一次。

```python
flower = lotus(0, 0, stage="half", seed=7, animate=False)
```

`stage` 可选 `bud`、`half`、`open`、`pod`，分别对应花苞、半开、盛开、莲蓬。改 `seed` 比较同一花期的个体差异。

## 建模进度

按从全景到近景的制作顺序估算，**目前在第 3 阶段，共 4 个阶段**。地标逐处精修中，全校还需要逐栋、多角度复核。各阶段工作量不同，不能按阶段数折算出全校完成百分比。

![五山校区建模进度。外景布局和四季出样已有成果，地标精修进行中，全校复核待完成。](docs/progress.svg)

| 范围 | 当前成果 | 还缺什么 |
| --- | --- | --- |
| 校园布局 | 10 个片区均有基础外景，R23 勘景册收录 83 个已渲染机位 | 核对楼栋身份、朝向、间距和高度 |
| 四季样景 | 春夏秋冬各有一处重点场景，每处 4 个标准机位，共 16 个 | 更多地标的季节变化和连续运镜检查 |
| 地标近景 | [原计划的 8 组外景](PROMPT.md#L43-L50)均有代表性画面 | 补全背立面、临街店铺、树种和车辆细节 |
| 全校复核 | 已有局部实景对照与机位校准 | 逐栋核对重点立面，检查转角、遮挡与动画闪烁 |

<details>
<summary><strong>查看原计划 8 组外景与勘景机位</strong></summary>

以下是 R23 勘景册中可对照的代表性取景点。一个取景点只能证明镜头所见的内容。机位编号供查找脚本使用，仓库不包含勘景原片。

| 外景组 | 代表机位 |
| --- | --- |
| 行政楼与图书馆 | W36 行政楼与稻香草海、W26 图书馆 |
| 红满堂等建筑 | W24 博物馆与红满堂、W21 五号楼 |
| 历史建筑 | W22 石坊钟亭、W17 天文台 |
| 校门与桥 | W35 牌坊门、W28 西南门、W05 紫荆桥 |
| 教学与生活 | W07 第四教学大楼、W30 第六教学楼、W43 启林北宿舍、W44 华山西园饭堂 |
| 湖泊湿地 | W38 洪泽湖、W37 宁荫湖、W29 鄱阳湖湿地、W12 昭阳湖、W18 西湖 |
| 山区与启林 | W18 华山、W15 燕山、W14 嵩山、W06 泰山、W08 与 W09 启林南北 |
| 教学园地与运动场馆 | W13 实验苗圃与树木园、W11 北部试验田、W19 华山运动场、W03 综合体育馆 |

</details>

### 普通楼体资料

**基础资料完整度约 53.3%**，共 884 / 1,659 项。553 条普通楼体记录中，553 条已定位，318 条有名称或用途，13 条有楼层依据。三项等权。这一数字仅衡量台账资料。

235 条仍标为“待核建筑”，540 条楼层为估算。住宅等用途标签也计入第二项。后来单独重建的地标没有全部回填到这份基础台账。

<details>
<summary><strong>展开十个片区的进度与待核细节</strong></summary>

| 片区 | 普通记录 | 有名称或用途 | 有楼层依据 | 外景进度与缺口 |
| --- | ---: | ---: | ---: | --- |
| 中心区 | 26 | 12 | 3 | 行政楼和花径已做近景，部分楼仍沿用通用外形。 |
| 南区 | 34 | 22 | 0 | 四栋五山老宿舍分别建模，背面开窗及露台仍有推估。 |
| 历史建筑区 | 24 | 14 | 3 | 已做部分历史建筑和标本园老传达室，部分屋顶和立面待核。 |
| 华山 | 93 | 63 | 1 | 已有教学区和生活区布局，教一、教二与西园外观待核。 |
| 燕山 | 116 | 35 | 0 | 已有六一运动场周边外景，部分学院楼的对应关系待确认。 |
| 嵩山 | 81 | 70 | 3 | 已有住宅楼群，楼栋用途、门牌和旧址现状待核。 |
| 泰山 | 31 | 26 | 2 | 教四钟楼和三圆厅单独建模，部分长翼仍用通用外观。 |
| 启林南 | 16 | 13 | 1 | 教五各翼的层数和立面尚未逐一核实。 |
| 启林北 | 89 | 20 | 0 | 已有道路和稻香园周边外景，部分楼名与间距待核。 |
| 茶山 | 43 | 43 | 0 | 教工住宅采用补充轮廓，楼层为估算。 |
| **合计** | **553** | **318** | **13** | 另有北侧试验田外景。 |

一栋楼可能有多个轮廓，专项地标另行统计。排除了 508 条校外背景记录。数据供外景创作使用，不具测绘精度。

</details>

**四季样景**　春天的行政楼花径、夏天的宁荫湖荷塘和黑天鹅、秋天的牌坊门与美丽异木棉、冬天的洪泽湖与落羽杉。

**近期精修**　竹铭草海节气广场、教三东圆廊、三角市综合楼街角、绿榕园饭堂入口。背面、店铺陈设和周边植被仍有推估。

## 复刻自己的校园

把方括号里的内容换成你自己的记忆，整段交给能联网的模型。你会先得到一份详细的制作提示词。核对地点、年代和最重要的细节后，再交给能运行 Blender 的工具执行。也可以直接看[华农项目最初的十章提示词](PROMPT.md)。

> 我想在 Blender 里重建【地点与年代】，最想拍到【一段记忆或一个镜头】。请把我的想法扩写成可直接执行的提示词，先不建模。缺信息时只问一轮，问清哪处细节一错就不像。
>
> 要求执行者用同期地图、航拍和街景交叉核对尺度，标出推测。中英文检索 Blender 文档与三维建模案例，比较海内外社区方案，附来源。有分歧时，拟好双语问题，经我同意再向国内外社区请教。
>
> 用 Python 按真实尺度搭建可自由取景的场景，按当地物候切换四季。先做一处地标，同机位对照实拍，再用航拍、中景、地面和特写四种机位试拍，检查穿模、闪烁和光影。列出验收标准，达标后扩建，分别交付可编辑工程、脚本和样片。

### 从一条问题开始联网查证

例如，镜头经过树冠时，怎样保留近景叶片，又不让整片树林拖慢渲染？

1. **先找真实场景。** 用“地名＋年份＋季节＋朝向”搜校史照片和校园漫步视频，再用卫星图核对道路、树线和建筑间距。不同年代的照片分开标记。
2. **中英文各查一次。** 中文搜 `Blender 几何节点 树木实例化 近景树叶`，英文搜 `Blender geometry nodes forest instances viewport performance`。先看 [Blender 手册](https://docs.blender.org/manual/zh-hans/latest/)和 [Python API](https://docs.blender.org/api/current/)，再对照 [Blender 中国社区](https://www.blendercn.org/)与 [Blender Stack Exchange 的建模讨论](https://blender.stackexchange.com/questions/330422/)。记下软件版本、来源和适用范围。
3. **让不同意见接受同一组测试。** 固定机位、焦距、光照和输出分辨率，对比两种做法。一版全用独立网格，另一版保留近景网格、远处改用实例。各渲染两秒，比较树冠边缘闪烁、显存峰值和每帧耗时。结论不一致时，带着可公开的小场景和中英文问题向国内外社区请教，注明哪些建议经过实测。

## 一起改进华农

我们公开这套代码，是想让熟悉校园的人指出哪里不像，也让做建模的人能直接动手改。比如华农人常骑的“小蓝”是电瓶车，现有模型画成了单车。只看卫星图就很难发现这个问题。

- **熟悉校园**　[提交一条地点纠错](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?title=%5B%E5%9C%B0%E7%82%B9%E7%BA%A0%E9%94%99%5D%20)。写明地点、观察方向、大致年份、模型哪里不对。手头没有照片，文字描述也有用。
- **想改代码**　先从一栋楼、一种植物或一个机位入手。Fork 后在新分支修改，提交 [Pull Request](https://github.com/KevinYoung-Kw/scau-four-seasons/pulls)，附运行命令、Blender 版本和同机位修改前后对照。只提交有权分享的内容，保留文件原有许可。
- **保护隐私**　Issue 和 PR 都是公开的。照片请去掉定位元数据，遮挡人脸、车牌、宿舍门牌和学号。日志请删去账号、密钥、私人路径和未公开链接。

<details>
<summary><strong>源码导航、第二个示例与全校组装依赖</strong></summary>

| 想看什么 | 源码入口 |
| --- | --- |
| 四季建模与切换 | [四处样景总装](src/seasons/assemble.py) · [天气与光照](src/seasons/climate.py) · [四季面板](src/seasons/seasons.py) |
| 地图与全校场景 | [地理数据处理](src/campus/geo/) · [提取近景资产](src/campus/harvest.py) · [全校组装顺序](src/campus/recreate.sh) · [楼群与地形](src/campus/master.py) |
| 荷花与校园细节 | [花瓣](src/campus/retake27/flower27.py) · [花蕊](src/campus/retake27/filaments27.py) · [体育馆](src/campus/retake28/) · [四处外景](src/campus/r41/) |
| 镜头与渲染 | [相机路径](src/campus/journey24/dolly.py) · [补镜运镜](src/campus/r42/track42.py) · [Cycles 渲染](src/campus/colab31/gpu/clarity_render.py) |

### 用行政楼特征点反算相机

在仓库根目录的独立 Python 环境运行。示例用 Python 3.13，52 个点参与拟合，另外 13 个点用于检查。

```sh
python3 -m pip install numpy scipy
python3 src/seasons/research/architecture/photocal/fit.py
```

同目录会生成 `C15.json` 和误差表，本次复算的等效焦距约为 27.5 mm。可以在 Blender 里用 [camera.py](src/seasons/research/architecture/photocal/camera.py) 的 `install(collection)` 创建相机。

全校组装还依赖各阶段输入。四季样景需要素材库和地理缓存，`harvest.py` 从本地四季工程提取 `prep/material14.blend`。全校场景还需要建筑轮廓、高程、植被与镜头数据。`recreate.sh` 组装至基础运镜版，后续修订分别在 `retake25` 至 `retake28`、`r41` 与 `r42`。草海脚本另读 `r41/resources/glyphs.json` 与 `height.i16`。后者是 80 × 150 个小端有符号 16 位高度值，单位为毫米。

</details>

封面从左到右是行政楼花径、宁荫湖荷花、牌坊门和洪泽湖，均取自本项目的 Blender 渲染。SCAU 字标用几何路径绘制。封面中文采用[思源宋体](https://github.com/adobe-fonts/source-han-serif/blob/release/LICENSE.txt)，荷花图标注采用[思源黑体](https://github.com/adobe-fonts/source-han-sans/blob/release/LICENSE.txt)。两者均按 SIL OFL 1.1 授权，仓库未分发字体文件。

## 使用与商用

**允许个人、公益和商业使用，不限团队或公司规模。** 如果准备把它用在商业项目里，希望你能提前[给我留个言](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?title=%E5%95%86%E7%94%A8%E4%BA%A4%E6%B5%81)，简单说说打算用在哪儿。我很想知道这座数字校园后来去了哪里。留言完全自愿，无需等待回复或批准。GitHub Issue 公开可见，请勿填写保密信息。

| 内容 | 许可 | 使用时请留意 |
| --- | --- | --- |
| Blender 建模、场景控制、渲染脚本及配套模块 | [GPL-3.0-only](LICENSE) | 可以商用。向他人分发受该许可约束的程序或修改版时，按 GPLv3 保留声明、提供相应源码并沿用该许可。 |
| 独立的地图处理、机位校准等工具 | [MIT](LICENSE-MIT) | 可以修改和商用。分发副本或实质性部分时保留版权与许可声明。 |
| [十章原版提示词](PROMPT.md)与[精华模板](#复刻自己的校园) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hans) | 可以分享、改写和商用。公开分享原文或改写版时请署名 KevinYoung-Kw，附原文和许可链接，改过的地方注明有修改。 |

每个源码文件开头的 `SPDX-License-Identifier` 标明适用许可。软件许可适用于代码。单纯使用脚本渲染图片或视频，通常不会让成片自动适用 GPL。

项目所参考的地图数据来自 [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright) 等来源。外部模型、纹理、字体、校徽及其他第三方内容的权利由各自权利人保留，使用时请另行核对相应条件。
