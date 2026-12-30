# 两版全校对照

用于试装已提交的地图，特别是多个作者共用同一条路、一片草或同一个分区时。上游模型还没装入游戏，先做[局部试烘焙](assembly.md#对照同一片现场)。

## 一次采集，按位置查差异

在仓根使用[测试环境](inspection.md#测试环境)的 `PY` 和 `JOB`。确认 `BASE_REV` 是合入前的完整提交，`HEAD` 已装入本次地形包。先审两个版本，再运行[两版检查](../../../../engine/scripts/inspection/sitefit/review_pair.py)。它在临时目录按提交分别启动引擎，复用本地已安装的依赖。两版须使用同一依赖锁、WSP 底本和坐标框。未提交的变更不参与。

~~~sh
F=engine/scripts/inspection/sitefit
"$PY" -IB "$F/review_pair.py" --base "$BASE_REV" --head HEAD --out "$JOB/pair" --full
~~~

只查俯视开口和已装配的远景路面时省略 `--full`。结果在 `summary.json`，含两个提交与实际世界指纹。出现新增开口、远景版本不符或草皮穿路达到下列条件时，先写报告再返回 1。没有汇总文件时检查采集错误。若锁、底本或坐标框换版，分别用相符依赖[采集原面](inspection.md#同一坐标查四件事)，按控制点重建对应关系。不要改旧报告的指纹。

| 现象 | 打开哪个文件 | 怎么复核 |
| --- | --- | --- |
| 草和路之间透出底色 | `after/voids.json` | 查 `addedXZ`。按每个开口扣除旧版全部暴露区域，默认计入新增面积至少 0.00005 平方米的部分。旧洞缩小也可能露出新边。 |
| 草皮压住路石 | `overlap.json` 的 `lawn.sites` | 看 `point`、`peak` 和 `sources`。回查草皮与铺石原面、铺石边缘的混合材质和上一层遮挡。 |
| 路边出现三角亮斑 | `after/sides.json` | 查 `addedPoint` 和两侧 `origins`。对准视线检查侧壁、同址多层与周围模型。 |
| 后退露底或转角闪一下 | `after/course-survey.json`、`summary.json` 的 `courses` | 核对 L1、L2 退出时需要保留的原面和改切数。`current` 为假时先[从本次装配重算路面](assembly.md#路面拉远后消失)，再核对近远切换是否只画一次。 |
| 角色陷下去或浮起来 | `delta.json`、`landing.json` | 先查 `increase`，再查 `unpaired-new`、`lost-clearance`、`different-support`。核对实际站姿和正反向轨迹。 |
| 静止不闪、移动时闪 | `overlap.json`、`support.json` | 复核新露出的交叠多边形、两组源面和脚下宿主，再按[同机位对照](inspection.md#对照两次采样)轻移镜头。路标漆、桥下植被等有意分层要单独识别。 |

## 道路与材料

`--full` 已包括路网与铺色比较。只想在开口和远景检查上加这两项时，用 `--streets`。共建的两版复测使用 `--actions --streets`，同时查穿草。单个地块投稿先用[局部试烘焙](shared-roads.md#在投稿前试烘焙)。

- `before/road-links.json` 与 `after/road-links.json` 记录两版轴线、接点、近端和支撑。`roadLinks.diff` 反映静态依据变化。失去共点时先复查原面与高程，再逐向实走，保留桥下道路和转弯内侧的真实障碍。
- 两版的 `paving-colour.json` 分别记录近景和细节层交接。看 `pavingColour.changes` 中的同源断色、未配对接缝，再读 `unknown`。旧版未签名的地面保留未知。已查明的同源沥青接缝重新断色，会触发失败。
- 对照[开口复测](../../../../engine/scripts/inspection/sitefit/opening_review.md)，把俯视投影、真实支撑、上方遮挡和双向试停分开。未核实侧壁、同层所有权及完整边界之前保留待查。

## 草皮与草叶

撤掉台阶、换模型或调整铺装混色，都可能让原先藏住的草皮露出来，草面和石面本身可以完全没动。`--full` 和共建检查先在**各自版本**算可见范围，再按位置求差。读 `overlap.json` 时分三步。

1. **查露头。** `visibleLawn.before.sites`、`visibleLawn.after.sites` 分列两版。默认取草高出硬面超过 4 毫米、至多 1.6 米的部分。混合边按三个顶点插值，取铺装权重至少一半的区域。扣掉实际水域和草上方 0.5 毫米至 1.6 米内真正覆盖的台阶、模型等。更高的桥面、屋顶和整栋包围盒不能代替遮挡证据。
2. **查新增。** `lawn.sites` 只列新增、扩大或变高的部分。对同一 XZ，只有两版硬面高度相差不超过 35 厘米，且草石高差增幅不超过 4 毫米，才扣掉旧版已露出的范围。旧版未达到面积门槛的小片也参与抵扣。相距不超过 3.5 厘米、代表点硬面高差小于 35 厘米的邻片合组，去重面积达到 0.0025 平方米（25 平方厘米）就拦截。35 厘米是匹配同层的范围，不能用作脚底高差的容许值。
3. **找原面。** `sources` 依次是草皮和硬面。`point` 为硬面上的 `[X,Y,Z]`，Y 加 `gap` 得到同点草高。`peak` 是本组最大草石高差（米），可能在别处。按两侧 `page/chunk/face` [查原面、画面与支撑](inspection.md#同一坐标查四件事)，不要把 `peak` 当成脚底误差或应下压的距离。

实际参数和检查日期见 `lawn`，两版来源及模型清单、水域的指纹见 `visibleLawn`。顶层 `sites` 与 `support.json` 按普通交叠配对，不能拿同一序号套到 `lawn.sites`。

**用已知坏点反查。** 嵩山 51 栋一次试装中，全校可见组从 1252 降到 1048，`(-61.944,-102.487)` 却新增约 152 平方厘米，峰值 30.8 毫米。草和石分别来自 `3017366fbec78485/6/2048` 和同块的 `293`。修复这种问题时，先在修前清单中选一处确实露头的区域，确认修后同址的 `visibleLawn.after.sites` 已无穿草。只看新增为空会漏掉原样保留的旧问题。再交换两版重放，确认回退能报出原位置。

复用本地 `--full` 的两份全图采集。按 `summary.json` 的 `commits` 顺序，把 `OLD_ENGINE`、`NEW_ENGINE` 指向对应版本的 `engine/`，把 `worlds` 两项依次赋给 `OLD_WORLD`、`NEW_WORLD`（世界指纹）。没有旧目录时可从该提交用 `git archive` 取出 `engine/content` 和 `engine/public`。下面从仓根运行，按现场替换包住整处交区的 `--box`。框只限定分析范围，局部采样和 CI 下载的报告都缺少重放输入。

~~~sh
P="$JOB/pair"
"$PY" -B "$F/overlap_delta.py" "$P/after/scene" "$P/before/scene" "$JOB/lawn-reverse.json" \
  --lawn "$NEW_ENGINE" "$P/after/fixed.json" "$OLD_ENGINE" "$P/before/fixed.json" \
  --versions "$NEW_WORLD" "$OLD_WORLD" --box -63 -103 -61 -102
~~~

单独运行[交叠对照](../../../../engine/scripts/inspection/sitefit/overlap_delta.py)成功只代表生成报告。打开反向报告，核对 `lawn.sites` 中同层同址的两组来源和面积。只在其他地点命中、版本不符或缺输入，都不能算反例复现。

**先测脚下再决定动哪一面。** 机械工程楼 34 号楼、启林北 48 栋这类现场，草面可能贴近脚底，长石面中段却低于物理格。沿交区两端、折点、中段和邻格逐点比较草高、石高、物理格与胶囊实际承重。若石面下沉，按核实的坡折重切原石面并保留接边。仅在铺装和承重吻合、草确实过高时局部收草。保留植草带、台阶和上下层。沿中线及两侧[实际往返](inspection.md#实际往返)，复核原机位和贴地斜视。原地可站不能证明走得通。

通过对照后，仍要看未改变的旧问题、斜向漏光和草叶。草皮是面，草叶是另行生成的植被。路面连续但草叶穿砖时，从两个方向分别进区，检查 `GrassGrid` 在跨页加载和远近切换时拿到的铺装范围。先核对脚下、两侧边缘和原来有草的一侧，再检查台阶下、树池和桥下保留下来的绿地。

侧视、贴地、穿插三组结果按来源判断。按 `page/chunk/face` 和同址的 Y 分派，几个人修改同一长边时由一人负责整条边和两端。共享采集目录，回查原机位，不再为相同版本各跑一遍全图。

## 在共建检查中定位失败

装配地图、地面渲染或开口检查本身变更时，待审 PR 在「五山共建」的地形任务中自动对照合并基线与候选提交。只有 Blender 底本而未导出游戏资源时，做输入检查，不声称已测到新地面。工作流按可信基线选取任务，草稿转为待审后才运行游戏检查。

在「检查新增开口、穿草、路网接点及近远景铺装」分别看面积最大的 8 个新开口和 8 处穿草。下载保留 3 天的 `ground-pair-提交号` 获取两版开口、交叠来源、接点、铺色与远景路面清单。检查按位置求差，即使总数更少，新增的窄缝也会单独报出。对照失败后仍会运行装配版通行检查。若没有生成 `summary.json`，先查依赖、底本和采集是否一致。详查侧面、台阶、高低差与闪烁时，本地用 `--full` 并保留两种设备的实际镜头。

## 侧面与远近层

[侧缝检查](../../../../engine/scripts/inspection/sitefit/side_seams.py)先抵消同一组三维边，再沿投影共线的反向边逐段比较高度，扣除同平面已存在的竖片。换坡导致的旧侧缝位移、桥面与桥下、不同细节层都可能成为候选。对照两版原面和实际第一命中，确认镜头在地上。截面用游戏坐标，Y 向上。

- 同高共边保留公共折点。长边对多段短边时，核对每个分点和中段。查看量化后两端的实际坐标，两个分区的最小刻度可能不同。
- 真实台阶保留高差。两端同向有高差时，侧壁两片共用对角线。共用上沿会同时造成上部重叠、下部漏空。单端闭合留一片，高差反向时在交点分开。检查斜边、相交面积和未覆盖面积，不能只数面。见[拼接实现](../../../../tools/terrain_survey/rim_geometry.py)。
- 先贴地正侧两向看，再沿原视线退到细节层切换外并返回。近看完整、后退才露底时，按[远近分层](assembly.md#优化后先定位哪一层变了)找退出的原片，核对实际绘制和驻留开销。

仅有两份 `capture.ts --authoring` 全图采样时，可直接补查侧缝，无须重烘。以下命令从仓根运行，`OLD_SCENE`、`NEW_SCENE` 均指含 `visible.bin` 的目录。

~~~sh
"$PY" -B "$F/side_seams.py" "$OLD_SCENE" "$JOB/before-sides.json"
"$PY" -B "$F/side_seams.py" "$NEW_SCENE" "$JOB/after-sides.json" --reference "$JOB/before-sides.json"
~~~

## 脚下支撑与斜坡

全量对照依次用 `ground_offsets.py`、`groundSupport.ts` 和 `ground_delta.py`。每半米投射，先取可见面偏离路基至少 20 厘米的线索，再按两版实际承重重测另一版漏选的点。正值表示画面高于脚下。绝对误差增加至少 5 厘米的点在 `counts` 中分作 `worse` 和 `crossed`，在 `regions` 中合为 `increase`。`inspected` 另列刚跨阈值的点和仍缺配对的点。`noSkin`、`fixedModel` 分别表示在对应版没找到顶面或被固定模型遮挡。更窄的路缘和小台阶仍要沿边加密。网格数不能换算成已验证的道路长度。

斜坡上，胶囊底部可高于正中心的垂直投影。看 `landing.json` 的逐点结果，核对触地位置、侧移、墙和上层。只复测某一组时，在与候选指纹一致的 `engine/` 运行下列命令。`PAGE` 取该组峰值处的完整页号，可重复指定。只有确定每个点本来都应该站稳时才加 `--strict`。

~~~sh
node --import tsx scripts/inspection/sitefit/groundLanding.ts "$JOB/pair/delta.json" "$JOB/land.json" --peak-page "$PAGE"
~~~

垂直落地成功后，仍从坡底往返实走。涉车道路测双向车轮支撑，保留挡墙和桥下通行作为对照。必要时复测相同旧档、回程点与手持物。

## 追到原路面

在候选版 `engine/` 运行。这里取的是当前 R74.4 的锁定路面来源。底本改变时先核对[道路核查工具](../../../../tools/terrain_survey/pavement_review.py)中的来源和签名。

~~~sh
git show d6991615:web/source/web/pavement.gz > "$JOB/pavement.gz"
node --import tsx scripts/inspection/sitefit/capture.ts "$JOB/road" -1600 -1152 1600 832 8 --authoring --seam-plan
P=../tools/terrain_survey/pavement_review.py
"$PY" -B "$P" "$JOB/road" "$JOB/pavement.gz" --at 267.7 -524.2 --out "$JOB/road.json"
"$PY" -B "$P" "$JOB/road" "$JOB/pavement.gz" --at 267.7 -524.2 --request geometry | npm run -s agent -- campus geometry
~~~

改成 `--request probe` 和 `campus probe` 可查同一个点的支撑。匹配的是最近的、完全被覆盖的干路面角点，先查距离、页和原面号。附近楼名不能作归属依据。桥、台阶、埋地路和水边分开看。浅克隆缺原提交时，先取得该版本的原件再比。

## 重烘后边界签名改变

`--authoring --relief-plan` 用于地表细分前，`--authoring --seam-plan` 保留装配面的实际序号，普通 `--authoring` 用于最终画面对照。不要混用三者的序号或面积。试装中间层做道路核查时，必须同时传 `--world` 与 `--staged-relief` 的完整摘要，其他父层保持一致。

在仓根，`BAKE` 指[复建](assembly.md#只有地形包或上游依赖改变时整校重烘)时用 `--keep-samples` 留下的目录。只用封边前那份 `samples/seams` 重算来源，不能拿封边后的最终画面重复封边。

~~~sh
"$PY" -B tools/terrain_survey/inspect_rims.py "$BAKE/samples/seams" "$JOB/rims.json"
~~~

`same` 表示原归属不变，`review` 需要按当前模型复核候选宿主，`refused` 要看拒绝原因。后两种情况会保留报告并返回 1。核对边界两侧、覆盖范围、踩踏、原模型与新旧宿主后再改配方。工具不会自动改登记表。若只改包体压缩，另比解码后的顶点、原面映射、接触、植被、水和路面格网，保持原顺序及旧档可重放。
