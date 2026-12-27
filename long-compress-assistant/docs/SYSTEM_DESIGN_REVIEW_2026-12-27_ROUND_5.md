# 第五轮设计评审 · 同一份压缩包，换入口或重启后还能继续吗

2026-12-27 · 评审对象为 [v1.10.6 候选 8e1c10a6](https://github.com/Longyuyeee/long_Decompress/commit/8e1c10a60d64d5ae570c96fc0ffb4203d8bd3cb8)。[公开版 v1.10.1](https://github.com/Longyuyeee/long_Decompress/releases/tag/v1.10.1) 对应主线 `b8e4e651`。本轮只研究、复现和规划。下列数据不代表已安装的公开版。

**第一批修复可以正式开发。当前方案仍有可重复的用户流程缺口。** 优先接通字典任务的历史、重做和重启，再让入口识别引擎已经能解的七种别名。双字典样本已经可复现，完整支持还需要限定资源与操作范围。保留 Vue、Pinia、Tauri 1 和 Rust，沿用现有的失败面板与队列。

[实测记录、截图索引和 GitHub 采样](evidence/design-2026-12-27/round-5/observations.json) · [第四轮评审](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_4.md) · [本版原定边界](ZIP_ZSTD_1106.md)

## 1. 前四轮哪些判断已有进展

| 原问题 | 本次核对结果 | 仍需保留的对照 |
| --- | --- | --- |
| 外层 ZIP 缺尾时可能误读内包 | `cfcd1c11`、`fa16bbb4`、`41e570f5` 已调整外层目录、索引与卷尾判断。后续候选继续处理标准 ZIP、7Z、RAR 卷组 | 完整、缺尾、补齐后各比一次文件清单。首卷、末卷和内包不能相互替代 |
| 双目标恢复、工作流规则、满队列 CPU、旧索引 | `b12e1e05`、`03e25676`、`3b0c02c2`、`ef64a24a`、`9f43bb42` 已有对应改动 | 保留双目标、同长换包、改规则和 200/201 项队列回归。此次没有重新测空闲功耗 |
| 加强 ZIP 兼容 | v1.10.4 至 v1.10.6 已处理 XZ、Zstandard 可跳过帧和单个外部字典。复核到选择正确字典后可交付正确内容 | 成功后重做、失败后重做、选好后尚未启动就退出，三条路径都需保留必要条件 |

审计时 [PR #381](https://github.com/Longyuyeee/long_Decompress/pull/381) 仍打开，相对主线累计 41 个提交，包含 #377 至 #380 的工作。该提交的 Windows package、Windows archive regressions 成功，Isolated archive I/O 跳过。沿用这些记录，不把此次发现追写成旧测试失败。合入前需明确采用累计头还是逐个合并，核对实际差异，避免重复发布同一批改动。

## 2. 四个从用户出发的复现

### 2.1 “我已经选好字典了，重开怎么又失败了？”

在独立 Windows 测试配置中使用仓库的 [orders.zip](../tests/fixtures/archives/zip-zstd-dictionary-1106/orders.zip)，重命名为“订单.zip”。这是未加密的 ZIP，压缩方法 93。外部字典是解码要用的文件，和密码保险箱里的候选密码无关。

| 操作 | 观察 | 建议验收结果 |
| --- | --- | --- |
| 查看目录、预览、测试、诊断 | 目录可列出 3 个文件，说明能读出 start，订单明细预览和完整测试均报缺字典。诊断给出“需要 Zstandard 字典”，不可修复。编辑检查能读出 4 个元数据项 | 保留可用的浏览能力。区分已列目录、已读指定条目、完整校验和可以另存 |
| 启动解压，失败后选正确字典并创建新任务，先退出 | 内存中有字典，草稿只保存一项，未写入字典路径。也遗漏了重选要求 | 保存需要哪类输入。界面提示“重启后需重新选择字典” |
| 重启同一配置，从事件中心恢复并展开 | 来源、输出均正确，未见字典提示，仍可点开始。手动启动后再次失败 | 该项显示“请重新选择这份 ZIP 的字典”，允许其他就绪项继续。未补齐前不派发该项 |
| 打开历史，分别筛选需要字典、未分类、全部 | 前端行数与 SQLite 分页各为 **0、2、2**。两条记录的详情却均可解释为需要字典 | 同样两条记录应为 **2、0、2**。原记录不丢失，详情和统计一致 |
| 从失败记录点“再次解压” | 提供可选密码与编码，缺少字典入口。建草稿再启动后第三次失败，输出仍为空 | 在该任务下提供“选择字典”，先校验输入，保留来源和目标 |
| 另起干净配置，失败后选对字典并立即启动，再重开应用，从**成功记录**重做至子目录 | 首次交付 start、192 字节明细、end，内容正确。成功记录缺字典需求，重做又报缺字典。原结果仍完好 | 重做应先确认必需输入。旧成功记录没有证据时允许重新检查来源，不凭 ZIP 后缀强制索取字典 |

以上重启均为先退出桌面进程再重新启动。没有自动执行恢复项，也没有触发要求输入密码的对话框。历史重做里露出的通用密码栏容易使人误判。实测记录见 `restart`、`completed`。

**代码定位**

- [失败面板](../src/components/tasks/FailedExtractionRetry.vue#L60)针对原来源启用选择字典。[历史重做](../src/components/tasks/HistoryExtractionDraft.vue#L105)另建任务，只传入密码等常规字段。[解压执行快照](../src/composables/useTauriCommands.ts#L370)缺少字典需求。[草稿写入](../src/stores/pendingDrafts.ts#L95)与[恢复](../src/stores/pendingDrafts.ts#L199)保留密码重填标志。[队列启动](../src/views/DecompressView.vue#L549)只拦截来源问题和待重填密码。[任务结束](../src/stores/task.ts#L385)清除字典路径的做法应保留。
- [前端原因解释](../src/utils/taskFailure.ts#L54)可从标记补全 `unknown`。[Rust 写入](../src-tauri/src/commands/task_history.rs#L48)与[SQL 分类](../src-tauri/src/commands/task_history.rs#L488)均缺少 `zstd-dictionary`。SQL 还会优先接受已存的 `unknown`，单加一个枚举只能解决部分情况。修复须在[分页查询](../src-tauri/src/commands/task_history.rs#L583)阶段生效，否则较早的匹配记录仍找不到。

### 2.2 “我按 Esc 没反应，标题还挡住了一行字”

在真实 HistoryView 页面传入一条按桌面结果构造的模拟记录，逐张查看了[筛选](evidence/design-2026-12-27/round-5/history.png)、[失败详情](evidence/design-2026-12-27/round-5/final-cause.png)、[重做首屏](evidence/design-2026-12-27/round-5/repeat-start.png)、[小窗口](evidence/design-2026-12-27/round-5/small.png)和[统计](evidence/design-2026-12-27/round-5/stats.png)。截图中一条记录仅用于展示，前述筛选计数来自真实数据库。

- 920×620 下，鼠标点行、聚焦行按 Enter、点“再次解压”三种入口打开后，焦点都在背景。首次 Esc 均无效。前两种入口按 Tab 还会落到背景的“再次解压”。将焦点移到抽屉关闭按钮再按 Esc 能关闭，焦点落到 BODY。同页统计弹窗进入时焦点在内部，按 Esc 能回到统计按钮。
- [重做定位](../src/views/HistoryView.vue#L78)把表单滚到顶部，固定标题下缘为 82 px，恢复提示范围为 75–91 px，首行被挡住约 7 px。760×520、网页根字号 125% 下也查看了重做表单，未将此数值外推到其他缩放。
- 优先复用 [Modal.vue](../src/components/ui/Modal.vue#L105) 现有焦点管理逻辑，保留侧栏布局。打开时聚焦标题或缺失输入，按实际标题高度留滚动距离。Tab 在最上层循环，Esc 逐层关闭，返回原行或合理的相邻项。解释放问号里，阻断原因和补救按钮保持可见。

### 2.3 “这批 14 个包，怎么只加进来了 7 个？”

对照 [Vue 格式定义](../src/utils/compressionFormat.ts#L141)和[Rust 能力表](../src-tauri/src/services/compression_format.rs#L51)。两边均有 44 个主格式 ID，本次比对的八个布尔字段逐一相符。另有七组只读分类单列。扩展名有八处数组差异，普通 tar.bz2 仅顺序不同。其余七处均可复现。

| 入队成功的扩展名 | 同名同内容、未入队的别名 |
| --- | --- |
| .tar.gz.aes | .tgz.aes |
| .tar.bz2.aes | .tbz2.aes |
| .tar.xz.aes | .txz.aes |
| .tar.zst.aes | .tzst.aes |
| .gz.aes | .gzip.aes |
| .bz2.aes | .bzip2.aes |
| .zst.aes | .zstd.aes |

用 [AES 1518 样本](../tests/fixtures/archives/aes-1518/)中的 v2 文件，每对只换扩展名，混合提交到应用内的 `context-open`。七个别名都被[解压中心的前置判断](../src/views/DecompressView.vue#L251)排除。再对 14 份输入分别调用桌面解压命令，使用样本配套信息，**14 次成功，七对相对路径、目录项和文件内容完全相同**。源文件哈希不变。见 `capabilities` 和 `pairs`。

先将别名作为可尝试读取的候选，继续用引擎验证。不要泛化到任意 .aes 或新增写入承诺。保留主扩展名和默认输出名，避免切换配置组后改名。双栏、历史重做、完整性和结果操作也调用同一判断。原生文件对话框、监控目录、Windows 右键和文件关联需要各自实测。

### 2.4 “一个包里两份订单用的字典不同，我只要其中一份”

用两个分别训练的字典 A（460805810）和 B（568023613），构造一个 ZIP 含 A.txt、B.txt 和另一个 ZIP 含单一 AB.txt 的双帧数据。每个有效帧前有可跳过帧。见 `multi`。

| 范围 | 只提供 A | 只提供 B |
| --- | --- | --- |
| 两个条目，取整包 | 失败，空目录 | 失败，空目录 |
| 同一条目连续两帧 | 失败，空目录 | 失败，空目录 |
| 只取 A.txt | 成功，精确 96 字节 | 失败，空目录 |
| 只取 B.txt | 失败，空目录 | 成功，精确 96 字节 |

使用桌面命令传入所选条目和字典，未声称当前页面已支持这一组合。[局部范围重试策略](../src/utils/extractionRetry.ts#L12)会拦截普通局部选择。独立 ruzstd 0.8.3 僅读混合帧，缺 A 或 B 能报告对应 ID，两者都有时得到 192 字节。该结果证明样本可以解码。现有产品仍只支持单个字典。

先处理已选范围，始终保留选择范围和来源版本。遇到明确的缺失才提示 ID。按[标准中的帧头](https://www.rfc-editor.org/rfc/rfc8878.html#section-3.1.1.1.3)和[字典规范](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)，ID 可以省略，字典由外部提供。[libzstd 接口说明](https://raw.githubusercontent.com/facebook/zstd/dev/lib/zstd.h)也指出头部太短等情况可能返回 0。不能据此认定无需字典或文件损坏。匹配 ID 后仍须验证完整输出和 CRC。当前[读取实现](../src-tauri/vendor/zip/src/compression.rs#L471)识别具体英文错误，后续优先以解码器错误类型和当前帧证据补充，禁止在任意字节中搜索魔数来猜 ID。

## 3. 热门设计与市售软件，具体借鉴什么

2026-12-27 20:58（UTC+8）通过 GitHub 仓库 API 采样 30 个相关项目。下表按用途分组，组内按累计星数降序列出代表项。星数反映关注度，不能用作兼容性或性能证明。样本不代表全站榜单或近期增速。[仓库快照](evidence/design-2026-12-27/round-5/observations.json)保留项目、URL、星数和采样口径。产品行为依据官方帮助和项目资料，未在本机逐一安装竞品。

| 领域 | GitHub 采样与一手资料 | 在 Long 解压中的取舍 |
| --- | --- | --- |
| 表单与错误提示 | [shadcn/ui](https://github.com/shadcn-ui/ui) 131,742 · [字段错误](https://ui.shadcn.com/docs/components/base/field)。[Ant Design](https://github.com/ant-design/ant-design) 100,796 · [依赖校验](https://ant.design/components/form/) | 缺什么就把短提示和可执行按钮放在相应字段旁。换源后撤销旧字典和已确认的旧范围，异步校验返回前核对当前任务与来源 |
| Vue 与 Windows 交互 | [Element Plus](https://github.com/element-plus/element-plus) 27,912 · [规则变化](https://element-plus.org/en-US/component/form.html)。[Fluent UI](https://github.com/microsoft/fluentui) 20,493 · [字段反馈](https://fluent2.microsoft.design/components/web/react/core/field/usage)。[Reka UI](https://github.com/unovue/reka-ui) 7,024 · [弹窗](https://reka-ui.com/docs/components/dialog) | 遵循 [W3C 焦点模式](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)，复用本地 Modal。按 [Windows InfoBar](https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/infobar) 做批次摘要，只有必须即时选择才弹窗。暂不引入整套 UI 依赖 |
| 文件与后台操作 | [PowerToys](https://github.com/microsoft/PowerToys) 143,080 · [占用查询](https://learn.microsoft.com/en-us/windows/powertoys/file-locksmith)。[Syncthing](https://github.com/syncthing/syncthing) 92,221 · [版本保留](https://docs.syncthing.net/users/versioning.html)。[Files](https://files.community/docs/features/dual-pane) 47,563。[Yazi](https://yazi-rs.github.io/docs/configuration/yazi/#preloaders) 44,338。[restic](https://restic.readthedocs.io/en/stable/050_restore.html) 38,264 | 占用查询按需触发。双栏重做锁定原目标，预览按需读取、切换即取消。把来自工作流的替换与主动覆盖分开，按实际生效策略展示改名、跳过、覆盖 |
| 状态与接口 | [Tauri](https://github.com/tauri-apps/tauri) 114,289 · [v1 可序列化错误](https://v1.tauri.app/v1/guides/features/command/)。[XState](https://github.com/statelyai/xstate) 30,704 · [恢复行为](https://stately.ai/docs/persistence) | 借用显式状态转换。XState 恢复时调用可能重启，自动化任务尤其要把恢复草稿与实际派发分开。在现有 Pinia 中先做小范围验证 |
| 归档与编解码 | [Zstandard](https://github.com/meta/zstd) 28,581、[NanaZip](https://github.com/M2Team/NanaZip) 17,160、[PeaZip](https://github.com/peazip/PeaZip) 8,349、[Keka](https://github.com/aonez/Keka) 7,842、[7-Zip ZS](https://github.com/mcmilk/7-Zip-zstd) 7,691、[7-Zip](https://github.com/ip7z/7zip) 4,908、[zip.js](https://github.com/gildas-lormeau/zip.js) 3,924、[libarchive](https://github.com/libarchive/libarchive) 3,698 | 将 Windows 入口、识别、编解码、分卷组织和输出能力分别验证。其他引擎可提供样本或交叉读取。先记录版本和方法支持范围，遇到 Unsupported Method 不能计作互读成功 |
| 测试流程 | [Playwright](https://github.com/microsoft/playwright) 103,579 · [参数化场景](https://playwright.dev/docs/test-parameterize)。[Vitest](https://github.com/vitest-dev/vitest) 17,696 · [test.each](https://vitest.dev/api/test.html) | 用同一份用户案例表生成页面、状态和桌面测试的输入。期望文件清单和错误码由独立样本固定，避免两端共享实现后一起出错 |

| 看得到的产品设计 | 可落地的改进 |
| --- | --- |
| [Bandizip 多包测试](https://www.bandisoft.com/bandizip/help/how-to-test-multiple-archives/)能从右键一次测试多个归档。[PeaZip](https://peazip.github.io/peazip-help.html)在解压旁放常用目标 | 当前[右键批量测试](../src/views/DecompressView.vue#L181)逐个反馈。增加一份可回看的批次结果，分为通过、待补卷、待提供文件、失败。点击某一组只处理这一组，保留每包的目标 |
| [WinZip](https://kb.winzip.com/hc/en-us/articles/55548955265812-Splitting-Zip-files)区分 .z01/.zx01 与 .zip/.zipx 末卷。[Keka](https://www.keka.io/en/)从邮件或上传上限解释分卷 | 在压缩中心选分卷时预览首卷名、末卷名和每卷上限。区分标准 ZIP 多盘和 .zip.001 数字切片，给收件人的说明写明需要一起发送哪些文件。实际产出后再确认总卷数 |
| [7-Zip](https://www.7-zip.org/recover.html)说明能看到清单时仍可能读数据失败。[WinRAR](https://www.win-rar.com/recovery-record.html)解释了创建时附加的恢复冗余 | 分开显示目录读取、选中项可读、完整性测试、已部分提取和已修复。缺字典先指向提供者，缺卷先补卷。有恢复依据才开放修复，输出到副本，避免回收来源 |

## 4. 全系统接入审计

按[路由](../src/router/index.ts)、[全局入口](../src/App.vue)、[状态模块](../src/stores/)和后端服务沿用前轮的 17 组划分。**所有组都有明确接入位置，支持范围各不相同。** “实测”仅指第 2 节列出的操作。“代码”表示已定位实现，“规划”表示仍须验证。没有整套产品全通过的结论。

| 系统 | 证据与适用边界 | 接入动作及关键反例 |
| --- | --- | --- |
| 解压、拖放、嵌套、补卷 | 实测解压中心与应用内打开，代码见 [DecompressView](../src/views/DecompressView.vue) | 统一别名候选与缺失输入。缺必需卷时不给错误的密码提示。父包字典不隐式传给子包。混合队列只等待受影响项 |
| 压缩、配置组 | 代码 [compressionProfile](../src/stores/compressionProfile.ts) | 输出目标用规范名，校验单文件限制、密码、文件名加密、分卷及可用引擎。切换格式或套用旧配置时不得悄悄去掉加密 |
| 转换、编辑、ZPAQ | 实测 ZIP 编辑元数据。代码 [转换](../src/stores/archiveConversion.ts)、[编辑](../src/stores/zipEdit.ts) | 源读取和目标生成分别判断。重新加密、分卷、另存需读完所需内容。字典未就绪不提交残包，ZPAQ 快照和增量基包保持专用校验 |
| 图片、视频、PDF | 代码 [特殊压缩](../src/views/SpecialCompressionView.vue) | 只共享错误、输出冲突、取消和恢复交互。媒体探测、编码器、PDF 输入条件独立，继续放在特殊压缩 |
| 文件双栏、包内浏览、阅读 | 实测目录和两项预览。代码 [双栏](../src/components/file-manager/DualPaneFileManager.vue) | 即使部分内容不能预览，仍可浏览目录。对指定条目提示所需文件，保留另一栏目标、滚动位置和选中范围 |
| 资料对比 | 代码 [sourceComparison](../src/stores/sourceComparison.ts) | 读不到内容时标为“无法比较”，不得判断相同或删除。重试校验原来源和所选路径 |
| 工作流、定时、交付 | 代码 [workflowAutomation](../src/stores/workflowAutomation.ts)、[触发器](../src-tauri/src/services/workflow_triggers.rs) | 无人值守时等待人工输入，不弹出反复询问。按规则版本和来源快照去重，补齐后只交付一次，两个目标分别确认 |
| 归档资源库 | 代码 [候选分类](../src-tauri/src/services/archive_library.rs#L44)、[提取](../src/stores/libraryRetrieval.ts) | 以可浏览格式建库，区分可解压与可索引。复合扩展名和卷名独立测试，旧索引、同长替换、跨页筛选及双目的地回归 |
| 完整性、诊断与修复 | 实测检查、诊断。代码 [完整性页](../src/views/FileIntegrityView.vue) | 哈希匹配只证明文件与清单相符。对缺字典保留不可修复，提供者、补卷、换路径和部分提取要有各自入口 |
| 密码保险箱、关联、备份 | 字典场景实测无要求输入密码的对话框。代码 [password](../src/stores/password.ts) | 只在明确需要密码时进入密码流程。外部字典与保险箱分开。保护既有密码、编码和不同包之间的隔离 |
| 历史、事件中心、任务监控 | 实测筛选、详情、重做、焦点 | 使用同一原因和动作规则。成功重做同样保留必需输入。统计继续用弹窗并标明范围，取消、部分结果与失败分列 |
| 设置、语言、主题、快捷键 | 代码 [设置](../src/views/SettingsView.vue)。仅实看中文历史页 | 延用短标签和按需帮助。复测中英文、深浅色、减少动态效果、长路径、键盘和系统缩放。重做提示必须跟任务有效值一致 |
| 内置与外部引擎、格式 | 实测 14 份输入及双字典矩阵 | 共享静态格式表，运行时核实工具、版本、来源、方法、加密和卷型。缺少工具时明确仍可执行哪些操作 |
| 调度、进度、输出与回滚 | 实测失败目录为空及成功输出保留。代码 [执行服务](../src-tauri/src/services/compression_service.rs#L2251) | 缺输入不占工作线程，准备失败不计成果。保留重名改名、保留原包、不跳过损坏的字典任务策略。发布失败或回滚不完整时先核对现场 |
| SQLite、配置与草稿 | 实测关进程重启、成功与失败历史 | 旧数据按证据读取。仅持久化所需输入类型与可选 ID，执行用材料留在内存。禁止把字典路径、内容、密码写入历史、日志、草稿及同步配置 |
| Windows 入口、监控、托盘 | 应用内请求实测。原生入口待测 [系统集成](../src-tauri/src/system_integration/) | 右键、双击、拖放、监控、二次启动转交按动作分别核对。窗口隐藏时不能吞掉需处理项或持续扫目录 |
| 安装、升级、卸载、更新 | PR 作业状态已核对。[更新](../src/stores/update.ts)和旧数据迁移待验 | 用实际候选从公开版升级，核对旧历史、草稿、关联与菜单。未部署新引擎的安装要保留可用路径。延续 Windows N 暂不保证支持的决定 |

## 5. 建议的实现与开发顺序

### 先把三件事分清楚

1. **能做什么**。以[后端表](../src-tauri/src/services/compression_format.rs)为主维护规范 ID、默认输出名、读取别名和通用能力，构建时校对或生成前端数据。只读组、动态卷型、工具可用性和源文件实际特征另查。按操作返回可用、缺输入、无法确认、暂不支持，并给出依据。浏览和解压不能相互背书。
2. **上一次发生了什么**。历史保留稳定原因码、执行阶段、证据来源和原始错误。成功也能带“用过外部字典”的输入要求。既有 schemaVersion 1 先兼容读取。识别出的具体结构化类别优先，其次为可信的已知标记，最后为未分类。只对失败项分类。对旧记录里 `unknown` 加明确标记的组合在 SQL 分页前补足，避免全量重写或在当前页重新筛选。冲突标记、未识别版本、普通文件名里碰巧有标记等需用反例明确处理。没有观测到的阶段不要补造。
3. **本次还缺什么**。任务持久层记录必需输入类型、来源约束及可靠的字典 ID。历史和草稿都保留要求，当前进程按任务短暂持有用户选择。恢复后显示“待补充”，选择后才变为“待执行”，由用户启动。批量重试、历史、事件中心和草稿共用同一判断。旧成功记录没有要求也无可靠证据时，提供主动添加入口或按需检查。来源替换、取消、过期异步响应和任务终止都要清理临时材料。

最小交互示例。列表一行显示 **订单.zip · 需要字典　[选择字典]**。已确认具体 ID 才显示“需要字典 460805810，所选文件为 568023613”。问号解释“这是压缩时使用的辅助文件，可向发件人索取，或请对方重新打包”。选错文件原地纠正，重启后明确“请重新选择字典”。至少有一个可执行项时允许批次启动，结束时列出未启动项。对于旧记录、已更换的来源和不支持的范围，说明重新检查或返回选择的原因。

### 分批推进

| 顺序 | 范围 | 开始前固定的通过条件 |
| --- | --- | --- |
| A1 · 可开工 | 历史写入、旧数据解释、SQL 查询和前端原因对齐 | 复现的两条记录按需要字典、未分类、全部依次为 2/0/2。至少 650 条混合历史跨首末页及逆向翻页，含旧结构、具体分类与标记冲突、缺字段、其他失败和成功项。详情、筛选和统计口径一致 |
| A2 · 可开工 | 失败面板、历史、事件中心、执行快照和重启草稿共用输入要求 | 正确字典后整包三文件逐字节相同。失败重试、成功重做、退出重开都能重选。错误、取消、换源、错 ID、过大及无效文件不发布半份结果。已有文件保持原样，原包不删，无材料写入配置。其他普通任务继续运行 |
| A3 · 与 A2 一起验收 | 抽屉焦点、标题遮挡、必需输入和帮助 | 在 760×520、920×620、宽窗口检查首行和按钮，125% 字号、长路径、键盘、Esc、嵌套选择器与减弱动画均实看。合成截图外还需核对真实桌面 |
| B · 可开工 | 七种已有别名与格式校对 | 本批 14 份均能入队并解压。再核对大小写、后加 .txt、无关 .aes、错误输入、首末卷、跨入口与旧配置。源名称和默认输出名必须正确，缺工具仍有可解释的路径 |
| C · 先做验证 | 按动作查询能力、批量测试摘要、缺字典 ID 和精确选取 | 同包普通条目可读时仍可取出。只选 A 不要求 B，错配不扩大选择。无 ID、头部截断、可跳过帧、末卷启动、CRC 不符须分别验证，目录浏览不触发整包预读 |
| D · 限定原型 | 两个条目各用一份字典，再评估一个条目中途换字典 | 先复现第 2.4 节 8 格和两个字典同时提供的成功对照，再测冲突 ID、累积内存、帧数、取消、损坏与跨卷。保持原单文件 8 MiB 限制，另测并确定每任务总预算。无 ID、加密、方法 20、丢目录恢复、写入须另有样本和边界 |

**开发流程**　先写会在当前基线失败的最短用户用例，再改产品。每批依次审查代码和影响面、运行回归、检查最终磁盘与历史、记录证据、提交并推送。前端校验和 SQL 从同一张案例表读取期望，另保留独立工具与磁盘清单，避免只检查状态为成功。涉及 UI 时实际查看相关页面。对变更后的提交核对 [CI](../../.github/workflows/ci.yml) 的 Windows 回归和打包、升级报告，单列被跳过的检查。跨批次的旧测试和门槛保留。

**资源与兼容约束**　沿用[首轮目标](DESIGN_INTEGRATION_REVIEW_2026-12-27.md#23-我已暂停下载目录的工作流为什么还在用-cpu)的同机同构建 200/201 项对照，各至少 3 次、每次 90 秒，记录进程树 CPU、扫描次数、队列写入、补位时延和输出。另测空闲、最小化、托盘、多任务等待人工输入、连续预览、普通 ZIP 和大目录。等待输入时不新增轮询，不在刷新列表时读取整个包。实际选择文件、来源变化或用户点击重查时触发检查。未提供其他平台或物理 DPI 的兼容结论。

## 6. 实验边界与复现入口

- [桌面驱动](../scripts/test-roadmap-desktop.mjs)使用临时研究副本，实际 Windows 优化版 desktop-e2e 二进制和本地前端，独立应用数据、WebView2 与临时输出。记录保留 4 组共 6 次桌面进程，退出码均为 0，未留进程。首次添加用任务仓库，开始、补充、恢复与重做触发页面按钮。文件选择用测试桥提供，筛选触发页面 change 并与独立分页调用比对。目录、诊断和解码对照直接调用实际桌面命令。没有操作个人记录、系统注册或安装版。
- 在应用子目录执行 `python scripts/zip-zstd-dictionary-1106.py` 可校对仓库 ZIP。两条重启路径均从全新配置开始，每条路径内部复用同一配置。一次在选择字典并建草稿后退出，一次在解压完成后退出。参见第 2.1 节。别名对照的输入、哈希及输出比较结果见 `pairs`，目录也计入条目数。
- 双字典样本以 [prepare.c](../tests/fixtures/archives/zip-zstd-dictionary-1106/prepare.c) 的临时副本为起点，libzstd 1.5.7。保存首帧后，用相同文本、压缩等级 5、第二份训练字典 other.dict 生成 second.zst，C API 分别核验原文。S 为 [frames.bin](../tests/fixtures/archives/zip-zstd-skips-1105/frames.bin)，A、B 为 order.zst 和 second.zst。沿用 [Python 封包函数](../scripts/zip-zstd-dictionary-1106.py)的 ZIP 头、CRC 和目录布局。entries.zip 依次写入 A.txt 的 S+A 和 B.txt 的 S+B，各 96 字节原文。frames.zip 写入 AB.txt 的 S+A+S+B，原文重复两次。mixed.bin 保存同一帧串。按无、A、B、A+B 四种组合给 ruzstd 的 FrameDecoder 加载字典并执行 decode_all。样本哈希及结果见 `multi`。
- Chromium 使用项目 Vue 页面和模拟 IPC，五张截图均已查看。对话框焦点和几何数据来自页面，SQLite、文件输出及进程重启另由真实桌面验证。定向 Vitest 9 个文件 154 项通过，过滤条件在 `vitest.filters`。原有测试没有挡住上述场景。本轮未修改产品、原测试、版本号或发布物。
