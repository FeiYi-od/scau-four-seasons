# 从上游停车位到可驾驶车辆

## 能确认的实车

对应华农源版本 `d6991615be2ba2b407329827e34f15ae2f6de513`。可追溯的静态车共 277 辆，包括 117 辆小蓝、113 辆小黄、39 辆自行车、2 辆通勤电动车、2 辆校巴和 4 辆乘用车。数字不含召车模板。教二四车与稻香园十车的原始模型出处、落地位置、物理接触、绘制页和实走路线都在 `content/vehicles/street-parked.json`。

- 教二停车位的源程序为 `src/campus/ride69/road/distant67.py`。四车保留原 x、z 与朝向。前轴方向由车灯确认，轮距和轴距由两侧胎底量得。WSP 共保留 25,826 个车身相关三角面，但缺少各车 3,876 个原始内饰面。驾驶资产从 Blender 原模型重建，保留四轮、车身与座舱造型，另制门洞、门扇、玻璃、仪表、灯组、踏板与转向机构。
- 稻香园为同一路径的 `street66.py`。10 辆车共 102,875 面，其中早期实测 02、03、04、07 从原位跨坐失败。调整相邻车位，8 辆横移不超过 0.42 m，5 辆转向，均保持原排。比较 `bakedP/bakedYaw`、`p/yaw` 与 `correction` 可追查每一辆。
- 14 辆合计 128,701 面，分布在三个绘制层级，依次为 16、370、128,315 面。教二旧车身的 159 条障碍记录量化合并后对应 147 个接触面。稻香园十车未登记旧车身接触面。
- `Full.blend` 中的“快速路交通 25”另有 159 辆动画车，含车身与两轴共 477 个对象。13 个材料色中 12 个没有进入本版 WSP，剩余的轮胎色命中 484 面，480 面平铺，4 面超出轮胎尺寸。当前无证据将这批动画车登记为场景实物。
- 整体复扫覆盖 4,209 页、12,680,473 面，其中 592,688 面绑定至上述 277 辆。竖直近圆轮廓检测另有 3 个候选落在距地表 1 m 内，均无法配对。这个检测漏掉了许多强减面的已知车型，不能用来断言地图再无漏车。

## 复建与比对

在引擎根目录运行。需要 Node 22、`npm ci`、Chromium、Python 3.13（NumPy、SciPy）、Blender 5.2。设置 `B` 为 Blender 可执行文件，`UPSTREAM` 为可信的上述固定修订，`FULL` 为该版本的完整 Blender 场景。按 [校园检查](inspection.md) 生成原始几何目录，将其 `pair` 子目录的绝对路径记为 `SURVEY`。新建独立目录，保留旧证据。

```sh
mkdir -p local
OUT="$(mktemp -d "$PWD/local/street-XXXXXX")"
"$B" -b --factory-startup --disable-autoexec --python-exit-code 1 \
  --python scripts/inspection/street_templates.py -- \
  "$UPSTREAM/src/campus/ride69/road" "$OUT/source"
python -m scripts.inspection.street_rig "$OUT/source" "$OUT/before-rig" --source
python -m scripts.inspection.street_rig "$OUT/source" "$OUT/models"
node scripts/inspection/street-preview.mjs "$OUT/base-wagon" wagon "$OUT/before-rig" source
for key in wagon fastback sedan hatch; do
  cmp "$OUT/models/$key.glb.gz" "public/models/$key.glb.gz"
  cmp "$OUT/models/$key.json" "content/vehicles/$key.json"
  node scripts/inspection/street-preview.mjs "$OUT/check-$key" "$key" "$OUT/models"
done
```

`source/street.blend` 是可打开的米制源件对照，含 4 个带持久编号的根和 24 个分件。实际复建输入是旁边的 `source.json` 与四个 NPZ。修改对照文件不会反写原工程。运行时局部坐标为 +X 右、+Y 上、−Z 前，原点位于两轴中点的地面投影。右门数据在车型 JSON 的 `door`，左门镜像。两个门壳与玻璃分别共用铰链。车灯两侧灯罩共用一个投光位置，仪表读数由引擎更新。

