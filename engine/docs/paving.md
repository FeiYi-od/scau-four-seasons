# 防止草皮穿过停车带和路侧铺装

教二停靠带的上游 `src/campus/ride69/road/distant67.py` 中，`Parking.terrain()` 单独生成 108×46 个控制点。外缘和预留树穴刻意下沉，其余细石面只比原地面高约 2 厘米。近景树根适配会移动较粗草地的一整圈共用顶点，曾让部分草皮反过来盖住细石面。粗地面和细节可能在不同时间到达。

`scripts/campus/paving.ts` 在编译阶段解码已签名的完整模型，按原始材质和朝向区分细石、道路、步行带。它将相邻三角形裁切到真实平面交集，核对覆盖高差与植被适配后的高差。细石保留原本渐隐边缘。道路和步行带只在原本高于草皮且适配后被反盖时才记录。空交集、陡面、跨层投影和单纯同色均不能作为有效覆盖。

运行时 `pavingUnder` 核实场景与接触签名。在受影响的 6 页 139 面上，保留那些原本会被抬高的共享顶点。使用原有网格和材质，无附加绘制或每帧查询。树根插点仍按原过程处理。清单或原包变化后重跑下列检查。

```sh
QA_OUT=local/check-paving node_modules/.bin/tsx scripts/campus/paving.ts
QA_OUT=local/check-roots node_modules/.bin/tsx scripts/qa/tree-ground.ts
node_modules/.bin/tsx --test tests/paving.test.ts tests/botany.test.ts
```

若交付包变化，先审查 `overlap.json` 中的面地址、交集和高差。确认来源一致后用 `--write` 重编索引。调试参数 `?roadCover=0` 可关闭保护以复现旧效果。教二停车带按 0.2 米抽样，有 3577 个点同时命中两层，未保护时额外遮盖 650 个，保护后全部与原网格的上下关系一致。包含树穴在内的 430 个原有露草点均保留。全图树根插点多出 16 个三角面，3 厘米以上残差仍为 133 个，区块边界无新增裂口。
