<!-- SPDX-License-Identifier: MIT -->
# 私有美术母版

用 Python 3 标准库离线归档。脚本只读取指定目录中的正式文件，无需云端身份或网络。ZIP 未加密，文件权限为 0600，请放在受控的私有位置。避免将成品置于 public 或提交仓库。

~~~sh
python3 -B scripts/art/archive.py build local/archive/masters-01.zip --only lin qiao
python3 -B scripts/art/archive.py verify local/archive/masters-01.zip
python3 -B tests/art_archive_test.py
~~~

构建命令先在目标目录创建临时包，通过回读检查后才生成目标文件，遇同名文件会停止。保存命令返回的整包 sha256，在校验命令后追加 `--sha256 已保存的64位摘要` 可对照独立留存的版本。只检查包内清单无法证明来源可信。需要单独复核文件时，可在解压目录运行 `shasum -a 256 -c SHA256SUMS`。

## 从原件复验裁片

需要从 FBX 和建模原件重建已发放的外衣时，按[人物工坊](art-workshop.md#实机检查与留档)运行 `rebuild.py`。工具使用当前仓库的脚本、已独立留存的整包摘要和本机 Blender。它在临时目录重建，逐字节比对每个裁片后才交付新目录。单独执行 `archive.py verify` 仍只需要 Python 标准库。

## 选择内容

- 省略 `--only` 时自动从 art/cast 和 art/wardrobe 的 asset.json 识别角色及外衣。若校正骨架与裁片均未完成，代号会出现在输出的 pending 中。仅缺其一则失败。指定角色后会强制核对其全部外衣及原件。
- 只收录所选角色引用的主题、原画、动作设计、动作原片和游戏动作。按 hy_studio 的请求参数计算本地目录，只读所需的 original.glb 或 original.fbx。未读取回执或鉴权文件。原画来源为 ImageGen，建模、绑骨与动作生成为腾讯混元。
- 从 local/studio/fit、pieces 取校正骨架和裁片。自动加入 local/studio/balanced、lite 下已有的同名版本。可用 `--profiles 目录` 改为该目录下的 balanced 和 lite。
- 包内提供五个离线生产工具的源码。manifest.json 记录打包时的工具指纹，云端规划脚本只记名称和 SHA-256。工具代码声明不改变素材使用条件。

## 校验范围

核对原画 SHA-256、三张 4K JPEG、绑骨 FBX 内的基色和法线、校正 GLB 的源模型与贴图、裁片的主角和外衣指纹、接缝数量、前后分档的骨架及非图缓冲区，并逐条匹配动作原片 SHA-256。校正元数据里的 weights 对应中间绑定 GLB，原始 FBX 独立计量。角色清单保存头、左右手、下身指纹与各外衣的匹配关系。

工具不改写原始文件或内嵌标识。遇未登记字段、异常链接、疑似凭据、身份信息、符号链接或额外 ZIP 成员会停止。核验只在内存中读取成员，不解包、不运行归档内脚本。当前支持本项目的三张 4K JPEG 母版与 wushan.motion.v1 动作格式。
