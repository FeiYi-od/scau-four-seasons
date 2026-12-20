<!-- SPDX-License-Identifier: MIT -->
# 五山人物工坊

玩家衣橱的「初夏」系列有三位可选人物和六件上衣。校园 NPC 使用独立的工坊造型。林澈在启林南 37 栋门廊发起社团活动，乔一在鄱阳湖东岸的南栈桥和人打招呼。两人通过动作和文字交流。

|人物|身高|共用头部的两套造型|每套接缝边数|
|---|---:|---|---:|
|岑阳 cen|1.76 m|蓝白风衣、灯芯绒外套|443|
|林澈 lin|1.80 m|林地夹克、球队外套|372|
|乔一 qiao|1.65 m|薄绿夹克、摄影马甲|381|

## 先看实机

在 `engine/` 目录用 Node.js 22 或 24。下面两种预览都可以直接使用仓库内的游戏资产，不需要混元账号、原始母版或 Blender。

~~~sh
npm ci
npm run art:room -- local/look-01.html
npm run build
npm start
~~~

- 双击 `local/look-01.html`。点击左侧头像、右侧服装。可转身、拉近脸部、暂停动作、拖动时间轴。再次导出时换一个新文件名。
- [启林南门廊](http://127.0.0.1:4187/?character=cen#dorm)从岑阳开始，按 E 接受林澈邀请，跟到场地后开始 2 对 2 软弹活动。[南栈桥](http://127.0.0.1:4187/?character=cen#portrait)从乔一附近开始，按 E 可以打招呼。两处都在同一校园。
- 按 P 打开手机，选「设置 → 人物模型」，选人物后按「使用此角色」。也可以进入「试穿服装」，选好后按「换好出发」。以后从手机「衣橱」直接进。玩家确认的选择保存在本机，网址里的 `?character=cen` 会在本次打开时优先指定人物。测试重载时去掉这个参数。
- 制作门廊离线体验用 `node scripts/build.mjs --map=campus --contact-wire --offline-cast=cen --offline-location=dorm`，双击 `dist/worlds/campus/五山引擎.html`。这两个离线参数只影响单文件首开。常规网站仍从广场开始。
- 只想带内置学生和工坊同学时，用 `node scripts/build.mjs --map=campus --no-cast --offline-location=portrait`。这会省去六份玩家模型，保留本地导入。此时不要指定 `--offline-cast`。

## 动作复核

先看实时速度，再按时间轴旁的倍速键切换到 0.5× 和 0.25×。链接末尾可加 `?character=lin#wave`、`?character=lin#guide`、`?character=qiao#talk` 或 `?character=cen#crouch`。人物、衣服和动作可以分别切换。

- 招手时看掌心朝向和收手。指路时看视线、肩膀、手腕、食指能否指向同一目的地。交谈时看左右手有没有轮流强调和停顿。试衣间固定指向示例位置，校园里要到门廊接受邀请，再绕到另一侧核对指向。人物不配音，嘴部只有轻微变化。
- 行走和蹲行都可选择前进、后退、左移、右移、斜走、转弯和起停。W、S、A、D 选择前四种预览。选择「蹲行 → 起停」检查下蹲、第一步、停步和起身。暂停后拖时间轴，同时转到正面和侧面检查支撑脚、膝盖和手袖。换装时头、骨架和当前动作时间应保持不变。
- 进入校园，按 N 或 Ctrl 切换蹲姿，用 WASD 实际移动。从静止起步试一遍，再试急停、反向和连续变向。拿球和持物也要单独测。试衣间能对照同一组步态，真实的位移、接地与脚步事件还需要在校园确认。

## Agent 和场景如何用人

`art/catalog.json` 管玩家可选的人物和外衣。校园同学用 `resident.appearance` 和工坊造型，玩家换衣不会改动同名同学。`world.characters()` 保留兼容字段 `residents`，现在返回空数组。用 `world.portraits()` 查同学。每件衣服有稳定的代号和由网格身份推得的外观标识。修改名称、移动资产或更换贴图分档会保留原标识。通过目录取现有命令，不手写路径或散列。

~~~js
const world = window.wushan
const before = world.actor().appearance
const cen = world.characters().find(row => row.id === 'cen')
const jacket = cen.clothes.find(item => item.id === 'cen-crimson')
world.command(jacket.cmd)
~~~

`command` 先入队。普通游戏要先解除暂停，再等 `world.actor().appearance.asset === jacket.asset`，随后确认 `!world.body().waiting && world.body().active === jacket.asset`。不要在命令刚返回时凭 `waiting` 判断完成。遇到加载超时或 `world.body().warning` 要查明原因。自动验收用 `?capture` 时，依次执行 `world.renderSteps(1)`、`await world.warm()` 和 `world.renderSteps(0)` 再检查。`world.costumes()` 可查当前加载的人和衣服。之后用 `world.command({type:'appearance', ...before})` 恢复外观。命令保持玩家的位置、持物和当前世界。Agent 试穿不改玩家在本机保存的偏好。

无画面排练用下面的命令，需要 jq。每次 `run` 从新世界开始。先读初始外观，将还原命令附在最后一步。运行与回放时使用同一份世界版本，检查 `.ok`、`.data.snapshot.state.appearance` 和 `.data.history.events`。网页绘制和手机偏好另行实测。

~~~sh
mkdir -p local
npm run -s agent -- campus characters > local/people.json
jq -c '.data | {version,steps:[.characters[].clothes[]|{cmd,ticks:5}]}' local/people.json > local/try.json
npm run -s agent -- campus actor > local/before.json
jq --slurpfile a local/before.json '.steps += [{cmd:({type:"appearance"} + $a[0].data.appearance),ticks:5}]' local/try.json > local/try-back.json
npm run -s agent -- campus run < local/try-back.json > local/run.json
npm run -s agent -- campus replay < local/run.json > local/replay.json
node scripts/art/inventory.mjs --kind character
~~~

## 修改一件外衣

打开人物库中对应的单人 `.blend`，另存为自己的工作副本。本批用 Blender 5.2.2 LTS。右上角的视图层可以切换原装和替换装，亦可从「文件 → 追加 → Collection」单独追加一套到新场景。一人有一套 28 骨骨架，头发、脸和颈部在 `head`，两手是 `hand.L` 和 `hand.R`，裤子和鞋在 `lower`。这四个部件在换装时保持原样。外衣对象是 `outer`。本批每个文件内嵌了两套 4K 纹理，无需外置贴图。

**以林澈的球队外套为例。** 将已验过的私有母版解压到 `local/base`。在副本 `local/lin-work.blend` 选中「替换」视图层的外衣，进入编辑模式改版型。保持领口、袖口、下摆和对象变换不动。UV 分缝两侧重合的点要一起移动。保留 `wushan_index` 顶点属性，不增删面、不焊点、不翻面。当前回填读取变形后的顶点位置，沿用源文件中的 UV、材质、权重与绑定姿态。更改贴图、改骨架和重拓扑需要单独处理。

~~~sh
blender --background --factory-startup --offline-mode --disable-autoexec "local/lin-work.blend" \
  --python-exit-code 1 --python scripts/art/return_outer.py -- \
  local/base/pieces/lin-varsity.glb local/lin-wide.glb
npm run art:try -- local/lin-wide.glb local/try-lin-01 --name 球队宽版 --color '#1f2940'
~~~

第一条命令根据源文件摘要定位待改外衣。改原装时用 `pieces/lin.glb`。保留文件名中的新代号，使用小写字母开头，后续可含数字、下划线和连字符，最多 48 位。形状未变、接缝或拓扑有变时工具会停止。第二条命令需要本机 Chromium，可用 `CHROME_PATH` 指定浏览器路径。默认保留输入纹理，追加 `--profile lite` 可单独评估轻量版，需要 Python 3 和 Pillow。每次用新的预览目录。

1. 打开 `local/try-lin-01/preview.html`，逐件检查原装、旧替换装和新外衣。对照动作中的领口、肩腋、手腕、腰和背面。看清细节后再决定纹理分档。
2. 核对 `review.json` 的 `actor`、`entry`、来源摘要与接缝数。确认合入时，将 `entry` 追加到 `art/catalog.json` 中该人的 `outer` 数组。将预览目录下 `art/edits/lin-wide.json`、`art/portraits/lin-wide.jpg`、`public/models/wear-lin-wide.glb.gz` 按原相对路径复制进自己的分支。命令本身不会写入正式目录。
3. 私下保存改版的 `.blend`、单件 `.glb` 和 `review.json`。记录原衣代号、作者、版本、修改原因和偏差。云端原件归档工具不会自动收进手改的衣服。

可以从解压后的裁片重新生成 Blender 库。使用新输出目录，已有库可以只读复验。加 `--actor lin` 可只处理林澈。要在 Blender 中一起检查第三件衣服，将手改后的 4K `<id>.glb` 放进独立的裁片工作目录，在自己的目录 JSON 对应人物的 `outer` 末尾追加 `review.json` 里的 `entry`。下列命令的 `--pieces` 和 `--catalog` 使用这两份工作副本。

~~~sh
blender --background --factory-startup --offline-mode --disable-autoexec \
  --python-exit-code 1 --python scripts/art/blender_library.py -- \
  --pieces local/base/pieces --catalog art/catalog.json --out local/blender-set
blender --background --factory-startup --offline-mode --disable-autoexec \
  --python-exit-code 1 --python scripts/art/blender_library.py -- \
  --pieces local/base/pieces --catalog art/catalog.json --out local/blender-set --verify-only
~~~

## 新人物和新拓扑

1. 从 `art/cast/<id>/asset.json` 和 `reference.png` 开始。记录原画指纹、身份、参考姿势、身高和来源。外衣参考放在 `art/wardrobe/<衣服代号>/`，`subject` 指向本人。原画先定脸和比例。保留 A 姿、空手、无遮挡的腕口和腰线。不要用第二次生成的人脸覆盖第一张已确认的脸。
2. 首次生成要单独核实预算。`python3 -B scripts/art/hy_studio.py plan mesh.lin rig.lin motion.welcome` 只读本地计划，未提交任务。已有原件可以从母版离线重建。混元模型、绑定、动作分别保管，账户回执和短时下载地址留在本机私有目录。
3. 检查绑定，按实测身高将权重对应回原始表面。下面使用林澈的原件演示新建流程。已发布人物需要保持原有标识，改衣服直接用母版中的 `pieces`。要原样重建请用下文的批量复验命令。`surface.py` 和 `wardrobe.py` 需要 NumPy 与 SciPy。输入是同一模型的原始网格和绑定结果。穿着不同衣服要分别处理。三角面不匹配时先回查来源和导出设置。

~~~sh
mkdir -p local/redo
blender --background --factory-startup --offline-mode --disable-autoexec \
  --python-exit-code 1 --python scripts/art/inspect-character.py -- \
  local/base/masters/lin/rig.fbx --report local/redo/lin.json --out local/redo/lin.bind.glb
python3 -B scripts/art/surface.py local/base/masters/lin/mesh.glb \
  local/redo/lin.bind.glb local/redo/lin.fit.glb --height 1.80
python3 -B scripts/art/wardrobe.py local/redo/lin.fit.glb art/cast/lin/asset.json local/redo/lin.glb
python3 -B scripts/art/wardrobe.py local/redo/lin.fit.glb art/cast/lin/asset.json \
  local/redo/lin-varsity.glb --donor local/base/fit/lin-varsity/rig.glb \
  --garment art/wardrobe/lin-varsity/asset.json --layer
~~~

绑定 FBX 可能提示法线与粗糙度共用贴图、缺少眨眼形态键。前者由 `surface.py` 重新使用建模 GLB 的三个独立贴图通道解决。后者需要在引擎中单独标定眨眼，不能从这个 FBX 直接取得脸部动画。

4. 在 `seams` 按 1.76 米归一化的试衣基准测领口、袖口、下摆和腋下分界，实际公式见 `wardrobe.py` 的 `planes`。可在外衣上单独记录测量值。源图误差、双脚悬空、比例尺和坐标轴差异要在 PR 中标出位置、实测偏差与校正依据。只让供体提供外衣。当前每件衣服适配指定身型，裤鞋、发型和跨人物穿衣仍需独立制作与校准。
5. 更新目录。用包含目录内所有裁片的目录生成预览和缩略图，或给下方第一条命令追加只包含目标人物的目录 JSON。再检查 `src/view/avatar/portrait.ts` 与 `palms.ts` 中的眼睑、视线和握持标定。新脸需要单独测量。这一版没有口型、全套表情骨或逐指抓握。

~~~sh
jq '.characters |= map(select(.id=="lin"))' art/catalog.json > local/lin-catalog.json
node scripts/inspection/fitting-room/build.mjs local/redo --draft local/draft.html local/lin-catalog.json
node scripts/art/thumbnails.mjs local/draft.html local/photos
node scripts/inspection/fitting-room/build.mjs local/redo local/photos local/lin.html local/lin-catalog.json
~~~

游戏版在独立分支复制新头像与衣服缩略图到 `art/portraits`。备齐全目录选定分档的 GLB 后运行 `node scripts/art/cast.mjs local/lite`。这个步骤会核实网格指纹、权重、绑定矩阵和接缝，遇到已有文件内容不同会停止。贴图轻量化不改变几何，见[纹理分档](art-texture-profile.md)。

## 实机检查与留档

已发布人物用下面的命令从 4K 原始网格和 FBX 离线重建，可以追加 `--actor lin` 只做一人。先核实整包摘要。需要与建库时兼容的 Blender、NumPy 和 SciPy。输出到新目录，不会运行压缩包里的脚本。

~~~sh
python3 -B scripts/art/rebuild.py local/masters.zip local/recovered-01 --sha256 已独立保存的整包摘要
python3 -I -B tests/art_rebuild_test.py
~~~

回填身份和存档依赖已确认的校正骨架文件摘要。初版林澈和乔一的中间件早于 `fit` 和 `provenance` 两项说明，直接用新版生成的中间件会改变该摘要。`archived-header` 表示只有这两项变化，重建数据段完全相同，沿用已核实的原文件头。`exact` 表示整个中间文件一致。最终每件 4K 裁片都必须与包内文件逐字节相同才会生成 `pieces/` 和 `validation.json`。其他版本差异会停止这次导出。原包始终保留，差异未查清前，使用原有裁片继续工作。

本地与网页测试分别执行下列命令。

~~~sh
npm run typecheck
node --import tsx --test tests/wardrobe.test.ts tests/cast.test.ts tests/character-directory.test.ts tests/residents.test.ts
node --import tsx --test tests/social-gestures.test.ts tests/avatar-portrait.test.ts tests/avatar-palms.test.ts tests/avatar-low-step.test.ts tests/avatar-stride.test.ts tests/garment-motion.test.ts
QA_OUT=local/qa-room node scripts/qa/fitting-room.mjs local/look-01.html
export WUSHAN_URL=http://127.0.0.1:4187/
QA_OUT=local/qa-phone node scripts/qa/characters.mjs
MOBILE=1 QA_OUT=local/qa-phone-touch node scripts/qa/characters.mjs
QA_OUT=local/qa-agent node scripts/qa/cast-agent.mjs
QA_OUT=local/qa-club node scripts/qa/community.mjs
WUSHAN_URL=http://127.0.0.1:4187/?character=cen QA_OUT=local/qa-low node scripts/qa/crouch.mjs
~~~

精简版验证可把环境变量 NO_CAST 设为 1，再运行 scripts/qa/cast-agent.mjs。脚本从项目目录取一份旧角色标识，检查角色缺失时能否临时改用内置学生并保留原始标识与腕索。

网页测试需先启动服务。移动模式模拟触控与不同视口，真机的发热、内存和帧率需要另测。试衣间逐人暂停待机、招手、指路、交谈、行走、蹲起和蹲行七段动作，比对换衣前后的头部网格、骨架、姿态和时间。另在校园实际走路、蹲起、拍照、举手、取手机、持物、骑车，检查视角遮挡和衣物穿插。接缝一致不能排除所有姿势下的穿插。

手和裤腿容易在移动中相交。可在本地用实际骨架和蒙皮做离线抽样，避免把检测的成本带进游戏。命令默认读仓库中的人物与服装，使用新的输出文件名。完整模式逐人检查 72 个方向、两档速度、20 个步态相位，再按 30 和 90 Hz 采样物理世界中的起停、转向和反向。范围包括双手与袖子对下装，不涵盖鞋、整件上装或连续布料模拟。发现穿插时按报告的人物、部件和姿态复现。录制动作另需 Chromium 和 FFmpeg。

~~~sh
mkdir -p local
npm run art:clearance -- --actor=lin
npm run art:clearance -- --full --out=local/clearance-01.json
QA_OUT=local/motion-stills node scripts/inspection/fitting-room/reel.mjs local/look-01.html local/motion-01.mp4 --motion
node scripts/inspection/fitting-room/campus.mjs local/campus-motion-01
~~~

最后一条命令读取上文的 `WUSHAN_URL`，依次拍摄启林南邀请、带路、南栈桥交谈和体育馆蹲行。它在同一游戏构建里按三个起点分段录制，使用观察机位，每帧推进三个物理步，输出 30 帧视频、抽帧和轨迹。追加 `--probe` 可仅检查动作和取景。每次录制都用新目录。针对落脚的快速回归测试为 `node --import tsx --test tests/avatar-weight.test.ts`，同时检查鞋底位移、支撑时间、左右脚次序和脚步声。

母版包含原画、原始模型和绑定、校正结果、4K 裁片、纹理分档和动作来源。按[私有母版](art-archive.md)存档，另存整包 SHA-256，移动后用 `python3 -B scripts/art/archive.py verify 文件.zip --sha256 已留存的摘要` 验证。各自保存工作副本。不要把母版、凭据、回执、签名链接和本机配置放进网页或 Git。试衣间的待机和招手来自 HY Motion，部分社交手势来自 CMU，行走、蹲起与实际移动由引擎驱动。详见[动作接入](clip-import.md)、[美术来源](../art/NOTICE.md)与[协作技能](../.agents/skills/wushan-character/SKILL.md)。
