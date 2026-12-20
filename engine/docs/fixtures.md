# 已合批模型的交互挂接

稳定地址由作者定义。例如 `xy.picnic.west.south.a.left` 表示西区南排长凳 A 的左位。重新合批、改三角面顺序、改页号、微调模型不改变这个地址。换模型后重新拟合并复核，拟合失败时保留旧包，禁止按“最近的相似椅子”迁移存档。

`src/content/fixtures.ts` 接收带来源的世界坐标三角面和逻辑锚点。锚点给出预期顶面中心、尺寸、朝向、地面高度和可选座位偏移。提取器分离高度层和连通面，排除独立小立牌，取实测边界拟合固定盒子。候选高差上限 16 mm，中心偏移上限 33 mm，宽深差上限 36 mm。需要唯一主面、覆盖率至少 86%、45 个内部探针全有支撑、座位不越界。遇到重复占用、缺面、歧义、尺寸漂移就拒绝。此版本适用近水平矩形顶面，不处理软垫和曲面长椅。

## 从发布资源复核

在 `engine/` 目录运行。只需要随仓库提供的场景文件。

```sh
node_modules/.bin/tsx scripts/campus/fixtures.ts --check
node_modules/.bin/tsx --test tests/fixtures.test.ts tests/transfers.test.ts
node_modules/.bin/tsx scripts/qa/fixtures.ts
node_modules/.bin/tsx scripts/qa/seating.ts --record xy.picnic.
QA_OUT=local/aisle-check node_modules/.bin/tsx scripts/qa/seating.ts --gaps
QA_OUT=local/street-check node_modules/.bin/tsx scripts/qa/seating.ts --from=campus.xy.street p-11180_13910.b.left p-11180_13910.a.left west.south.a.left arc.corner.b.right
npm run test:floors
```

首条命令校验场景摘要，解码实际渲染的 `scene.wsp` 分页，逐项重建并比对 `content/packs/campus.fixtures.json`。将 `--check` 改为 `--write` 可在检查通过后重新生成包。来源与页摘要记录在座位槽的 source。运行期不读模型三角面，不添加可视网格，不增加绘制调用。静态固体属于基础地图。要关闭某排交互，在 `scripts/campus/fixtures.xiyuan.json` 将对应座位从 open 移入 gaps，记录原因和阻挡物，再重新生成。三个固体全部保留。

西园三层按 XY11 的 64 组 picnic 原位绑定 64 张桌子与 128 条无靠背长凳，合计 192 个固定实体。清单保留索引、完整位姿和原文件摘要，旧的七组标识不变。每条长凳测两个位置。256 个候选中，244 个通过实走、普通交互键落座及起身验证，覆盖 123 条长凳。其余 12 个保留来源与复测方法。6 个入口受原建筑碰撞遮挡，4 个转角位置受对面凳体遮挡，2 个位置的直线落座可行，但净空不足以验证连续步行。这些判断针对游戏内模型，不代表现实场地。

从 `campus.xy.terrace` 落点开始，`seating.ts` 逐座按导航步行、对准凳面、用通用交互键坐下和站起，不调用指定槽位的落座指令。默认记录目录是 `local/seating`。原首批 18 个槽另用 `fixtures.ts` 手写路线独立验收原路返回。街边起点样本另测通过楼梯到三楼，`--gaps` 只在内存中恢复未通过的候选槽复查。运行 `parts` 时指定 `pack: campus.fixtures` 和 `state: gap`，可查阻挡物和源网格分页。

## 室内窄过道

`src/systems/aisles.ts` 在普通路线不能给出座前落点时，使用同一份楼面、建筑接触三角面和固定盒子生成 8 cm 网格。墙体向外留角色胶囊和转向余量，路线再用当前世界中已加载的障碍复查。只连接同一层的水平面，层间沿既有楼梯通道。栅格按地图缓存两个局部区域，规划不会激活 Rapier 分块或更新世界。移动物体实际堵路时仍会拒绝。没有支持数据的地面、斜面和复杂旋转盒子不能据此推断为可走楼面。

座前以真实过道宽度缩短接近距离，保留脚底支撑、侧向入座、完整胶囊、进出路径和逐帧检查。隔着一条狭窄过道有两个座位时，视线方向只影响候选排序，单个座位仍可背向使用。

## 重建碰撞

完整重建需要私有的 `local/survey` 原始输入以及校园烘焙 Python 环境。原始 V11 实例表有备份时可再加 `--instances /path/to/instances.json` 检查位置、朝向和款式。

```sh
python3 scripts/campus/fixtures.py
python3 scripts/campus/fixtures.py --write
```

第一条验证当前接触包，第二条用于将尚未处理的旧接触包迁移到新几何。脚本核对原始 site-base 和 site-xy 顶面、完整三体、walk 线段、walls 两条棱柱的位置朝向尺寸、原接触包摘要和全部 building 页面。缺失或重复时中止。已迁移的包重复运行不再删减。首次迁移仅替换命中的 building 页，保留原地形采样与其余页面。可以从 710998 面初版或 710830 面的七桌版迁移。64 组共替换 128 根棱柱的 1536 个三角面，保留 709462 面。加入 `--instances /path/to/cache/v11/instances.json` 可比对原件摘要、逐项姿态以及 picnic 清单完整性。`scripts/campus/surface.py` 全量烘焙共用同一筛选器。
