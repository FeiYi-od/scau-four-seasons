# 南区综合体育馆的外场与连廊

默认从西北广场进入。沿斑马线走向树伞步道，再沿蓝线进入西廊。想上楼时，在西廊遇到侧门后转向东，走上 32 级楼梯，沿二层观景廊向东走，从护栏缺口向北转到平台，再从东侧 32 级楼梯下楼。北门是另一条一层入口。两条进入主场的路线共用同一张地图。

二层开放观景廊，玻璃后的内场看台没有开放入口。南区综合体育馆三栋楼中，NQ-017 竞赛馆是可玩主体，NQ-016 游泳馆、NQ-018 训练馆作为背景。开口、扶手、绿化、路面标记、示范区围栏、停车点是游戏适配，不能作为现场通行或建筑测绘依据。

## 体育馆地下车库

从北广场东侧的双向车道进出。到达 `#arena-garage` 后按 P 召车，再按 P 选择驾驶。WASD 行驶，空格制动，停稳后按 E 下车。在「紫荆出行」查看车位。沿绿色步道上楼，出步梯左转，循地标走到北门进入主场。浅绿色虚线通往 E 区。四楼羽毛球馆沿用原有入口。车库的[资料与适配说明](../../docs/model-deviations/arena-garage.md)区分了公开数据和游戏取值。

导向北门、球场或地库内的共享车辆时，步行路线经过步梯。驾车出库时可选择「体育馆 · 地库入口」，路线沿实际坡面上行。停到 D57 可沿入口直行，在 D 区提前减速，车身入框后制动。下车在「紫荆出行」查看车位号，手机横屏同样可见。

在 `engine/` 运行 `node --import tsx --test tests/arena-garage.test.ts tests/finishes.test.ts`，检查 14 辆车的接驳、D57 制动停车与倒车出库、步梯进入球场和地面材质。室外接驳由 `node --import tsx scripts/campus/boarding-paths.ts --verify` 单独检查。华山小蓝 139 的接驳转角来自原车位修正，按路网、可站立面及实物净空重新验证。

## 五山足迹

在游戏手机打开「五山足迹」可看进度和首次解锁时间。内置 17 枚徽章的规则在 [`content/packs/campus.footprints.json`](../content/packs/campus.footprints.json)，场馆专用的物理判定在 `src/adapters/campusMilestones.ts`。共建示例见 [树梢来信](../../game/examples/footprints.json)。新增规则使用稳定的 ID，指定已提交的事件及达成条件，可选累计次数 `goal` 和隐藏提示 `secret`。通过 `src/systems/milestones.ts` 处理事件去重及读档，不向世界写入状态。用 `tests/milestones.test.ts` 验证成功和误触发条件。

校园进度保存在当前浏览器的 `wushan.milestones.1.campus`，仅含成就 ID、限额内的计数和首次完成时间。它独立于存档，导出存档不会带走成就。清除站点数据会移除记录。离线文件和在线地址的记录可彼此独立。禁用存储、调试和录制模式仅在本次游玩中显示。

## 数据和分工

- 采用米制右手坐标，X 向东、Y 向上、Z 向南。Blender 世界坐标转换为游戏坐标时，取原 X、Z、负 Y。原始馆体和三维轮廓作者信息保存在 Blender 文本块中，轮廓来自 OpenStreetMap 1492101744，© OpenStreetMap contributors，ODbL。
- 复现需要独立通行试验源件 `arena.blend`、同级 `tools/`，以及 `scau-four-seasons` 的 `web/source/web/assets/forest.gz`。前者 SHA-256 为 `07752d269820402ad6a1b4138a174e80aabb0c7a8428a8388e297c51091aae52`。后者取自 `658635f`，SHA-256 为 `a51dd6a86a8e0651533d9faeefa748fe287539435d816555e2a1a6326678857c`。原地表 `area.bin.gz` 仅用来核对道路走向与步道位置。此处地形高度统一到单馆坐标。
- `scripts/grounds/access.py` 编辑源件的副本。西廊开口 Z 从 504.07 到 508.37，平台净口 X 从 176.697 到 179.613。去掉两块平台之间 69 cm 的重复面，西廊地面从 80 mm 升到 95 mm。护栏沿幕墙折面退让，南侧 Z 由 508.77 斜向 507.85。模型内保存来源哈希、适配说明。
- `scripts/grounds/wings.py` 保留两翼外立面、屋顶和连桥，简化细部，坐标按厘米量化，不加载侧翼室内。东翼外墙底缘下延以接平地面。`tree_survey.py` 截取原树群，`forest.json` 共 544 条背景记录。可玩区单独维护 24 棵实体树，局部迁移并在停车坪补两棵遮阴树。
- `src/view/grounds.ts` 统一管理外场资源。载入场馆时隐藏 GLB 的 `gym-paving`。新地面在树伞步道和西廊挖空，门厅及球场下方降到底层。道路、草地和铺装在同一面着色。停车符号和禁骑线来自 `parking.json` 与 `campus.paths.json`。静态批次仅更新风动时间和室内可见性。单独用 Three r187 实测桌面 9 个网格、91,244 个三角形，紧凑模式 81,260 个三角形。此数不含整馆、车辆、角色和阴影重绘。

