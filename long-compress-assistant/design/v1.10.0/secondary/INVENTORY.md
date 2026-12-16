# 入口核对记录 · v1.10.0 二级界面

[查看设计稿目录](README.md)　·　[离线图册](review.html)

已读取当前工作区 src 下 128 个 Vue 文件。按模板语法树记录 Modal 调用和声明 dialog 角色的入口，另外追踪悬浮菜单、内联遮罩、展开区、动态状态、路由和系统接口。组件调用、功能场景和图片数量各有不同的统计单位。此表对应本次源码快照。

## 直接声明的弹窗与浮窗

共 73 个入口，其中 66 处使用共享弹窗。下表按源码行定位，编号后的字母表示同一入口的不同状态。

| 编号 | 来源 | 方式 | 设计状态 |
|---|---|---|---|
| 01 | [App.vue L10](../../../src/App.vue#L10) | Modal | [退出 Long解压？](wide/01.png) |
| 02 | [ArchiveImageReader.vue L97](../../../src/components/archive/ArchiveImageReader.vue#L97) | dialog | [归档图片阅读](wide/02.png) · [找图与选择](wide/02b.png) · [图片暂时无法显示](wide/02c.png) |
| 03 | [ArchiveOpenDialog.vue L68](../../../src/components/archive/ArchiveOpenDialog.vue#L68) | Modal | [打开压缩包](wide/03c.png) · [打开压缩包](wide/03.png) · [打开多个压缩包](wide/03b.png) |
| 04 | [ComparisonPasswordField.vue L21](../../../src/components/archive/ComparisonPasswordField.vue#L21) | Modal | [从密码保险箱选择](wide/04.png) |
| 05 | [ComparisonRetrievalDialog.vue L26](../../../src/components/archive/ComparisonRetrievalDialog.vue#L26) | Modal | [处理所选资料](wide/05.png) · [生成对比结果 ZIP](wide/05b.png) |
| 06 | [LibraryCredentialsDialog.vue L20](../../../src/components/archive/LibraryCredentialsDialog.vue#L20) | Modal | [读取加密资料](wide/06.png) |
| 07 | [LibraryCredentialsDialog.vue L30](../../../src/components/archive/LibraryCredentialsDialog.vue#L30) | Modal | [选择资料库密码](wide/07.png) |
| 08 | [LibraryOrganizeDialog.vue L11](../../../src/components/archive/LibraryOrganizeDialog.vue#L11) | Modal | [整理这份资料](wide/08.png) |
| 09 | [LibraryRetrievalDialog.vue L14](../../../src/components/archive/LibraryRetrievalDialog.vue#L14) | Modal | [批量取回所选文件](wide/09.png) |
| 10 | [LzopRecoveryDialog.vue L48](../../../src/components/archive/LzopRecoveryDialog.vue#L48) | Modal | [部分取回](wide/10.png) |
| 11 | [ReaderRetrievalDialog.vue L33](../../../src/components/archive/ReaderRetrievalDialog.vue#L33) | Modal | [取回所选图片](wide/11.png) |
| 12 | [ZipEditBar.vue L113](../../../src/components/archive/ZipEditBar.vue#L113) | Modal | [正在另存新包](wide/12c.png) · [已另存新包](wide/12d.png) · [复核修改并另存](wide/12.png) · [解决同名冲突](wide/12b.png) |
| 13 | [ZipEditBar.vue L169](../../../src/components/archive/ZipEditBar.vue#L169) | Modal | [放弃本次修改？](wide/13.png) |
| 14 | [ZipEditCredentialsPanel.vue L35](../../../src/components/archive/ZipEditCredentialsPanel.vue#L35) | Modal | [选择原包密码](wide/14.png) |
| 15 | [ZipEditRecoveryNotice.vue L13](../../../src/components/archive/ZipEditRecoveryNotice.vue#L13) | Modal | [ZIP 编辑草稿](wide/15.png) |
| 16 | [ZipEditRecoveryNotice.vue L22](../../../src/components/archive/ZipEditRecoveryNotice.vue#L22) | Modal | [放弃这份编辑草稿？](wide/16.png) |
| 17 | [ZipOrganizeDialog.vue L51](../../../src/components/archive/ZipOrganizeDialog.vue#L51) | Modal | [整理 ZIP 内容](wide/17.png) · [批量重命名与移动](wide/17b.png) · [从新 ZIP 删除](wide/17c.png) |
| 18 | [ZpaqBlockDetails.vue L36](../../../src/components/archive/ZpaqBlockDetails.vue#L36) | Modal | [快照文件检查](wide/18.png) · [检查受影响的数据块](wide/18b.png) |
| 19 | [ZpaqMultipartDialog.vue L18](../../../src/components/archive/ZpaqMultipartDialog.vue#L18) | Modal | [确认 ZPAQ 来源](wide/19.png) |
| 20 | [ZpaqRecoveryDialog.vue L37](../../../src/components/archive/ZpaqRecoveryDialog.vue#L37) | Modal | [取回完整快照](wide/20.png) |
| 21 | [ZpaqRetrievalDialog.vue L28](../../../src/components/archive/ZpaqRetrievalDialog.vue#L28) | Modal | [取回已校验文件](wide/21.png) |
| 22 | [ZpaqRetrievalResult.vue L19](../../../src/components/archive/ZpaqRetrievalResult.vue#L19) | Modal | [部分取回说明](wide/22.png) |
| 23 | [ZpaqSnapshotDiff.vue L91](../../../src/components/archive/ZpaqSnapshotDiff.vue#L91) | Modal | [ZPAQ 快照对比](wide/23.png) |
| 24 | [ArchiveConversionModal.vue L101](../../../src/components/compression/ArchiveConversionModal.vue#L101) | Modal | [转换进度](wide/24c.png) · [转换未完成](wide/24d.png) · [压缩包转换](wide/24.png) · [ZPAQ 备份更新](wide/24b.png) |
| 25 | [ArchiveRecoveryBatch.vue L131](../../../src/components/compression/ArchiveRecoveryBatch.vue#L131) | Modal | [修改检查与恢复配置](wide/25.png) |
| 26 | [CompressionSettingsPanel.vue L634](../../../src/components/compression/CompressionSettingsPanel.vue#L634) | dialog | [选择配置组](wide/26.png) |
| 27 | [ConversionBatchConfig.vue L116](../../../src/components/compression/ConversionBatchConfig.vue#L116) | Modal | [转换默认配置](wide/27.png) · [修改所选转换配置](wide/27b.png) |
| 28 | [GlobalSettingsModal.vue L53](../../../src/components/compression/GlobalSettingsModal.vue#L53) | Modal | [全局压缩设置](wide/28.png) |
| 29 | [ImageCompressionWorkspace.vue L371](../../../src/components/compression/ImageCompressionWorkspace.vue#L371) | Modal | [图片批量设置](wide/29.png) · [设置所选图片的体积](wide/29b.png) |
| 30 | [MediaFailureAction.vue L50](../../../src/components/compression/MediaFailureAction.vue#L50) | Modal | [处理失败项](wide/30.png) |
| 31 | [PdfCompressionWorkspace.vue L293](../../../src/components/compression/PdfCompressionWorkspace.vue#L293) | Modal | [PDF 批量设置](wide/31.png) |
| 32 | [RarRecoveryVolumesDialog.vue L39](../../../src/components/compression/RarRecoveryVolumesDialog.vue#L39) | Modal | [正在生成恢复卷](wide/32b.png) · [恢复卷已生成](wide/32c.png) · [创建 RAR 恢复卷](wide/32.png) |
| 33 | [VideoCompressionWorkspace.vue L376](../../../src/components/compression/VideoCompressionWorkspace.vue#L376) | Modal | [视频批量设置](wide/33.png) |
| 34 | [LocalFilePreview.vue L31](../../../src/components/file-manager/LocalFilePreview.vue#L31) | Modal | [文本预览](wide/34.png) · [图片预览](wide/34b.png) |
| 35 | [EventCenter.vue L222](../../../src/components/layouts/EventCenter.vue#L222) | dialog | [事件中心](wide/35.png) · [事件中心](wide/35b.png) · [消息详情](wide/35c.png) |
| 36 | [EventCenter.vue L313](../../../src/components/layouts/EventCenter.vue#L313) | Modal | [等待补卷](wide/36.png) |
| 37 | [EventCenter.vue L334](../../../src/components/layouts/EventCenter.vue#L334) | Modal | [检查修复工作区](wide/37.png) · [丢弃上次检查记录？](wide/37b.png) |
| 38 | [PasswordGeneratorDialog.vue L2](../../../src/components/password/PasswordGeneratorDialog.vue#L2) | Modal | [密码生成器](wide/38.png) · [生成词组密码](wide/38b.png) · [生成数字 PIN](wide/38c.png) |
| 39 | [ArchivePasswordLink.vue L121](../../../src/components/passwords/ArchivePasswordLink.vue#L121) | Modal | [归档密码](wide/39.png) · [已关联的归档密码](wide/39b.png) |
| 40 | [PasswordEntryModal.vue L81](../../../src/components/passwords/PasswordEntryModal.vue#L81) | Modal | [添加密码](wide/40.png) · [编辑密码](wide/40b.png) · [密码适用范围](wide/40c.png) |
| 41 | [VaultManager.vue L111](../../../src/components/passwords/VaultManager.vue#L111) | Modal | [恢复备份](wide/41.png) · [确认恢复备份](wide/41b.png) · [备份保险箱](wide/41c.png) · [自动备份](wide/41d.png) · [整理重复密码](wide/41e.png) · [未加密备份](wide/41f.png) |
| 42 | [ProfileManager.vue L606](../../../src/components/profiles/ProfileManager.vue#L606) | Modal | [新建配置组](wide/42.png) · [编辑任务模板](wide/42b.png) |
| 43 | [ProfileManager.vue L727](../../../src/components/profiles/ProfileManager.vue#L727) | Modal | [导入任务模板](wide/43.png) |
| 44 | [ProfileManager.vue L813](../../../src/components/profiles/ProfileManager.vue#L813) | Modal | [创建待确认压缩草稿](wide/44.png) |
| 45 | [ProfileManager.vue L877](../../../src/components/profiles/ProfileManager.vue#L877) | Modal | [文件夹规则只读预览](wide/45.png) |
| 46 | [ProfileManager.vue L942](../../../src/components/profiles/ProfileManager.vue#L942) | Modal | [删除配置组？](wide/46.png) |
| 47 | [ArchiveOpeningSettings.vue L105](../../../src/components/settings/ArchiveOpeningSettings.vue#L105) | Modal | [设置默认打开方式](wide/47.png) · [确认默认应用变更](wide/47b.png) |
| 48 | [AeroTable.vue L659](../../../src/components/tasks/AeroTable.vue#L659) | Modal | [压缩包内容](wide/48.png) |
| 49 | [BatchConfigBar.vue L165](../../../src/components/tasks/BatchConfigBar.vue#L165) | Modal | [修改所选解压配置](wide/49.png) · [修改所选压缩配置](wide/49b.png) |
| 50 | [BatchExtractionPreview.vue L74](../../../src/components/tasks/BatchExtractionPreview.vue#L74) | Modal | [解压预览](wide/50.png) |
| 51 | [ConflictResolutionModal.vue L46](../../../src/components/tasks/ConflictResolutionModal.vue#L46) | Modal | [发现同名文件](wide/51.png) |
| 52 | [ExtractionRecoveryPanel.vue L13](../../../src/components/tasks/ExtractionRecoveryPanel.vue#L13) | Modal | [处理本批失败项](wide/52.png) · [处理这条任务](wide/52b.png) |
| 53 | [PendingDraftRecovery.vue L45](../../../src/components/tasks/PendingDraftRecovery.vue#L45) | Modal | [待处理任务](wide/53.png) · [丢弃上次的待处理任务？](wide/53b.png) |
| 54 | [UpdateDialog.vue L27](../../../src/components/update/UpdateDialog.vue#L27) | Modal | [发现新版本](wide/54.png) · [正在下载更新](wide/54b.png) · [暂时无法检查更新](wide/54c.png) · [已是最新版本](wide/54d.png) · [正在检查更新](wide/54e.png) · [等待任务完成](wide/54f.png) |
| 55 | [WorkflowAutomationPanel.vue L51](../../../src/components/workflows/WorkflowAutomationPanel.vue#L51) | Modal | [删除定时规则？](wide/55.png) · [删除目录规则？](wide/55b.png) |
| 56 | [WorkflowDirectoryRuleDialog.vue L15](../../../src/components/workflows/WorkflowDirectoryRuleDialog.vue#L15) | Modal | [添加目录规则](wide/56.png) · [编辑目录规则](wide/56b.png) |
| 57 | [WorkflowRunDialog.vue L42](../../../src/components/workflows/WorkflowRunDialog.vue#L42) | Modal | [核对接续来源](wide/57d.png) · [确认并运行这套方案](wide/57.png) · [纠正并接续运行](wide/57b.png) · [本次会话密码](wide/57c.png) |
| 58 | [WorkflowRunDialog.vue L70](../../../src/components/workflows/WorkflowRunDialog.vue#L70) | Modal | [选择工作流密码](wide/58.png) |
| 59 | [WorkflowScheduleDialog.vue L22](../../../src/components/workflows/WorkflowScheduleDialog.vue#L22) | Modal | [添加定时规则](wide/59.png) · [编辑定时规则](wide/59b.png) |
| 60 | [ArchiveBrowserView.vue L1216](../../../src/views/ArchiveBrowserView.vue#L1216) | dialog | [预览包内文件](wide/60.png) · [预览包内图片](wide/60b.png) |
| 61 | [ArchiveBrowserView.vue L1277](../../../src/views/ArchiveBrowserView.vue#L1277) | dialog | [文件详细信息](wide/61.png) |
| 62 | [ArchiveBrowserView.vue L1303](../../../src/views/ArchiveBrowserView.vue#L1303) | alertdialog | [确认打开文件](wide/62.png) |
| 63 | [ArchiveLibraryView.vue L167](../../../src/views/ArchiveLibraryView.vue#L167) | Modal | [保存这份搜索条件](wide/63.png) |
| 64 | [ArchiveLibraryView.vue L169](../../../src/views/ArchiveLibraryView.vue#L169) | Modal | [选择要加入的资料](wide/64.png) |
| 65 | [ArchiveLibraryView.vue L173](../../../src/views/ArchiveLibraryView.vue#L173) | Modal | [移出资料库？](wide/65.png) |
| 66 | [CompressionView.vue L1201](../../../src/views/CompressionView.vue#L1201) | Modal | [创建 RAR 需要编码器](wide/66.png) |
| 67 | [FileBrowserView.vue L45](../../../src/views/FileBrowserView.vue#L45) | Modal | [继续上次阅读](wide/67.png) |
| 68 | [HistoryView.vue L274](../../../src/views/HistoryView.vue#L274) | Modal | [统计与趋势](wide/68.png) |
| 69 | [PasswordVaultView.vue L660](../../../src/views/PasswordVaultView.vue#L660) | dialog | [使用统计](wide/69.png) · [密码使用档案](wide/69b.png) |
| 70 | [SourceComparisonView.vue L64](../../../src/views/SourceComparisonView.vue#L64) | Modal | [左侧来源密码](wide/70.png) |
| 71 | [WorkflowView.vue L58](../../../src/views/WorkflowView.vue#L58) | Modal | [新建工作流方案](wide/71.png) |
| 72 | [WorkflowView.vue L61](../../../src/views/WorkflowView.vue#L61) | Modal | [我的工作流方案](wide/72.png) |
| 73 | [WorkflowView.vue L67](../../../src/views/WorkflowView.vue#L67) | Modal | [删除这套方案？](wide/73.png) |

## 容易遗漏的入口

- [解压任务移除](wide/D06.png)、[预设命名](wide/C16.png)、[保存配置组](wide/C09.png)、[历史详情](wide/H02.png)、[清空历史](wide/H07.png)、[清空保险箱](wide/V04.png)、[删除密码](wide/V05.png)、[恢复默认](wide/S11.png)使用页内条件层。

- 双栏菜单按文件、文件夹、压缩包与空白区域区分。编辑名称、新建目录、移入回收站和属性另有面板。包内右键和本机文件右键的操作范围不同。

- 从同一位置打开的不同内容单独登记。例如工作流接续复用运行弹窗，媒体压缩按图片、视频、PDF 分开。重复调用的通用提示、选择器及错误状态按同一布局归并。

## 其他模板线索

检查到 75 处原生展开区、Teleport、菜单、提示及标签切换等线索。它们中有容器与同一个浮层的重复声明。下表给出对应组件的相关设计，不将每一条都算作独立窗口。

| 位置 | 模板线索 | 相关稿件 |
|---|---|---|
| [ArchiveImageReader.vue L96](../../../src/components/archive/ArchiveImageReader.vue#L96) | Teleport | [02](wide/02.png) · [02b](wide/02b.png) · [02c](wide/02c.png) |
| [ComparisonPackageSources.vue L25](../../../src/components/archive/ComparisonPackageSources.vue#L25) | details | [T02](wide/T02.png) |
| [ComparisonRetrievalDialog.vue L30](../../../src/components/archive/ComparisonRetrievalDialog.vue#L30) | details | [05](wide/05.png) · [05b](wide/05b.png) |
| [LibraryRetrievalDialog.vue L17](../../../src/components/archive/LibraryRetrievalDialog.vue#L17) | details | [09](wide/09.png) |
| [LzopRecoveryDialog.vue L54](../../../src/components/archive/LzopRecoveryDialog.vue#L54) | details | [10](wide/10.png) |
| [LzopRecoveryDialog.vue L58](../../../src/components/archive/LzopRecoveryDialog.vue#L58) | details | [10](wide/10.png) |
| [ZipEditBar.vue L135](../../../src/components/archive/ZipEditBar.vue#L135) | details | [Z01](wide/Z01.png) · [12](wide/12.png) · [12b](wide/12b.png) · [12c](wide/12c.png) · [12d](wide/12d.png) · [13](wide/13.png) |
| [ZipEditBar.vue L160](../../../src/components/archive/ZipEditBar.vue#L160) | details | [Z01](wide/Z01.png) · [12](wide/12.png) · [12b](wide/12b.png) · [12c](wide/12c.png) · [12d](wide/12d.png) · [13](wide/13.png) |
| [ZpaqBlockDetails.vue L39](../../../src/components/archive/ZpaqBlockDetails.vue#L39) | div · tablist | [18](wide/18.png) · [18b](wide/18b.png) · [I08](wide/I08.png) |
| [ZpaqRetrievalDialog.vue L32](../../../src/components/archive/ZpaqRetrievalDialog.vue#L32) | details | [21](wide/21.png) |
| [ArchiveConversionModal.vue L161](../../../src/components/compression/ArchiveConversionModal.vue#L161) | details | [24](wide/24.png) · [24b](wide/24b.png) · [24c](wide/24c.png) · [24d](wide/24d.png) |
| [ArchiveRecoveryDetails.vue L16](../../../src/components/compression/ArchiveRecoveryDetails.vue#L16) | details | [I05](wide/I05.png) · [I08](wide/I08.png) |
| [ArchiveRecoveryDetails.vue L21](../../../src/components/compression/ArchiveRecoveryDetails.vue#L21) | details | [I05](wide/I05.png) · [I08](wide/I08.png) |
| [ArchiveRecoveryDetails.vue L25](../../../src/components/compression/ArchiveRecoveryDetails.vue#L25) | details | [I05](wide/I05.png) · [I08](wide/I08.png) |
| [CompressionSettingsPanel.vue L632](../../../src/components/compression/CompressionSettingsPanel.vue#L632) | Teleport | [C01](wide/C01.png) · [C02](wide/C02.png) · [C07](wide/C07.png) · [26](wide/26.png) · [C08](wide/C08.png) · [C09](wide/C09.png) · [C16](wide/C16.png) · [C21](wide/C21.png) |
| [CompressionSettingsPanel.vue L654](../../../src/components/compression/CompressionSettingsPanel.vue#L654) | Teleport | [C01](wide/C01.png) · [C02](wide/C02.png) · [C07](wide/C07.png) · [26](wide/26.png) · [C08](wide/C08.png) · [C09](wide/C09.png) · [C16](wide/C16.png) · [C21](wide/C21.png) |
| [CompressionToolbar.vue L34](../../../src/components/compression/CompressionToolbar.vue#L34) | OptionsDisclosure | [C11](wide/C11.png) |
| [ImageCompressionWorkspace.vue L265](../../../src/components/compression/ImageCompressionWorkspace.vue#L265) | Teleport | [M02](wide/M02.png) · [29](wide/29.png) · [29b](wide/29b.png) |
| [MediaFailureAction.vue L69](../../../src/components/compression/MediaFailureAction.vue#L69) | details | [30](wide/30.png) |
| [PdfCompressionWorkspace.vue L183](../../../src/components/compression/PdfCompressionWorkspace.vue#L183) | Teleport | [M06](wide/M06.png) · [M07](wide/M07.png) · [M09](wide/M09.png) · [31](wide/31.png) |
| [RarRecoveryField.vue L7](../../../src/components/compression/RarRecoveryField.vue#L7) | details | [C12](wide/C12.png) |
| [SevenZipPreprocessField.vue L13](../../../src/components/compression/SevenZipPreprocessField.vue#L13) | details | [C18](wide/C18.png) |
| [VideoCompressionWorkspace.vue L296](../../../src/components/compression/VideoCompressionWorkspace.vue#L296) | Teleport | [M03](wide/M03.png) · [M04](wide/M04.png) · [33](wide/33.png) · [M05](wide/M05.png) |
| [DualPaneFileManager.vue L798](../../../src/components/file-manager/DualPaneFileManager.vue#L798) | Teleport | [F01](wide/F01.png) · [F02](wide/F02.png) · [F03](wide/F03.png) · [F04](wide/F04.png) · [F05](wide/F05.png) · [F06](wide/F06.png) · [F07](wide/F07.png) · [F09](wide/F09.png) · [F10](wide/F10.png) · [F15](wide/F15.png) |
| [FilePaneNavigation.vue L31](../../../src/components/file-manager/FilePaneNavigation.vue#L31) | input | [F08](wide/F08.png) · [F10](wide/F10.png) |
| [FilePaneNavigation.vue L33](../../../src/components/file-manager/FilePaneNavigation.vue#L33) | div · listbox | [F08](wide/F08.png) · [F10](wide/F10.png) |
| [EventCenter.vue L203](../../../src/components/layouts/EventCenter.vue#L203) | button | [35](wide/35.png) · [35b](wide/35b.png) · [35c](wide/35c.png) · [36](wide/36.png) · [37](wide/37.png) · [37b](wide/37b.png) · [B10](wide/B10.png) · [B11](wide/B11.png) |
| [EventCenter.vue L244](../../../src/components/layouts/EventCenter.vue#L244) | div · tablist | [35](wide/35.png) · [35b](wide/35b.png) · [35c](wide/35c.png) · [36](wide/36.png) · [37](wide/37.png) · [37b](wide/37b.png) · [B10](wide/B10.png) · [B11](wide/B11.png) |
| [PasswordEntryModal.vue L113](../../../src/components/passwords/PasswordEntryModal.vue#L113) | details | [40](wide/40.png) · [40b](wide/40b.png) · [40c](wide/40c.png) |
| [AeroTable.vue L305](../../../src/components/tasks/AeroTable.vue#L305) | TransitionGroup | [D01](wide/D01.png) · [D02](wide/D02.png) · [D06](wide/D06.png) · [D08](wide/D08.png) · [D09](wide/D09.png) · [D10](wide/D10.png) · [D11](wide/D11.png) · [48](wide/48.png) |
| [AeroTable.vue L509](../../../src/components/tasks/AeroTable.vue#L509) | details | [D01](wide/D01.png) · [D02](wide/D02.png) · [D06](wide/D06.png) · [D08](wide/D08.png) · [D09](wide/D09.png) · [D10](wide/D10.png) · [D11](wide/D11.png) · [48](wide/48.png) |
| [AeroTable.vue L510](../../../src/components/tasks/AeroTable.vue#L510) | details | [D01](wide/D01.png) · [D02](wide/D02.png) · [D06](wide/D06.png) · [D08](wide/D08.png) · [D09](wide/D09.png) · [D10](wide/D10.png) · [D11](wide/D11.png) · [48](wide/48.png) |
| [AeroTable.vue L511](../../../src/components/tasks/AeroTable.vue#L511) | details | [D01](wide/D01.png) · [D02](wide/D02.png) · [D06](wide/D06.png) · [D08](wide/D08.png) · [D09](wide/D09.png) · [D10](wide/D10.png) · [D11](wide/D11.png) · [48](wide/48.png) |
| [AeroTable.vue L512](../../../src/components/tasks/AeroTable.vue#L512) | details | [D01](wide/D01.png) · [D02](wide/D02.png) · [D06](wide/D06.png) · [D08](wide/D08.png) · [D09](wide/D09.png) · [D10](wide/D10.png) · [D11](wide/D11.png) · [48](wide/48.png) |
| [BatchConfigBar.vue L159](../../../src/components/tasks/BatchConfigBar.vue#L159) | button | [49](wide/49.png) · [49b](wide/49b.png) |
| [BatchConfigImpact.vue L10](../../../src/components/tasks/BatchConfigImpact.vue#L10) | details | [C06](wide/C06.png) |
| [BatchExtractionPreview.vue L87](../../../src/components/tasks/BatchExtractionPreview.vue#L87) | details | [50](wide/50.png) |
| [FailedExtractionRetry.vue L210](../../../src/components/tasks/FailedExtractionRetry.vue#L210) | details | [52](wide/52.png) · [52b](wide/52b.png) |
| [ResultActions.vue L135](../../../src/components/tasks/ResultActions.vue#L135) | Teleport | [B04](wide/B04.png) |
| [ResultActions.vue L142](../../../src/components/tasks/ResultActions.vue#L142) | button | [B04](wide/B04.png) |
| [TaskFailureHint.vue L19](../../../src/components/tasks/TaskFailureHint.vue#L19) | details | [52b](wide/52b.png) |
| [HelpHint.vue L67](../../../src/components/ui/HelpHint.vue#L67) | Teleport | [B05](wide/B05.png) |
| [Modal.vue L2](../../../src/components/ui/Modal.vue#L2) | Teleport | [03](wide/03.png) · [28](wide/28.png) · [51](wide/51.png) |
| [OptionsDisclosure.vue L47](../../../src/components/ui/OptionsDisclosure.vue#L47) | details | [B03](wide/B03.png) · [H01](wide/H01.png) · [V01](wide/V01.png) · [C11](wide/C11.png) |
| [OverflowTooltip.vue L83](../../../src/components/ui/OverflowTooltip.vue#L83) | Teleport | [B06](wide/B06.png) |
| [OverflowTooltip.vue L85](../../../src/components/ui/OverflowTooltip.vue#L85) | div · tooltip | [B06](wide/B06.png) |
| [SavedLocationPicker.vue L112](../../../src/components/ui/SavedLocationPicker.vue#L112) | button | [B02](wide/B02.png) |
| [SavedLocationPicker.vue L126](../../../src/components/ui/SavedLocationPicker.vue#L126) | Teleport | [B02](wide/B02.png) |
| [SavedLocationPicker.vue L127](../../../src/components/ui/SavedLocationPicker.vue#L127) | div · menu | [B02](wide/B02.png) |
| [ThemedSelect.vue L63](../../../src/components/ui/ThemedSelect.vue#L63) | button | [B01](wide/B01.png) |
| [ThemedSelect.vue L66](../../../src/components/ui/ThemedSelect.vue#L66) | Teleport | [B01](wide/B01.png) |
| [ThemedSelect.vue L68](../../../src/components/ui/ThemedSelect.vue#L68) | div · listbox | [B01](wide/B01.png) |
| [WorkflowAutomationPanel.vue L44](../../../src/components/workflows/WorkflowAutomationPanel.vue#L44) | details | [W05](wide/W05.png) · [W06](wide/W06.png) · [W07](wide/W07.png) · [W08](wide/W08.png) · [W09](wide/W09.png) · [W10](wide/W10.png) · [55](wide/55.png) · [55b](wide/55b.png) |
| [WorkflowRunDetails.vue L28](../../../src/components/workflows/WorkflowRunDetails.vue#L28) | details | [W03](wide/W03.png) · [W04](wide/W04.png) |
| [WorkflowRunDetails.vue L31](../../../src/components/workflows/WorkflowRunDetails.vue#L31) | details | [W03](wide/W03.png) · [W04](wide/W04.png) |
| [ArchiveBrowserView.vue L1058](../../../src/views/ArchiveBrowserView.vue#L1058) | details | [F10](wide/F10.png) · [F11](wide/F11.png) · [F12](wide/F12.png) · [F13](wide/F13.png) · [F14](wide/F14.png) · [F16](wide/F16.png) · [F17](wide/F17.png) · [F18](wide/F18.png) · [F19](wide/F19.png) · [F20](wide/F20.png) · [60](wide/60.png) · [60b](wide/60b.png) · [61](wide/61.png) · [62](wide/62.png) |
| [ArchiveBrowserView.vue L1097](../../../src/views/ArchiveBrowserView.vue#L1097) | details | [F10](wide/F10.png) · [F11](wide/F11.png) · [F12](wide/F12.png) · [F13](wide/F13.png) · [F14](wide/F14.png) · [F16](wide/F16.png) · [F17](wide/F17.png) · [F18](wide/F18.png) · [F19](wide/F19.png) · [F20](wide/F20.png) · [60](wide/60.png) · [60b](wide/60b.png) · [61](wide/61.png) · [62](wide/62.png) |
| [ArchiveBrowserView.vue L1214](../../../src/views/ArchiveBrowserView.vue#L1214) | Teleport | [F10](wide/F10.png) · [F11](wide/F11.png) · [F12](wide/F12.png) · [F13](wide/F13.png) · [F14](wide/F14.png) · [F16](wide/F16.png) · [F17](wide/F17.png) · [F18](wide/F18.png) · [F19](wide/F19.png) · [F20](wide/F20.png) · [60](wide/60.png) · [60b](wide/60b.png) · [61](wide/61.png) · [62](wide/62.png) |
| [ArchiveBrowserView.vue L1238](../../../src/views/ArchiveBrowserView.vue#L1238) | Teleport | [F10](wide/F10.png) · [F11](wide/F11.png) · [F12](wide/F12.png) · [F13](wide/F13.png) · [F14](wide/F14.png) · [F16](wide/F16.png) · [F17](wide/F17.png) · [F18](wide/F18.png) · [F19](wide/F19.png) · [F20](wide/F20.png) · [60](wide/60.png) · [60b](wide/60b.png) · [61](wide/61.png) · [62](wide/62.png) |
| [ArchiveBrowserView.vue L1240](../../../src/views/ArchiveBrowserView.vue#L1240) | section · menu | [F10](wide/F10.png) · [F11](wide/F11.png) · [F12](wide/F12.png) · [F13](wide/F13.png) · [F14](wide/F14.png) · [F16](wide/F16.png) · [F17](wide/F17.png) · [F18](wide/F18.png) · [F19](wide/F19.png) · [F20](wide/F20.png) · [60](wide/60.png) · [60b](wide/60b.png) · [61](wide/61.png) · [62](wide/62.png) |
| [ArchiveLibraryView.vue L136](../../../src/views/ArchiveLibraryView.vue#L136) | details | [T05](wide/T05.png) · [T06](wide/T06.png) · [T07](wide/T07.png) · [T08](wide/T08.png) · [T09](wide/T09.png) · [T10](wide/T10.png) · [T11](wide/T11.png) · [63](wide/63.png) · [64](wide/64.png) · [65](wide/65.png) |
| [ArchiveLibraryView.vue L150](../../../src/views/ArchiveLibraryView.vue#L150) | details | [T05](wide/T05.png) · [T06](wide/T06.png) · [T07](wide/T07.png) · [T08](wide/T08.png) · [T09](wide/T09.png) · [T10](wide/T10.png) · [T11](wide/T11.png) · [63](wide/63.png) · [64](wide/64.png) · [65](wide/65.png) |
| [ArchiveLibraryView.vue L159](../../../src/views/ArchiveLibraryView.vue#L159) | details | [T05](wide/T05.png) · [T06](wide/T06.png) · [T07](wide/T07.png) · [T08](wide/T08.png) · [T09](wide/T09.png) · [T10](wide/T10.png) · [T11](wide/T11.png) · [63](wide/63.png) · [64](wide/64.png) · [65](wide/65.png) |
| [DecompressView.vue L865](../../../src/views/DecompressView.vue#L865) | OptionsDisclosure | [D01](wide/D01.png) · [B03](wide/B03.png) · [50](wide/50.png) · [51](wide/51.png) |
| [FileIntegrityView.vue L764](../../../src/views/FileIntegrityView.vue#L764) | details | [I01](wide/I01.png) · [I02](wide/I02.png) · [I03](wide/I03.png) · [I04](wide/I04.png) · [I05](wide/I05.png) · [I06](wide/I06.png) · [I07](wide/I07.png) · [I08](wide/I08.png) · [I09](wide/I09.png) |
| [HistoryView.vue L331](../../../src/views/HistoryView.vue#L331) | OptionsDisclosure | [H01](wide/H01.png) · [H02](wide/H02.png) · [H03](wide/H03.png) · [H04](wide/H04.png) · [H05](wide/H05.png) · [H06](wide/H06.png) · [H07](wide/H07.png) · [H08](wide/H08.png) · [H09](wide/H09.png) · [68](wide/68.png) |
| [HistoryView.vue L411](../../../src/views/HistoryView.vue#L411) | Teleport | [H01](wide/H01.png) · [H02](wide/H02.png) · [H03](wide/H03.png) · [H04](wide/H04.png) · [H05](wide/H05.png) · [H06](wide/H06.png) · [H07](wide/H07.png) · [H08](wide/H08.png) · [H09](wide/H09.png) · [68](wide/68.png) |
| [PasswordVaultView.vue L501](../../../src/views/PasswordVaultView.vue#L501) | OptionsDisclosure | [V01](wide/V01.png) · [V02](wide/V02.png) · [V03](wide/V03.png) · [V04](wide/V04.png) · [V05](wide/V05.png) · [69](wide/69.png) · [69b](wide/69b.png) |
| [PasswordVaultView.vue L658](../../../src/views/PasswordVaultView.vue#L658) | Teleport | [V01](wide/V01.png) · [V02](wide/V02.png) · [V03](wide/V03.png) · [V04](wide/V04.png) · [V05](wide/V05.png) · [69](wide/69.png) · [69b](wide/69b.png) |
| [SettingsView.vue L659](../../../src/views/SettingsView.vue#L659) | details | [S01](wide/S01.png) · [S02](wide/S02.png) · [S03](wide/S03.png) · [S04](wide/S04.png) · [S05](wide/S05.png) · [S07](wide/S07.png) · [S08](wide/S08.png) · [S09](wide/S09.png) · [S10](wide/S10.png) · [S11](wide/S11.png) · [S12](wide/S12.png) · [S13](wide/S13.png) · [S14](wide/S14.png) · [S16](wide/S16.png) · [S17](wide/S17.png) |
| [SettingsView.vue L675](../../../src/views/SettingsView.vue#L675) | details | [S01](wide/S01.png) · [S02](wide/S02.png) · [S03](wide/S03.png) · [S04](wide/S04.png) · [S05](wide/S05.png) · [S07](wide/S07.png) · [S08](wide/S08.png) · [S09](wide/S09.png) · [S10](wide/S10.png) · [S11](wide/S11.png) · [S12](wide/S12.png) · [S13](wide/S13.png) · [S14](wide/S14.png) · [S16](wide/S16.png) · [S17](wide/S17.png) |
| [SettingsView.vue L687](../../../src/views/SettingsView.vue#L687) | details | [S01](wide/S01.png) · [S02](wide/S02.png) · [S03](wide/S03.png) · [S04](wide/S04.png) · [S05](wide/S05.png) · [S07](wide/S07.png) · [S08](wide/S08.png) · [S09](wide/S09.png) · [S10](wide/S10.png) · [S11](wide/S11.png) · [S12](wide/S12.png) · [S13](wide/S13.png) · [S14](wide/S14.png) · [S16](wide/S16.png) · [S17](wide/S17.png) |
| [SourceComparisonView.vue L42](../../../src/views/SourceComparisonView.vue#L42) | details | [T01](wide/T01.png) · [T02](wide/T02.png) · [T03](wide/T03.png) · [T04](wide/T04.png) · [70](wide/70.png) |
| [SourceComparisonView.vue L49](../../../src/views/SourceComparisonView.vue#L49) | OptionsDisclosure | [T01](wide/T01.png) · [T02](wide/T02.png) · [T03](wide/T03.png) · [T04](wide/T04.png) · [70](wide/70.png) |
| [SourceComparisonView.vue L52](../../../src/views/SourceComparisonView.vue#L52) | details | [T01](wide/T01.png) · [T02](wide/T02.png) · [T03](wide/T03.png) · [T04](wide/T04.png) · [70](wide/70.png) |

## 应用与系统的边界

- 文件、目录和另存为选择器，Windows 默认应用确认、资源管理器右键菜单、系统托盘、系统错误提示和安装器由系统或原生程序绘制。图中展示应用侧的入口和交接状态。系统窗口本身未重绘。

- [更换为加密 7Z](wide/C20.png)、[RAR 提示](wide/C15.png)、[视频流变化](wide/M05.png)、[删除监控授权](wide/C10.png)展示拟议的提示内容。现有调用中含原生询问和浏览器确认框，是否更换承载方式留待确认。

- [桌面接口](../../../src/composables/useTauriCommands.ts)中保留的系统信息框、旧版密码导入导出询问及口令输入属于原生交接。保险箱当前备份与恢复流程见 41 系列。

- [路由表](../../../src/router/index.ts)不挂载 DiagnosticView。PerformanceMeter 未发现业务引用。两项仍列入来源表，不将调试页面作为用户入口。

## 全部 Vue 文件归属

每个文件关联一个或多个示意场景。共用组件标出代表性使用位置。全局导航和标题栏沿用主界面稿，部分背景已简化。

| 文件 | 对应画稿 |
|---|---|
| [App.vue](../../../src/App.vue) | [01](wide/01.png) · [B12](wide/B12.png) · [03](wide/03.png) · [24](wide/24.png) · [54](wide/54.png) |
| [ArchiveDirectoryPane.vue](../../../src/components/archive/ArchiveDirectoryPane.vue) | [F19](wide/F19.png) |
| [ArchiveImageReader.vue](../../../src/components/archive/ArchiveImageReader.vue) | [02](wide/02.png) · [02b](wide/02b.png) · [02c](wide/02c.png) |
| [ArchiveOpenDialog.vue](../../../src/components/archive/ArchiveOpenDialog.vue) | [03](wide/03.png) · [03b](wide/03b.png) · [03c](wide/03c.png) |
| [ComparisonPackageSources.vue](../../../src/components/archive/ComparisonPackageSources.vue) | [T02](wide/T02.png) |
| [ComparisonPasswordField.vue](../../../src/components/archive/ComparisonPasswordField.vue) | [04](wide/04.png) · [70](wide/70.png) |
| [ComparisonRetrievalDialog.vue](../../../src/components/archive/ComparisonRetrievalDialog.vue) | [05](wide/05.png) · [05b](wide/05b.png) |
| [LibraryCredentialsDialog.vue](../../../src/components/archive/LibraryCredentialsDialog.vue) | [06](wide/06.png) · [07](wide/07.png) |
| [LibraryOrganizeDialog.vue](../../../src/components/archive/LibraryOrganizeDialog.vue) | [08](wide/08.png) |
| [LibraryRetrievalDialog.vue](../../../src/components/archive/LibraryRetrievalDialog.vue) | [09](wide/09.png) |
| [LzopRecoveryDialog.vue](../../../src/components/archive/LzopRecoveryDialog.vue) | [10](wide/10.png) |
| [ReaderRetrievalDialog.vue](../../../src/components/archive/ReaderRetrievalDialog.vue) | [11](wide/11.png) |
| [ZipEditBar.vue](../../../src/components/archive/ZipEditBar.vue) | [Z01](wide/Z01.png) · [12](wide/12.png) · [12b](wide/12b.png) · [12c](wide/12c.png) · [12d](wide/12d.png) · [13](wide/13.png) |
| [ZipEditCredentialsPanel.vue](../../../src/components/archive/ZipEditCredentialsPanel.vue) | [Z02](wide/Z02.png) · [14](wide/14.png) |
| [ZipEditRecoveryNotice.vue](../../../src/components/archive/ZipEditRecoveryNotice.vue) | [15](wide/15.png) · [16](wide/16.png) |
| [ZipEditSourceStatus.vue](../../../src/components/archive/ZipEditSourceStatus.vue) | [Z03](wide/Z03.png) |
| [ZipOrganizeDialog.vue](../../../src/components/archive/ZipOrganizeDialog.vue) | [17](wide/17.png) · [17b](wide/17b.png) · [17c](wide/17c.png) |
| [ZpaqBlockDetails.vue](../../../src/components/archive/ZpaqBlockDetails.vue) | [18](wide/18.png) · [18b](wide/18b.png) · [I08](wide/I08.png) |
| [ZpaqMultipartDialog.vue](../../../src/components/archive/ZpaqMultipartDialog.vue) | [19](wide/19.png) |
| [ZpaqRecoveryDialog.vue](../../../src/components/archive/ZpaqRecoveryDialog.vue) | [20](wide/20.png) |
| [ZpaqRetrievalDialog.vue](../../../src/components/archive/ZpaqRetrievalDialog.vue) | [21](wide/21.png) |
| [ZpaqRetrievalResult.vue](../../../src/components/archive/ZpaqRetrievalResult.vue) | [22](wide/22.png) · [H08](wide/H08.png) |
| [ZpaqSnapshotDiff.vue](../../../src/components/archive/ZpaqSnapshotDiff.vue) | [23](wide/23.png) |
| [ZpaqSnapshotPicker.vue](../../../src/components/archive/ZpaqSnapshotPicker.vue) | [Z04](wide/Z04.png) |
| [ArchiveConversionModal.vue](../../../src/components/compression/ArchiveConversionModal.vue) | [24](wide/24.png) · [24b](wide/24b.png) · [24c](wide/24c.png) · [24d](wide/24d.png) |
| [ArchiveOutputSummary.vue](../../../src/components/compression/ArchiveOutputSummary.vue) | [C05](wide/C05.png) |
| [ArchiveRecoveryBatch.vue](../../../src/components/compression/ArchiveRecoveryBatch.vue) | [I04](wide/I04.png) · [25](wide/25.png) |
| [ArchiveRecoveryDetails.vue](../../../src/components/compression/ArchiveRecoveryDetails.vue) | [I05](wide/I05.png) · [I08](wide/I08.png) |
| [CompressionAnalysisCard.vue](../../../src/components/compression/CompressionAnalysisCard.vue) | [C04](wide/C04.png) |
| [CompressionExecutionPanel.vue](../../../src/components/compression/CompressionExecutionPanel.vue) | [C01](wide/C01.png) · [C05](wide/C05.png) |
| [CompressionPurposePicker.vue](../../../src/components/compression/CompressionPurposePicker.vue) | [C03](wide/C03.png) |
| [CompressionSettingsPanel.vue](../../../src/components/compression/CompressionSettingsPanel.vue) | [C01](wide/C01.png) · [C02](wide/C02.png) · [C07](wide/C07.png) · [26](wide/26.png) · [C08](wide/C08.png) · [C09](wide/C09.png) · [C16](wide/C16.png) · [C21](wide/C21.png) |
| [CompressionStatusCell.vue](../../../src/components/compression/CompressionStatusCell.vue) | [C01](wide/C01.png) |
| [CompressionToolbar.vue](../../../src/components/compression/CompressionToolbar.vue) | [C11](wide/C11.png) |
| [ConversionBatchConfig.vue](../../../src/components/compression/ConversionBatchConfig.vue) | [27](wide/27.png) · [27b](wide/27b.png) |
| [ConversionSettingsFields.vue](../../../src/components/compression/ConversionSettingsFields.vue) | [M01](wide/M01.png) |
| [GlobalSettingsModal.vue](../../../src/components/compression/GlobalSettingsModal.vue) | [28](wide/28.png) |
| [ImageCompressionSettingsPanel.vue](../../../src/components/compression/ImageCompressionSettingsPanel.vue) | [M02](wide/M02.png) |
| [ImageCompressionWorkspace.vue](../../../src/components/compression/ImageCompressionWorkspace.vue) | [M02](wide/M02.png) · [29](wide/29.png) · [29b](wide/29b.png) |
| [MediaFailureAction.vue](../../../src/components/compression/MediaFailureAction.vue) | [30](wide/30.png) |
| [MediaSizeTarget.vue](../../../src/components/compression/MediaSizeTarget.vue) | [M08](wide/M08.png) |
| [PdfCompressionWorkspace.vue](../../../src/components/compression/PdfCompressionWorkspace.vue) | [M06](wide/M06.png) · [M07](wide/M07.png) · [M09](wide/M09.png) · [31](wide/31.png) |
| [RarRecoveryField.vue](../../../src/components/compression/RarRecoveryField.vue) | [C12](wide/C12.png) |
| [RarRecoveryVolumesDialog.vue](../../../src/components/compression/RarRecoveryVolumesDialog.vue) | [32](wide/32.png) · [32b](wide/32b.png) · [32c](wide/32c.png) |
| [SevenZipMethodField.vue](../../../src/components/compression/SevenZipMethodField.vue) | [C18](wide/C18.png) |
| [SevenZipPreprocessField.vue](../../../src/components/compression/SevenZipPreprocessField.vue) | [C18](wide/C18.png) |
| [VideoCompressionSettingsPanel.vue](../../../src/components/compression/VideoCompressionSettingsPanel.vue) | [M04](wide/M04.png) |
| [VideoCompressionWorkspace.vue](../../../src/components/compression/VideoCompressionWorkspace.vue) | [M03](wide/M03.png) · [M04](wide/M04.png) · [33](wide/33.png) · [M05](wide/M05.png) |
| [WimMethodField.vue](../../../src/components/compression/WimMethodField.vue) | [C14](wide/C14.png) |
| [ZipMethodField.vue](../../../src/components/compression/ZipMethodField.vue) | [C13](wide/C13.png) |
| [ZpaqUpdateFields.vue](../../../src/components/compression/ZpaqUpdateFields.vue) | [24b](wide/24b.png) |
| [DualPaneFileManager.vue](../../../src/components/file-manager/DualPaneFileManager.vue) | [F01](wide/F01.png) · [F02](wide/F02.png) · [F03](wide/F03.png) · [F04](wide/F04.png) · [F05](wide/F05.png) · [F06](wide/F06.png) · [F07](wide/F07.png) · [F09](wide/F09.png) · [F10](wide/F10.png) · [F15](wide/F15.png) |
| [FilePaneList.vue](../../../src/components/file-manager/FilePaneList.vue) | [F09](wide/F09.png) · [F10](wide/F10.png) · [F12](wide/F12.png) |
| [FilePaneNavigation.vue](../../../src/components/file-manager/FilePaneNavigation.vue) | [F08](wide/F08.png) · [F10](wide/F10.png) |
| [LocalFilePreview.vue](../../../src/components/file-manager/LocalFilePreview.vue) | [34](wide/34.png) · [34b](wide/34b.png) |
| [ChecksumProgressCard.vue](../../../src/components/integrity/ChecksumProgressCard.vue) | [I01](wide/I01.png) |
| [ChecksumVerificationPanel.vue](../../../src/components/integrity/ChecksumVerificationPanel.vue) | [I02](wide/I02.png) |
| [EventCenter.vue](../../../src/components/layouts/EventCenter.vue) | [35](wide/35.png) · [35b](wide/35b.png) · [35c](wide/35c.png) · [36](wide/36.png) · [37](wide/37.png) · [37b](wide/37b.png) · [B10](wide/B10.png) · [B11](wide/B11.png) |
| [MainLayout.vue](../../../src/components/layouts/MainLayout.vue) | [35](wide/35.png) · [B08](wide/B08.png) |
| [WindowTitleBar.vue](../../../src/components/layouts/WindowTitleBar.vue) | [01](wide/01.png) · [35](wide/35.png) |
| [PasswordGeneratorDialog.vue](../../../src/components/password/PasswordGeneratorDialog.vue) | [38](wide/38.png) · [38b](wide/38b.png) · [38c](wide/38c.png) |
| [ArchivePasswordLink.vue](../../../src/components/passwords/ArchivePasswordLink.vue) | [39](wide/39.png) · [39b](wide/39b.png) |
| [PasswordEntryModal.vue](../../../src/components/passwords/PasswordEntryModal.vue) | [40](wide/40.png) · [40b](wide/40b.png) · [40c](wide/40c.png) |
| [VaultManager.vue](../../../src/components/passwords/VaultManager.vue) | [41](wide/41.png) · [41b](wide/41b.png) · [41c](wide/41c.png) · [41d](wide/41d.png) · [41e](wide/41e.png) · [41f](wide/41f.png) |
| [ProfileManager.vue](../../../src/components/profiles/ProfileManager.vue) | [C08](wide/C08.png) · [C10](wide/C10.png) · [C17](wide/C17.png) · [42](wide/42.png) · [42b](wide/42b.png) · [43](wide/43.png) · [44](wide/44.png) · [45](wide/45.png) · [46](wide/46.png) |
| [ProfileSelector.vue](../../../src/components/profiles/ProfileSelector.vue) | [26](wide/26.png) |
| [AccessibilitySettings.vue](../../../src/components/settings/AccessibilitySettings.vue) | [S02](wide/S02.png) |
| [ArchiveOpeningReminder.vue](../../../src/components/settings/ArchiveOpeningReminder.vue) | [S06](wide/S06.png) |
| [ArchiveOpeningSettings.vue](../../../src/components/settings/ArchiveOpeningSettings.vue) | [47](wide/47.png) · [47b](wide/47b.png) · [S05](wide/S05.png) · [S15](wide/S15.png) |
| [AeroTable.vue](../../../src/components/tasks/AeroTable.vue) | [D01](wide/D01.png) · [D02](wide/D02.png) · [D06](wide/D06.png) · [D08](wide/D08.png) · [D09](wide/D09.png) · [D10](wide/D10.png) · [D11](wide/D11.png) · [48](wide/48.png) |
| [BatchConfigBar.vue](../../../src/components/tasks/BatchConfigBar.vue) | [49](wide/49.png) · [49b](wide/49b.png) |
| [BatchConfigImpact.vue](../../../src/components/tasks/BatchConfigImpact.vue) | [C06](wide/C06.png) |
| [BatchExtractionPreview.vue](../../../src/components/tasks/BatchExtractionPreview.vue) | [50](wide/50.png) |
| [BatchResultActions.vue](../../../src/components/tasks/BatchResultActions.vue) | [D07](wide/D07.png) |
| [CompletedExtractionOutput.vue](../../../src/components/tasks/CompletedExtractionOutput.vue) | [D04](wide/D04.png) |
| [ConflictResolutionModal.vue](../../../src/components/tasks/ConflictResolutionModal.vue) | [51](wide/51.png) |
| [DecompressionBatchSummary.vue](../../../src/components/tasks/DecompressionBatchSummary.vue) | [52](wide/52.png) |
| [DraftRecoveryNotice.vue](../../../src/components/tasks/DraftRecoveryNotice.vue) | [53](wide/53.png) |
| [ExtractionOutputPreview.vue](../../../src/components/tasks/ExtractionOutputPreview.vue) | [D12](wide/D12.png) |
| [ExtractionRecoveryPanel.vue](../../../src/components/tasks/ExtractionRecoveryPanel.vue) | [52](wide/52.png) · [52b](wide/52b.png) |
| [FailedExtractionRetry.vue](../../../src/components/tasks/FailedExtractionRetry.vue) | [52](wide/52.png) · [52b](wide/52b.png) |
| [HistoryCompressionDraft.vue](../../../src/components/tasks/HistoryCompressionDraft.vue) | [H05](wide/H05.png) |
| [HistoryExtractionDraft.vue](../../../src/components/tasks/HistoryExtractionDraft.vue) | [H04](wide/H04.png) |
| [HistoryMediaDraft.vue](../../../src/components/tasks/HistoryMediaDraft.vue) | [H06](wide/H06.png) |
| [PasswordAttemptStatus.vue](../../../src/components/tasks/PasswordAttemptStatus.vue) | [D03](wide/D03.png) |
| [PendingDraftRecovery.vue](../../../src/components/tasks/PendingDraftRecovery.vue) | [53](wide/53.png) · [53b](wide/53b.png) |
| [ResourcePreflightCard.vue](../../../src/components/tasks/ResourcePreflightCard.vue) | [D05](wide/D05.png) |
| [ResultActions.vue](../../../src/components/tasks/ResultActions.vue) | [B04](wide/B04.png) |
| [TaskExecutionOverview.vue](../../../src/components/tasks/TaskExecutionOverview.vue) | [D01](wide/D01.png) |
| [TaskFailureHint.vue](../../../src/components/tasks/TaskFailureHint.vue) | [52b](wide/52b.png) |
| [TaskLogLink.vue](../../../src/components/tasks/TaskLogLink.vue) | [D01](wide/D01.png) · [C01](wide/C01.png) |
| [TaskScopeBar.vue](../../../src/components/tasks/TaskScopeBar.vue) | [52](wide/52.png) |
| [EnhancedFileDropzone.vue](../../../src/components/ui/EnhancedFileDropzone.vue) | [24](wide/24.png) |
| [GlobalProgressBar.vue](../../../src/components/ui/GlobalProgressBar.vue) | [B08](wide/B08.png) · [B09](wide/B09.png) |
| [HelpHint.vue](../../../src/components/ui/HelpHint.vue) | [B05](wide/B05.png) |
| [Modal.vue](../../../src/components/ui/Modal.vue) | [03](wide/03.png) · [28](wide/28.png) · [51](wide/51.png) |
| [OptionsDisclosure.vue](../../../src/components/ui/OptionsDisclosure.vue) | [B03](wide/B03.png) · [H01](wide/H01.png) · [V01](wide/V01.png) · [C11](wide/C11.png) |
| [OverflowTooltip.vue](../../../src/components/ui/OverflowTooltip.vue) | [B06](wide/B06.png) |
| [PerformanceMeter.vue](../../../src/components/ui/PerformanceMeter.vue) | 不在当前路由，仅登记 |
| [SavedLocationPicker.vue](../../../src/components/ui/SavedLocationPicker.vue) | [B02](wide/B02.png) |
| [SmoothProgressValue.vue](../../../src/components/ui/SmoothProgressValue.vue) | [B08](wide/B08.png) |
| [ThemedSelect.vue](../../../src/components/ui/ThemedSelect.vue) | [B01](wide/B01.png) |
| [ToastContainer.vue](../../../src/components/ui/ToastContainer.vue) | [B07](wide/B07.png) |
| [WorkspaceHeader.vue](../../../src/components/ui/WorkspaceHeader.vue) | [T01](wide/T01.png) |
| [ZipPasswordEncodingField.vue](../../../src/components/ui/ZipPasswordEncodingField.vue) | [C13](wide/C13.png) · [D02](wide/D02.png) |
| [UpdateDialog.vue](../../../src/components/update/UpdateDialog.vue) | [54](wide/54.png) · [54b](wide/54b.png) · [54c](wide/54c.png) · [54d](wide/54d.png) · [54e](wide/54e.png) · [54f](wide/54f.png) |
| [UpdateProgress.vue](../../../src/components/update/UpdateProgress.vue) | [54b](wide/54b.png) |
| [WorkflowAutomationPanel.vue](../../../src/components/workflows/WorkflowAutomationPanel.vue) | [W05](wide/W05.png) · [W06](wide/W06.png) · [W07](wide/W07.png) · [W08](wide/W08.png) · [W09](wide/W09.png) · [W10](wide/W10.png) · [55](wide/55.png) · [55b](wide/55b.png) |
| [WorkflowDirectoryRuleDialog.vue](../../../src/components/workflows/WorkflowDirectoryRuleDialog.vue) | [56](wide/56.png) · [56b](wide/56b.png) |
| [WorkflowRecoveryDialog.vue](../../../src/components/workflows/WorkflowRecoveryDialog.vue) | [57b](wide/57b.png) · [57d](wide/57d.png) |
| [WorkflowRunDetails.vue](../../../src/components/workflows/WorkflowRunDetails.vue) | [W03](wide/W03.png) · [W04](wide/W04.png) |
| [WorkflowRunDialog.vue](../../../src/components/workflows/WorkflowRunDialog.vue) | [57](wide/57.png) · [57b](wide/57b.png) · [57c](wide/57c.png) · [57d](wide/57d.png) · [58](wide/58.png) |
| [WorkflowScheduleDialog.vue](../../../src/components/workflows/WorkflowScheduleDialog.vue) | [59](wide/59.png) · [59b](wide/59b.png) |
| [WorkflowScheduleList.vue](../../../src/components/workflows/WorkflowScheduleList.vue) | [W06](wide/W06.png) · [W08](wide/W08.png) |
| [ArchiveBrowserView.vue](../../../src/views/ArchiveBrowserView.vue) | [F10](wide/F10.png) · [F11](wide/F11.png) · [F12](wide/F12.png) · [F13](wide/F13.png) · [F14](wide/F14.png) · [F16](wide/F16.png) · [F17](wide/F17.png) · [F18](wide/F18.png) · [F19](wide/F19.png) · [F20](wide/F20.png) · [60](wide/60.png) · [60b](wide/60b.png) · [61](wide/61.png) · [62](wide/62.png) |
| [ArchiveLibraryView.vue](../../../src/views/ArchiveLibraryView.vue) | [T05](wide/T05.png) · [T06](wide/T06.png) · [T07](wide/T07.png) · [T08](wide/T08.png) · [T09](wide/T09.png) · [T10](wide/T10.png) · [T11](wide/T11.png) · [63](wide/63.png) · [64](wide/64.png) · [65](wide/65.png) |
| [CompressionView.vue](../../../src/views/CompressionView.vue) | [C01](wide/C01.png) · [C15](wide/C15.png) · [C19](wide/C19.png) · [C20](wide/C20.png) · [66](wide/66.png) |
| [DecompressView.vue](../../../src/views/DecompressView.vue) | [D01](wide/D01.png) · [B03](wide/B03.png) · [50](wide/50.png) · [51](wide/51.png) |
| [DiagnosticView.vue](../../../src/views/DiagnosticView.vue) | 不在当前路由，仅登记 |
| [FileBrowserView.vue](../../../src/views/FileBrowserView.vue) | [F10](wide/F10.png) · [67](wide/67.png) |
| [FileIntegrityView.vue](../../../src/views/FileIntegrityView.vue) | [I01](wide/I01.png) · [I02](wide/I02.png) · [I03](wide/I03.png) · [I04](wide/I04.png) · [I05](wide/I05.png) · [I06](wide/I06.png) · [I07](wide/I07.png) · [I08](wide/I08.png) · [I09](wide/I09.png) |
| [HistoryView.vue](../../../src/views/HistoryView.vue) | [H01](wide/H01.png) · [H02](wide/H02.png) · [H03](wide/H03.png) · [H04](wide/H04.png) · [H05](wide/H05.png) · [H06](wide/H06.png) · [H07](wide/H07.png) · [H08](wide/H08.png) · [H09](wide/H09.png) · [68](wide/68.png) |
| [PasswordVaultView.vue](../../../src/views/PasswordVaultView.vue) | [V01](wide/V01.png) · [V02](wide/V02.png) · [V03](wide/V03.png) · [V04](wide/V04.png) · [V05](wide/V05.png) · [69](wide/69.png) · [69b](wide/69b.png) |
| [SettingsView.vue](../../../src/views/SettingsView.vue) | [S01](wide/S01.png) · [S02](wide/S02.png) · [S03](wide/S03.png) · [S04](wide/S04.png) · [S05](wide/S05.png) · [S07](wide/S07.png) · [S08](wide/S08.png) · [S09](wide/S09.png) · [S10](wide/S10.png) · [S11](wide/S11.png) · [S12](wide/S12.png) · [S13](wide/S13.png) · [S14](wide/S14.png) · [S16](wide/S16.png) · [S17](wide/S17.png) |
| [SourceComparisonView.vue](../../../src/views/SourceComparisonView.vue) | [T01](wide/T01.png) · [T02](wide/T02.png) · [T03](wide/T03.png) · [T04](wide/T04.png) · [70](wide/70.png) |
| [SpecialCompressionView.vue](../../../src/views/SpecialCompressionView.vue) | [M02](wide/M02.png) · [M03](wide/M03.png) · [M06](wide/M06.png) |
| [ToolsCenterView.vue](../../../src/views/ToolsCenterView.vue) | [T01](wide/T01.png) · [T05](wide/T05.png) · [W01](wide/W01.png) · [I01](wide/I01.png) |
| [WorkflowView.vue](../../../src/views/WorkflowView.vue) | [71](wide/71.png) · [72](wide/72.png) · [73](wide/73.png) · [W01](wide/W01.png) · [W02](wide/W02.png) · [W03](wide/W03.png) · [W05](wide/W05.png) |
