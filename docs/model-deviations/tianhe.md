# 燕山 · 天河区国家档案馆

采用 Qiongkura 的 [#38 投稿](https://github.com/KevinYoung-Kw/scau-four-seasons/pull/38)。[建模依据与原始取舍](../../src/districts/yanshan/tianhe_archives/README.md)和[原始修订记录](../../src/districts/yanshan/tianhe_archives/review.md)随源码保留。引擎的[实体与路线](../../engine/content/packs/campus.tianhe.json)以 `district.tianhe` 为前缀。紫薇路、查阅大厅和二楼展厅的落点分别是 `arrival`、`lobby`、`gallery`。校史馆与华农档案馆的原有绑定保持不变。

## 定位与不确定性

[天河区档案馆联系方式](https://www.thnet.gov.cn/gzjg/qw/dag/lxfs/)列出华农紫薇路 1 号。[规划验收公示](https://ghzyj.gz.gov.cn/ywpd/cxgh/ghxkgsgb/phgbnew/gbt/content/post_8536961.html)对应建设项目。方向和比例来自作者对该总图的[道路描线](../../src/districts/yanshan/tianhe_archives/roads.py)。底图采用[燕山轮廓表](../progress/districts/footprints.csv)中标作「配套用房」的 YS-019，轮廓号 1147537340。YS-019 是原图的轮廓编号。原调查的未配名记录保留。

- [定位脚本](../../engine/scripts/inspection/tianhe/lot.py)用两条长边平均方向和后墙中点配准。旧轮廓约 58.46 × 27.07 米，投稿中心体约 41 × 26.45 米，连两翼主体约 56.55 米宽。正门朝南。坐标原点距旧地块中心约 7 毫米，这是计算差值，不代表测绘精度。
- 在[原始路网](../../src/campus/terrain74/inputs/geo/base.json)核对建筑南侧道路 188246618 和西侧弯道 613986258。模型原点距南路中心线约 57.47 米，距西路约 43.8 米。作者底图上南路中心约在第 1082 像素行，按比例距原点约 63.35 米，两版约差 5.9 米。采用校园现有道路，把差值留在院前接坡。两套底图的西侧弯道也有出入。没有用独立场景的道路、背景楼或植栽覆盖全校。
- 高程按游戏中南侧地形适配。旧地块基面约为 −5.66 米，安装基面抬高约 2.24 米，首层脚下为 −2.805 米，二层为 2.70 米，院门为 −1.47 米。后墙和翼楼下方补挡土石墙。按下式将投稿局部坐标（东、北、上）换算为引擎坐标，单位均为米。

```text
X = −522.91928 + 0.99948715 u + 0.03202245 v
Y = −3.42000 + h
Z = −580.16928 + 0.03202245 u − 0.99948715 v
```

## 游戏中的取舍

| 部位 | 处理与复核 |
| --- | --- |
| 旧地块 | 按归属撤掉主体、屋面及对应碰撞。[门阶脚本](../../engine/scripts/inspection/tianhe/entrances.py)另核入口表第 617 到 620 行，匹配整块台阶和支座各顶点，并逐三角形核对地面碰撞。共撤 1,717 个显示三角面、300 个显式接触面及旧屋面组件。 |
| 院门和台阶 | 保留岗亭和主门，收拢伸缩门、推开内层茶色门扇。院前地砖顺坡衔接紫薇路，避开接坡与外墙的 10 株原树移至邻近草地，分别核对树根。四级台阶和两侧坡道可步行。 |
| 一、二楼 | 保留原读者终端、书架、33 级楼梯和 2025 年展览。展墙、文字、楼梯和内部动线按投稿推定，碰撞用简化面。其他两套备选展陈和未连通的九楼报告厅留在投稿工程。 |
| 座位 | 24 张查阅椅按原坐垫顶点提取。西侧 8 张等候椅原前后净距约 0.19 米，原位各转 90°，面向中间过道。等候座接触点前移约 10 厘米留出靠背空间。两个工作人员座位不开放。 |
| 铺地 | [补充材质脚本](../../engine/scripts/inspection/tianhe/tilework.py)按投稿网格生成一米见方的大理石和灰地砖、80 × 60 厘米的院砖及楼梯石纹。保留每块砖的面序，将室内 4 毫米、院内 3 毫米的砖缝移入纹理，远景用多级纹理过滤。石纹按踏面与立面分别投影。接坡向人行道补 26 毫米高差的斜边，原路面和碰撞高度不变。纹理和接坡均为游戏适配。 |
| 加载 | 原始 GLB 为 49,411,352 字节。游戏保留内嵌砖纹和颗粒纹理，合并相近材质，分 22 批提交 484,172 个三角面，压缩后 7,272,567 字节。仅外墙馆名批次标注 `siteZone=sign` 和 `keepGlyphs=true`，远处仍保留细笔画。 |

## 独立复建与验证

在仓库根目录执行，使用空的临时目录。复核环境为 Blender 5.2.2 LTS、Python 3.14、NumPy 2.5、SciPy 1.18、Shapely 2.2、Pillow 12.3 和 Node.js 22。字体只在本机用于生成几何。换字体或导出器可能改变面序，需核对输入后再更新脚本中的原始 GLB 指纹。补充纹理由固定种子生成，JPEG 编码器版本不同可能造成成品的字节差异。

```sh
mkdir -p engine/local
job="$(mktemp -d "$PWD/engine/local/tianhe.XXXXXXXX")"
cp -R src/districts/yanshan/tianhe_archives "$job/build"
SCAU_CJK_FONT='/System/Library/Fonts/STHeiti Medium.ttc' blender -b --factory-startup --disable-autoexec -t 8 --python-exit-code 1 -P "$job/build/build.py"
python3 -B "$job/build/check.py"
cd engine
python3 -I -B scripts/inspection/tianhe/build.py "$job/build/Tianhe.glb"
npm run typecheck
node --import tsx --test tests/tianhe.test.ts tests/transfers.test.ts tests/partitions.test.ts tests/map-models.test.ts tests/map-district-catalog.test.ts tests/roots.test.ts
```

导入默认只比较产物。核实新输入和坐标后可加 `--install` 重新生成。运行 `npm run dev` 后在另一个终端进入 `engine`，依次执行以下命令。脚本只访问本地预览，在 `local/` 保存玩家相机截图、触屏界面、坐席事件及坐标。可用 `WUSHAN_URL` 指定本地端口。

```sh
node scripts/inspection/tianhe/visit.mjs
MOBILE=1 node scripts/inspection/tianhe/visit.mjs
```
