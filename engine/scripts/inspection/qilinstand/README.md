# 启林南运动场西侧主席台

从西直道向西看，校训从左向右为「修德　博学　〔校徽〕　求实　创新」。[立体字及校徽来源](INSCRIPTION.md) · [实拍依据与接地偏差](../../../../docs/model-deviations/qilin-south-stand.md)

这是独立的场地模型和试装脚本。保留 [原有东看台](../../../../src/campus/fields.py)，不改跑道、宿舍、树木、载具或玩法。生成器使用现有的 [Exterior](../exteriors/mesh.py) 分材质导出，用 [registry](../districts/registry.py) 保留部件名与面号。游戏内模型 ID 为 `qilinstand`，试装落点为 `district.qilinstand.track`。

## 在副本复建

从 `engine/` 运行。实测 Node 26.14、Python 3.14.4、NumPy 2.5.5、SciPy 1.18.1、Pillow 13.0.0、Shapely 2.2.0、fontTools 4.69.1。沿用仓库的 npm 锁文件。模型直接从脚本生成，不需要原录像或额外字体。

```sh
npm ci
mkdir -p local
d=scripts/inspection/qilinstand
node --import tsx "$d/grade.ts" local/west-stand.json
python -B "$d/install.py" local/west-stand.json local/west-trial
python -B "$d/install.py" local/west-stand.json local/west-trial --verify
node --import tsx "$d/walk.ts" local/west-trial
```

首次试装使用新的空路径，预留 500 MiB。脚本复制当前的 `src`、`content` 和 `public`，只在副本中生成新资产和接触层、登记来源、设置落点。校验模式重新生成并逐字节核对七份输出。可把 `public/models/qilinstand.glb.gz` 解压为 GLB，单独查看。原点在校训墙底中点，局部坐标用米。

试装沿用[地形重建流程](../../../../tools/terrain_survey/RELIEF.md)的烘焙前顺序，只在副本的 atlas 摘下原先的末层 relief。要试跑网页，取同版仓库的独立副本，在它的 `engine/` 用上述试装目录的 `content`、`public` 和 `src` 覆盖同名目录。安装锁定依赖后，从副本根目录运行 `python -I tools/gamekit/build.py --source --out <新的站点目录>`，用本机 HTTP 服务打开 `play.html#district.qilinstand.track`。仅用于局部核验。

正式装配需要在同版测绘底稿上重建并核验末层地形、航拍、资源清单及存档兼容记录。试装不修改现役 atlas、正式传送目录或已发布站点。
