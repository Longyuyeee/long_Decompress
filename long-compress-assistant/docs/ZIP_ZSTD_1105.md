# v1.10.5 · ZIP 中的 Zstandard 附加帧

接续 [v1.10.4](ZIPX_XZ_1104.md) 的 `a621c7d3`。按[第四轮方案](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_4.md#5-开发顺序和完成标准)和[原多帧路线第 3 条](ARCHIVE_ROADMAP_1.7.37.md)核对方法 93。顺序为独立对照、正常读取、丢目录取回、用户流程、候选安装升级。

## 1. 先固定输入和正常读取结果

在应用子目录运行 `python scripts/zip-zstd-skips-1105.py`。[16 个对照](evidence/zip-zstd-1105/controls.json)分别在普通帧开头、中间、末尾或混合位置插入附加帧。保留 libarchive 原始编码数据，更新 ZIP 压缩量和偏移，覆盖普通和 ZIP64、有无签名的描述符。它们是结构派生对照。每份预期 4 个文件、2 个目录，中间文件 208100 字节，前后文件、日期和哈希与原清单一致。7-Zip 26.04 全部无警告解出。

附加帧来源在 `tests/fixtures/archives/zip-zstd-skips-1105`，用 MSVC 编译 prepare.c 并链接本项目已使用的 libzstd 1.5.7 静态库，运行生成器时传入 frames.bin 路径。ZSTD_writeSkippableFrame 创建全部 16 种标记，ZSTD_readSkippableFrame 校验。含零长、ZIP 本地头、描述符和两类帧标记。附加数据不应成为文件内容或触发扫描。

正常浏览、预览、诊断、改名原样另存原本就能读取合法帧。新增对照在旧版发现 CRC 正确但目录多报 1 字节时底层完整读仍成功。现与 XZ 共用精确展开长度和末尾探测，仍由原解码器和 ZIP 校验层处理帧完整性、CRC 与加密认证。同时测试少报、截断头、截断内容、极长声明和尾部垃圾。原有插帧但未修正描述符的错误样本保持原断言。

后续取回只针对非加密、丢目录且本地尺寸未知的方法 93，至少有一个普通帧。预先要求损坏时只取回此前完整的 2 个文件和 1 个目录，首件损坏则不交付。所有帧合计最多 4096 个，附加数据累计最多 1 MiB，沿用现有展开、窗口和取消限制。完整数字切片从末片选入，缺中片不能跨缺口。无原清单始终提示部分恢复。外部字典、历史方法 20 和未知密码边界继续保留。

复测命令为 `cargo test --manifest-path src-tauri/Cargo.toml --locked --lib -- zstd1105 zstd1561 zstdrescue1736 zstdmulti1737 xz1104 xz1563 xzrescue1738`。第一步 39 项通过。
