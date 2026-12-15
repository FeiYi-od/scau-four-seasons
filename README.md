<p align="center">
  <picture id="华农四季数字校园">
    <source media="(prefers-color-scheme: dark)" srcset="docs/cover-dark.jpg">
    <img src="docs/cover.jpg" width="100%" alt="华南农业大学四季数字校园封面。从左至右为行政楼花径、五号楼、华农牌坊和洪泽湖惠泽亭。">
  </picture>
</p>

<p align="center">
  <a href="#使用与商用"><img src="docs/badges.svg" alt="Blender 5.2 LTS · Python 3.13 · 脚本 GPLv3 · 工具 MIT · 提示词 CC BY 4.0"></a>
</p>

**SCAU Four Seasons** 是一个开放共建的三维建模项目。我们用 Blender 和 Python 还原华南农业大学五山校区。你可以补上记忆里的校园细节，也可以拿现有模型拍短片、做动画、开发游戏。

<p align="center">
  <a href="#建模进度">建模进度</a> · <a href="src/campus/terrain74/">Blender 源工程</a> · <a href="#完善校园模型">完善模型</a> · <a href="#用模型做点好玩的">探索玩法</a> · <a href="#成果展示">成果展示</a>
</p>

## 建模进度

**五山校区仍在建模初期。** 逐栋查到的 372 栋主体里，27 栋能确认有专项模型（7.26%）。这 27 栋仍有待核细节，整栋验收率暂时无法给出。

| 已有专项模型 | 只有通用楼体 | 有候选，未对上楼号 | 未找到可靠对应 |
| ---: | ---: | ---: | ---: |
| 27 栋 | 196 栋 | 26 栋 | 123 栋 |

[十区地图和负责人](docs/progress/districts/README.md) · [逐栋查缺口](docs/progress/districts/buildings.csv) · [宿舍楼号](docs/progress/districts/dormitories.csv) · [五山基地](docs/progress/districts/bases.csv) · [原始轮廓](docs/progress/districts/footprints.csv) · [校道](docs/progress/districts/roads.csv)

例如[启林南](docs/progress/districts/audit/qilin_south.md)，教五 A 栋有专项模型，荷园饭堂、33 栋和 34 栋只有通用楼体，真维斯学生活动中心还在核位置。全校另有 327 个轮廓未配上明确楼名，可能和已有清单重合。**目前不能把楼栋占比换算成整个校园的完成度。**

