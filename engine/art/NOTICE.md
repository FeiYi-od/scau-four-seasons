# 五山人物与服装

「初夏」的人物为项目设计的虚拟角色。岑阳、林澈、乔一的原画和替换装使用 ImageGen 辅助设计。角色网格、材质与原始绑定来自腾讯混元 HY 3D 和 HY Rigging 的项目生成任务。五山引擎将原始表面与权重重新配准，裁出可复用的头部、双手、下身和外衣。眼睑、视线与手部动作在运行时驱动。

试衣间的环顾和招手使用项目通过 HY Motion 生成并重定向的动作。指路、谈话和部分校园手势使用 CMU 的人体动作数据。第三人称步行和蹲起结合下方动作库、足底接触和场景净空调整。具体动作、原始 SHA-256 和署名见 art/takes、src/systems/clips/samples 和 docs/clip-import.md。

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

步行、后退、冲刺、起停、变速、格斗架势和六种拳脚动作来自 ACCAD/The Ohio State University 的 [Open Motion Project](https://accad.osu.edu/research/motion-lab/mocap-system-and-data)，采用 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) 许可。项目从 Male 2 的 17 份 BVH 实录裁出 18 段动作，重定向到人物骨架，重新采样、调整朝向与步相，从拳脚轨迹生成接触路径，运行时按命中时刻调整出招和收势。

静立、慢跑、横移、转身和蹲姿使用 Ian Mason 的 [The 100STYLE Dataset](https://www.ianxmason.com/100style/)（Mason、Starke、Komura，2022）。[数据集原件](https://zenodo.org/records/8127870) 采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可。项目选取 Neutral、Crouched 两种风格的 BVH 实录，裁剪、重定向、调整落脚相位及循环衔接，运行时按转向镜像、混合和贴地。转身和蹲姿的 12 段动作在 `src/systems/clips/100style`，另外三段与 ACCAD 的动作一起收录在 `src/systems/clips/performance`。

受力后收身和踉跄使用 Thomas Chatagnon（2024）的 [DeCIMo 肩部扰动与平衡恢复实验](https://zenodo.org/records/10512652)，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可。原实验记录真人肩部受推后调整姿态、迈步站稳的过程。项目根据同步测力数据截取五次试验，滤波后提取关节转动和步态变化，按游戏中的碰撞方向镜像、变速并叠加到角色当前姿态。数据在 `src/systems/clips/performance/reactions.json`。各动捕的原始文件摘要保存在相应 JSON 中，帧范围及转换方法见[动作说明](../docs/combat.md)。

左闪、右闪、后闪沿用 [Mesh2Motion 人形库](https://github.com/Mesh2Motion/mesh2motion-app/tree/342da14956893dab0d2a4687588c2ce09f423e01/static/assets/human/animations) 的 dodge-left、dodge-right、dodge-back。[CC0 1.0](https://github.com/Mesh2Motion/mesh2motion-app/blob/342da14956893dab0d2a4687588c2ce09f423e01/LICENSE-CC0.MD) 版本的三段闪避动作保留在 `src/systems/clips/movement`，骨架回归测试使用的 punch-jab 和 kick-front 保留在 `src/systems/clips/combat`。各文件的 source 字段记录原始文件地址、提交号、SHA-256 与重定向说明。代码授权另见 `src/vendor/LICENSES.txt`。

原版学生基础网格使用 Mint 的 Young Man in White T-Shirt，来源与 CC0 记录见 docs/avatar.md。该记录仅对应原有基础资源。引擎代码许可不授予其他美术文件或动作的转载、转售与再许可权。使用这些资产时请保留来源和各自的生成、授权记录。

## 校园购物车

黑色钢丝网购物车由 FeiYi-od 设计，来源为 [校园购物车投稿 #26](https://github.com/KevinYoung-Kw/scau-wushan/pull/26) 的 [建模源码](https://github.com/FeiYi-od/scau-four-seasons/blob/a917ce32c5ed279934b68af8b37f69671c7b819b/models/campus_cart/cart.py)。五山引擎于 2026 年 12 月 20 日将结构尺寸、弯管、网篮、脚轮剖面和材质整理为可编辑的 art/vehicles/campus-cart.json，按 GPL-3.0-only 提供，许可全文见同目录 GPL-3.0-only.txt。网页与离线版的来源说明收录许可全文及可编辑的 Campus-Cart JSON。场景和参考照片未随车体引入。

前网下翻、侧栏张开和坐入车筐的演示机构为五山引擎在原作基础上的游戏交互改编。

## 五山车坊

由 Qiongkura 投稿的 [校园载具 #31](https://github.com/KevinYoung-Kw/scau-wushan/pull/31) 提供造型与原始建模代码，版本 [3a70d7d](https://github.com/KevinYoung-Kw/scau-wushan/tree/3a70d7d46b01bb1e0be152913b00b12a4523b9a6/src/campus/addons/fleet)，按 MIT 提供，许可及版权声明见 [LICENSE-MIT](../content/campus/LICENSE-MIT)。五山引擎为驾驶适配了部件转轴、座舱、仪表与网格精度，使用校园虚构车名。改编范围与来源指纹见 [五山车坊导入记录](../docs/campus-fleet76.md) 和各车 content/vehicles/f76*.json。

## 校园小巴

紫荆 04 与泰山 9 来自 FeiYi-od 的[投稿 #29](https://github.com/KevinYoung-Kw/scau-wushan/pull/29)。保留车辆与站牌，补入转向、轮轴和座位。可编辑来源、改编与作者记录见 [zijing-shuttle.json](vehicles/zijing-shuttle.json)，按 GPL-3.0-only 提供。

## 环境与动作声音

[音效索引](../content/audio/index.json)记录使用豆包音频模型生成的原片摘要与游戏切片。随游戏提供处理后的音效、切片脚本及音库构建工具。生成素材不适用程序的 MIT 许可。

## 手机与衣柜

[手机图集](handset/README.md)使用 Gemini Nano Banana 3 辅助生成并由本项目排版处理，保留独立美术来源，程序的 MIT 许可不覆盖该生成图集。GitHub 标志来自 Octicons，出处与 MIT 声明见 [appMarks.ts](../src/ui/appMarks.ts)。壁纸、手机外壳、帽子与发饰为引擎程序绘制和建模，玩家拍摄的自选壁纸只保存在本地。

## 五山足迹

[足迹图集](footprints/README.md)中的图标使用 Gemini Nano Banana 3 辅助生成，由本项目分离透明通道、裁切和排版。封面为《游历五山》中的实景取景，保留各场景原有的素材与作者署名。程序的 MIT 许可不覆盖生成图集或校园美术。
