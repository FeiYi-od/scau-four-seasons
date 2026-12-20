# 综合体育馆 · 四楼单打

## 进馆与约球

在手机「活动」里选「羽毛球 · 找阿澄」，或者打开地图上的「四楼羽毛球馆 · 4 号场」。他坐在长凳上。走到身边按 **E**，触屏点「约球」。到达场馆不会自动开赛。对话里用 **1 / 2 / 3** 选择练习、友谊、挑战，方向键加回车也能选。按 **X** 拒绝或离场。

如果想自己走过去，先在地图为 4 号场设导航，再到一楼门厅。下车步行到入口，按 **E** 或点「上四楼」。这里用楼层切换，连通楼梯还在等建模。直接到场边也能自由走动。

选好难度后，阿澄把水壶放回长凳，拿拍转身走到接球区。你的角色从网柱外侧绕过去，双方就位才出现比分和发球提示。比赛中途离开或谢绝再来一局，阿澄会从当时的位置走回原座。要是他还没站直就取消，他会直接坐回去。再赛时双方从场上就位。

| 操作 | 键盘 | 触屏 |
| --- | --- | --- |
| 走位与加速 | WASD，按住 Shift 冲刺 | 拖左摇杆 |
| 选择左路或右路 | 击球时按住 A 或 D，松开可打自然线路 | 击球时横推左摇杆 |
| 高发球、高远球 | J，也可用左键 | 长发球 / 高远 |
| 短发球、吊网前 | R | 短发球 / 吊球 |
| 高点击球下压 | K，也可用 B | 扣杀 |
| 结束本局 | X | 比分旁的「退出」 |
| 再赛 | 结束对话里重新选 1、2 或 3 | 点对应选项 |

每球得分，先到五分获胜。双数从右区发，单数从左区发，落到对角区。换边时松开移动键会走向发接球位置。接球时地上浅色圈是建议站位，变绿时能挥到球。发球时名字旁的小圆点表示发球方。

出界看实际落地处。单打用内侧边线和外侧底线，压线有效。发球过短或没有落在对角区单独判发球区错误。得分后短暂显示落点，浅绿为界内，橙红为出界或发球失误。低点碰不到扣杀的角度时会改为防守挑球。救球太晚、还在向边线冲刺时打满角度，可能把球打出场外。

## 三种打法

- 练习赛先把球喂回身边。先连上几拍，再练从后场到网前的启动。
- 友谊赛会追空当。对方站深就吊短，接完球及时回中。
- 挑战赛会压两侧，发现你爱扣一个点也会收紧防守。接长球抢高点，遇到短球改放网前。三个难度共用触球范围、球速计算和判罚。

