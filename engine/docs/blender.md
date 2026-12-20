# 从 Blender 集合交付交互物件

一位作者维护一个 Blender 集合，另一位作者在独立 JSON 包里写玩法。导入器使用 Blender 的 glTF 导出器保留网格、修改器的求值结果和兼容的 PBR 材质。每个可移动物使用自己的 GLB 节点，运行时跟随真实刚体。世界、手机、物理和存档沿用引擎接口。

双轮车作者请看[车辆、灯光与仪表](blender-vehicles.md)，其中包含可编辑的完整车辆、部件层级、错误示例与离线验证。

为家具和建筑添加手动铰链、推窗、储物空间，请看[柜门与实物收纳](blender-panels.md)。可在独立项目内实测开合、受阻、放入和取回。

## 先跑一次

在 `engine/` 目录执行 `npm ci`。以下示例在 macOS 和 Blender 5.2.2 LTS 验证。其他路径用环境变量 `BLENDER`，浏览器用 `CHROME_PATH`。

```sh
node scripts/qa/blender.mjs --keep
```

这会在 `local/blender/qa-*/` 创建独立项目和全新的观潮栈桥源文件，保留 `one/quay.blend`、重涂版本 `two/quay.blend`、无标记模型及其标记表 `plain/quay.{blend,json}`、可直接双击的 `project/dist/五山引擎.html`、日志和验证报告。使用本地 npm 缓存时可加 `--offline-install`。桌面按 E 坐下再起身，P 打开手机，选择「渡口」前往器材领取点。按 E 拿箱，C 切换视角，Q 和 R 转向，G 放下。海面、帆船和远岸是背景。

## 导入自己的集合

```sh
node --import tsx scripts/blender/import.ts list path/to/quay.blend
node --import tsx scripts/blender/import.ts preview path/to/quay.blend --collection '栈桥 · 候船区'
node --import tsx scripts/blender/import.ts apply path/to/quay.blend --collection '栈桥 · 候船区'
npm run -s agent -- ci
npm run build -- --map=tide
```

`list` 返回当前场景中的集合、对象名、父级和已有 ID。`preview` 只在临时目录求值、导出和验证。`apply` 在工作区写锁内重新检查后发布。可用 `--expect <上次预演返回的 data.version>` 锁定候选世界，或 `--verify file.json` 附加一份 [玩家操作验收](authoring.md) 的 `{steps,expect}`。没有预装地图时，先导出一个有出生点的集合。在已有地图中接入新家具时使用已有地图名，省略出生点。

工具只在后台打开模型，禁用 Blender 自动运行脚本，全程不保存输入文件。可以在自己的文件里设置原生自定义属性，也可通过 `--annotations bindings.json` 对已有文件临时绑定。两种入口使用同一套检查。下面是标记表示例，键名和链接名取自 `list` 返回的真实对象。

```json
{
  "schema": 1,
  "collection": {
    "ws_package":"landing", "ws_map":"tide", "ws_asset":"pier",
    "ws_label":"潮汐渡口", "ws_spawn":"上客点"
  },
  "objects": {
    "上客点":{"ws_id":"landing.start","ws_role":"anchor"},
    "码头底座":{"ws_id":"landing.pier","ws_role":"fixed"},
    "柚木长凳":{"ws_id":"landing.seat","ws_role":"fixed"},
    "中央座位":{"ws_id":"landing.seat.middle","ws_role":"seat","ws_host":"柚木长凳"},
    "海图箱":{"ws_id":"landing.case","ws_role":"dynamic","ws_mass":2.6,"ws_reach":0.74}
  }
}
```

## 建模约定

- 采用米制，单位缩放 1。Blender 的 `[X,Y,Z]` 转成游戏的 `[X,Z,-Y]`，局部 +Y 为正面，位置、尺寸和旋转来自实际世界变换。应用负缩放和剪切后再交付。可拿物、座位和其宿主保持直立。固定斜面可以倾斜。
- 集合指定唯一包名 `ws_package` 和地图 `ws_map`。以包名为对象 ID 前缀，保留 `<包名>.shell` 给集合根。可选 `ws_requires` 用逗号分隔依赖包。改显示名时保留 ID。标记表通过对象名匹配，改名后同步更新标记表。原生对象引用和 ID 可以随 Blender 对象改名。
- `fixed` 与 `dynamic` 可直接标在网格或普通空物体上。按宿主局部轴测量自身和未单独标记的子网格外包盒。显式碰撞代理使用 CUBE 或 SPHERE 空物体，显示尺寸乘世界缩放是半长。可见几何需要匹配代理，凹形结构或门洞应拆成多个实心部分。需要独立固定碰撞时给无子网格的代理设置 `ws_collision_only=true`。
- `dynamic` 需要 `ws_mass` 千克，添加 `ws_reach` 米即可手持。可设 `ws_friction`、`ws_restitution`，球体使用 `ws_shape=ball`。纯装饰网格无需 ID，默认并入集合外观。对无需输出的网格单独设置 `ws_exclude=true`。先将实例、曲线和文本转换成网格。本工具输出静态网格与刚体节点，骨骼、动画、任意着色节点和 Blender 脚本不会迁移。
- 座位用 `seat` 空物体放在接触盒上表面，局部 +Y 朝离座方向。指定 `ws_host` 对象引用或直接挂在宿主之下。ID 由宿主 ID 加点号和局部 ID 构成。可选 `ws_height`、`ws_depth` 默认取宿主盒高和深。实际落脚、转身和净空由物理层预检。
- `anchor` 放在脚底，默认可快速旅行。朝向来自局部 +Y 或同一集合内的 `ws_target` 对象。集合属性 `ws_spawn` 引用本图唯一出生点。`zone` 采用世界轴对齐的 CUBE 空物体。原生属性中的引用是 Blender 对象指针，标记表里填对象名。

## 协作与追溯

生成包位于 `content/generated/<包名>.json`。模型位于 `public/models/ws_<摘要>.glb.gz`。二者一同交给 Git。模型先写入，最后替换生成包。相同导出复用原文件。旧模型继续保留，便于回退。若手工编辑了生成包、来源文件名或集合归属发生冲突、模型被改坏，导入会停止。玩法作者把规则、手机入口和验收放进自有文件，在 `content/packs/` 的 `requires` 中声明依赖生成包。

```sh
npm run -s agent -- tide inspect landing.seat.middle
echo '{"schema":1,"query":"海图箱"}' | npm run -s agent -- tide context
node --import tsx scripts/blender/import.ts trace landing landing.case
node --import tsx scripts/blender/import.ts trace landing 提把
```

`source.origin` 同时提供源文件名、集合和对象，`source.pointer` 指向对应的 JSON 实体或座位。`trace` 可按 ID、网格名或实际 GLB 节点查询。来源表只携带 Blender 文件名，作者负责约定源文件共享目录。导入器检查摘要、实际节点、姿态、尺寸、座位关系和完整语义。版本兼容以 `compatible` 为准，回放仍要求精确版本一致。
