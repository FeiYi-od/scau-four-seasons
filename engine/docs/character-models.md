# 人物工坊与外部角色

## 捏自己的角色

第一次在校园游戏中打开普通入口，会进入「五山照相馆」。可直接进校，也可选脸型、衣服和发型，调整后拍照。确认后才会更改角色。进校后从手机的「设置 → 我的学生证」重新打开，或直接访问 `play.html#admission`。要改 NPC，请走 `play.html#atelier`。

「微调」与工坊共用五官方案。上下滚动右侧参数表可以找到各分区的更多细节。选「嘴唇」后试「弓形」和「柔圆」，对比唇峰与唇线。拖动照片看侧面，再调嘴唇前突。选「发束」调整弯度、碎发和发梢。选「头发」中的发色预设，会同时恢复配套的发梢和眉色。捏脸可改肩颈和体格。主角身高沿用当前动作、碰撞与手脚落点的 176 厘米标定。

昵称和个人造型存在本机浏览器中。第一次确认后，角色编号随本机档案保留。重拍、修改五官或换装沿用原编号。旧版从已保存的面部参数还原已有编号。它仅供游戏纪念，不能用作学号、账号或登录凭据。图片可在本机保存，恢复角色仍需使用游戏存档。开场使用的校徽仅随校园内容提供，来源见 [校园素材说明](../content/campus/CREDITS.md)。

## 在人物工坊里编辑 NPC

游戏里打开人物工坊，或打开离线工坊。进入「脸型 → 精选」可以从 18 套起稿，切到「五官」微调眼距、眼睛大小、眉峰、鼻梁。点「五官 → 嘴唇」从 16 种唇形起步，向下滚动可改唇线、唇峰、厚度、嘴角、唇色与光泽。切到侧面调前突，选交谈动作检查唇缝。打开「发型」调发束弯度、碎发松散度，选色板或自选颜色，发根深度、发梢和光泽在「发色」里。R 随机整套，锁图标保留指定分区。要比较脸型差异，锁定头发、身形、衣服和肤色。预览满意后再应用。

## 给脚本和 Agent

在已经打开的工坊页面运行。先预览再写入，预览返回完整参数和单独的覆盖字段。对外提供的是副本。

```js
const p = window.wushan.portraits
const id = 'town.lin'
const { styles, dyes, designs } = p.catalogue()
const { shapes, irises } = p.features()
const draft = p.variation(id, 1512, 'cast', 1, {
  gender: 'male', locks: ['hair', 'skin', 'attire', 'body']
})
const next = p.preview(id, { ...draft.overlay, spacing: .24, browPeak: .21 })
p.apply(id, next.overlay)
if (p.canUndo(id)) p.undo(id)
```

需要完全重现某个角色时保存 `appearance` 的完整 JSON，并记录内容包版本。引擎会更新候选配方，因此只保存种子不能跨版本保证同一张脸。内置造型可把确认后的字段写到内容包的 `resident.appearance`。游戏内的应用与撤销沿用角色命令，外部角色的文件另存。详见[角色编辑](portraits.md)和[工坊入口](atelier-entry.md)。

## 检查剪裁和动作

进入「身形 → 躯干与肩背」，在同一机位切换正面、侧面和背面。健壮程度会改上臂、大腿和胸背，胸廓厚度只调胸前曲线，腰腹厚度不带动手臂。体态调整会改变锁骨下方与肩头的相对位置。颈长、颈宽在「比例」内。四个新参数 `strength`、`chestDepth`、`waist`、`posture` 取值为 −1 到 1，0 为默认，旧存档使用 0。固定身形后随机五官和衣服，可以对比同体型的不同剪裁。

选择「颈肩」再切侧面。在「身形」内换衣服或按 Tab 切换内置衣服时，镜头保留角度。选择「转头点头」，可暂停、逐帧检查下巴、耳后与衣领。离线工坊在文件名后加 `#neck` 可直接打开侧面定格。

更改颈部网格后，运行 `ATELIER_STRESS=1 node --import tsx --test tests/atelier-neck.test.ts tests/atelier-throat.test.ts`，检查焊口、前凸和转动时的翻面。用 `node scripts/atelier/check-neck.mjs 工坊.html 新截图目录` 验证镜头和触屏，用 `node scripts/atelier/check-edits.mjs 工坊.html` 验证草稿隔离与编辑历史。

在预览下方切换步行、跑步、蹲走、坐下起身、骑乘上下车、进出驾驶座、抱球、掏手机或飞索落地。每段 4 秒，暂停后可逐帧检查 240 个姿态，座位支持左右切换。骨架线与试坐架只在工坊展示。接入新服装时，先看肩颈和袖口，再看坐下与抬腿。横向观察胸腰弧线时请使用相同发型和灯光。