## 碰撞替换

`scripts/grounds/collisions.py` 生成 `content/venues/grounds.json`。地图适配器先跳过 `replaces` 中的旧 ID，再逐项登记固定物体。场地生成器输出 276 个基础盒子，整校安装后的 `grounds.json` 含 302 个盒子。改场馆时请同步更新生成器与测试，避免只修一份导出文件。

| 原碰撞 ID | 处理依据 |
| --- | --- |
| west-stair、west-inner | 整块实心墙挡住楼梯。西廊改为门间墙、门楣和逐级楼梯，并保留楼梯下能通过的空间。 |
| edge-east、edge-west、edge-north、edge-plaza | 原高约 12 米的边界改成 1.68 米可见护栏，车道两端使用反光栏。东侧界限移到楼梯外，留出下梯转身空间。 |
| west-facade、east-facade | 近 1.5 米厚的矩形块改为沿实际玻璃方向的薄盒、独立竖框和搪瓷柱，另补东廊折回墙和端墙。 |
| plaza-north、plaza-northeast、plaza-south、plaza-lamp | 原扶手视为 4.2 米墙。现在用实物加高扶手、4 根灯杆和 2 根标牌立柱，另加 125 mm 步道碰撞面。 |
| north-lobby-west、north-lobby-east | 门框厚、玻璃薄，分开建碰撞，保留滑门运动空间。 |

球、角色和车的交互仍由引擎负责。活动物体使用独立踏步，角色控制器可以从规则楼梯导出连续斜面。楼梯采样测的是静态踏面，脚动画和斜面过渡时的误差须独立检查。栏杆细杆间隙、圆柱、树根和座椅使用包围盒近似。围栏外的树和场馆侧翼没有可玩碰撞。

## 从源件重建

在引擎目录中配置 `SOURCE` 指向首次北门通行试验目录，`ASSETS` 指向原站的 `web/source/web/assets`，`OUT` 指向新的空工作目录。使用 Blender 5.2.2、Python 3 与 NumPy。下列命令保留原件，复现文件只写入工作目录。

```sh
mkdir -p "$OUT"
blender --factory-startup -b --disable-autoexec --python-exit-code 1 "$SOURCE/arena.blend" -P scripts/grounds/access.py -- "$OUT/arena.blend"
blender --factory-startup -b --disable-autoexec --python-exit-code 1 "$OUT/arena.blend" -P "$SOURCE/tools/read_blend.py" -- "$OUT/cache"
python3 -B "$SOURCE/tools/export_glb.py" "$OUT/cache" "$OUT"
python3 -B "$SOURCE/tools/verify.py" "$OUT" "$OUT/cache"
blender --factory-startup -b --disable-autoexec --python-exit-code 1 "$SOURCE/arena.blend" -P scripts/grounds/wings.py -- "$OUT/wings.json"
python3 -B scripts/grounds/tree_survey.py "$ASSETS/forest.gz" "$OUT/forest.json"
python3 -B scripts/grounds/collisions.py "$OUT/grounds.json"
python3 -B scripts/grounds/audit.py "$SOURCE/tools" "$OUT" "$OUT/grounds.json"
cmp "$OUT/wings.json" src/view/grounds/wings.json
cmp "$OUT/forest.json" src/view/grounds/forest.json
cmp "$OUT/grounds.json" content/venues/grounds.json
python3 -B scripts/grounds/perimeter.py "$SOURCE/tools" "$OUT"
npx tsx --test tests/grounds.test.ts
```

发布时成对同步 `arena.glb.gz` 和 `arena.json` 至 `public/models/`、`content/venues/`。模型的角色碰撞修正独立保留在 `grounds.json` 中。Blender 容器重存后哈希可能变化，请使用同次导出的元数据。

## 验证覆盖范围

1. `audit.py` 各对 Blender 缓存、GLB 做 6,603 个支撑采样和走廊净空检测。当前最大踏面高差 10 mm，3,092 个原始路线与停车检查通过。
2. `perimeter.py` 以 55 mm 和 50 mm 网格分别扫描一层外场、二层平台。按胶囊半径与控制器间隙扩张障碍，检查可达区域中是否有未拦截的实物顶点、边中点或截面。该测试只覆盖指定高度带，斜坡、动态门和跳跃要用实际控制器另测。
3. `tests/grounds.test.ts` 读取实际压缩 GLB 并射线核对门窗、柱、台阶、平台、边界和地板，同时检查旧盒子已由地图适配器移除。它无需 Blender。
