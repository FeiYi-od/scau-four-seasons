# 校园街巷与公共建筑

五处各有一个模型实体、一个旅行点和一段接路步道。地图按原地形加载，新增支撑面和墙体进入 32 米分块。用模型内的 `sourceSpans` 或实例序号查回建模分组，桌椅和植物按实例绘制，不逐棵或逐张建常驻刚体。

| 来稿及复建方法 | 到达点 | 装配边界 |
| --- | --- | --- |
| [#73 飘香路北门](piaoxiang73/README.md) | `district.piaoxiang73.arrival` | 保留蓝牌、车道和过街坡口，移栽原树，南弯以外未纳入 |
| [#77 荷园饭堂](heyuan77/README.md) | `district.heyuan77.arrival` | 启林南 QN-006，南门接思创二街，东门通低路，内梯连接三层 |
| [#88 十五号楼](house15/README.md) | `district.house15.arrival` | 历史建筑区 LS-013，西门落地，东西门阶随坡，原门扇闭合 |
| [#89 三角市便民服务站](sanjiao89/README.md) | `district.sanjiao89.arrival` | 采用投稿估位，维修铺及木屋独立加入，保留原综合楼 |
| [#90 黑山 12 栋南巷](heishan90/README.md) | `district.heishan90.arrival` | 保留原宿舍、门廊和台阶，巷口接坡，展示车为静态模型 |

## 换稿与复核

先按各目录说明在独立输出目录复建。用同一批次的 GLB 和场地记录比较控制点、碰撞和旧件归属。原有树号、路面和楼梯属于不同作者的情况，按页、块、面号分开处理。只撤销[有确切来源的旧面](retire/withdraw.py)。荷园和十五号楼沿用原地块，退役记录包含旧壳、旧楼梯、屋面及屋缘碰撞。

以下命令在 `engine/` 使用项目依赖运行。只检查已装版本时不传写入参数。

```sh
python3 -IB scripts/inspection/five/retire/withdraw.py
node --import tsx scripts/inspection/five/retire/check.ts
python3 -IB scripts/inspection/five/install.py
node --import tsx --test tests/map-five-*.test.ts tests/map-models.test.ts tests/map-district-catalog.test.ts tests/roots.test.ts
```

从本批对应的上版地形或当前版重新装配时，先核实源文件，再按下列顺序执行。将 OUT 指向本次隔离验收目录。地形、父层顺序或旧面签名改变时须按新测量重新计算受影响的接地、撤件和树位，不能照抄旧地址。后续已有新地图及存档版次时，应追加迁移记录并用新父层复算。

```sh
set -eu
: "${OUT:?}"
python3 -IB scripts/inspection/five/install.py --install
python3 -B scripts/inspection/sitefit/bake_courses.py --write
python3 -B scripts/inspection/sitefit/refresh_flight.py "$OUT/aerial" --install
python3 -IB scripts/inspection/five/install.py
```

荷园和十五号楼撤掉旧壳后，四个地块的草沿会重新露出。若替换原地表或改变裁剪，请在道路重建后、航拍前按[换楼后的接地流程](../buildings/README.md)采集未压边的地面（`--authoring --courses --unseated`），用 `tools/terrain_survey/bind_grade.py` 生成并比对 `gradeJoins.json`。其中 `five_verges.py` 只沿已核对的铺装压低草沿，并让荷园后侧同一边的两个角对齐。父面或材质发生变化时，先核实新旧面归属，再更新采样签名和 `tests/ground-grade-joins.test.ts`。

旅行点、地面和旧档迁移一起提交。比较真实前后版本时，在仓库根目录运行 `tools/ci/terrain.py traverse` 和 [接缝与道路比对](../sitefit/review_pair.py) 的 `--streets` 模式，复核新开口、草穿铺装、铺装色差和道路连接。来源与现场推定范围见各处说明。