离线预览先核对摘要、轮径、法线、玻璃、座面，再以禁用网络的 Chromium 加载真实角色与车辆。每车检查 25 条前视线、9 个仪表位置、32 条开门后的通道射线，以及手掌、足底和门扇开角。最下方另有 5 条近车头视线，银白三厢有 3 条落到自身引擎盖，单记在 `report.json` 的 `hood`。

```sh
"$B" -b --factory-startup --disable-autoexec "$FULL" --python-exit-code 1 \
  --python scripts/inspection/fleet_traffic.py -- "$OUT/traffic"
python -m scripts.inspection.fleet_audit "$SURVEY" "$OUT/traffic/inventory.json" "$OUT/volume.json"
"$B" -b --factory-startup --disable-autoexec "$FULL" --python-exit-code 1 \
  --python scripts/inspection/fleet_models.py -- "$OUT/placements.json" "$OUT/clouds.npz"
python -m scripts.inspection.fleet_scan "$OUT/placements.json" "$OUT/clouds.npz" "$OUT/control.json"
python -m scripts.inspection.fleet_scan --remaining "$OUT/placements.json" "$OUT/clouds.npz" "$OUT/remaining.json"
python -m unittest discover -s tests -p 'street*test.py'
```

## 重算旧车遮罩与接触

当前发布层已剔除旧车碰撞。重复运行修整会被校验拒绝。以下命令只向新建的输出目录写入，用独立快照还原剔除校巴之后、剔除教二车辆之前的中间层。原接触摘要开头应为 `d22b193e`，输出为 `5eef05d2`。实走从与主路相接的起点开始，使用普通交互键上车，再开出 1.5 m 左右并下车。此次 14 条均通过，最大到点偏差 0.062 m。该项未验证从地图任意起点全程步行。

```sh
ROOT="$PWD"
mkdir "$OUT/before"
git archive 62c1cf8 content/campus/atlas.json public/campus | tar -xf - -C "$OUT/before"
(cd "$OUT/before" && PYTHONPATH="$ROOT" python -m scripts.inspection.street_vehicles "$SURVEY" "$OUT/proof.json")
python -m scripts.campus.stock_contact --all --stock "$OUT/proof.json" \
  --input "$OUT/before" --output "$OUT/after"
node --import tsx scripts/inspection/street-park.ts "$OUT/proof.json" "$OUT/after" \
  content/vehicles "$OUT/parked.json" "$OUT/walks.json"
cmp "$OUT/parked.json" content/vehicles/street-parked.json
cmp "$OUT/after/public/campus/surface.bin.gz" public/campus/surface.bin.gz
```

## 在实机场景复核

另开本机进程运行 `npm run dev`，默认地址为 `http://127.0.0.1:4187/`，其他端口用 `WUSHAN_URL` 指定。下列截取均为本机临时浏览器会话。

```sh
node scripts/inspection/street-height.mjs "$OUT/roof"
node scripts/inspection/street-night.mjs "$OUT/light"
MOBILE=1 node scripts/inspection/street-night.mjs "$OUT/light-touch"
node scripts/qa/two-fingers.mjs
CATALOG=street-parked QA_OUT="$OUT/drive" node scripts/qa/cabin.mjs teaching-wagon
MOBILE=1 CATALOG=street-parked QA_OUT="$OUT/drive-touch" node scripts/qa/cabin.mjs teaching-wagon
```

净高报告逐帧使用当前角色的头顶点与 GLB 顶框相交。负值为穿顶，空值为竖线上无顶框命中。它测的是一个骨骼标记，不能代替头部全网格碰撞。夜间对照固定在 21 时，开灯和停车熄灯取同机位中央 72×72 像素，实测四车亮度均值增加 35.7–72.9，触屏模拟增加 38.2–76.1。另查正午不启动车灯。双指回归用同一触摸会话，验证压杆时可切镜头、按喇叭、长按刹车、取消触摸与释放捕获。

