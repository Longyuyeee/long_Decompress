# v1.10.6 · 需要外部字典的 ZIP

接续 [v1.10.5](ZIP_ZSTD_1105.md) 的 `72dfa176`，沿用[第四轮开发顺序和验收标准](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_4.md#5-开发顺序和完成标准)。仅扩展 ZIP 方法 93，保留原有长度、帧边界、CRC、取消、缺卷和输出事务检查。

## 1. 样本与失败分类

[输入和生成器](../tests/fixtures/archives/zip-zstd-dictionary-1106)用 MSVC 编译 prepare.c，链接 libzstd 1.5.7 并传入该目录。C 接口以两套合成订单记录训练字典，压缩 96 字节为 38 字节，缺字典和另一字典（568023613）均解码失败，正确字典（460805810）逐字节还原。Python 独立构造容器，运行 `python scripts/zip-zstd-dictionary-1106.py` 复核，显式加 `--write` 才重建。ZIP SHA-256 为 `25e81b9a120267976dab1ce20e51c30ebedb832432cc5b6ec94f9d291980cf4e`。原始帧与应用共用上游解码库，未使用项目 ZIP 写入器。随附 7-Zip 测试返回 Unsupported Method，不能算跨工具成功。

先固定结果。说明.txt、订单/明细.txt、end.txt 必须分别为 start、两份连续订单原文（192 字节）、end。两个订单帧前都有 v1.10.5 的可跳过帧。无字典、错字典、无效文件、超限、CRC 不符均不可宣称完成，不能遗留已发布的半份订单。重试只在用户选择字典后附加到该次解压。检查失败记录和输入不变。

旧版原始报错包含 Dictionary mismatch，新增分类断言在修改前失败。现仅将该明确证据转为 zstd-dictionary，诊断归为 unsupported_feature、不可修复，不当作密码或损坏。定向 Rust `zstd1106 zstd1561 archive_diagnostics` 共 44 项通过。

## 2. 读取和隔离

ZIP 的单条读取选项接收借用字节，只有 Zstandard 解码器会使用。仅当显式传入路径时按任务读取一次，限 8 MiB 以内、有 ID 的完整字典，检查实际读取上限及格式，走串行路径。普通解压不扫描文件、不加载字典。实例不能跨任务或通过序列化传递。只接受未加密范围，重试保留原包、冲突改名且不跳过损坏。

Rust `zstd1106 zip_selection zstd1561` 20 项通过，另有 1 项原有外部工具测试单跑。第一次直接把 .002 交给仅接受首片的底层读取器得到目录偏移错误。保留从末片选入，改用生产入口 resolve_extraction_source 并断言首片，实测只取订单、CRC 修改后拒绝、下一任务不复用字典。输出发布和失败清理另由桌面测试确认。
