<p align="center">
  <picture id="华农四季数字校园">
    <source media="(prefers-color-scheme: dark)" srcset="docs/cover-dark.jpg">
    <img src="docs/cover.jpg" width="100%" alt="SCAU 华南农业大学四季数字校园。四张渲染图从左到右是行政楼、五号楼、牌坊门和惠泽亭。">
  </picture>
</p>

<p align="center">
  <a href="#使用与商用"><img src="docs/badges.svg" alt="查看商用许可与署名要求。Blender 5.2 LTS · Python 3.13 · 脚本 GPLv3 · 工具 MIT · 提示词 CC BY 4.0"></a>
</p>

**华农四季数字校园**是一个非官方开源项目。我们用 Blender 和 Python 重建华南农业大学五山校区。你可以在网页里骑小蓝或小黄逛校园，也可以下载模型，接着建自己熟悉的那栋楼。

[在线骑行](https://wushan.kw-aigc.cn/) · [下载模型](docs/REBUILD.md#从哪里开始) · [建模进度](#建模进度) · [参与建模](#完善校园模型)

《五山来信》网页存档保留四季影集、双车骑行、步行和运动。打开全景地图点「西园饭堂」，或从右上角「目录」选择地点。也可以从 [西园](https://wushan.kw-aigc.cn/#xiyuan)、[教三](https://wushan.kw-aigc.cn/#jiaosan)、[华山 12、13 栋](https://wushan.kw-aigc.cn/#huashan)或[体育馆北门](https://wushan.kw-aigc.cn/#arena-north)出发。模型共建继续在各自目录进行，网页存档与后续引擎分开维护。

<details>
<summary><strong>商用许可</strong> · 代码和提示词可商用，查看具体条件</summary>

#### 使用与商用

个人、公益和商业项目都可以按下表使用代码和提示词，无需另行申请。也欢迎你[介绍你的项目](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?title=%E5%95%86%E7%94%A8%E4%BA%A4%E6%B5%81)。

| 你要使用的内容 | 许可 | 使用要求 |
| --- | --- | --- |
| Blender 脚本和配套模块 | [GPL-3.0-only](LICENSE) | 分发时保留声明，按 GPLv3 提供相应源码。 |
| 独立工具和网页客户端代码 | [MIT](LICENSE-MIT) | 分发时保留版权和许可声明。 |
| 原版提示词和模板 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hans) | 署名 KevinYoung-Kw，附上原文和许可链接，注明改动。 |

各脚本以文件开头的许可标识（SPDX）为准。模型、地图、配乐和品牌标识请分别核对来源。第三方素材沿用各自许可。

[车模来源](models/README.md) · [网页素材与署名](web/README.md#资料与署名) · [地形数据来源](src/campus/terrain74/CREDITS.md)

封面的四张图来自项目渲染。SCAU 字标由几何线条绘成，中文标题用[思源宋体](https://github.com/adobe-fonts/source-han-serif/blob/release/LICENSE.txt)，五号楼拆解图用[思源黑体](https://github.com/adobe-fonts/source-han-sans/blob/release/LICENSE.txt)。

地图数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)（[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)）。补充轮廓来自 [East Asian Buildings](https://doi.org/10.5281/zenodo.8174931)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）。

</details>

## 建模进度

**12 月 16 日 · [四区试装进度和对照图](docs/progress/r78/README.md)**　教六、竹园宾馆、泰山超市和启林南宿舍等 14 处有了局部模型。网页已接入轻量外景，Blender 整校底本仍是 R74.4，可[另存一份 R78 试装版](src/districts/facade78/README.md)。

下表统计的是 **R74.4**。我们对照楼名和楼号，查了五山校区的 **372 栋楼**。其中 **27 栋有独立模型（7.26%）**，其余 345 栋还要补建或核实。R78 试装的局部立面未计入下表。

| 数量 | 建模情况 |
| ---: | --- |
| 27&nbsp;栋 | **独立模型**。第五教学楼（教五）A 栋的模型保留了“润华楼”题字和门前的两根斜柱。 |
| 196&nbsp;栋 | **通用模型**。R74.4 中，启林南 33 栋和 34 栋沿用六层住宅模板。新试装的南院立面还没有计入。 |
| 26&nbsp;栋 | **楼号待确认**。教五的南、中、北三翼都有模型，和 B、C、D 栋的对应关系还没查清。 |
| 123&nbsp;栋 | **未找到模型**。校舍资料里提到了嵩山 21 栋，我们还没在工程里找到它。 |

**单看楼栋数，算不出全校的完成率。** 我们对照照片核过教五 [A702 自修室](docs/progress/README.md#教五-a702-自修室)的桌椅和过道，楼下入口的台阶还有待实测。

<sub>2026-12-16 · R74.4 · [逐栋清单](docs/progress/districts/buildings.csv) · [统计方法](docs/progress/districts/README.md#怎么算) · [建模记录](docs/progress/README.md)</sub>

### 在地图上找一栋楼

点开地图就能查看对应片区的清单。图上的数字是清单编号的末三位。比如启林南图上的 **009** 对应 **QN-009**，也就是学生宿舍 **33 栋**。

<p align="center">
  <a href="docs/progress/districts/audit/qilin_south.md"><img width="382" src="docs/progress/districts/audit/qilin_south.svg" alt="启林南楼栋图，教五在左，右侧是真维斯候选位置、荷园和宿舍区"></a>
  <a href="docs/progress/districts/audit/songshan.md"><img width="382" src="docs/progress/districts/audit/songshan.svg" alt="嵩山楼栋图，左下角的 001 和 002 分别是三角市和绿榕园"></a>
</p>

[十区总表](docs/progress/districts/README.md) · [宿舍楼号](docs/progress/districts/dormitories.csv) · [五山基地](docs/progress/districts/README.md#五山基地) · [校道清单](docs/progress/districts/roads.csv)

<details>
<summary>按片区打开地图和楼栋清单</summary>

[中心区](docs/progress/districts/audit/center.md) · [南区](docs/progress/districts/audit/south.md) · [历史建筑区](docs/progress/districts/audit/history.md) · [华山](docs/progress/districts/audit/huashan.md) · [嵩山](docs/progress/districts/audit/songshan.md)

[泰山](docs/progress/districts/audit/taishan.md) · [启林北](docs/progress/districts/audit/qilin_north.md) · [燕山](docs/progress/districts/audit/yanshan.md) · [启林南](docs/progress/districts/audit/qilin_south.md) · [茶山](docs/progress/districts/audit/chashan.md)

</details>

<a id="参与贡献"></a><a id="两种共建方式"></a>

## 完善校园模型

[已登记的 92 栋学生宿舍](docs/progress/districts/README.md#宿舍)里，目前只有小五山的四栋和泰山 9 栋有独立模型。欢迎从你住过的那栋楼开始。

- 记得宿舍入口朝哪边、三角市哪两家店挨着，可以[补充照片或线索](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=campus.yml)。写清地点、大概年份和观察方向就行。附图请去掉定位，遮住人脸、车牌和学号。
- 想补一段走廊或一排阳台，可以[按片区找模型和投稿](docs/progress/districts/README.md#各片区还缺什么)，直接[提 PR](CONTRIBUTING.md#修改模型)。标题像 **泰山 · 7 栋 · 调整西入口台阶** 这样写就行。还在做？先发草稿，邀请大家一起看。

## 成果展示

### 五号楼

![五号楼的屋面、楼体、门窗和台基分层展示，右侧是门廊的一跨](docs/five.jpg)

左图是[五号楼校史馆](src/campus/landmarks/landmarks.py#L325)的分层模型，从上到下能看到屋面、楼体、门窗和台基。右图画的是门廊两根柱子之间的结构，由 Nano Banana 3 参照渲染图绘制。

[下载五号楼分层模型](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/download/blender-v1.0.0/Demo-five-layers.blend) · [其他单体模型](src/campus/terrain74/README.md#先选你想改的部分) · [地形和校道](src/campus/terrain74/README.md#只建地形校道和桥隧)

<details>
<summary>用脚本生成五号楼，分别编辑 12 个部件</summary>

安装 [Blender](https://www.blender.org/download/) 后，在终端运行下面三行命令。示例在 Blender 5.2.2 LTS 上测试过，无需另外下载素材。

```sh
git clone https://github.com/KevinYoung-Kw/scau-four-seasons.git
cd scau-four-seasons
blender --factory-startup -P src/campus/demo_five.py
```

按 **F12** 渲染。想从正面看，把[示例脚本](src/campus/demo_five.py)里的 `ANGLE` 改为 `0` 后重新运行。示例省略了封面里的门楣题字。

要看上图的四层拆解，在仓库根目录运行下面的命令。

```sh
blender --factory-startup -P src/campus/demo_five.py -- --explode
```

没有 Git，可以[下载源码 ZIP](https://github.com/KevinYoung-Kw/scau-four-seasons/archive/refs/heads/main.zip)，解压后进入项目目录，直接运行以 `blender` 开头的命令。如果终端找不到 `blender`，把它换成 Blender 可执行文件的完整路径。

</details>

<details>
<summary>用行政楼的实拍照片校准机位</summary>

[校准脚本](src/seasons/research/architecture/photocal/fit.py)用 52 个特征点拟合相机参数，另留 13 个点复核，估出的焦距约为 27.5 mm。在独立的 Python 3.13 环境中运行下面两行命令。

```sh
python3 -m pip install numpy scipy
python3 src/seasons/research/architecture/photocal/fit.py
```

</details>

<a id="骑小蓝"></a>

### 骑小蓝或小黄

| [小黄和小蓝的 Blender 模型](models/) | [从牌坊出发，在线骑一圈](https://wushan.kw-aigc.cn/#gate) |
| :---: | :---: |
| [![小黄和小蓝并排停放的模型渲染](docs/ride/bikes.jpg)](models/) | [![骑小蓝穿过华农牌坊，在花坛边遇到校巴](docs/ride/through.webp)](https://wushan.kw-aigc.cn/#gate) |

[小黄](models/xiaohuang/)和[小蓝](models/xiaolan/)都能在 Blender 里编辑。在网页里点小地图选车和起点，按 **W** 加速、**B** 打铃。看见路边停着别的车？按 **F** 下车，走近车座再按一次，就能换车试骑。

[下载离线版](https://kevinyoung-kw.github.io/scau-four-seasons/wushan-ride.zip) · [网页操作与源码](web/README.md) · [参与 Web 共建](web/CONTRIBUTING.md) · [Blender 骑行镜头](src/campus/ride69/README.md)

<a id="用模型做点好玩的"></a>

做[早八游泳课](docs/progress/README.md#早上的游泳课)这段动画时，我们把镜头放在教二西侧的减速带旁。前轮先颠一下，过了将近半秒，后轮才跟上。想骑一遍自己上课的路线，可以[给地图加一个骑行起点](web/README.md#加一个骑行起点)。

### 五山作品展

[看看大家的作品](https://github.com/KevinYoung-Kw/scau-four-seasons/issues?q=is%3Aissue%20label%3Ashowcase%20sort%3Acreated-desc) · [分享截图、视频或项目链接](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=showcase.yml) · [投稿说明](docs/showcase/)

<details>
<summary>用这份提示词重建自己的学校</summary>

#### 复刻自己的校园

把【】里的内容换成你记得的地点和路线，再把这段话发给模型。也可以直接用[华农项目的完整提示词](PROMPT.md)。

> 我想用 Blender 重建【哪一年的哪所学校】，沿着【从哪里到哪里】再走一遍。我最想看见的是【一个拐角、一间教室，或你记得的某个细节】。请先帮我写一份可以照着做的三维重建提示词。
>
> 找同期地图、航拍、街景和校友照片，核对沿途楼距、坡度和树种。写清楚哪些有证据，哪些还得估。挑四处最容易认出学校的地方，按真实尺度用 Python 搭建可编辑的模型。把相机放在当年拍照的位置，对齐门窗、屋檐和地面，再走到背面检查。
>
> 按当地花期、树荫和日照安排四季。沿整条路连续试拍，检查树叶闪烁、路面倾斜和穿模。把修改前后的同机位画面、参考资料、工程和脚本一起保留。

</details>
