# 独立楼栋装配

在 `engine/` 运行。Python 环境按[地形工作台](../../../../.agents/skills/wushan-terrain/references/inspection.md#测试环境)配置，另需 NumPy、Shapely 2 和 Pillow。先完成引擎的 `npm ci`。下列两条命令可从已提交的独立输入检查复建与实走，无需原作者的整校工程。将 `JOB` 指向新建的空目录。

```sh
"$PY" -IB scripts/inspection/buildings/install.py --report "$JOB/buildings.json"
node --import tsx scripts/inspection/buildings/witness.ts "$JOB/walk.json"
```

- `sites/*.json` 声明楼号、地块、作者与输入指纹。以各区 `src/districts/<区>/buildings/*.glb.xz` 为可还原的上游单体。解包后校验 GLB、内嵌贴图、三角数和来源。修改单体须同步原件与稿件依据。原始母工程、实拍及私人参考留在作者侧。
- 每个地块只允许一个接管者。先核对 `prior` 与 `withdraw` 对应的旧壳、旧梯、可见面和碰撞。旧入口铺装、邻楼、道路和树不随包围盒整体删除。若底图指纹变化，应重取上游证据再重算。
- 使用刚性变换放置楼体。由实测地面、门槛、原踏步和路面共同决定铺地。指定的原树按原编号与移栽前坐标校验。对同面修整核对来源与面积，模型渲染和接触保持同源。没有依据的内景和楼梯保持关闭。
- `id` 标识稿件，`asset` 标识运行资产，`site` 关联所属区域，`parcel` 关联原建筑实体。保留旧地点和已签署的存档前驱。各区模型按需加载，空间接触共享一个 `buildings.bin.gz`。

## 新一批

先在独立工作区准备本批所有输入和安装项，按已有分组填好 `group`。检查改动范围后才用 `--install "$GROUP"` 写入。上一批交付后用新组名，避免压平前驱。更换稿件后恢复该批起点再装配。若 `install.py` 不带 `--install`，只验证差异。

```sh
"$PY" -IB scripts/inspection/buildings/install.py --install "$GROUP" --report "$JOB/fitted.json"
"$PY" -IB scripts/inspection/sitefit/bake_courses.py --write
node --import tsx scripts/inspection/buildings/witness.ts "$JOB/routes.json"
"$PY" -IB scripts/inspection/sitefit/refresh_flight.py "$JOB/flight" --install
```

检查首尾落点、双向实走、旧入口、屋面支撑与地方搜索。屋面采点只证明该表面有支撑，通往屋面的路线另验。再跑干净副本的字节复建、地形检查、旧存档恢复与网页实机。按同机位观察远近和微动，核实门廊、砖面、铺装、树木与邻楼，保留变化前后的对照。若路口被截断或原名错配，保留原版，先查来源。
