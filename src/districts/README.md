# R76 分区工作存档

[分区责任图和缺口](../../docs/progress/districts/README.md) · [接口约定](CONTRACT.md) · [已有试装对照图](../../docs/progress/README.md#r76-分区试装)

本目录为暂停时的工作记录，不改变现有整校构建入口。十个区各有一份 `status.json`。以 `paused` 和 `snapshot` 判断停在哪里，`stage` 保留最后一道工序。每个站点单独登记可见范围、待核项和参考资料。

- [燕山](yanshan/evidence.md)、[华山](huashan/evidence.md)、[茶山](chashan/evidence.md)有独立模型和测试。燕山的 `plaza.json` 只记录铺面范围，未铺设。华山泳场仍有地形遮挡。
- [嵩山](songshan/status.json)保留不完整的 `frontage.partial.py`，没有统一入口，也没有通过装配。启林北和泰山只记录查证进度。其他四个区本轮没有新模型。
- `atlas.py` 是本轮统计所用的脚本。`assemble.py` 与 `adjustments.json` 是试装工作文件，依赖本地整校底本、读回目录及站点装配数据。这里不含模型大文件、私有缓存、原始照片和网页发布包。

在仓库根目录可用 Python 3.13 检查已经成形的三个分区。下列命令只核网格和局部测试。

```sh
python3 -B src/districts/scene.py chashan huashan yanshan
python3 -B src/districts/chashan/test_model.py
python3 -B src/districts/huashan/test_model.py
python3 -B src/districts/yanshan/check.py
```
