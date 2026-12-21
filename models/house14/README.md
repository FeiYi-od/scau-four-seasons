# 五山历史建筑区 · 十四号楼 LS-012

五山引擎采用场地版，装配坐标、落脚点和验收见[引擎记录](../../docs/model-deviations/exteriors.md)。本目录保留独立单楼的原始取件和两种复建方式。主件在 `LS-012 · 十四号楼` 集合中，已带校园坐标。道路、地面、树木和灯光位于 `SITE` 和 `CAM` 两个独立集合，只为对照出图。单体 GLB 在局部原点，保留建筑和门前衔接段。单楼脚本不会写入整校底本。引擎独立处理地形接缝和碰撞。

## 为什么有两份工程

- `candidate.blend` 对应项目近水平的地基。东西门均在当地首层，门槛标高 5.047 m。东端压低裙墙并收去下层窗，把首层中窗改成门洞。西侧用附加台阶消化高差，东侧为沿地形起伏的短路。用于装配评估。
- `photo.blend` 用于核对保护图则所示的四层和局部第五层。东入口下降一层，南侧增加低窗，坡地单独生成。3.32 m 高差按照片推断，不能拿来改校园的地形。两个版本互斥。
- `before.blend` 为同一位置的原通用楼和两个屋面子件。只在提供底本或独立取件文件时生成。和候选采用同一展示地面、太阳和相机。对照仅解释楼体变化，未渲染整个校区。

| 帧 | 对照方向 | 重点 |
|---|---|---|
| 1 | 珠江路向东南 | 红砖立面、开间、横向遮阳和西端楼梯间 |
| 2 | 西南向东北 | 楼号、台阶、圆柱、钢门和混凝土花窗 |
| 3 | 东南向西北 | 南向低窗、设备和东端退台 |
| 4 | 东北向西南 | 东门、雨棚和两种地坪 |

## 复建和检查

用 Blender 5.2.2 LTS 在本目录执行，输出到新目录。无需第三方 Python 库、贴图或字体。脚本只在空白后台进程中创建新文件。已有同名文件时退出，原工程只读。

~~~sh
blender --factory-startup -b --disable-autoexec --python-exit-code 1 -P build.py -- out --glb
blender --factory-startup -b --disable-autoexec --python-exit-code 1 -P build.py -- out --photo --glb
blender --factory-startup -b --disable-autoexec --python-exit-code 1 -P build.py -- out --before /path/to/Wushan-R74.4.blend
blender --factory-startup -b --disable-autoexec --python-exit-code 1 -P verify.py -- out
~~~

第三条可选。可按[手册](../../docs/REBUILD.md)复建底本，或使用[取件工具](../../tools/site_patch/)提取下述三个原名对象并保留世界矩阵。对照脚本仅追加名称包含 383469182 的三件，校验主楼定位是否符合 R74.4。校验会重开文件，在两处门前各取三条纵线检测台阶连续性，检查依赖、相机、日光、网格和导出原点，并回读存在的 GLB。三条纵线只评价独立模型，仍需在实际场地检查树、路沿和散水。

同光同景使用 before 第 1 帧和 candidate 第 1 帧。地面斜视图用 candidate 第 2 帧。打开工程后按帧号切换相机。渲染统一采用 Cycles，长边 4096、RGB 16 位、32–4096 次自适应采样、阈值 0.009、12 次反弹和高质量 OIDN。可在复建后用 [出图脚本](https://github.com/FeiYi-od/scau-four-seasons/blob/previews/wushan-assets/docs/asset-studies/render_hq.py) 批量导出。

## 位置和保护范围

- [逐栋记录](../../docs/progress/districts/exteriors.csv)登记 LS-012 为通用楼体。[轮廓 383469182](https://www.openstreetmap.org/way/383469182) 地址楼号 14。华农珠江路在北，粤汉路在东，红满堂在西南。数据沿用[项目地理输入](../../src/campus/terrain74/inputs/geo/base.json)，© [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，ODbL 1.0。
- [天河区保护图则 TH-02-0041，第 92 至 93 页](https://www.thnet.gov.cn/attachment/7/7924/7924667/10520164.pdf#page=92)含地形图和四向照片。保护线面积 517 ㎡，底图轮廓面积约 469 ㎡，两者口径不同。参考 [2009 年 zengsx 实拍](https://commons.wikimedia.org/wiki/File:华南农业大学，14号楼_-_panoramio.jpg)和 [2018 年校方图文](https://pc.nfnews.com/1414/1651837.html)核对窗台、外墙、入口和树列。没有分发照片。
- 未取得可确认本栋的高斯导览时间码。楼层、窗格、屋面、设备、材质色和照片坡度均有估计。门前的牌匾只表现轮廓。没有虚构牌匾文字、室内或人物。
- 在受控副本中只考虑替换 `教学科研楼 ｜ 383469182` 和同编号的屋面、检修层两个子件。禁止同时显示两版主体。底本的共用台阶、散水、道路、地形和邻楼保持原样。原楼南、北出入口与新楼东、西出入口方向不同，需维护者复核后再决定共用构件的处置。
- [装配数据](assembly.json)记录原矩阵、标高和拟替换对象。[检查记录](receipt.json)区分模型读数、估计和未决项。位置为项目的米制建模坐标，不作测量依据。

## 取件复核

用 R74.4 取件的 39 个锁定参照复核。西、东入口各取 1.04 m 宽的通行带，步面上方 3 mm 至 2 m 共 34,587 个采样点没有遇到遮挡。两端各 41 个接入点落在慢行带，未碰到路牙或车行道。旧散水、台基、压顶与新门阶侧面或底面有局部交叠，旧南北门附加踏步还在。交付保留这些问题给维护者处理，不能据此直接计入整校。

脚本采用 GPL-3.0-only。几何和程序材质沿用本仓库 [洪泽湖北岸](../hongze_north/) 的生成方式。建筑细部按本楼独立构建。
