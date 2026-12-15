# 五山来信 · 共建手册

[回到首页](README.md) · [小蓝车库](models/xiaolan/) · [网页版开发](web/) · [五山作品展](docs/showcase/) · [编辑本页](https://github.com/KevinYoung-Kw/scau-four-seasons/edit/main/REFERENCE.md)

这里是随代码一起维护的 Reference。地点记错了、路口少了一排树，或者你有一份新教程，都可以直接点「编辑本页」，预览后提交 PR。想先讨论，欢迎[开一个 Issue](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new)。

<p align="center">
  <a href="#使用与商用"><img src="docs/badges.svg" alt="Blender 5.2 LTS · Python 3.13 · 脚本 GPLv3 · 工具 MIT · 提示词 CC BY 4.0"></a>
</p>

<p align="center">
  <a href="#建模进度">建模进度</a> ·
  <a href="#五号楼">运行示例</a> ·
  <a href="#复刻自己的校园">提示词</a> ·
  <a href="PROMPT.md">华农原文</a> ·
  <a href="#参与贡献">参与贡献</a>
</p>

**SCAU Four Seasons** 用 Blender 和 Python 重建华南农业大学五山校区的四季外景。这里公开了建模脚本、机位校准工具和[原版提示词](PROMPT.md)，方便大家核对校园细节，继续补建。仓库包含可独立打开的两款小蓝和网页使用的压缩场景。完整校区 Blender 母工程及原始素材库未随仓库发布。

## 骑行与二创

| 想做什么 | 从哪里开始 |
| --- | --- |
| 骑过牌坊、给车换色、选一条上课路 | [试玩和操作说明](web/README.md) |
| 拆车改造、查看车身尺寸 | [R57 独立 Blender 车模和 R69 骑行网格](models/xiaolan/README.md) |
| 改骑行起点、配色或渲染 | [网页源码与构建](web/README.md#自己动手) |
| 了解过减速带与戴头盔的动画 | [骑行建模](src/campus/ride69/README.md) |
| 展示自己的作品 | [五山作品展](docs/showcase/README.md) |

## 建模进度

`█████████████░░░░░░░` **65%**　外景 26/40

| 阶段 | 片区 | 进度 |
| :--- | ---: | :--- |
| 基础布局 | 10/10 | `██████████` |
| 地标建模 | 8/10 | `████████░░` |
| 近景渲染 | 8/10 | `████████░░` |
| 逐栋复核 | 0/10 | `░░░░░░░░░░` |

进度只计 10 个片区的 40 项外景任务。逐栋复核仍为 0/10，室内单独记录。

**2026 年 12 月 15 日**　启林南补记教五专项建模和近景实渲，各 1 项。新增[润华楼正门、连廊和 A702 自修室实渲](docs/progress/README.md)，同步记录三角市与绿榕园的实拍核对，以及启林北到华山游泳场的骑行支线。

[早八游泳课 · 骑行建模](src/campus/ride69/README.md)　新增教二西侧六机位过带、启林北取盔与扣盔代码。可直接用 Python 复算前后轮的时间差。[五山地形](docs/progress/README.md#五山地形)另行校正，以上均不增加外景分数。

<details>
<summary>十个片区的得分、机位和待核细节</summary>

| 片区 | 得分 | 建筑与机位 | 待核细节 |
| --- | :---: | --- | --- |
| 中心区 | 3/4 | [图书馆门廊](src/campus/libdetail.py) W65 | 周边楼高 |
| 南区 | 3/4 | [五山老宿舍](src/campus/residence.py) W77 | 背窗和露台 |
| 历史建筑区 | 3/4 | [五号楼](src/campus/landmarks/landmarks.py#L325) W71 | 背立面 |
| 华山 | 3/4 | [标本园老传达室](src/campus/history.py#L32) W83 | 教一、教二外观 |
| 嵩山 | 3/4 | [绿榕园饭堂](src/campus/r41/green.py) G1 | 住宅楼用途 |
| 泰山 | 3/4 | [第四教学楼](src/campus/clocktower.py) W61 | 两翼窗列 |
| 启林北 | 3/4 | [稻香园饭堂](src/campus/dining.py#L79) W67 | 宿舍间距 |
| 燕山 | 1/4 | 六一运动场周边 | 学院楼位置 |
| 启林南 | 3/4 | [教五润华楼、北院连廊](docs/progress/README.md#启林南的两项外景记录) | 各翼层数、桥层与窗列 |
| 茶山 | 1/4 | 教工住宅 | 楼层和立面 |

每区按四项计分。建好基础布局、为至少一座地标单独编写建模代码、渲染该地标近景、逐栋核对位置和立面（含层数），各得 1 分。只计有记录的项目。

[W 系列](src/campus/route.py#L95-L123)来自 83 个勘景机位，[G1](src/campus/r42/track42.py#L10-L11) 是绿榕园门前的近景。教五采用独立近景机位。四季样片每季另有 4 个标准机位，不重复计分。

更新时请在同一份 [共建手册](https://github.com/KevinYoung-Kw/scau-four-seasons/edit/main/REFERENCE.md) 里改分区得分、对应阶段和总进度。每项占 2.5 个百分点，总条每格 5%，半格用 `▌`。

</details>

## 五号楼

![五号楼分层模型和门廊一跨的构件示意](docs/five.jpg)

左图从[校史馆模型](src/campus/landmarks/landmarks.py#L325)拆出屋面、楼体、门窗与台基。右图以项目渲染为参考，由 Nano Banana 3 绘制，展示门廊的一跨。完整模型有六根廊柱。

安装 [Blender](https://www.blender.org/download/) 后，在终端运行以下命令。示例已在 Blender 5.2.2 LTS 验证，无需外部素材。

```sh
git clone https://github.com/KevinYoung-Kw/scau-four-seasons.git
cd scau-four-seasons
blender --factory-startup -P src/campus/demo_five.py
```

按 **F12** 渲染。默认显示整栋楼，把[示例](src/campus/demo_five.py)中的 `ANGLE` 改成 `0` 可看正立面。示例省略了封面精修版的门楣题字。

要得到上图左侧的 4 层拆解视图，运行下面的命令。12 个部件可独立编辑。

```sh
blender --factory-startup -P src/campus/demo_five.py -- --explode
```

<details>
<summary>安装、机位校准与全校工程依赖</summary>

也可以[下载 ZIP](https://github.com/KevinYoung-Kw/scau-four-seasons/archive/refs/heads/main.zip)，解压后在仓库根目录运行任一 `blender` 命令。若系统找不到 `blender`，换用可执行文件的完整路径。

[行政楼机位校准](src/seasons/research/architecture/photocal/fit.py)使用 52 个特征点拟合、13 个点复核，估计焦距约 27.5 mm。用 Python 3.13 在独立环境运行以下命令。

```sh
python3 -m pip install numpy scipy
python3 src/seasons/research/architecture/photocal/fit.py
```

[全校组装脚本](src/campus/recreate.sh)还依赖建筑轮廓、高程、植被和机位等数据。仓库不含这些输入文件。

</details>

## 复刻自己的校园

把地点和记忆填进【】里，交给能联网的模型扩写。例如「毕业那年的五山校区，午后刚下过雨，我骑着小蓝穿过花径，车筐里落了几片花瓣」。[华农项目的完整提示词](PROMPT.md)保留了原来的十章。

<details>
<summary>展开重建提示词模板</summary>

> 我想重建【地点和年代】，最想重看的是【一段记忆】。请把它写成一份可直接执行的 Blender 三维重建提示词，先不建模。信息不足时只问一轮。我从哪儿走到哪儿？拐过弯第一眼看见什么？哪个细节一错，我就认不出这里？
>
> 先联网找同期地图、航拍、老照片和路人拍的视频，沿途核对地形、楼距、树种和路口。用已知路宽或门洞尺寸定比例，从檐线和窗列还原机位。资料有冲突，注明年代与依据，分清实证和推测。用中英文查 Blender 手册和建模案例，比较国内外社区的做法。
>
> 把我的记忆写成一段能连续拍完的运镜。相机在哪里下降？什么挡住了视线？走到哪一步才露出地标？沿途挑四处最能检验真实感的场景，逐处写清建筑细节和生活痕迹。按当地气候写出四季的花期、枝叶疏密、落花和日照变化。
>
> 要求用 Python 在统一尺度下搭建可编辑的三维场景。先做这四处，分别渲染航拍远景、中景、平视和特写。对齐实拍，再绕到背面看屋檐厚度、窗洞进深。连续试拍，检查树叶闪烁、贴图拉伸和重复动作。请熟悉这里的人指出最不像的地方，改完重拍再扩建。
>
> 只输出完整提示词，逐处写明做法和验收标准，把可编辑工程、脚本和四季样片列为交付物。

</details>

## 参与贡献

- [提交 Issue](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new) 时写明建筑、年份、观察方向和具体差异。附图请先去掉定位，遮住人脸、车牌和学号。
- 提交 PR 时附上改动依据、Blender 版本、运行命令和同机位前后对照图。换个角度检查遮挡，再更新对应片区的记录。
- 遇到建模难题，用中文和英文分别搜索所用的 Blender 版本和具体问题，对照[官方手册](https://docs.blender.org/manual/zh-hans/latest/)、[Blender 中国社区](https://www.blendercn.org/)和 [Blender Stack Exchange](https://blender.stackexchange.com/) 的做法。向国内外社区请教时，附最小示例和报错信息。

## 使用与商用

允许个人、公益和商业使用。商用前欢迎[留言介绍项目](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?title=%E5%95%86%E7%94%A8%E4%BA%A4%E6%B5%81)，完全自愿，无需等待批准。

| 内容 | 许可与要求 |
| --- | --- |
| Blender 脚本与配套模块 | [GPL-3.0-only](LICENSE) · 分发时保留声明，并按 GPLv3 提供相应源码 |
| 网页客户端代码与独立工具 | [MIT](LICENSE-MIT) · 分发时保留版权与许可声明 |
| 原版提示词及模板 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hans) · 署名 KevinYoung-Kw，附原文和许可链接，注明改动 |

[网页素材来源与使用说明](web/README.md#资料与署名) · [车模来源与说明](models/xiaolan/README.md)

各脚本以文件头的 SPDX 标识为准。地图数据来源包括 [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)。原版封面为项目实渲，SCAU 字标用几何路径绘制，封面中文采用[思源宋体](https://github.com/adobe-fonts/source-han-serif/blob/release/LICENSE.txt)，拆解图采用[思源黑体](https://github.com/adobe-fonts/source-han-sans/blob/release/LICENSE.txt)。第三方素材沿用各自许可。
