# v1.10.0 · 功能页面对照（首轮存档）

[查看修正后的页面与原稿对照](../matched/README.md)

[返回设计稿与动效样片](../README.md)

这些图片来自应用的 Vue 页面。Playwright 使用合成文件、任务和本地 IPC 替身，版本号也由测试提供。未连接用户保险箱、读写用户目录或更改系统设置。小窗采用桌面配置里的最小尺寸。窄窗与宽窗使用不同的原有主题。

| 历史任务 · 宽窗 | 主题选择 · 小窗 |
| --- | --- |
| [![历史任务](wide/nav-History.png)](wide/nav-History.png) | [![设置中心](small/nav-Settings.png)](small/nav-Settings.png) |

| 页面 | 1280 × 800 · 100% | 760 × 520 · 125% | 760 × 520 · 150% |
| --- | --- | --- | --- |
| 解压中心 | [雨林秘境](wide/nav-Decompress.png) | [曜石鎏金](small/nav-Decompress.png) | [极地冰川](large-type/nav-Decompress.png) |
| 压缩中心 | [雨林秘境](wide/nav-Compress.png) | [曜石鎏金](small/nav-Compress.png) | [极地冰川](large-type/nav-Compress.png) |
| 图片压缩 | [雨林秘境](wide/nav-SpecialCompression.png) | [曜石鎏金](small/nav-SpecialCompression.png) | [极地冰川](large-type/nav-SpecialCompression.png) |
| 视频压缩 | [雨林秘境](wide/compression-mode-video.png) | [曜石鎏金](small/compression-mode-video.png) | [极地冰川](large-type/compression-mode-video.png) |
| PDF 压缩 | [雨林秘境](wide/compression-mode-pdf.png) | [曜石鎏金](small/compression-mode-pdf.png) | [极地冰川](large-type/compression-mode-pdf.png) |
| 双栏文件浏览器 | [雨林秘境](wide/nav-ArchiveBrowser.png) | [曜石鎏金](small/nav-ArchiveBrowser.png) | [极地冰川](large-type/nav-ArchiveBrowser.png) |
| 资料对比 | [雨林秘境](wide/tool-SourceComparison.png) | [曜石鎏金](small/tool-SourceComparison.png) | [极地冰川](large-type/tool-SourceComparison.png) |
| 工作流中心 | [雨林秘境](wide/tool-Workflows.png) | [曜石鎏金](small/tool-Workflows.png) | [极地冰川](large-type/tool-Workflows.png) |
| 归档资源库 | [雨林秘境](wide/tool-ArchiveLibrary.png) | [曜石鎏金](small/tool-ArchiveLibrary.png) | [极地冰川](large-type/tool-ArchiveLibrary.png) |
| 文件完整性 | [雨林秘境](wide/tool-FileIntegrity.png) | [曜石鎏金](small/tool-FileIntegrity.png) | [极地冰川](large-type/tool-FileIntegrity.png) |
| 密码保险箱 | [雨林秘境](wide/nav-Vault.png) | [曜石鎏金](small/nav-Vault.png) | [极地冰川](large-type/nav-Vault.png) |
| 历史任务 | [雨林秘境](wide/nav-History.png) | [曜石鎏金](small/nav-History.png) | [极地冰川](large-type/nav-History.png) |
| 设置中心 | [雨林秘境](wide/nav-Settings.png) | [曜石鎏金](small/nav-Settings.png) | [极地冰川](large-type/nav-Settings.png) |

## 核对重点

1. 任务中心保留状态筛选、单条展开和多选弹窗。失败重试只对勾选的可重试项应用共用配置，完成后保留原失败记录。
2. 在 760 × 520 放大到 150% 时，压缩区的两个浏览按钮完整可见，侧栏无滚动条。双栏地址栏换到独立一行，工具按钮和文件名保留。
3. 保险箱行操作可通过键盘显示。历史记录从“更多”弹出菜单，不改变行高，Esc 返回按钮。设置页逐个切换 10 个主题选项。

复现用例见 [workspace-110.spec.ts](../../../e2e/workspace-110.spec.ts)。另覆盖默认 920 × 620 窗口。图中按钮的焦点框是键盘可达性检查的一部分。浮层、失败重试、任务运行与滚动另有专项用例。桌面安装版的系统联动、实机帧率和资源占用需单独验证。
