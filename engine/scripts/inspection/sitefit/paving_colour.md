# 校园铺装底色和接边差分

在 `engine/` 中运行，依赖地形工具现有的 Python、NumPy、SciPy、Shapely。复用同一版的 `capture.ts --authoring --courses` 全校采样和 `survey.ts` 固定模型清单。传给 `--root` 的目录必须是相应的引擎树，模型、图纸、调高层与采样要能互相验签。只做 WSP 检查时可省略 `--fixed`。

```sh
P=scripts/inspection/sitefit
python3 -B "$P/paving_colour.py" "$JOB/scene" "$JOB/current.json" \
  --fixed "$JOB/fixed.json" --root . --palette src/content/landscape-kit.json \
  --reference "$PRIOR" --strict
```

首次建基线时省略最后一行。默认按节点合并 `surfaceDecks.json`、`commonsDecks.json` 与已安装的 `streetDecks.json`。试烘焙可用 `--decks FILE` 指定替代的街道增量清单。局部复查为两版传入相同的 `--box x0 z0 x1 z1`。该选项裁剪的是实际接边，固定模型验签仍用完整采样。

已有两份报告时，以下命令只读 JSON。整体报告里的 `comparison` 与独立命令的输出一致。保留基线字节以便核对 `referenceSHA256`。

```sh
python3 -B "$P/paving_colour_delta.py" "$JOB/current.json" "$JOB/delta.json" \
  --reference "$PRIOR" --strict
python3 -IB -m unittest discover -s "$P" -p 'test_paving_colour*.py'
```

## 如何看结果

- `close` 与 `distant` 使用 WSP 实际近景和远景驻留清单。`joined` 只检查全细节下含 GLB 的相接边。三者分别报告，不能相加。没有远景掩码的历史报告为 `close-only`，这时 `skipped` 明确列出 `distant`。
- `sourceMetres` 是源色不同的候选长度。反向边按实际公有段积算，长边与多段短边分段配对。`rawContact` 要求两端横距和高差都在 1 毫米内，`rawNeighbour` 单列其余 10 毫米内的近邻。台差、桥下层、标线、草地、路肩和异种铺石不进入沥青退化判定。
- `wspTransitions` 单列石边、草边等已经核实的混色面。对照时保留三个顶点的原色和材质编号，按实际相接边的两端插值。交换三角面的起始顶点不会改变归类。过渡面不参与统一沥青色，新增的未知组合会给出源面和顶点色并中止检查。
- `glb.authored` 列出已保留的华山原作者地面贴图，按实际绘制范围记录模型、来源图纸、材料、原面与贴图内容指纹。旧清单没有这些字段时不补猜。旧图册没有街道方案时 `palette` 为空，仅可检查来源。单独传入六位 RGB 映射也只用于试色。
- `regressions` 只拦截确认属于同一沥青方案的原接边从统一状态变成色值断开或登记不一致。`matched` 比对双方原面地址、签名和三维线段的共同区间，允许反向与细分。`signedFaces` 对应同色后省略的边，仅在世界、几何底本、固定资产清单相同，且两个原面都能从已登记区间或其他接缝证实归属时采用。
- `resolved` 是反向验证通过的修复，`existing` 是原问题。`unmatched` 和 `unverifiedRemoval` 是尚无充足证据的新旧差异，需按坐标复查。不能按总条数或全图色差长度的增减来批准合入。
- 默认保留诊断结果。`--strict` 会先写出证据，再在有确认退化时返回 1。输入损坏、矩形范围或阈值口径不符会直接报错。模型底色对照不覆盖镜头遮挡、着色器光照和后处理覆盖，仍需按实机复核。
