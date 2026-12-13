<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/cover-dark.jpg">
    <img src="docs/cover.jpg" width="100%" alt="华南农业大学四季数字校园。春天的行政楼、夏天的教四钟楼、秋天的牌坊门、冬天的洪泽湖惠泽亭。">
  </picture>
</p>

<p align="center">
  <a href="#使用与商用"><img src="docs/badges.svg" alt="Blender 5.2 LTS · Python 3.13 · 脚本 GPLv3 · 工具 MIT · 提示词 CC BY 4.0"></a>
</p>

<p align="center">
  <a href="#教四钟楼">运行示例</a> ·
  <a href="#建模进度">进度</a> ·
  <a href="#一起改进华农">参与维护</a> ·
  <a href="#复刻自己的校园">提示词</a> ·
  <a href="PROMPT.md">原文</a>
</p>

**SCAU Four Seasons** 用 Blender 和 Python 重建华南农业大学五山校区。我们把脚本和提示词公开，方便熟悉华农的人指出哪里不像，也方便建模者接着改。

## 教四钟楼

封面第二格是第四教学楼的钟楼。安装 [Blender](https://www.blender.org/download/) 后，在终端运行三行命令，就能单独打开钟楼、三座圆厅、北廊和庭院。

```sh
git clone https://github.com/KevinYoung-Kw/scau-four-seasons.git
cd scau-four-seasons
blender --factory-startup -P src/campus/demo_landmark.py
```

按 **F12** 渲染。要看西侧钟面，把[示例](src/campus/demo_landmark.py)里的 `ANGLE` 从 `-36` 改为 `-58`，重跑最后一行。改楼体从 [clocktower.py](src/campus/clocktower.py) 的 `tower()` 开始。

<details>
<summary>安装提示、相机校准与全校工程依赖</summary>

示例在 Blender 5.2.2 LTS 验证过，无需外部素材。也可[下载 ZIP](https://github.com/KevinYoung-Kw/scau-four-seasons/archive/refs/heads/main.zip)，解压后从仓库根目录运行最后一行。找不到 `blender` 时，换用可执行文件的完整路径。

**行政楼机位校准**　用 Python 3.13 在独立环境运行 [fit.py](src/seasons/research/architecture/photocal/fit.py)。52 个特征点用于拟合，13 个用于检查，复算焦距约为 27.5 mm。

```sh
python3 -m pip install numpy scipy
python3 src/seasons/research/architecture/photocal/fit.py
```

**全校组装**　仓库未附整校工程、素材库、地图快照和成片。可先读[场景组装脚本](src/campus/recreate.sh)了解各阶段输入。完整运行还需要建筑轮廓、高程、植被和机位数据。

</details>

## 建模进度

**地标近景精修中。** 多数普通楼体的层数为估算，部分建筑尚未单独建模，室内仅有少量门厅和橱窗。

- [x] **校园布局**　10 个片区均有基础外景，83 个机位已渲染勘景。
- [x] **四季出样**　春夏秋冬各 4 个标准机位，[原计划的 8 组外景](PROMPT.md#L43-L50)均有代表性画面。
- [ ] **地标精修**　补齐背面、转角和街边设施，逐处核对尺寸。
- [ ] **全校复核**　逐栋核对位置和楼层，换角度检查穿模、遮挡和闪烁。

<details>
<summary><strong>十个片区的建模进度和下一步</strong></summary>

| 片区 | 已有外景 | 下一步 |
| --- | --- | --- |
| 中心区 | 行政楼、稻香草海和花径 | 核对周边楼体高度 |
| 南区 | [四栋五山老宿舍](src/campus/residence.py) | 核对背面开窗和露台 |
| 历史建筑区 | 五号楼、标本园老传达室等 | 补屋顶和背立面资料 |
| 华山 | 教学区和生活区布局 | 核对教一、教二和西园外观 |
| 燕山 | 六一运动场周边 | 确认学院楼对应关系 |
| 嵩山 | 住宅楼群 | 查证楼栋用途与旧址现状 |
| 泰山 | [教四钟楼与三座圆厅](src/campus/clocktower.py) | 核对两侧教学楼长翼的窗列 |
| 启林南 | 教五各翼基础体块 | 逐翼核对层数和立面 |
| 启林北 | 道路、稻香园周边 | 核对楼名和间距 |
| 茶山 | 教工住宅轮廓 | 补查实际楼层 |

</details>

<details>
<summary>进度依据与历史机位</summary>

R19 普通楼体台账含 553 条轮廓记录，其中 318 条有名称或用途，13 条有楼层依据。三项等权，资料完整度为 884 / 1,659 ≈ 53.3%。同一建筑可能有多个轮廓，专项地标另列，这个比例只反映台账资料。

R23 勘景册的 83 个机位中，以下机位对应原计划的 8 组外景。机位覆盖只说明该角度已出样。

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

## 一起改进华农

1. **指出哪里不像。** [提交地点纠错](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?title=%5B%E5%9C%B0%E7%82%B9%E7%BA%A0%E9%94%99%5D%20&body=%E7%89%87%E5%8C%BA%E4%B8%8E%E5%BB%BA%E7%AD%91%E5%90%8D%0A%0A%E5%B9%B4%E4%BB%BD%E5%92%8C%E8%A7%82%E5%AF%9F%E6%96%B9%E5%90%91%E6%88%96%E6%9C%BA%E4%BD%8D%E7%BC%96%E5%8F%B7%0A%0A%E6%A8%A1%E5%9E%8B%E9%87%8C%E7%9C%8B%E5%88%B0%E7%9A%84%E6%83%85%E5%86%B5%0A%0A%E5%AE%9E%E9%99%85%E6%83%85%E5%86%B5%E4%B8%8E%E4%BE%9D%E6%8D%AE%EF%BC%88%E6%96%87%E5%AD%97%E5%8D%B3%E5%8F%AF%EF%BC%89%0A%0A%E5%A6%82%E9%99%84%E5%9B%BE%EF%BC%8C%E8%AF%B7%E5%85%88%E6%B8%85%E9%99%A4%E5%AE%9A%E4%BD%8D%E3%80%81%E9%81%AE%E6%8C%A1%E4%BA%BA%E8%84%B8%E4%B8%8E%E8%BD%A6%E7%89%8C%E3%80%82)，写清地点、年份、观察方向和差异。没有照片也可以，例如“华农的小蓝是电瓶车，场景里画成了单车”。
2. **一次改一处。** Fork 仓库，找到对应脚本。固定机位和光照，渲染修改前后两张图，再换个角度检查。缺资料的部分标为推测。
3. **同步进度。** [编辑 README](https://github.com/KevinYoung-Kw/scau-four-seasons/edit/main/README.md)，更新对应片区的“已有外景”和“下一步”。整项验收通过后再把 `- [ ]` 改成 `- [x]`。在同一个拉取请求里附依据、运行命令和对照图。

只公开有权分享的资料。照片请遮挡人脸、车牌和学号并清除定位，日志请删去密钥和私人路径。

<details>
<summary><strong>复制一段提示词，协助核对或修正一栋楼</strong></summary>

> 请协助修正华农五山校区【片区、楼名】。从【观察方向或机位】看，模型的【细节】与【年份、实景依据】不符。先定位脚本，用同期照片和地图核对尺度，分清证据和推测。用“Blender＋具体问题”及英文同义词检索官方手册、国内社区和 Blender Stack Exchange，列出来源与取舍。只改有依据的部分。固定机位对比前后，再换角度检查。给出运行命令、实测结果和 README 对应行的修改建议。未实测的项目保留待核状态。

</details>

## 复刻自己的校园

替换方括号里的内容，交给能联网的模型扩写。也可以直接看[华农项目十章原文](PROMPT.md)。

<details>
<summary><strong>展开精华提示词</strong></summary>

> 我想在 Blender 里重建【地点与年代】，最想拍到【一段记忆或一个镜头】。请把我的想法扩写成可直接执行的提示词，先不建模。缺信息时只问一轮，问清哪处细节一错就不像。
>
> 要求执行者用同期地图、航拍和街景交叉核对尺度，标出推测。中英文检索 Blender 文档与三维建模案例，比较海内外社区方案，附来源。有分歧时，拟好双语问题，经我同意再向国内外社区请教。
>
> 用 Python 按真实尺度搭建可自由取景的场景，按当地物候切换四季。先做一处地标，同机位对照实拍，再用航拍、中景、地面和特写四种机位试拍，检查穿模、闪烁和光影。列出验收标准，达标后扩建，分别交付可编辑工程、脚本和样片。

</details>

## 使用与商用

允许个人、公益和商业使用。商用前欢迎[留言介绍项目](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?title=%E5%95%86%E7%94%A8%E4%BA%A4%E6%B5%81)，完全自愿，无需等待批准。

| 内容 | 许可与要求 |
| --- | --- |
| Blender 脚本与配套模块 | [GPL-3.0-only](LICENSE) · 分发时保留声明，并按 GPLv3 提供相应源码 |
| 独立工具 | [MIT](LICENSE-MIT) · 分发时保留版权与许可声明 |
| 原版提示词及模板 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hans) · 署名 KevinYoung-Kw，附原文和许可链接，注明改动 |

各脚本以文件头的 SPDX 标识为准。地图数据来源包括 [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)。封面为项目实渲，SCAU 字标用几何路径绘制，中文采用[思源宋体](https://github.com/adobe-fonts/source-han-serif/blob/release/LICENSE.txt)。第三方素材沿用各自许可。
