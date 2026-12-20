# 燕山 · 广州市天河区国家档案馆

[查看 100 项复核及修订记录](review.md) · 55 项图像对照、3 项总图修正、28 项模型内部问题、14 项推定调整。路面检查覆盖东北支路分隔和过街坡面，不证明所有实地尺寸或行走碰撞。成品包中的「新旧对照.html」可离线切换机位、筛选条目。

[华农紫薇路 1 号](https://www.thnet.gov.cn/gzjg/qw/dag/lxfs/)的独立 Blender 场景。以米为单位，正门在南面，局部 +Y 从正门指向楼内。与校史馆、华农档案馆分开。没有替换整校底图、地形或游戏里的道路。

![从南侧看天河区国家档案馆](front.jpg)

| 二楼抗战展 | 周边道路 |
| --- | --- |
| ![80 周年吊饰与展柜](gallery.jpg) | ![紫薇路与院内环路](roads.jpg) |

## 打开模型

- 成品包中双击 **天河档案馆漫游.html**。本页自带 13 张渲染图、三维模型和查看器。方向键换景，点「三维漫游」后可拖动旋转、滚轮缩放，右键平移，WASD 移动，Q/E 升降，R 复位。采用自由相机，可穿墙，未设置人物碰撞或实际参观路线。建议用桌面版 Edge 或 Chrome。
- **Tianhe.blend** 保留分组、程序材质、相机及灯光。时间轴 1 到 13 帧对应各相机。二楼默认启用 EX25，在大纲视图切换 EX25、EX26、EXF 集合的视口和渲染可见性，每次只开一组。批量出图脚本会自动切换。
- **Tianhe.glb** 使用内嵌砖纹与颗粒贴图。默认只展示 2025 年抗战展，其余展陈的父节点缩放为零。网页按场景恢复相应缩放并隐藏其他组。GLB 省去倒角修改器和离线灯光，树木共用四套网格。共有约 74 万个不重复三角面，较多用于绿化、筒瓦、格栅、室内陈设和汉字。网页室内机位隐藏远处的庭树。贴图、光照和反射以 Blender 工程为准。

## 依据及复原范围

| 部位 | 公开依据 | 模型取舍 |
| --- | --- | --- |
| 建筑轮廓 | [市规划资源局 2022 年规划验收公示](https://ghzyj.gz.gov.cn/ywpd/cxgh/ghxkgsgb/phgbnew/gbt/content/post_8536961.html)及[总平面原图](https://ghzyj.gz.gov.cn/attachment/7/7152/7152365/8536961.jpg) | 按图中 11 层主楼、9 层前部与翼楼、3 层裙楼建外轮廓。[2026 年物业公告](https://www.thnet.gov.cn/thdt/tzgg/zbgg/content/post_10762494.html)记地上 12 层、地下 2 层，计层差异尚待核实。高度、侧背窗列、屋面与设备示意。 |
| 门廊和院门 | [南立面实拍](https://imgbdb3.bendibao.com/gzbdb/xiuxian/20259/18/2025918095213_10968.jpg)、[华农校医院参观记录](https://xyy.scau.edu.cn/2025/0302/c35a400926/page.htm)及[入口近照](https://xyy.scau.edu.cn/_upload/article/images/81/6a/23ab8770435c83da14c108352d29/b835968f-842d-4f24-8494-b814311fcd16.jpg) | 窗格、叠涩、挑檐、牌匾、门牌、柱脚、壁灯、方格吊顶、踏步、两侧坡道、黑色围栏和右侧门岗据图复原。尺寸按比例估算，伸缩门取实拍中的接近闭合状态。 |
| 道路 | 同一总图的现状边线和道路名称 | 描出华农紫薇路、华农玉泉南路、向西北转弯的校道、主入口、院内环路、东北侧弯道及塘岸轮廓。规划用地红线与行车道分开处理。图外延伸、局部宽度和转弯半径、标线、树位、灯杆及铺装估算。外围仅作环境衬景，未实测现状高程。 |
| 一楼 | [天河区查档公告](https://www.thnet.gov.cn/thdt/tzgg/qtgg/content/post_10764342.html)、[新快报参观说明](https://www.xkb.com.cn/articleDetail/432808) | 前台与查阅大厅的楼层有依据。服务台、阅读席、终端、标识和楼梯按功能推定。 |
| 二楼 3 号厅 | [2025 年抗战展与二楼走廊](https://www.xkb.com.cn/articleDetail/432808)、[2026 年红棉展](https://xxsb.gz-cmc.com/pages/2026/07/01/bbe78f018e9c41c1b5a543f4617ce6f5.html) | 两期展览共用空间，分别表现勠力同心序墙、蓝橙图版、黑格栅、金色 80 与白鸽、玻璃展柜及红棉挂轴。图版、文字段落、画作以几何图形示意。 |
| 家风展 | [天河区纪委监委报道与现场照片](https://www.thnet.gov.cn/jjjc/xxgk/gzdt/content/post_10195019.html) | 据照片复原浅赭展墙和题字。未核实厅号，借用二楼空间演示。 |
| 九楼 | [区政府活动地点](https://www.thnet.gov.cn/thdt/tzgg/qtgg/content/post_9956815.html)及红棉展现场照 | 依据台前照片制作木饰面、LED 横屏和舞台。台口按红棉展开幕式现场照制作，座位、排距、舞台尺寸及屏幕版式为示意。 |

未找到可核实的连续馆内视频或完整楼层图。楼层间位置与动线未测绘，未重建库房、办公区、其他楼层内部与地下空间。模型只用于校园可视化。上列外部照片仅作参照，预览均由本模型出图。

## 坐标与验证

总图原图以左上为原点，截取 x=3890、y=2140、宽 5040、高 4840 的局部，等比缩放到宽 1400。按图上比例尺取约 9.74 像素/米，(790,465) 对应局部原点，后墙以像素增量 (399,18) 设定朝向。中心体约 41 × 26.5 米。此坐标系未对整校底本做测量配准。

在本目录运行。已有 site.json 时，普通复建无需安装 Shapely。改变路网后用带 Shapely 2.1 的 Python 运行 `python roads.py` 重建三角面。Blender 用空白后台进程；如系统字体不全，设置环境变量 SCAU_CJK_FONT 指向本机可用的中文字体文件。

```sh
python -B check.py
blender -b --factory-startup --disable-autoexec -t 8 --python-exit-code 1 -P build.py
python -B check.py
blender -b --factory-startup --disable-autoexec -t 8 --python-exit-code 1 Tianhe.blend -P render.py -- --width 1920 --samples 18
```

使用 Blender 5.3.1、Python 3.10、Shapely 2.1 和 Node.js 24 验证。check.py 验证路面共享边，10 个采样点可沿三角面双向到达；存在 GLB 时另查资源内嵌与展陈组。没有测试游戏引擎的人物碰撞、实地通行或触屏。

```powershell
npm install --prefix viewer --no-save three@0.180.0 esbuild playwright-core
./viewer/plates.ps1
node viewer/build.cjs
node viewer/check.cjs
```

plates.ps1 使用 Windows System.Drawing，check.cjs 使用无界面 Edge。网页测试覆盖 13 张图片解码、室内外机位、三套展陈切换与复位。也可将 ARCHIVE_NODE_MODULES 指向已有依赖目录。网页嵌入 three.js 与 esbuild 许可，基础网格函数和打包工具沿用同仓燕山校医院项目。

可选的新旧对照页需有旧版同名的 13 张图。先在旧版执行 viewer/plates.ps1，再在新版运行 `node viewer/compare.cjs 旧版目录/viewer/plates.json`。新旧图的机位和画幅有部分调整，不能用于像素级测量。新旧页存在时，viewer/check.cjs 一并验证 26 张对照图、100 条记录和筛选功能。