游戏中按 Tab 正向切换，Shift + Tab 反向切换。有本地模型时在本机模型与内置造型之间轮换，没有本地模型时切换服装。P 仍打开手机。工坊点预览区后使用同样的快捷键，Esc 返回编辑控件。菜单和输入框保留正常的键盘焦点顺序。

## 导入自建模型

右上角的方块图标打开「角色模型库」。单次选一份主模型和它的伴随文件，最多 128 个文件、合计 64 MiB。只用本人创作或持有相应许可的资产。文件在浏览器本地解析，贴图要与模型一同选择。

| 格式 | 选取方式与预期 |
| --- | --- |
| GLB、VRM | 选择含贴图的单文件。查看导入后的骨骼识别结果。 |
| FBX | 选 FBX 和引用的贴图。自定义骨名可同时选 `bones.json`，按源骨名映射到引擎关节。 |
| OBJ | 连同 MTL、贴图多选。站立双足人形可尝试通用骨架，其余模型整体跟随。 |
| PMX 2.0、2.1 和 PMD 1.0 | 一并选贴图，按人形骨骼和材质转换。MMD 专有物理、表情、动作文件的完整回放不在此转换范围。 |

查看模型库里的识别结果。

- **原生骨架**　保留源文件的关节、层次、绑定矩阵和蒙皮权重。识别出的关节由游戏动作驱动，辅助骨跟随最近的已映射父骨。已有校园服装包继续用原有的专用适配。
- **通用骨架**　未绑骨时按身体截面和网格连通性估计权重。建议导出直立、左右对称、四肢与躯干分开的 A 姿或 T 姿。宽大裙摆、贴身垂臂与交叉腿需要在 Blender 中检查权重。
- **静态模型**　无法可靠辨认躯干与四肢时只随角色整体移动。想保留特定动作质量，可在建模软件中手动绑骨再导入。

```js
// primary 是 File，companions 是 File[]。按页面实际 capabilities 选择格式。
const models = window.wushan.models
const role = await models.register(primary, companions)
console.log(role.kind, role.title, role.stored)
window.wushan.portraits.apply('town.lin', { model: role.id })
// 换回原生头模后可以继续捏脸
window.wushan.portraits.apply('town.lin', { model: 'atelier' })
```

`stored` 为假时仅当前页面持有模型。换设备或换域名时，角色 JSON 只携带模型摘要，需另行提供相同模型。自带网格沿用原有外观，不会自动得到内置头型和衣服的形变。多人开发时可以将已确认的单文件 GLB 或 VRM 用以下命令登记，再在内容包中引用返回值。构建只收录实际被引用的登记模型。

```sh
node --import tsx scripts/avatar/register.ts ./actor.glb
```

参考[Blender 转换流程](character-blender.md)与[MMD 转换说明](mmd.md)。不要把临时上传的私人文件写入项目。

## 增加和验收脸型

- 先在 `portraitPresets.ts` 写一套可以直接交付的造型。轮廓、五官配方用 `portraitFeatures.ts`，参数范围和默认值集中在 `portrait.ts`。修改滑杆要同步核对分区随机、锁定、撤销、保存和旧档。
- 基础头模共用四边形拓扑。变形后按四边形边平滑脸颊和下颌的位移差，避开眼缘、唇缝、耳廓与领口。模板按头型缓存，平滑只在建模时执行。闭眼时眼球固定，闭合面取自当前眼球，运行时补上半闭眼的弧度。
- 口腔与面部在材质边界各有一圈顶点。基础网格加载后按静止坐标建立配对，沿用轮廓的塑形与表情增量。替换网格时一起核对两圈，验证口型可运行 `node --import tsx --test tests/atelier-mouth.test.ts`。
- 正侧背面各看一次，在相同发型、姿态和光照下测试连续种子。把眼睛大小调到两端，检查睁开、半闭、闭合、微笑和交谈，再测角色转头时的颈肩接缝。浅发色尤其容易暴露发束穿插和发根台阶。
- 每次提交至少运行 `node --import tsx --test tests/atelier-*.test.ts tests/portrait-desk.test.ts`。在独立目录运行 `node scripts/atelier/build.mjs /tmp/atelier.html` 和 `node scripts/atelier/check.mjs /tmp/atelier.html`，再测游戏中的 `#atelier`。

方法参考 [MakeHuman MPFB 的局部形变和对称编辑](https://static.makehumancommunity.org/mpfb/docs/characters/modeling.html)、[MB-Lab 的比例与随机变体](https://github.com/animate1978/MB-Lab-docs/blob/master/docs/creation_tools.rst)和 [Blender Studio 的表情校正和平滑](https://studio.blender.org/blog/blenrig-penguins-and-bones/)。本次用项目原有拓扑和绘制素材实现，没有引入这些项目的外部人物网格或运行时依赖。