参考 [Pure Badminton](https://store.steampowered.com/app/2591310/Pure_Badminton/) 的站位、时机和选球设计，以及 [Nintendo Switch Sports](https://www.nintendo.com/jp/ichikara/as8sa/02_en.html) 的扣杀和轻吊。场线与发球区参考 [BWF 规则](https://system.bwfbadminton.com/documents/folder_1_81/Statutes/CHAPTER-4---RULES-OF-THE-GAME/SECTION%204.1-%20Laws%20of%20Badminton.pdf)。五分制、走位辅助、软落点判定均为游戏选择，未实现完整裁判规则。

## 共用比赛界面

足球、羽毛球的约球台词和选择走 CommunityHud 的同一个对话框。src/ui/sportHud.ts 管理唯一的比分栏、键位提示、判罚和退出按钮。中间一格由玩法填写，足球显示计时，羽毛球显示五分制、难度和拍数。只有足球练习才显示射门统计。换项目时归还同一栏位，清掉旧的提示、瞄点和蓄力条。

接入新球类时复用 askForGame、scoreLine、whistle 和 SportHud.frame。按项目提交当帧需要显示的信息和退出动作。触屏继续复用现有虚拟摇杆、动作键和安全区布局。验收时切换一次项目，确认离场后没有重复的记分牌或上一场留下的按钮。

## 维护与复现

1. 以仓库内 src/campus/arena/indoor 为建模来源。从 engine 运行 `python3 -IB scripts/inspection/shuttles.py` 校验导出。只有更新模型时才加 `--install` 并检查坐标、存档兼容键与碰撞。七场间距按原图开间估排，墙面、灯具和座位是游戏布场。从街道导航时，四楼锚点的 `transfer` 将路线引向门厅，只有到达真正的楼层目标才结算抵达。
2. 场地在 content/packs/campus.shuttles.json 注册。编号 1–7 都支持独立模拟。4 号场是玩家约球入口。球友使用已登记的 seat 槽位和角色坐姿，球拍、运动水壶为演出道具。球友暂不跨馆活动。场馆的室内标签参与天气和室外遮挡剔除。
3. 测试或 Agent 可以发送以下指令。邀请需走到球友身边。直接启动接口用于无画面测试和自定义活动。命令的邀请、接受、击球、判分、完赛、退出分开记录。只在死球和局间显示对白。

```json
{"type":"travel","id":"sport.bird.4"}
{"type":"badminton","op":"invite","id":"sport.bird.4"}
{"type":"badminton","op":"start","level":"friendly"}
{"type":"swing","shot":"clear","aim":0}
{"type":"badminton","op":"end"}
```

按邀请流程开始时，`badminton.entry` 记录进场状态。等 `badminton.ready` 再发送首次挥拍。若只调用 `start` 做无画面测试，可直接从发球阶段开始。球友结束回程后发出 `badminton.returned`。复现中途离场、读档和再赛时，见[进退场测试](../tests/bench-return.test.ts)和[场边走位](../src/systems/benchReturn.ts)。

球友的入场、追球和回程共用[步频计算](../src/systems/stride.ts)。落脚时从鞋底查实际支撑面，沿用 `resident.footstep`。按球友 ID 筛选事件即可区分运动员和场外行人。中途读档会保留下一步的左右脚。站在原地、起身和坐下都不会循环播放脚步。

走路时可用 [AvatarFrame.propGrip](../src/view/avatar.ts) 分别设置左右手的抓握程度，取值 0 到 1。若道具较宽，按米设置 `clearance` 给腿部留空间。挥拍时改用[球拍几何](../src/systems/racket.ts)和握点求解。修改拍柄半径后，用[手指与触球测试](../tests/badminton-view.test.ts)一起检查两名球员的掌心和拍面。

难度字段接受 training、friendly、challenge。击球接受 clear、drop、smash，aim 范围为 −1 到 1。运行 `node --import tsx --test tests/badminton*.test.ts tests/bench-return.test.ts` 检查场地、互动、判罚、挥拍和战术。页面启动后用 `WUSHAN_URL=http://127.0.0.1:4796/play.html node scripts/qa/badminton.mjs desktop mobile first` 走三种操作流程。

## 手感与性能回归

90 Hz 物理负责触球和判线。显示层只在同一局、同一阶段的相邻两次物理更新之间插值，球托、对手脚步、球拍和跟随镜头使用同一显示时间。判分、重新发球、退出和传送时直接采用新状态，避免从落地点插到发球人手里。球网、球拍和球场贴图随场边装备提前准备，显示比分时只在状态改变后更新对应元素。

在 engine 目录运行以下测试。实时测量使用浏览器自己的帧时钟，记录进入对话、接受约球和 12.5 秒连续对打的帧间隔，输出至 local/badminton-live/timing.json。比较两次测试需保持同一浏览器、画面尺寸与负载。第一帧的全校加载不计入对打。

```bash
WUSHAN_URL=http://127.0.0.1:4796/play.html QA_DPR=2 node scripts/qa/badminton-live.mjs
node --import tsx --test tests/badminton-footwork.test.ts tests/presentation.test.ts
```

跨项目回归在桌面流程中执行。打一分后离场，移动到六一足球场，开点球练习后离场，再回到羽毛球训练馆。测试检查是否保留同一退出按钮，匹配当前项目的退出命令，并清除上一场的准星与蓄力条。

## 体育馆余量

原场馆脚本有 13 个空间，含北侧门厅、泳馆休闲吧和树伞广场。篮球现有主场两篮筐、三颗可拿的球、阿骏教学和限时投篮。另有一楼两片篮球训练场的建模定义，未随本轮接入。

下一项优先考虑网球。地下和二楼各两片球场，可复用约球、难度与跑位，另做弹跳、旋转、二跳失分和发球规则。可以参考 [TopSpin 2K25 的击球时机和力度](https://cdn.2k.com/topspin/topspin-2k25/manuals/xbs/TopSpin2K25_Online_Manual_%28English%29_XBS_%28For_SG.HK%29.pdf#page=7)。先在一片场地验证一局抢七，玩家能用斜线拉开对手，再用直线打空当。其次考虑乒乓球，先验证镜头、台面碰撞和旋转，参考 [Eleven Table Tennis](https://www.elevenvr.com/)。东馆六张活动球台仅是原作者的游戏布场。25 米和 50 米泳池适合计时及分段挑战。排球需要队友分工，宜延后。原稿另有滑板、单车、攀岩、台球、瑜伽、健美操、武术、跆拳道和体测项目。模型、旧站练习和当前引擎可玩状态应分别验收。