2026 年 12 月 16 日按 R74.4 整校对象核查。建模和渲染已暂停。[核查方法与原始依据](docs/progress/districts/README.md#怎么算) · [此前的分区试装](docs/progress/README.md#r76-分区试装)

<details>
<summary>历史记录 · 旧版分区计分方法与勘景机位</summary>

旧规则给每区的基础布局、至少一座地标单独建模、该地标近景渲染和全区逐栋复核各记一项。十区各有前三项记录，累计 30/40。即使同区还有几十栋没做，也会显示 75%。本页已停用这项进度条。

| 片区 | 旧里程碑 | 建筑与机位 | 待核细节 |
| --- | :---: | --- | --- |
| 中心区 | 3/4 | [图书馆门廊](src/campus/libdetail.py) W65 | 周边楼高 |
| 南区 | 3/4 | [五山老宿舍](src/campus/residence.py) W77 | 背窗和露台 |
| 历史建筑区 | 3/4 | [五号楼](src/campus/landmarks/landmarks.py#L325) W71 | 背立面 |
| 华山 | 3/4 | [标本园老传达室](src/campus/history.py#L32) W83 | 教一、教二外观 |
| 嵩山 | 3/4 | [绿榕园饭堂](src/campus/r41/green.py) G1 | 住宅楼用途 |
| 泰山 | 3/4 | [第四教学楼](src/campus/clocktower.py) W61 | 两翼窗列 |
| 启林北 | 3/4 | [稻香园饭堂](src/campus/dining.py#L79) W67 | 宿舍间距 |
| 燕山 | 3/4 | [六一东看台](src/districts/yanshan/evidence.md) | 跑道边缘与莘园前场 |
| 启林南 | 3/4 | [教五润华楼、北院连廊](docs/progress/README.md#启林南的两项外景记录) | 各翼层数、桥层与窗列 |
| 茶山 | 3/4 | [教工住宅北面](src/districts/chashan/evidence.md) | 门牌归并、加梯与南立面 |

[W 系列](src/campus/route.py#L95-L123)为勘景机位，[G1](src/campus/r42/track42.py#L10-L11) 为绿榕园门前的近景。试装、渲染与正式整校分开登记。

[补充照片或线索](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=campus.yml) · [更新进度的方法](REFERENCE.md#建模进度)

</details>

<details>
<summary>近期更新 · 教五、三角市、绿榕园与早八骑行</summary>

**2026 年 12 月 15 日**　启林南补记教五专项建模和近景实渲，各 1 项。新增[润华楼正门、连廊和 A702 自修室实渲](docs/progress/README.md)，同步记录三角市与绿榕园的实拍核对，以及启林北到华山游泳场的骑行支线。

[早八游泳课 · 骑行建模](src/campus/ride69/README.md)　新增教二西侧六机位过带、启林北取盔与扣盔代码。可直接用 Python 复算前后轮的时间差。[五山地形](docs/progress/README.md#五山地形)另行校正，以上均不增加外景分数。

</details>

[查看建模记录](docs/progress/README.md) · [查阅共建手册](REFERENCE.md)

<a id="参与贡献"></a>

## 两种共建方式

### 完善校园模型

五号楼正面的六根廊柱已经建好了，背面的窗户还在核对。你拍的一张照片，能帮大家把窗户建对。下一位创作者，或许就会把镜头架在那扇窗前。

- **补一个视角。** 拍下五号楼的背面，或教四两翼的窗列。[发来照片](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=campus.yml)，注明年份和拍摄方向。
- **补一段记忆。** [三角市和绿榕园](docs/progress/README.md#三角市与绿榕园)的店招换过几回。写下你记得的年份、店名和隔壁那家店，就能帮大家[核对当年的街景](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=campus.yml)。
- **改一处模型。** 从[五号楼示例](#五号楼)开始，改一处窗框或门廊，在同一机位渲染前后两张图，连同依据一起[提交修改](CONTRIBUTING.md#完善校园模型)。

### 用模型做点好玩的

把一栋楼建好，还能怎么玩？你可以让屋顶飞起来，也可以把每天走的那条路做成一道只有校友才懂的题。

| 想试试什么 | 可以从这里开始 |
| --- | --- |
| 做一段建筑拆解动画 | [把五号楼拆成 12 个部件](#五号楼)，让屋顶、窗框、台基依次归位。 |
| 拍一部《我的早八》 | 在[骑行地图里加一个起点](web/README.md#加一个骑行起点)，从宿舍骑到教室。在同一个路口拍下四季，再剪成一条短片。 |
| 给校友出一道认路题 | [Fork 仓库](https://github.com/KevinYoung-Kw/scau-four-seasons/fork)，在网页版里隐藏地名，只留一个路口、一棵树，让大家猜这是哪儿。 |

<details>
<summary>也想建自己的学校？展开校园重建提示词</summary>

#### 复刻自己的校园

把地点和记忆填进【】里，交给能联网的模型扩写。例如「毕业那年的五山校区，午后刚下过雨，我骑着小蓝穿过花径，车筐里落了几片花瓣」。[华农项目的完整提示词](PROMPT.md)保留了原来的十章。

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

#### 五山作品展

**把你的版本带回来给大家玩。** 一张截图、一段视频或一个 Fork 链接就能参展，无需合并代码。

[**逛作品展**](https://github.com/KevinYoung-Kw/scau-four-seasons/issues?q=is%3Aissue%20label%3Ashowcase%20sort%3Acreated-desc)　·　[**贴出我的作品**](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=showcase.yml)　·　[投稿说明](docs/showcase/)

## 成果展示

[下载可编辑模型](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/tag/blender-v1.0.0) · [复建整校 R74](src/campus/terrain74/README.md#重建整校-r74)

从[五号楼、综合体育馆等五个独立示例](src/campus/terrain74/README.md#只用代码打开第一个模型)开始，也可以[生成五山地形与校道](src/campus/terrain74/README.md#只建地形校道和桥隧)、[下载车模](models/)或[骑小蓝逛校园](#骑小蓝)。

### 五号楼

![五号楼分层模型和门廊一跨的构件示意](docs/five.jpg)

左图从[校史馆模型](src/campus/landmarks/landmarks.py#L325)拆出屋面、楼体、门窗与台基。右图以项目渲染为参考，由 Nano Banana 3 绘制，展示门廊的一跨。完整模型有六根廊柱。

<details>
<summary>在 Blender 里运行五号楼示例，拆开 12 个部件</summary>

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

</details>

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

### 骑小蓝

<table>
  <tr>
    <th width="50%" align="center">Blender 车模</th>
    <th width="50%" align="center">第一人称骑行</th>
  </tr>
  <tr>
    <td width="50%" align="center"><a href="models/README.md"><img src="docs/ride/bikes.jpg" width="768" alt="小黄与小蓝独立模型的 Blender 同框渲染"></a></td>
    <td width="50%" align="center"><a href="https://github.com/KevinYoung-Kw/scau-four-seasons/releases/download/ride-v1.0.0/wushan-ride.html"><img src="docs/ride/through.webp" width="768" alt="骑小蓝穿过华农牌坊，在花坛边遇见校巴"></a></td>
  </tr>
  <tr>
    <td align="center"><a href="models/xiaohuang/">小黄</a> · <a href="models/xiaolan/">小蓝</a></td>
    <td align="center"><a href="https://github.com/KevinYoung-Kw/scau-four-seasons/releases/download/ride-v1.0.0/wushan-ride.html">下载</a> · <a href="web/">操作与源码</a></td>
  </tr>
</table>

小黄（紫荆出行）和小蓝（哈啰出行）都能在 Blender 里编辑。网页端目前可以骑**小蓝**。

用电脑浏览器打开下载的 HTML（27.9 MB），按住 **W** 穿过牌坊，按 **B** 打铃。点小地图，从 25 个起点里选一段你最熟悉的路。

---

<details>
<summary>使用与商用 · 许可、署名与素材来源</summary>

#### 使用与商用

允许个人、公益和商业使用。商用前欢迎[留言介绍项目](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?title=%E5%95%86%E7%94%A8%E4%BA%A4%E6%B5%81)，完全自愿，无需等待批准。

| 内容 | 许可与要求 |
| --- | --- |
| Blender 脚本与配套模块 | [GPL-3.0-only](LICENSE) · 分发时保留声明，并按 GPLv3 提供相应源码 |
| 独立工具与网页客户端代码 | [MIT](LICENSE-MIT) · 分发时保留版权与许可声明 |
| 原版提示词及模板 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hans) · 署名 KevinYoung-Kw，附原文和许可链接，注明改动 |

各脚本以文件头的 SPDX 标识为准。地图数据来源包括 [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)。四季封面为项目实渲，SCAU 字标用几何路径绘制，封面中文采用[思源宋体](https://github.com/adobe-fonts/source-han-serif/blob/release/LICENSE.txt)，拆解图采用[思源黑体](https://github.com/adobe-fonts/source-han-sans/blob/release/LICENSE.txt)。第三方素材沿用各自许可。

[网页素材与署名](web/README.md#资料与署名) · [两款独立车模的来源](models/README.md)

</details>
