# 共用构件与局部试烘焙

改一处模型，先查旧件与周围地面，试装后再出正式版本。这里有两道独立工序。构件烘焙让桌椅、门窗等可重复使用。地形试烘焙用最终装配面检查新旧地块、邻居与传送画面。

| 有什么 | 从哪里开始 | 交给下一位作者 |
| --- | --- | --- |
| 只有游戏里的地点 | [美术库](campus-art.md) 查宿主、站点、原始文件，查不到时用 [geometry](map-geometry.md) 看可见面 | 坐标、资产键、来源页 |
| 有原件、别人的工程或同一工程的新版 | [Blender 取件和比对](../../tools/site_patch/README.md) | 底本指纹、`reuse.json` 与需要核实的差异 |
| 已有选定构件 | 在 Blender 资产浏览器登记含 `五山校园构件.blend` 和 `blender_assets.cats.txt` 的文件夹 | 按米制放置的集合实例、宿主、朝向、接触和实体 ID |
| 已有装配副本 | 生成影响清单，局部试烘焙，沿实路双向通过 | 试装图、变更范围、真机位、未解决的坐标 |

## 换版时先查邻居

以下命令在共建仓的 `engine/` 运行，使用可信的代码和锁定依赖。`JOB` 设为绝对路径，目录中每次输出取新名字。`BASE_REV` 是合入前的提交，合并预览通常取第一父提交。`--base` 比较已跟踪文件，包含暂存和未暂存变化。尚未纳入 Git 的文件另用 `--path` 按仓库根目录相对路径指定，可以重复。

~~~sh
JOB="$(mktemp -d)"
K=scripts/inspection/library
S=scripts/inspection/sitefit
node --import tsx "$K/impact.mjs" "$JOB/plan" --base="$BASE_REV"
node --import tsx "$K/impact.mjs" "$JOB/road" --path=game/roads/huashan-entries.json
~~~

- 读 `plan/README.md` 和 `plan/impact.json`。先看涉及的模型和接缝，再看邻居及可能受影响的航拍分区。对只刷新签名的记录单独核对真实几何。清单没有定位到的路径要人工确认。
- `--previous=旧图册根目录` 会并入旧址和已撤掉的对象。`--reuse=目录/reuse.json` 使用同一工程的 `--updated` 比对结果，按原始 SHA 和对象名核对选件。集合成员和单位变化另查。不同工程的坐标先做锚点对照。
- `source-only` 表示只看到来源变化。先更新相应导出器和登记，再从装配副本生成计划。`site-only` 只表示站点有关。`check-export` 仍需比对来源与产物。`assembled` 检查实际回装和周遭。`retired` 回旧址查残留碰撞与露底。
- 共建检查的美术步骤会将这份摘要写入 Actions。浅检出拿不到可信基线时走 `--audit`，仍检查当前目录。它不会执行投稿中的 Blender 工程、代作者烘焙或上传共建资产。旧版 CI 未选中此步骤时在本地运行上面的命令。

## 从一处接缝开始

用 [装配工具环境](map-assembly.md) 中的 Python、C++17 和已安装依赖的 Node。修改前先保存旧试烘焙。在相同坐标系里用新副本再做第二次。旧目录须保留 `fixed.json`，要逐像素对照还要保留原始 `world.field` 和相符的清单。若已有完整旧航拍，直接将其目录传给 `--against`。

~~~sh
python3 "$S/trial.py" "$JOB/before" --box -1324 -391 -1250 -381 --border 5
# 在装配副本更新模型、贴地和接触数据，然后在新版 engine/ 运行
python3 "$S/trial.py" "$JOB/after" --box -1324 -391 -1250 -381 --border 5 --against "$JOB/before"
~~~

也可用 `--asset hsbank` 或 `--at campus.liuyi` 代替 `--box`。盒子顺序为 X 小、Z 小、X 大、Z 大，单位米。默认多看外侧 14 米。取样范围会扩到完整相邻航拍分区。物件移位可对旧址、新址取并集。网页只比较两次实际覆盖的交集。

1. 打开 `after/index.html`，看旧图、新图、差异图。`trial.json` 记录来源、版本、邻居、锚点和 `sectors`。`matchesInstalled` 对比与本副本已安装分区是否一致。它和 `against` 的旧新差异是两项独立检查。`no-field` 只有清单可比，`partial` 只有局部可比，`outside` 无交集。
2. 在页面点选一个格点，点击方向按钮或按方向键每次移一格。Home 回到中心，Esc 取消。对照页可用「定位这格」查看最大表层变化的位置和两次高度。每格 12.5 厘米，显示的 XZ 是格心，表层高度以毫米存储。超过 419 万格的范围只在页面给出平面坐标，可缩小范围另测。
3. 航拍只能说明最上方可见内容。到现场检查支路、低机位草坡、桥的两头、室内与桥下。核对视线、脚下支撑和路线，保留方向和位置。地形、铺装、绿植、门窗分别处理，建筑保持刚性。
4. 在装配副本按[顺序](map-assembly.md)回装，复测旧档与双向通行。试烘焙文件留在工作目录。传送正式资源用完整采样生成。分享一处对比时带上 `index.html`、`trial.json` 和同目录的 WebP、PNG 即可。

