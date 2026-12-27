---
name: wushan-character
description: 在五山引擎中查询和切换人物、复用脸模和骨架、回填 Blender 外衣、验证服装接缝并维护美术母版。用于人物工坊和 NPC 的动作选取、导入、重定向及验证，含 100STYLE、Quaternius、HOLD。手持道具使用 wushan-item。
---

# 五山人物、换装与动作

## 人物工坊动作库

**复用已有动作**　从[工坊注册表](../../../scripts/atelier/sources.ts)查来源，在校园版进校后调用 `(await window.wushan.motion()).list()`，或在独立工坊调用 `window.wushan.motion.list()` 查已接入的片段和署名。仓库已包含转换后的片段，预览无需下载原库。开发者和 Agent 按[工坊动作接口](../../../docs/atelier-motion.md)调用，工坊预览与校园实机分别验收。

| 资源库与来源标识 | 工坊已接入 | 原始素材与复现步骤 |
| --- | --- | --- |
| [100STYLE](https://www.ianxmason.com/100style/) · `style` | 步行、跑步、浅蹲走 `crouch.shallow` | [BVH · CC BY 4.0](../../../docs/style100-motion.md) |
| [Quaternius UAL 1](https://quaternius.com/packs/universalanimationlibrary.html) / [UAL 2](https://quaternius.com/packs/universalanimationlibrary2.html) · `ual` | 步行、跑步、深蹲走 `crouch.deep`、左右转身 | [GLB · CC0 1.0](../../../docs/ual-motion.md) |
| [HOLD](https://github.com/rai-opensource/hold) · `hold` | 步行、跑步、转身，右转由左转镜像生成 | [BVH · CC BY 4.0](../../../docs/hold-motion.md) |

**从原库选新片段**　先核对具体文件的出处和许可。只需复现比对时，100STYLE 先用 `--check`，HOLD 和 Quaternius 在独立工作副本中运行以免覆盖原文件。新增片段按[本地动作导入](../../../docs/clip-import.md#从本地文件导入)另存为 `wushan.motion.v1`，保留原有成果。

1. 在仓库根目录用 `node --import tsx scripts/avatar/clips/import.ts 文件路径 --list` 查看动作名与时长。多段 GLB 用 `--animation` 选段，长 BVH 用 `--start`、`--end` 按秒截取。
2. 对照原文件检查朝上轴和单位。现用 HOLD 的 100% 尺度 BVH 按 `--up z` 读取，100STYLE 的厘米数据用 `--metres 0.01`。用 `--report` 检查骨骼映射、步幅和支撑脚。直行循环参照对应库的转换脚本对齐到 −Z，消除横向漂移并复核首尾衔接。
3. 用 `--license`、`--credit`、`--url` 写入许可、作者、修改说明与出处，保留源文件摘要。分发时同步更新[随包署名](../../../scripts/atelier/build.mjs)。

**接入与验收**　在[工坊注册表](../../../scripts/atelier/sources.ts)绑定片段。[移动动作接口](../../../src/systems/clips/locomotion.ts)接受 `walk`、`run`、`crouch`、`turnL` 和 `turnR`。蹲走只保留浅、深两档，替换素材时保留动作名、同脚起步和切换时的迈步进度。转身需配齐左右两段。挥手、交谈等用[手势分层](../../../docs/clip-import.md#播放与分层)，保留走路和持物约束。按[构建与验证](../../../docs/atelier-motion.md#构建与验证)重建工坊并测试，用同一角色在侧面慢放检查支撑脚、膝弯和循环接缝。

## 人物与换装

先按[复用指南](../../../../docs/REUSE.md)查现有骨架、插槽和动作。缺少多套造型都会用到的能力时，查找或提交引擎特性 Issue。

- **捏脸和自建角色**　先读[人物工坊与外部角色](../../../docs/character-models.md)。用 `window.wushan.portraits.catalogue()` 和 `features()` 查询已有造型、发型、发色与五官配方。先预览再应用，核对撤销。用相同头发、光照、姿势测连续随机与闭眼侧面，保留整份造型 JSON。处理本地模型时先看 `window.wushan.models.formats`，将骨名表和贴图与主文件配套，查验原生骨架、通用蒙皮、静态跟随三条路径及授权范围。
- **体型和动作**　阅读[试衣与动作检查](../../../docs/character-models.md#检查剪裁和动作)。测试同一造型在人物工坊、手机和游戏内的正面和侧面，检查肩颈、帽子、袖口。运行 `node --import tsx --test tests/atelier-silhouette.test.ts tests/character-rehearsal.test.ts tests/player-portrait-view.test.ts`，再用 `node --import tsx scripts/atelier/check-rehearsal.mjs 工坊.html 新截图目录` 看动作。改衣领挂点后执行 `ATELIER_KITS=1 node --import tsx --test tests/atelier-kits.test.ts`，比较 Blender 回读和浏览器挂点。

从 `engine/` 目录执行。先看 `art/catalog.json` 和目标角色的 `art/cast/<id>/asset.json`。查看游戏实装用 `npm run -s agent -- campus characters`。选好 `clothes` 中的一项 `item`，无画面 `run` 使用 `steps:[{cmd:item.cmd,ticks:5}]`，在游戏里使用 `window.wushan.command(item.cmd)`。命令先入队，等人物状态和实际绘制结果都完成后再验收。修改外观前记下已有的 `appearance` 以便还原。换装保持同一实体和动作。

- **看人物**　用 `npm run art:room -- local/look-01.html` 从现有游戏资产生成离线试衣间。用新文件名，保留之前的结果。需要接入任务时，检查 `campus.people` 中的 `resident.face` 和人物目录的 `residents`。
- **改衣服**　按[外衣回填](../../../docs/art-workshop.md#修改一件外衣)在单人的 Blender 副本上操作。用母版包里 `pieces/` 的同一份 4K 裁片作为写回依据。保留 `wushan_index`、接缝、UV 和骨架，生成新代号的单件 GLB。用 `npm run art:try` 先在独立目录试穿。不要把整个人登记成外衣。
- **做新人物或不同拓扑**　参考[角色与校准](../../../docs/art-workshop.md#新人物和新拓扑)。按本人的领口、袖口、下摆测量和对齐，记录来源、米制偏差和修复依据。提交前看正面、侧面、举臂和蹲起。原图、原件、绑定、游戏分档分别保留，云端生成会消耗积分，普通试衣和改版不需要提交云任务。
- **检查动作**　看[动作复核](../../../docs/art-workshop.md#动作复核)。在真人物上转到正面和侧面，以正常速度和 0.25× 检查招手、指路、交谈。蹲行要走完前后、左右、斜向、转弯和起停，游戏里再按 N 配合 WASD 实测。改衣袖、手势、骨架、步态后跑 `npm run art:clearance -- --full`，记录手、袖子和下装的穿插及检查范围。试衣间的定点预览不能替代实机接地测试。
- **验收**　用 `node --import tsx --test tests/wardrobe.test.ts tests/cast.test.ts tests/character-directory.test.ts tests/residents.test.ts`。更改外观系统时再验真实网页、第一人称、手机横竖屏和重载。查看[实机检查与留档](../../../docs/art-workshop.md#实机检查与留档)。报告实测的动作、源文件、仍未支持的更换范围与误差。

从原始网格和 FBX 原样重建时，用 `python3 -B scripts/art/rebuild.py 私有母版.zip 新目录 --sha256 整包摘要`。只使用逐字节通过复验的裁片。[私有母版](../../../docs/art-archive.md)与账号回执分开保管。团队可以共用受控的角色文件和目录，仓库、截图、网页包不含密钥、临时下载地址或个人账号信息。
