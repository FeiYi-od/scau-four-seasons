# 从场景部件追到交互

`parts` 将同一件东西的美术来源、渲染位置、物理宿主及可用指令地址列在同一行。它可以发现有座位外观却没有坐点的模型。每一行表示一个已识别部件。长椅只有一个部件，可以有多个可分别占用的坐点。多个合批座椅也可以共享一个物理看台。形状相似的未知网格不能据此推断成家具。

```sh
npm run -s agent -- schema --only=parts
printf '%s\n' '{"schema":1,"asset":"arena","kind":"seat","limit":2}' | npm run -s agent -- campus parts
printf '%s\n' '{"schema":1,"reason":"stand.aisle-blocked","limit":2}' | npm run -s agent -- campus parts
printf '%s\n' '{"schema":1,"around":{"center":"arena.foyer-seat-2","radius":1}}' | npm run -s agent -- campus parts
printf '%s\n' '{"schema":1,"kind":"seat"}' | npm run -s agent -- workshop parts
```

- `id` 可用部件键、宿主或坐点地址。另可按 `pack`、`asset`、`kind`、`state`、`reason`、位置半径或 `query` 组合过滤。`query` 会匹配原始美术对象、Blender 子件、节点和实例。没有对应宿主的视觉部件保留原坐标与原因。
- `render` 给出原始对象、模型、节点、实例或原始子件。GLB 实例序号仅用于追溯本次导出，不能当跨版本存档键。已核对场馆使用毫米位置生成部件键，换色或重排实例不影响命令地址。资产 SHA 指向实际编译文件。
- `host` 记录实体 ID、来源、碰撞结构和当前姿态。`slots` 内是能传给 `mark`、`sit` 或空间查询的坐点地址。占用中的座位用 `occupied`，正在坐下、站起或上下车用 `reserved`。动态宿主移动时会显示当前姿态。若希望核对某个保存帧，传入 `run` 返回的 `data.snapshot` 作为 `snapshot`。CLI 在独立世界中校验并恢复它。引擎内直接调用 `parts(world, inputs, query)`，不会加载或移动物理分块。
- `registered` 表示交互已绑定。实际能否进入还取决于所在楼层、障碍和其他物体。用 `space` 的路线查询验证落点，再由真实移动和切换过程判定。`passive` 是无互动要求的普通物件。`gap` 只用于有证据的缺口。例如封闭看台上排为 `stand.no-deck`，前方被记录台或长凳挡住的座位为 `stand.aisle-blocked` 并带阻挡实体。通用长椅缺碰撞或坐点分别为 `missing-collider` 和 `missing-slot`。
- `total`、`slotCount`、`states` 和 `reasons` 统计所有命中结果，`items` 只返回一页。将 `next` 原样作为相同查询的 `cursor` 可读下一页。变更过滤器、世界版本或仿真帧后应重新检索。

## 作者接入

普通地图通过实体的 `view`、`body`、`seat.slots`、`ride` 等能力自动入表。没有校园项目也能使用。Blender 包在原导出校验通过后复用 `meta.links` 的对象、子件和节点，不需要在场景中再放一套可见对象。单独的座点仍指向原始 Blender 标记。

批量实例或已合并的几何需要保留一份可复核的源部件清单。离线适配器可用 `partReader(input, def => iterable)` 按需返回 `Part`。以 `src/adapters/arenaSeats.ts` 的 `arenaParts` 为例，源文件中的 7,570 把椅子和 12 张长椅均在查询时可追溯，包含暂时不能坐的实例。运行时仍然只加载可用的坐点与必要的物理宿主。查询会拒绝重复的实例、重复声明的坐点、坐点宿主不符和遗漏现有坐点的自定义清单。已有的 `context`、`inspect`、`preview` 和回滚接口继续以逻辑实体、宿主及包为编辑目标。

```sh
./node_modules/.bin/tsx --test tests/parts.test.ts tests/blender.test.ts
```