## 提取和更新构件

选材优先采用带归属和可定位原件的集合。用 [静态原型索引](../scripts/inspection/library/README.md) 找材质、几何和 UV 一致的候选。确定可独立使用后登记到 [components.json](../scripts/inspection/library/components.json)，保留供稿来源与许可。先选一种常用件试装。位置、同名或相似轮廓都不足以合并对象。

~~~sh
node --import tsx "$K/components.ts" "$JOB/select"
build_campus_parts() {
  blender --background --factory-startup --offline-mode --disable-autoexec --threads 3 \
    --python-exit-code 1 --python "$K/build_parts.py" -- "$@"
}
build_campus_parts --selection "$JOB/select" --out "$JOB/stage"
~~~

- 首次选择全部配方会生成 `candidates.json` 和 `selection.json`。限定范围可在选择命令末尾附 `arena-long hs-seat` 等键。只用游戏包也能生成构件。需要原生件时给最后一条命令加 `--source xy=/绝对路径/Xiyuan-v11.blend` 等参数。各输入名和 SHA 见配方。未提供的原件列在 `skipped`。供稿原件变更时先核实来源，再刷新对应配方和选件。
- 已有可信构件库时给最后一条命令加 `--reuse "$OLD_KIT"`。工具回读原库、集合、GLB、预览、来源单和实际选件，核对原件指纹、组合、材质、支点与变换。旧件与本次配方完全一致才沿用。原件 SHA 变化会使该文件涉及的选件重新核验。原件缺失时拒绝用失效的旧件顶替。指定新原件时同时核实它与选择清单的 SHA。
- 结果见 `stage/parts.json` 的 `reuse.retained`、`changed`、`retired` 和 `skipped`。`retired` 表示上个包中这次没有选择的键，原库不动。若 `previews` 已是 `true`，整个包可直接复用，设 `KIT="$JOB/stage"` 跳过下一段生成命令。

~~~sh
node "$K/part-previews.mjs" "$JOB/stage" "$JOB/thumb"
KIT="$JOB/kit"
build_campus_parts --package "$JOB/stage" --previews "$JOB/thumb" --out "$KIT"
~~~

原生集合保留 Blender 材质，轻便 GLB 使用顶点角颜色保存程序底色，保留实时日照和天气。单件游戏网格沿用已登记的原始通道。复用时按底面、吊点或树根放置。高精树先看三角面数量，远景与批量绿化优先用地图已有公共树种。几何和材质的复用不会自动注册座位、门扇、碰撞或玩法。保留独立 ID，按实际位置设置朝向和可达范围。

## 西园乔木的近景和成排种植

两棵西园乔木分别有 120 和 184 处细枝。展开索引后，位置和法线相同的细枝可以共用六种投影几何。各自的叶色、朝向、主干和原树根不变。成排种植版只把细枝烘焙为互相交叉的带透明度贴图的面片，近景原件仍保留在初始包。两个模型不应同时显示。透明片的外框会增大模型包围盒，树干的接触数据仍应来自原件。

已有含 `xy-tree`、`xy-tree-hero` 的 `KIT` 时，从 `engine/` 运行下列命令。使用 NumPy、SciPy、Pillow、Chrome 和 Blender。前三步都是制作端工具，不改游戏运行资源。

~~~sh
python3 "$K/tree_parts.py" "$KIT" "$JOB/grove"
node "$K/tree-check.mjs" "$KIT" "$JOB/grove" "$JOB/views"
blender --background --factory-startup --offline-mode --disable-autoexec --threads 3 \
  --python-exit-code 1 --python "$K/grove_blend.py" -- \
  "$KIT" "$JOB/views/parts" "$JOB/西园乔木 · 成排种植.blend"
~~~

核对 `views/render.json` 与 9 组同机位图，尤其是仰视、俯视和小尺寸的树冠面积。将新生成的 .blend 与原库放到同一资产库目录，沿用其绿化分类。生成图册时在下一段的 `shelf.mjs` 命令后追加 `--grove="$JOB/views/parts"`，搜索“轻量”并切换版本。整组不含未核验来源的外部贴图。只有完整离线图册提供下载。

## 给协作者查阅

~~~sh
build_campus_parts --verify --out "$KIT"
node --import tsx "$K/shelf.mjs" "$JOB/art" "$JOB/cache" --districts=.. --web --components="$KIT"
node "$K/part-check.mjs" "$JOB/art" "$JOB/check"
~~~

桌面和移动端都能打开 `五山校园美术库.html`、`五山构件图册.html`。两份离线文件放在一起，提供检索、预览和单件导出。`web/components/` 仅包含可浏览的预览与索引。公开使用前另核实许可、版本与署名，并从同一版本生成整个 `web/`。游戏无需加载这份图册或 Blender 母件。