## 胎宽、转向和斜擦

有座舱的四轮车可在 `ride.cabin.tyres` 写四个独立截面，依次为左前、右前、左后、右后。单位为米。`width` 为整个转动车轮组件沿轴线的宽度，含轮毂盖。`outset` 为截面中心相对转向枢轴沿轴线的偏移，两侧都以向车外为正。校园适配器从四个车轮各自的 Blender 包围盒和枢轴读取。校巴每轮宽 0.237 m，中心外偏 0.0605 m，外侧轮廓超出车厢。因此车身能过去时，轮胎仍可能撞上树。省略 `tyres` 的旧内容继续使用球形轮胎查询。

```sh
node --import tsx --test tests/tyre-sections.test.ts tests/cabin-glancing.test.ts
node --import tsx scripts/qa/cabin-glancing.ts
node scripts/qa/cabin-glancing-web.mjs
MOBILE=1 node scripts/qa/cabin-glancing-web.mjs
```

先用 GLB 实际顶点核对四轮与元数据，再跑独立车道和实景。车道里用普通上车和方向输入接近左右侧墙、路肩与立柱。另测驾驶员下车后车辆惯性滑行。实景组将车辆与角色临时放在牌坊附近，从车门开始操作，场景碰撞体均保留。无画面报告在 `local/cabin-glancing/{lanes,site}.json`。查看 `events` 中碰撞目标、接触点、法线和速度，结合 `later` 判断擦过后一秒能否继续走。`overlap` 按每个物理步结束后的车壳净空统计。最后两条命令需启动上述本机网页，真实按键和触屏模拟各跑四次，保留画面与 `web.json`。覆盖的接触对象为固定障碍。活动物体继续使用原有的推挤和碰撞逻辑。

## 从车旁步行到车门，转弯后倒回原位

```sh
node --import tsx --test tests/cabin-side.test.ts tests/grade-support.test.ts
WUSHAN_URL=http://127.0.0.1:4288 QA_OUT=local/coach-roundtrip node scripts/qa/cabin-return.mjs
```

第二条命令指向已启动的开发版，末尾可传 `paifang yuehan` 或单一车位名。默认验证两辆校巴和教二四辆车。脚本只在开头把人放到车旁路面。随后按 W 靠近，核对驾驶提示、近景实体和静态车隐藏状态，用 E 登车，沿能离开的方向加速转弯，刹停下车，再次上车后反向转回、停车、下车。每辆保存九张实景和含事件、车辆状态的 `report.json`。同一实体必须完成两次上下车，最终停车水平误差小于 45 cm、方向误差小于 0.085 弧度。碰撞、剐蹭、命令被拒、转移受阻及角色救回都会令验证失败。

按键时长采用固定的 90 Hz 仿真步进，专用于这些车位的回归。校巴从左侧中部起步，验证完整走到前门的路径。护栏、头顶障碍、地面中断和同排车辆分别用独立场景测试。从更远的导航起点抵达车旁仍需另跑车辆路线检查。

## 复核未接管的车辆

Blender 中 R57 有 225 辆。综合体育馆南侧 003–007 的 7,441 个面均在场馆更换区被裁去。`stock.py` 要求这五辆无残留绘制区间、无原车接触面，其他 220 辆的每一面都能对账。

另查现有模型导出的 1,447 个节点实例位置和 66 个独立对象，逐辆对照源物件的旋转、缩放和前后轮顶点。默认只排除 R57，作为正对照能认出 18 组双轮。加 `--remaining` 后会先逐页核算四批 277 辆的 592,688 个面，排除这些面再查。节点中 1,360 处、独立对象中 48 处找不到候选小面，其余均未命中成对轮胎。命中的判据是车体中心水平 1 m、垂直 ±4 m 内，两端各有至少 20 个小三角面，所有顶点在水平投影上距原件最近顶点不足 2 cm。面尺寸上限为 45 cm。不能据此排除偏移、裁切或严重减面后的漏车，也不能拿近似匹配结果直接删除三角面。
