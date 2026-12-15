<p align="center">
  <picture id="华农四季数字校园">
    <source media="(prefers-color-scheme: dark)" srcset="docs/cover-dark.jpg">
    <img src="docs/cover.jpg" width="100%" alt="华南农业大学 · 四季数字校园。依次为行政楼花径、五号楼、华农牌坊和洪泽湖惠泽亭。">
  </picture>
</p>

我们用 Blender 和 Python 重建华南农业大学五山校区。除了行政楼前的紫荆花，也想把你下课回宿舍的那条路建好。

[骑小蓝](https://wushan.kw-aigc.cn/) · [下载模型](docs/REBUILD.md) · [查楼栋](#在地图上找一栋楼) · [参与建模](#完善校园模型)

## 建模进度

[教五 A702 自修室](docs/progress/README.md#教五-a702-自修室)的桌椅和过道，我们对着实拍照片核过。再往宿舍走，启林南 33 栋和 34 栋还用着通用楼体，连从哪边进门都要再确认。

我们按楼名和楼号查了十个片区。登记的 **372 栋楼里，27 栋有独立模型（7.26%）**，其余 345 栋还要补建或核实。

| 现状 | 栋数 | 还缺什么 |
| --- | ---: | --- |
| 独立模型 | 27 | 核对背面、入口和楼前的高差 |
| 通用楼体 | 196 | 按实景补楼层、门窗、阳台和楼梯 |
| 楼号待核 | 26 | 分清相连的楼栋，对上门牌和入口 |
| 未匹配 | 123 | 查旧名和位置，找出真正漏建的楼 |

有了楼体，室内、校道和坡地还得[分开核对](docs/progress/districts/README.md#相邻工程与后续核查)。底图上另有 [327 个轮廓](docs/progress/districts/footprints.csv)没对上楼名，可能与清单重合。**目前还算不出全校的完成率。**

<sub>R74.4 · 2026-12-16 · [逐栋清单](docs/progress/districts/buildings.csv) · [统计方法](docs/progress/districts/README.md#怎么算) · [建模记录](docs/progress/README.md)</sub>

### 在地图上找一栋楼

点图可以放大看，也能查到每栋楼的记录。图上的三位数是清单编号的末三位。

<p align="center">
  <a href="docs/progress/districts/audit/qilin_south.md"><img width="382" src="docs/progress/districts/audit/qilin_south.svg" alt="启林南楼栋图，教五在左，右侧是真维斯候选位置、荷园和宿舍区"></a>
  <a href="docs/progress/districts/audit/songshan.md"><img width="382" src="docs/progress/districts/audit/songshan.svg" alt="嵩山楼栋图，左下角的 001 和 002 分别是三角市和绿榕园"></a>
</p>

- [**启林南**](docs/progress/districts/audit/qilin_south.md)的 009 和 010 是 33 栋和 34 栋。标着问号的 005 还在核实。从荷园出来，往哪边走能到真维斯学生活动中心的入口？
- [**嵩山**](docs/progress/districts/audit/songshan.md)的 001 和 002 是三角市和绿榕园。两座楼都有独立模型，沿街的店面还得按年份核对。还记得你常去的那家店，隔壁卖什么吗？

[全校分区图](docs/progress/districts/README.md) · [宿舍](docs/progress/districts/dormitories.csv) · [五山基地](docs/progress/districts/bases.csv) · [校道](docs/progress/districts/roads.csv)

<details>
<summary>按片区查看待补的楼和路</summary>

| 片区 | 可以从这里开始 |
| --- | --- |
| [中心区](docs/progress/districts/audit/center.md) | 确认竹园宾馆 A、B、C 栋分别对应哪一翼。 |
| [南区](docs/progress/districts/audit/south.md) | 查黑山 12 栋的位置，核对教六和礼堂的分界。 |
| [历史建筑区](docs/progress/districts/audit/history.md) | 补五号楼背面的窗列，核实农博馆办公楼的位置。 |
| [华山](docs/progress/districts/audit/huashan.md) | 把 8 至 18 栋宿舍的入口和连廊逐一对上楼号。 |
| [嵩山](docs/progress/districts/audit/songshan.md) | 核实 21 栋的位置，补三角市沿街铺面和绿榕园的门廊。 |
| [泰山](docs/progress/districts/audit/taishan.md) | 核实创新创业学院 18 栋和宿舍 28 栋的位置，补宿舍门口的坡道。 |
| [启林北](docs/progress/districts/audit/qilin_north.md) | 补 41 至 59 栋的阳台和首层，找出农学院基地综合楼和温室。 |
| [燕山](docs/progress/districts/audit/yanshan.md) | 辨认六一北研究生宿舍 1 栋，和教工住宅区分开。 |
| [启林南](docs/progress/districts/audit/qilin_south.md) | 核对真维斯的位置，补 33、34 栋的入口和连廊。 |
| [茶山](docs/progress/districts/audit/chashan.md) | 按门牌和楼梯单元辨认住宅，确认哪些楼加装了电梯。 |

</details>

<a id="参与贡献"></a><a id="两种共建方式"></a>

## 完善校园模型

[登记的 92 栋宿舍](docs/progress/districts/README.md#宿舍)里，只有小五山的四栋和泰山 9 栋有独立模型。欢迎从你住过的那一栋开始，补一段走廊、一排阳台，或是楼下那几级台阶。

- [留一条线索](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=campus.yml)。写下地点、大概年份、你站在哪儿往哪边看。没有照片也行。附图请先去掉定位，遮住人脸、车牌和学号。
- [动手改模型](docs/REBUILD.md#按模块共建)。一次改一处，带上参考资料和同机位的前后对照图，[提交修改](CONTRIBUTING.md#修改模型)。

## 成果展示

### 五号楼

![五号楼的屋面、楼体、门窗和台基分层展示，右侧是门廊的一跨](docs/five.jpg)

左图是[五号楼校史馆](src/campus/landmarks/landmarks.py#L325)的分层模型。门廊共有六根柱子，右图选了其中一跨，由 Nano Banana 3 参照模型渲染图绘制。

[下载五号楼分层模型](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/download/blender-v1.0.0/Demo-five-layers.blend) · [其他单体模型](src/campus/terrain74/README.md#先选你想改的部分) · [地形和校道](src/campus/terrain74/README.md#只建地形校道和桥隧)

<details>
<summary>从源码打开五号楼，拆开 12 个部件</summary>

安装 [Blender](https://www.blender.org/download/) 后运行以下命令。示例已在 Blender 5.2.2 LTS 验证，无需额外素材。

```sh
git clone https://github.com/KevinYoung-Kw/scau-four-seasons.git
cd scau-four-seasons
blender --factory-startup -P src/campus/demo_five.py
```

按 **F12** 渲染。把[示例脚本](src/campus/demo_five.py)里的 `ANGLE` 改为 `0` 可以看正立面。示例省略了封面精修版的门楣题字。

要看上图的四层拆解，在仓库根目录运行以下命令。

```sh
blender --factory-startup -P src/campus/demo_five.py -- --explode
```

找不到 `blender` 命令时，换成 Blender 可执行文件的完整路径。也可以[下载源码 ZIP](https://github.com/KevinYoung-Kw/scau-four-seasons/archive/refs/heads/main.zip)，解压后从仓库根目录运行。

</details>

<details>
<summary>用行政楼的实拍照片校准机位</summary>

[校准脚本](src/seasons/research/architecture/photocal/fit.py)用 52 个特征点拟合相机参数，另留 13 个点复核，估出的焦距约为 27.5 mm。在独立的 Python 3.13 环境中运行下面两行命令。

```sh
python3 -m pip install numpy scipy
python3 src/seasons/research/architecture/photocal/fit.py
```

</details>

### 骑小蓝

| [小黄和小蓝的 Blender 模型](models/) | [从牌坊出发，在线骑一圈](https://wushan.kw-aigc.cn/) |
| :---: | :---: |
| [![小黄和小蓝并排停放的模型渲染](docs/ride/bikes.jpg)](models/) | [![骑小蓝穿过华农牌坊，在花坛边遇到校巴](docs/ride/through.webp)](https://wushan.kw-aigc.cn/) |

[小黄](models/xiaohuang/)和[小蓝](models/xiaolan/)都能在 Blender 里编辑。网页里骑的是小蓝，点小地图选起点，按 **W** 加速、**B** 打铃。

[下载离线版](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/download/ride-v1.0.0/wushan-ride.html) · [网页操作与源码](web/README.md) · [Blender 骑行镜头](src/campus/ride69/README.md)

### 用模型做点好玩的

做[早八游泳课](docs/progress/README.md#早上的游泳课)时，我们把镜头放在教二西侧的减速带旁。小蓝的前轮爬上去，隔了将近半秒，后轮才跟着颠一下。你也可以[给地图加一个起点](web/README.md#加一个骑行起点)，从自己的宿舍楼下出发。

#### 五山作品展

[看看大家的作品](https://github.com/KevinYoung-Kw/scau-four-seasons/issues?q=is%3Aissue%20label%3Ashowcase%20sort%3Acreated-desc) · [发一张截图、一段视频或你的项目链接](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=showcase.yml) · [投稿说明](docs/showcase/)

<details>
<summary>也想建自己的学校？展开重建提示词</summary>

#### 复刻自己的校园

把括号里的内容换成你的记忆。这里也有[华农项目的完整提示词](PROMPT.md)。

> 我想用 Blender 重建【哪一年的哪所学校】，沿着【从哪里到哪里】再走一遍。我最想看见的是【一个拐角、一间教室，或你记得的某个细节】。请先帮我写一份可以照着做的三维重建提示词。
>
> 找同期地图、航拍、街景和校友照片，核对沿途楼距、坡度和树种。写清楚哪些有证据，哪些还得估。挑四处最容易认出学校的地方，按真实尺度用 Python 搭建可编辑的模型。把相机放在当年拍照的位置，对齐门窗、屋檐和地面，再走到背面检查。
>
> 按当地花期、树荫和日照安排四季。沿整条路连续试拍，检查树叶闪烁、路面倾斜和穿模。把修改前后的同机位画面、参考资料、工程和脚本一起保留。

</details>

---

<p align="center">
  <a href="#使用与商用"><img src="docs/badges.svg" alt="Blender 5.2 LTS · Python 3.13 · 脚本 GPLv3 · 工具 MIT · 提示词 CC BY 4.0"></a>
</p>

<details>
<summary>使用与商用 · 许可、署名与素材来源</summary>

#### 使用与商用

允许个人、公益和商业使用。商用前欢迎[留言介绍项目](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?title=%E5%95%86%E7%94%A8%E4%BA%A4%E6%B5%81)，完全自愿，无需等待批准。

| 内容 | 许可与要求 |
| --- | --- |
| Blender 脚本与配套模块 | [GPL-3.0-only](LICENSE) · 分发时保留声明，并按 GPLv3 提供相应源码 |
| 独立工具与网页客户端代码 | [MIT](LICENSE-MIT) · 分发时保留版权与许可声明 |
| 原版提示词及模板 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hans) · 署名 KevinYoung-Kw，附原文和许可链接，注明改动 |

本项目由社区独立维护，非校方发布。各脚本以文件头的 SPDX 标识为准，第三方素材沿用各自许可。

- 封面的四季画面来自项目渲染。校徽和校名字样取自[华南农业大学视觉形象识别系统](https://www.scau.edu.cn/xxbs_17923/list.htm)，权利归校方。项目标题用[思源宋体](https://github.com/adobe-fonts/source-han-serif/blob/release/LICENSE.txt)，拆解图用[思源黑体](https://github.com/adobe-fonts/source-han-sans/blob/release/LICENSE.txt)。
- 地图数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)（[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)）。补充轮廓来自 [East Asian Buildings](https://doi.org/10.5281/zenodo.8174931)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）。

[地形数据来源](src/campus/terrain74/CREDITS.md) · [网页素材与署名](web/README.md#资料与署名) · [两款车模的来源](models/README.md)

</details>
