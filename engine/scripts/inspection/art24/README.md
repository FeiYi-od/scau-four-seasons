# LS-027 · 艺术学院（二十四号楼）

地块 [613986253](https://www.openstreetmap.org/way/613986253)，东门面向粤汉路。资产 `art24`，宿主 `district.art24`。游戏内落点为 `.entry` 东广场、`.gallery` 一楼美术馆、`.court` 西中庭和 `.terrace` 三楼连廊。门厅和展厅的两张长凳共七座。原地块保留，旧壳、假楼梯与碰撞按源页和面号同步退役。

## 依据与边界

- [东门正面](https://www.zafu.edu.cn/info/1014/123043.htm) 与 [学院活动图](https://art.scau.edu.cn/2024/0711/c2547a380446/page.htm) 用于核对六级台阶、门柱和题牌。[展厅](https://art.scau.edu.cn/2026/1030/c2552a450310/page.htm)、[中庭](https://art.scau.edu.cn/2024/1113/c2547a392630/page.htm) 用于核对弧墙、明暗和铺装。
- 独立源位于 `src/districts/history/art_college`。R2 合成原稿 SHA-256 为 `5066064535ee64d0e6cefebeaf922ccf59cc561a491fb4af6f3db1fb47ad5e76`。Blender 5.2 可选用 `build_r2.py` 编辑重建。游戏直接读取同源几何及已确认的七处题字轮廓，不依赖本机字体、整校母本或外部图像。
- 原点按游戏厘米落位到 (-633, 1.82, -254)。主楼保持刚性。东侧坡道依现役路肩接坡，12694 号树保留身份移至广场边。中庭接阶、折返梯和连廊高度按游戏通行适配，未实测的房间不开放。原稿中的服饰博物馆与 603 演播厅待核准具体翼段与层位后再挂接。
- `inlays.py` 在烘焙时切分共面铺装和墙面嵌件，动态照明仍由游戏处理。若换源，先核门位、踏步、道路与植被，再重算图层、存档兼容和航拍。不能沿用旧哈希。

## 干净复建

在已安装项目依赖的 `engine/` 下运行。需要 Node 22 或 24 和含 NumPy、Shapely 2.1、Pillow 的 Python 环境。第一条命令重新测绘、逐字节比较模型和接触层、校验来源索引，再用游戏物理从粤汉路往返七条路线。若需写回，显式传 `--install`，并依次重烘道路和飞行底图。

```sh
python3 -IB scripts/inspection/art24/install.py --walk
node --import tsx --test tests/art24.test.ts tests/map-district-catalog.test.ts tests/map-models.test.ts tests/relief-restore.test.ts
npm run typecheck
node scripts/build.mjs --map=campus --community
```

```sh
python3 -IB scripts/inspection/art24/install.py --install
python3 -B scripts/inspection/sitefit/bake_courses.py --write
python3 -B scripts/inspection/sitefit/refresh_flight.py "$TMPDIR/flight-art24" --install
```

签名只覆盖已实装的精确前驱。改变已发布地貌、存档输入或其他分区时，先在新的前驱上审查差异和迁移实测，勿直接重签。
