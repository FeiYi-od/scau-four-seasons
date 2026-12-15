# 五山校园建模记录

[返回项目首页](../../README.md) · [按片区查看建模进度](districts/README.md) · 2026 年 12 月 16 日

<a id="五山主体清查"></a>

## 哪些楼已经单独建过模型

这次只核对了 R74.4 版的整校工程，没有新增模型或渲染。登记的 372 栋楼里，27 栋有独立模型，196 栋用通用模型，26 栋的楼号待确认，123 栋暂时没找到对应模型。

[逐栋清单](districts/buildings.csv) · [宿舍楼号](districts/dormitories.csv) · [五山基地](districts/bases.csv) · [统计方法](districts/README.md#怎么算)

## R76 分区试装

燕山六一运动场加了东看台和显示屏，茶山教工住宅加了转角封窗和雨篷。**这些改动只在试装图里，还没加入整校工程和网页版。** [查看分区代码和测试记录](../../src/districts/README.md)

下图用 Blender 5.2.2 和 Cycles 渲染。左右两张的机位相同，曝光和输出尺寸有调整。

| 地点 | 原版 | 本轮试装 |
|---|---|---|
| [燕山六一运动场](../../src/districts/yanshan/evidence.md) | ![原先东侧只有草坡](districts/yanshan-liuyi-before.png) | ![试装东看台和显示屏](districts/yanshan-liuyi-after.png) |
| [茶山教工住宅](../../src/districts/chashan/evidence.md) | ![原先采用通用阳台](districts/chashan-north-before.png) | ![试装转角封窗和遮雨篷](districts/chashan-north-after.png) |

校园地图和总平面图能确认看台的位置，台阶级数还得实测。茶山住宅参考了早年的照片，需要补近期照片。[华山沿路四处](../../src/districts/huashan/evidence.md)也做了局部模型，泳场南墙仍被坡面遮住，教一的取景被树干挡住。

## 启林南的两项外景记录

第五教学楼（教五）在启林南，五号楼是校史馆。这里记录的是教五的建模脚本和两张近景。

<details>
<summary>旧进度表里的 24/40、26/40 和 30/40 是怎么来的</summary>

旧表按片区记工作步骤。教五有了单独的建模脚本和近景，记录从 24 项增至 26 项。R76 又给燕山和茶山各记了建模和近景两项，共计 30 项。华山、三角市和绿榕园所在片区已经有相应记录，没有重复计数。[现在改为逐栋核对](districts/README.md#怎么算)。

</details>

| 项目 | 可核对的内容 |
| --- | --- |
| 地标建模 | 本地 R56 专项脚本 `fifth56/install_fifth.py` 按[楼体轮廓](https://www.openstreetmap.org/way/957193796)和华农[《学遍华农》](https://www.thepaper.cn/newsDetail_forward_9841528)搭建凹弧立面、斜柱、幕墙与分层连廊。 |
| 近景渲染 | 在 A 栋台阶前看入口，再从北院仰看连廊，检查柱子、栏杆和桥底管线。下图均为 Blender 模型实渲。 |

| [对照校方入口照片](https://imagepphcloud.thepaper.cn/pph/image/97/19/903.jpg) | [对照校方天桥照片](https://imagepphcloud.thepaper.cn/pph/image/97/19/897.jpg) |
| --- | --- |
| ![润华楼正门弧面与两根斜柱的实渲](runhua-front.jpg) | ![北院连廊银柱与桥底管线的实渲](runhua-bridge.jpg) |

A 栋七层有校方记录。其余楼翼层数、桥面所在楼层、端墙窗列与地面高差仍待核实。地标近景不能代替全片区的逐栋检查。

## 教五 A702 自修室

[图书馆的介绍和两张实拍](https://lib.scau.edu.cn/2021/0923/c11977a290644/page.htm)确认了教五 A 栋七楼 702、自修室入口和 88 个座位。模型按门口和室内两个方向校准，另从过道反向检查。照片里有一条斜线，早期误把它接成了过低的悬板。新模型已撤掉这块板，保留待核记录。

![自修室走道和靠窗工位的 Blender 实渲](a702.jpg)

上图为 R63 局部实渲。桌椅分配、过道尽头、窗外景物和楼层连接仍有估算。这里没有计入外景分数，也没有据此推算全校室内完成率。

## 三角市与绿榕园

- [校园漫步 13:55](https://www.bilibili.com/video/BV18EcFzPEE3/?t=835)同框拍到路两侧的商铺。从[14:07](https://www.bilibili.com/video/BV18EcFzPEE3/?t=847)可看到绿榕园的奇康店入口。三角市 53 号楼的华宏家润在另一侧。
- [另一条实拍约 03:59](https://www.bilibili.com/video/BV1XMF2zYEAw/?t=239)能核对沿街店面次序。[数学节活动照片](https://www.cms.org.cn/upload/image/20260404/1775271247335671.jpg)补足了宽台阶、植池和建行一侧的视角。三角市旧菜档不作为新街面的依据。
- 入口弧窗、门廊和台阶正在对位。旧渲染图已排除出实拍依据。不同时间的店招分别记录，柜台后场和相邻房间尚无完整平面。

## 早上的游泳课

从启林北去华山室外游泳场，先戴好头盔，再骑小蓝出发。候选路线仍在核对。R69 已分别建立取盔、扣好插扣、教二西侧过带三个可编辑分场。教二使用六个机位，贴地侧拍看双轮先后接触，胸前机位看前方路口。

[打开建模源码与复算说明](../../src/campus/ride69/README.md) · [查看双轮接触数据](../../src/campus/ride69/quality/contact.csv)

早期试片的坡肩过缓。现在将漆面与实体剖面分开，估计每侧坡肩约 35 厘米。现有参考能辨认漆面与路口，不能确定实际高度。弯肘内侧衣料、举盔末段速度和连续画面的闪烁仍待复核。

## 五山地形

已核对旧版地形输入和[高程处理代码](../../src/campus/region.py#L85-L107)。旧流程将平滑后的相对高差乘以 0.67，并将部分湖岸、运动场和建筑周边压至统一零面，再向外过渡 72 米。这会削弱局部坡势。教二西侧还存在[分场单独调整](../../src/campus/ride69/road/depth69.py)，需要和全校地形一起对照。

[R74 地形开发版](../../src/campus/terrain74/)已将校道、桥隧、台地与校外山脊放进同一套高程模型。可以先生成[独立地形工程](../../src/campus/terrain74/README.md#只建地形校道和桥隧)，也可以在 R60.1 底本上重建整校。坡度与高程含拟合，仍需实地核对，外景进度不变。

这里公开项目自制的进度校样。工作工程和视频原件留在本地，外部实拍请到原发布页查看。地图数据来自 [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)。
