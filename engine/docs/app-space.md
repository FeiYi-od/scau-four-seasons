# 手机 · 应用空间

在浏览器里打开校园，按 **P** 或点手机。「应用空间」和「GitHub」都在第二排，亦可直接进入 [本地应用空间](http://127.0.0.1:4187/play.html#apps)。也可使用下列地址直达桌面或某个应用，分享链接只负责导航。首次进入、浏览列表、打开详情都不下载玩法包。

| 网页地址片段 | 打开位置 |
| --- | --- |
| `#phone`、`#wallpapers`、`#github` | 手机桌面、壁纸或项目主页 |
| `#missions`、`#saves` | 校园的任务、我的进度。只打开页面，不接任务、不载入或覆盖进度 |
| `#apps` | 发现与管理应用 |
| `#apps/wushan.breakout` | 对应应用的详情，点返回回到应用空间。只识别当前世界目录里已有的完整标识，未知条目退回列表 |

## 选择玩法

[校园应用目录](../optional/catalog.json)有六款可选应用。第一次进入校园时都未安装。用 `#apps/` 加下表中的完整标识可以直达详情，例如 `#apps/wushan.night`。

| 应用与标识 | 安装后 | 停用与退出 |
| --- | --- | --- |
| [清运列车](collection.md) `campus.convoy` | 去西北广场接桶、乘桶。朋友各占一只，跟着司机走 | 离开房间再改开关。释放桶列和座位，普通清运车、分类桶和倒车推桶留在校园 |
| [五山突围](../optional/breakout/README.md) `wushan.breakout` | 单人彩弹。先选落点，再离机、开伞、搜集和撤离 | 还原位置、物品、镜头、控制器和操作记录。仓库与已结算成绩独立保留。中途刷新或卸载不续局，带入与当局物品会丢失 |
| [双腕飞索](tether.md) `campus.tether` | 原地佩戴，或在「活动」选双腕试飞 | 释放绳索、输入和提示。保留服装、佩戴偏好和挑战成绩 |
| [校园背包](../optional/bag/NOTICE.md) `campus.bag` | 19 处补给点。找相机、胶卷，存放沿途物品 | 联机或独立对局时暂停，回校后恢复。背包与突围仅共享物品组件，库存分开 |
| [五山兵棋](../optional/command/README.md) `wushan.command` | 点「进入备战」，单人指挥分队，在作战地图和三维实景间切换 | 点左上角返回图标退出演习，恢复入场前的校园状态 |
| [五山怪谈](../experiences/wushan-after-dark/README.md) `wushan.night` | 离开房间、结束活动，放下手中物品并站稳后点「进入夜班」。五卷单人故事，含惊吓与突然音效，可切换低刺激 | 按 P 或点右上角「返回校园」。保留章节进度，停用或卸载也会保留物证 |

「随身物品」`wushan.inventory` 随校园背包或五山突围一起安装，没有独立图标。「漫游手册」已内置，打开手机底栏的「应用」即可找到。[共建玩法示例](../../game/README.md)供开发者在本地选装，不会出现在官网的应用空间里。

点名称看详情，点「安装」立即启用。下载时可以回到桌面，图标上的圆环显示进度。点它回到详情可取消下载。安装后，桌面和底栏「应用」会同步增加同一枚图标。轻点打开，长按或右键进入详情，也可按 Shift + F10。暂停和停用的图标会显示暂停标记，点进详情可查看原因、启用或确认卸载。卸载后图标随即移除。桌面第二排、应用空间和详情右上角都有 GitHub。查看共建链接后返回原页签，应用列表会保留之前的滚动位置。

在屏幕左缘右划返回，底部横条上划回桌面，侧键收起手机。轻点时钟查看天气，长按时钟或右键打开壁纸。首次打开默认使用「晴空」。六幅色块壁纸按时钟和桌面图标的位置构图。「湖畔时光」随日照和天气变化，原来的壁纸和相册照片仍可使用。

「已安装」按压缩数据统计占用，共享组件仅计一次，浏览器自身开销与进度另计。已停用的应用仍保留下载内容。最后一个使用者卸载时自动释放共享组件。不需要账户、商店后台或收费服务。

## 沿用校园界面

默认步行时用「沉浸」，上车后自动显示「完整」界面，方便查看车速和操作键位，下车后恢复「沉浸」。在手机「设置」的「界面提示」里手动选择「完整」或「沉浸」后，上下车都会沿用你的选择。「小地图」单独开关，电脑也可按 Z。两项偏好都保存在本机，打开、停用和卸载应用不改它们。

「五山足迹」的成就通知默认跟随界面。沉浸时，新足迹计入手机图标角标，打开足迹后清除本次计数，成就和留影仍保留。完整模式保留载具车型和解锁提示。以前主动选择的全部提醒、仅稀有与隐藏、静默收藏仍优先，可在足迹页底部切回跟随界面。

- 手机「活动」置顶正在进行的挑战，点继续可回到原处，点结束或按 X 可退出。试飞时看腕带、挂点和绳子受力。落地成绩在对应的活动行里。清运列车的乘客位次和限时挑战的倒数贴着小地图显示。
- 突围只在需要时显示跳出、开伞和回到原落点。左上角暂停可查整套操作。关掉小地图后，右上角地图键仍可打开航线。
- 写扩展时读取 `host.hud.guided` 和 `host.hud.minimap`。在场景里用姿势、声音、朝向和物体变化反馈操作。普通成功、按键表、自动教学和 AI 播报收进手机或暂停页。只保留眼前需要的操作、仪表和确实需要处理的阻碍。关闭提示不能改变模拟结果、行为记录或房间协议。
- 复用[场景操作样式](../src/ui/fieldControls.css)和[图标](../src/ui/icons.ts)。圆形操作用 `field-action` 和可读的 `aria-label`，常用触控区至少 44 × 44 CSS 像素。图标的位置、名称和动作保持一致。独立页面构建时可以直接内联这份 CSS。包内选择器限在自己的根节点。离场要释放输入、移除覆盖层，恢复原视角和暂停状态。
- 验收同时覆盖鼠标、手柄和触屏横竖屏。默认空闲、瞄准、落地都不留遮挡，完整模式能查到关键信息。测试关地图后重进、展开地图、活动从手机退出、半空停用、异常中断和卸载重装。

### 手机里的任务与进度

在「任务」看当前步骤和距离，点地点可先在地图上查看。没有未完成任务和故事线索时，这里会列出当前可接的校园委托。选一件先去见委托人，是否接下仍由玩家决定。边走边看任务时，距离随位置更新。

「我的进度」显示当前场景、时间和正在跟踪的任务。下面的「读取存档」标明上次保存的地点和真实时间。切到「文件」可导出进度、导入兼容文件或下载操作记录。存档页维持原来的暂停规则。保存结果和导入错误留在对应行，成功导入不会覆盖原来的本机存档。

引擎内新增校园手机页面时，沿用 [Phone.show](../src/ui/phone.ts) 的页面栈、[guideSheet 和 shelves](../src/ui/nearby.ts) 的标题与分组、[同行的选中行为](../src/online/cursor.ts) 和原有 `data-action`。触屏竖放时把界面留在下方，横放时把走动用的摇杆留在左边。角色和车辆预览需要独立的拖动区域。仅在当前页更新会变化的字段，保留手指、焦点和滚动位置。JSON 玩法沿用已有应用入口。

在 `engine/` 设置 `QA_URL` 和 `WUSHAN_URL` 为本机校园的完整 `play.html` 地址。运行 `node scripts/qa/phone-field.mjs pages` 逐页检查校园手机的触摸、返回和布局，运行 `node scripts/qa/phone-field.mjs` 核对接单、存读、导入失败和相册返回，运行 `node scripts/qa/phone-walk.mjs` 核对移动、双指操作和暂停，运行 `node scripts/qa/gamepad.mjs grids touchGrids` 核对方向键与右摇杆。

### 版本与存档

- 数据按浏览器、站点来源和世界隔离。换端口、换浏览器或切换到 file 页面，会看到另一份本机安装记录。普通进度文件不携带代码。旧档可恢复原有偏好，未安装时不会因为偏好或任务自动下载。
- 目录内版本、长度或指纹变动会提示更新，旧字节不执行。校验、网络或存储失败保留安装前记录。在另一标签页操作过时，刷新当前窗口再改，避免覆盖新选择。
- 安装清单和压缩包按世界写入 IndexedDB 的 `wushan.mods.1`。背包存放在 `wushan.campus.bag.1`，首次启用发现旧手机存档内的背包会先校验迁移。突围资料存放在 `wushan.outing.profile.1`。清空整个网站数据会一并移除这些记录。
- 普通房间继续沿用原有 JSON 规则。启用清运列车后，[房间](room-packs.md)额外比较同一标识、版本和完整 SHA-256。缺包、版本不同或房间不支持乘桶时会给出提示，禁止客户端根据房主提供的内容自动安装。上线乘桶需同步更新[房间程序](room-server.md)。单人资料、物品、安装列表与脚本均不经房间传递。

## 构建和离线使用

在仓库根目录安装引擎锁定的依赖。运行标准站点时，脚本和资源必须同源，.gz 本身就是要校验的文件，服务器不要替它加 Content-Encoding。使用的不透明 Blob 模块需浏览器允许加载 blob: 脚本。正式构建只接受仓库中的目录和源码。安装不接受 URL、作业代码、HTML 或房间脚本。

```sh
npm --prefix engine ci
python3 -I tools/gamekit/build.py --source --out _site --serve 4187
```

同一次构建会生成 `engine/dist/worlds/campus/五山引擎.html` 和同级 `apps/`。保留这两项即可在断网电脑上使用。打开 HTML，在应用空间点「导入」，选同一版本的 `<应用标识>.wsmod`。每个文件已拼入所需组件，导入时按目录长度拆分并仅写入缺少的部分。错包或字节有变会拒收。网页发布不包含这些重复文件。

要在本机从同一入口测试两端，可在根目录把网站生成到 `_local/site`，再运行以下命令。第二个窗口开独立浏览器档案。两端手机选「同行」创建房间和加入。

```sh
node engine/scripts/rooms/local-site.mjs _local/site _local/server.mjs
node _local/server.mjs
```

默认仅监听 127.0.0.1 的 4396 端口。打开 [校园](http://127.0.0.1:4396/) 或 [应用空间](http://127.0.0.1:4396/play.html#apps)。替换网站内容后重新生成同级启动程序，其静态文件列表随构建固定。需要更改端口时设置 PORT。

## 人与 Agent 共用的接口

游戏载入后，浏览器控制台和自动化都使用 `window.wushan.mods`。旧的 `wushan.apps()` 继续返回 JSON 手机应用。以下操作会实际更改当前浏览器的安装状态。

```js
const api = window.wushan.mods
const id = 'campus.tether'
const lookup = () => api.status().apps.find(app => app.id === id)
if (!lookup().installed || lookup().stale) await api.install(id)
if (!lookup().enabled) await api.enable(id)
api.launch(id)
console.log(lookup().session)
await api.disable(id)
await api.uninstall(id)
```

`status()` 给出拷贝，可查看 apps、storageBytes、running、roomLocked、job 和 error。应用行包含 installed、enabled、active、stale、shared、downloadBytes、session。enabled 表示本机偏好，active 表示当前已挂载。联机和独立场景会暂停不适用的应用。下载可调用 `cancel()`，独立活动用 `stop()` 结束。离线版本用 `await api.importFile(id, file)` 导入用户选定的 Blob。清单外的标识和直接安装内部共享组件都被拒绝。

## 应用异常与恢复

每个应用在 `beforeStep`、`afterStep`、`draw` 和 `handle` 中独立运行。回调抛错时，应用空间会停止这次活动、释放独占输入并停用相关实例。其他可用应用继续运行。共享组件出错会连带暂停使用它的应用。联机规则失效时仅本机退出该房间，避免各端执行不同规则。玩家可以在应用详情里重新安装。处理异常不会清空本机安装偏好和游戏存档。

自行注册的异步回调、视图或定时器发生异常时，捕获后调用 `host.reportFailure(error)`。在 `dispose()` 里移除事件、定时器、场景对象和输入绑定。初始化未完成就失败的资源要在 `activate()` 内清理。应用空间负责调度和回收，无法自动撤回应用已经写入世界的任意修改。返回给 `status()` 的数据应该能被 `structuredClone` 复制。

## 在 GitHub 投稿

1. 普通地标、任务、互动规则、活动入口沿用 [game/packs](../../game/README.md)。需要执行逻辑的选装应用走引擎 PR。可复用的驾驶、动作、音频、碰撞与存档能力留在核心。不要让核心导入应用入口或附带应用专属素材。联机标识 `campus.convoy` 已保留。
2. 在 [catalog.json](../optional/catalog.json) 登记命名空间标识、语义版本、入口目录、玩法范围、同一构建内的共享组件与中文文案。默认说明用 controls。触屏按钮不同的应用可补充 touchControls，详情会按当前设备选择。一个目录对应一个入口。共享组件必须是无依赖的 library。gear 用于个人装备，local 用于联机时暂停的校园功能，solo 用于独占场景，room 需要先完成联机规则、服务端能力与兼容性测试。新增 room 能力不能只加清单。
3. 在 `engine/optional/<entry>/index.ts` 导出 `activate(host)`，遵守 [ModHost 与 ModInstance](../src/mods/api.ts)。激活可注册可逆的世界钩子，打开时再创建大场景与界面。只从 host.shared 获取声明的依赖，使用现有渲染和物理。单人玩法主动离开时先清理，再调 host.exit。stop 处理外部中断，dispose 必须可重复清理事件、计时器、输入捕获、座位、场景、声音和资源。状态只给可复制的数据，不能含 DOM 或循环对象。可参考[飞索](../optional/tether/index.ts)和[突围](../optional/breakout/index.ts)。
4. 同目录提交 NOTICE.md，列明作者、上游链接与固定版本、原件许可、改动和素材来源。将声明加入 [构建器](../scripts/build.mjs) 的许可清单。新增代码与自有素材分别按仓库规范授权。可执行内容随引擎评审，不通过下载中心、JSON 包、玩家输入或任意远程脚本增加执行权限。指纹用于确认内容与审过的构建一致，不能代替源码审查。
5. 在 PR 中给出游玩路径、首包增量、安装字节、存档影响、启动前后截图和已测试的输入方式。携带真实地图与桌面、手机横竖屏证据。先跑下列测试，再按改动跑对局、真实双端和断网测试。引擎根目录下运行，BASE 指向本地完整网站。

```sh
npm run typecheck
npm run test:mods
BASE=http://127.0.0.1:4396/play.html node scripts/qa/mods.mjs
BASE=http://127.0.0.1:4396/play.html node scripts/qa/phone-wallpapers.mjs
BASE=http://127.0.0.1:4396/play.html node scripts/qa/phone-links.mjs
BASE=http://127.0.0.1:4396/play.html node scripts/qa/immersive-mods.mjs
WUSHAN_URL=http://127.0.0.1:4396/play.html node scripts/qa/immersion.mjs
BASE=http://127.0.0.1:4396/play.html node --import tsx scripts/qa/convoy.mjs
BASE=http://127.0.0.1:4396/play.html node scripts/outing/play.mjs
BASE=http://127.0.0.1:4396/play.html node scripts/outing/drop.mjs
node scripts/qa/mod-offline.mjs
```

详细边界和验收见 [贡献指南](../../CONTRIBUTING.md)、[清运](collection.md)、[背包](../optional/bag/NOTICE.md)、[飞索](tether.md)、[突围](../optional/breakout/README.md)、[兵棋](../optional/command/README.md)、[怪谈](../experiences/wushan-after-dark/README.md)。
