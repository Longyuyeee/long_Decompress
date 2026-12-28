# 第六轮设计评审 · 同一份压缩包，用户交代的两件事能否分别完成

2026-12-27 · [候选 v1.10.6](https://github.com/Longyuyeee/long_Decompress/commit/8e1c10a60d64d5ae570c96fc0ffb4203d8bd3cb8) · [上轮评审](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_5.md) · [实测与 GitHub 采样](evidence/design-2026-12-27/round-6/observations.json)

**可以正式开发第一批修复，现状还不能封板。** 上轮建议先做字典重试。本轮发现更靠前的问题。普通 ZIP 在资源库已经排了一个局部任务，再从双栏整包解压，界面能显示完成，实际却少一个文件。建议先让每次请求有明确的范围和目标，随后把字典、缺卷、重做和格式别名接入。保留 Vue、Pinia、Tauri 和 Rust，现有队列足以逐步改造。本次只做研究，未更改产品、版本、验收标准和发布状态。

## 1. 最先修的用户场景

> 我只把报价留给财务，稍后再处理。现在要把整包解到右边发给客户。为什么显示完成，清单却不见了，财务那一项也没了？

1. 用两个文件创建普通 ZIP。将 `报价.txt` 和 `清单.txt` 放在 `发货.zip` 根目录。准备三个空目录「财务」「备用」「寄送」。
2. 在归档资源库搜索并勾选报价，取到「财务」，选合并到指定目录，确认加入队列，先不启动。
3. 在文件浏览器左栏定位同一个 ZIP，右栏切到「寄送」。右键 ZIP 选「解压到另一栏」。查看任务 ID、待办、历史和三个输出目录。
4. 对照空队列、先排两个不同目标并交换顺序、前一个任务执行中与已结束。再使用清单校验失败的样本重复。证据对应 `orders`、`repeat`、`batch`、`crc`、`failed`。

| 起始状态与操作 | Windows 实测 | 修复后必须看到 |
| --- | --- | --- |
| 无待办，整包到寄送 | 寄送/发货内两份内容均正确 | 保持直达，无需额外弹窗 |
| 财务只取报价，再整包到寄送 | 原任务 0 的目标被改写，保留所选报价并完成。寄送只有报价，财务空，原待办消失 | 两个独立任务。寄送两份正确，财务仍待执行，用户启动后财务只有报价 |
| 财务、备用各有一条取件，调换入队顺序 | 每次都取走排在前面的一条 | 原两条 ID、目标、范围、策略和待办状态保持不变 |
| 同源整包，先到财务再到寄送 | 间隔 0 ms 和 25 ms 时只有财务落盘，后者观测到正在解压。1600 ms 时首项已完成，两边都交付 | 分别在准备中、运行中、结束后发起，均能追踪第二次请求。时间是采样点，测试要等状态，不能靠延时解决 |
| 仅清单损坏，单独整包解压 | 7-Zip 报清单 CRC 错误。应用失败，目标无文件，未索要密码。历史显示「未分类 · 阶段未知 / Invalid checksum」 | 明确条目、解压校验阶段和处理建议。确认未加密且有 CRC 证据时提示「清单.txt 校验失败，请重新获取压缩包」 |
| 同一个损坏样本，只取完好报价 | 成功且字节相同 | 保留局部取件能力，不把未请求条目的完整测试加到每次读取前 |
| 损坏样本，报价待办后要求整包 | 只读报价，记录局部任务成功。整包请求没有独立结果 | 整包失败且不发布半份结果。报价待办仍独立可用 |

这里没有观察到坏数据被当成正确字节写出。实际执行范围先被缩小了，校验根本没读到清单。另一个独立问题是整包校验真正失败时原因不直观。只看到通用错误文字时应保留原文和不确定性，尤其要区分加密、读取中断、缺卷和已确认的内容损坏。

**代码路径**　[双栏操作](../src/components/file-manager/DualPaneFileManager.vue#L677) → [发起请求](../src/views/FileBrowserView.vue#L38) → [按源路径查重和取第一条待办](../src/views/DecompressView.vue#L258) → [覆盖目标并自动开始](../src/views/DecompressView.vue#L193)。运行中的源也在查重集合里，却没有 pending 项可以接收新请求。对照 [资源库](../src/stores/libraryRetrieval.ts#L58)、[资料对比](../src/stores/sourceComparison.ts) 和 [已有范围与策略比较](../src/utils/retrievalQueue.ts)。从 [ZIP 校验](../src-tauri/vendor/zip/src/crc32.rs#L41) 到 [历史分类](../src-tauri/src/commands/task_history.rs#L48) 和 [详情解释](../src/utils/taskFailure.ts#L54) 还要传递结构化的操作、条目和证据。

## 2. 其余入口会怎样改变用户的选择

### 2.1 批量执行与界面

- **解压**　两个待办只选一个，切到历史再返回仍选一个。但另一条独立的直接解压完成后，[启动逻辑清空整组勾选](../src/views/DecompressView.vue#L539)，按钮从「解压所选 1 项」变为「全部解压 2 项」。
- **压缩**　两个草稿只选甲，切到历史再返回已变为「全部压缩 2 项」。重选甲，另用双栏把第三个文件压到另一栏，回来仍变为全部。[页面缓存](../src/components/layouts/MainLayout.vue#L153)只保留解压页，[压缩勾选](../src/views/CompressionView.vue#L54)保存在页面本地。两组实验中，额外的两个待办都要再点一次主按钮才执行。三个 ZIP 分别用 7-Zip 独立读回，正文均与对应源文件一致。见 `batch`、`packctrl`。
- **可辨认性**　同一来源、相同局部范围、不同目标的两条记录，收起时连第二行都一样。窄窗大字下更难分。建议同名时把现有格式行换成「所选 1 项 → 财务」和「所选 1 项 → 备用」。末级同名就补最短可区分的父路径。完整目标可键盘聚焦查看并读出，其他行保持现密度。
- **选择规则**　保留初始无勾选时的便捷全部操作。把明确选择的 ID 放到当前会话的队列状态，路由切换不清空。后台仅移除自己启动的 ID。手选项全部失效时显示「所选任务已变化，重新选择」，不能自动退回全部。用户主动清除时才回到默认。按下开始时锁定本批 ID，准备过程中新增的任务不加入。复用 [按钮文案](../src/utils/taskScope.ts#L22) 和 [转换批次快照](../src/stores/archiveConversion.ts#L443) 的思路。

页面已逐张查看。压缩中心 [勾选一项](evidence/design-2026-12-27/round-6/selected.png) → [切页返回](evidence/design-2026-12-27/round-6/returned.png)。解压中心 [同名双目标](evidence/design-2026-12-27/round-6/twins.png) · [窄窗大字](evidence/design-2026-12-27/round-6/twins-small.png) · [展开首屏](evidence/design-2026-12-27/round-6/expanded.png)。截图为 Chromium 模拟 IPC，桌面落盘结果另见实测记录。

### 2.2 重做和来源变化

| 实测 | 设计取舍 |
| --- | --- |
| `repeat` 的资料库任务直接重做后出现「寄送/发货/发货/报价.txt」。`revision` 独立复核，打开同名子目录后，资料库记录的配置目录已含「发货」，子目录开关仍开启。普通任务保存的是父目录 | 分开保存请求的基础目录、子目录规则和实际交付位置。[成功回写](../src/composables/useTauriCommands.ts#L432) 后 [历史构造](../src/types/taskHistory.ts#L82) 又读了结果路径。重做使用执行前配置，打开位置使用结果。旧记录不确定时预览并允许修正，不能直接剥掉合法的同名目录。阅读器有相似分支，待复测 |
| `portion` 包内浏览只取报价到财务。历史「再次解压」明确提示不恢复局部选择，改到寄送后实际输出两份 | 属于已告知的功能限制。建议可重现时默认原范围，单独提供「改为整包」。不可重现时让用户重新选择或明确选整包。[包内选择](../src/views/ArchiveBrowserView.vue#L694) · [执行配置](../src/composables/useTauriCommands.ts#L370) · [当前提示](../src/components/tasks/HistoryExtractionDraft.vue#L144) |
| `revision` 入队后替换为同名、同长、同修改时间的有效 ZIP。普通任务读到了新内容，资源库拒绝过期选择且无输出 | 普通整包可以明确按启动时文件读取。局部范围、覆盖、删除来源和原地编辑须先核对绑定的来源。沿用 [索引版本](../src-tauri/src/services/archive_library.rs#L115) 与 [变化检测](../src-tauri/src/services/file_change.rs)，无法确认时要求复核。不要为每次展开或空闲状态增加整包哈希 |

### 2.3 分卷等待与重启

| 制作工具与卷型 | 暂时移走的卷 | 缺卷时先后请求财务和备用，补回后另发寄送 |
| --- | --- | --- |
| Bandizip 标准 ZIP | .z02 | 等待项只有财务。最后仅寄送三份正确，原等待项消失 |
| Bandizip 标准 ZIPX | .zx02 | 同上 |
| 7-Zip 分片 7Z | .7z.002 | 同上 |
| RAR 原生分卷 | .part2.rar | 同上 |

`disks` 四组均能发现缺卷。补齐后是用户另发了寄送指令，未观察到私自开始。普通打开复查保留财务为待办，重新指定同一目标能交付财务。`orders` 另测数字分片 ZIP 缺尾、补回和再次指定目标。两种 ZIP 需要分别保留测试。

`reopen` 通过[事件中心](../src/components/layouts/EventCenter.vue#L62)复查，标准 ZIP 默认只转待办，7Z 主动勾选后才执行，均符合预期。另一组缺卷 ZIP 勾选后未补齐就退出。重开同一配置，恢复了普通待办，缺卷组未恢复，补齐也未自动执行。

[等待列表](../src/stores/waitingVolumes.ts#L43)按卷组记录一份状态，[重新导入](../src/views/DecompressView.vue#L337) 与 [草稿持久化](../src/stores/pendingDrafts.ts#L96) 的生命周期不同。建议一组只检测一次，在组下保存多个独立请求。每个请求可分别取消、复核或变成待办。重启只恢复待确认信息，不恢复自动执行和回收源文件授权。保留稳定性复查，避免新增空闲轮询。

### 2.4 转换与调整参数

[系统菜单](../src-tauri/src/system_integration/context_menu.rs#L202) 提供两种操作。[转换草稿](../src/stores/archiveConversion.ts#L124) 的 [查重](../src/stores/archiveConversion.ts#L169) 对它们没有充分区分。通过应用的 `openFromExplorer` 发起请求，隐藏面板再对同一路径切换操作。先转格式后调参数，面板请求已变，但行仍保留第一次的 7Z。反过来仍为 ZIP。换一个同名来源会累加选择。最后按钮明确显示四项，点击后四个产物均可由 7-Zip 读回，实际格式也沿用了先前的行。见 `convert`、[切换后面板](evidence/design-2026-12-27/round-6/change.png)、[新来源加入后](evidence/design-2026-12-27/round-6/second.png)。

建议按「来源 + 操作」保留草稿。外部新请求默认定位本次项，已有编辑保留，用户可显式加入本批。执行前显示实际格式和数量。不能把转换、重新加密、重新分卷或增量更新互相替代。本轮只验证了未加密 ZIP 的两种操作。

## 3. 竞品与高星方案带来的取舍

GitHub 采样于 2026-12-27 21:24 至 21:30（UTC+8）。对 file-manager、archiver、compression、design-system、job-queue、accessibility 分别按总星数降序取前 12，排除归档仓库和 fork。保留了未人工筛选的返回顺序、补充仓库及链接，见 [github 字段](evidence/design-2026-12-27/round-6/observations.json)。标签有网页归档、AI、学习资料等混入。下表选有可比交互的项目，星数表示累计关注度，不能推断近期增速、性能或适合直接引入。

| 方向 | 采样与设计来源 | 在 Long 解压中采用的做法 |
| --- | --- | --- |
| 文件管理 | 文件管理主题前三为 [Files](https://github.com/files-community/Files) 47,563、[Yazi](https://github.com/sxyazi/yazi) 44,338、[Spacedrive](https://github.com/spacedriveapp/spacedrive) 39,973。[Files 双栏](https://www.files.community/docs/features/dual-pane) 和 [状态中心](https://files.community/docs/customize-settings/appearance) | 用户从哪一栏操作，就在那一刻固定另一栏目录。将焦点留给用户的工作区，只有待操作或冲突时突出状态 |
| 归档 | [NanaZip](https://github.com/M2Team/NanaZip) 17,160、[PeaZip](https://github.com/peazip/PeaZip) 8,349、[Keka](https://github.com/aonez/Keka) 7,842、[7-Zip-zstd](https://github.com/mcmilk/7-Zip-zstd) 7,691。[PeaZip 帮助](https://peazip.github.io/peazip-help.html)与 [Bandizip 参数](https://www.bandisoft.com/bandizip/help/parameter/) | 目标、范围、同名策略各自独立。借鉴常用目标和输出自动改名。用外部工具实际生成并读回样本，格式能力按动作验证 |
| 批量交互 | [Material UI](https://github.com/mui/material-ui) 99,595、[daisyUI](https://github.com/saadeghi/daisyui) 43,284、[Chakra UI](https://github.com/chakra-ui/chakra-ui) 40,842。具体参照 [MUI X](https://github.com/mui/mui-x) 5,895 的[跨页选择](https://mui.com/x/react-data-grid/row-selection/)、[React Spectrum](https://github.com/adobe/react-spectrum) 16,180 的[全部与指定 ID](https://react-spectrum.adobe.com/react-aria/selection.html)、[Carbon](https://github.com/carbon-design-system/carbon) 9,722 的[批量工具栏](https://carbondesignsystem.com/components/data-table/usage/) | 借用选择语义。主按钮跟随明确选项，列表重绘或离开页面不能扩选。于现有 Vue 组件内实现，不重做视觉系统 |
| 队列 | [Bull](https://github.com/OptimalBits/bull) 16,262 与 [BullMQ](https://github.com/taskforcesh/bullmq) 9,705 分开计数。参考 BullMQ [去重](https://docs.bullmq.io/guide/jobs/deduplication) 和 [重试](https://docs.bullmq.io/patterns/idempotent-jobs) | 同一请求被重复投递可识别，另一个目标照常排队。重试只处理未完成步骤。无需引入 Redis |
| 恢复和交付 | [restic](https://github.com/restic/restic) 38,264 的[范围恢复](https://restic.readthedocs.io/en/stable/050_restore.html)与 [rclone](https://github.com/rclone/rclone) 61,992 的[指定目标与差异报告](https://rclone.org/commands/rclone_copyto/) | 独立记录请求范围和交付结果。测试对照预期文件、实际字节、跳过项及不应被修改的目标 |

商业及桌面软件最值得借鉴的三条细节如下。

- [Directory Opus](https://docs.dopus.com/doku.php?id=file_operations:copying_moving_and_deleting_files:copy_queues) 将争用资源的工作排队串行。多个任务可以共享调度顺序，仍各有结果。避免为了解决双目标丢失而强制并发。
- [WinSCP 队列](https://winscp.net/eng/docs/ui_queue) 以一次操作为一行，列出来源和去向，区分等待用户处理及正在执行。用现成事件中心承接缺卷、缺字典和冲突，用户可以继续其他工作。
- [Windows 文件操作](https://learn.microsoft.com/en-us/windows/win32/api/shobjidl_core/nf-shobjidl_core-ifileoperation-getanyoperationsaborted) 在调用成功后仍提供独立判断是否中止的接口。借鉴其结果语义，区分全部交付、按策略跳过、用户取消和失败。没有要求切换现有 Rust 引擎。

## 4. 推荐的实现边界

| 需要回答的问题 | 规则 |
| --- | --- |
| 同一份数据吗 | 规范来源或卷组仅用于共用检测、读取协调和写锁。需要固定版本的操作还须验证来源版本、快照、卷成员。不能只凭同名、大小和时间判断 |
| 是同一次操作吗 | 一次用户发起分配一个请求 ID，转交重发保留它。手动草稿、主动执行和后台自动化各自有来源。不同请求即使同源也不改写对方。若入口没有稳定 ID，不凭时间窗口丢弃请求 |
| 用户要做什么 | 明确整包、指定项、规则或快照。记录动作、基础目录、子目录、同名、编码、目录结构、源文件保留策略和必要输入类型。空的局部选择应停下重选。不能将密码、字典内容和敏感路径用作去重键或日志 |
| 怎样执行 | 排队前确定请求范围，开始前冻结本批 ID 和有效配置。任务在等待期间发生变化时重新核对。目标冲突沿用已有选择。重复的待办可提示定位旧任务或另建，不能直接把旧手动待办自动启动 |
| 怎样结束 | 区分请求、实际运行、已交付结果。让执行层按范围报告成功、跳过和失败，保留实际路径与最具体的原因。整包不能拿局部任务的成功结案。重做新建一次请求，继承可恢复的设置并复核必要输入 |

### 空闲占用的兼容边界

[后台活动判断](../src/App.vue#L168) 已将待办与暂停排除出持续渲染条件。[工作流](../src/stores/workflowAutomation.ts#L14) 按需启动两秒计时器，[监控草稿](../src/App.vue#L480) 依赖事件和每分钟一次的补查，监听失败时缩短为 1.5 秒。应保持这三者分工。新等待状态优先复用现有事件或用户点复查，不能仅因有等待项就持续渲染、扫盘或把整组历史再读一遍。

跟同一台机器、同一构建配置的基线比较空队列、只有手动待办、缺卷等待、启用监控和最小化到托盘。分别记录主进程与 WebView2 子进程树 CPU 时间、内存、唤醒和文件访问，同时验证收到新文件仍能及时入队。上述为代码核对和建议复测，本轮未量化性能变化。

## 5. 17 组系统的接入判断

按第五轮分组覆盖现有功能。**共用的是本次操作、来源、范围、目标和结果的表达方式。** 直接接入表示已有任务入口可先接，适配表示仍由原模块解释其业务，旁路表示只消费状态或负责兼容。表中明确每组的证据边界，不代表全系统已跑通。

| 系统 | 接入方式与现有依据 | 还需验证的兼容行为 |
| --- | --- | --- |
| 解压、拖放、嵌套、补卷 | 直接接入。[解压中心](../src/views/DecompressView.vue) 和等待项实测 | 同包多目标、整包与局部、首末卷、目录拖入、嵌套同名、准备中与运行中分别提交 |
| 压缩、配置组 | 直接接入。[压缩队列](../src/stores/compression.ts) 切页与第三项实测 | 配置组切换不改变手选集。密码、分卷、校验和删除源仅约束当前任务，执行前复核 |
| 转换、编辑、ZPAQ | 适配。转换已测，[编辑](../src/stores/zipEdit.ts)和快照待测 | 区分另存、重配、原地写入与版本追加。写入互斥，失败保留旧版本，不自动重放更新 |
| 图片、视频、PDF | 适配。[特殊压缩](../src/views/SpecialCompressionView.vue)与 [PDF 工作区](../src/stores/pdfWorkspace.ts)，本轮未跑 | 保留编码器、页码与格式各自校验，批量取消只影响本批，预览与正式输出分开 |
| 文件双栏、包内浏览、阅读 | 直接接入双栏和包内选择，均实测。[阅读器](../src/stores/archiveReading.ts)待测 | 换栏、换目录不能改写已发起请求。阅读器检查子目录重复、局部重做、临时预览清理 |
| 资料对比 | 适配并复用 [现有比较](../src/stores/sourceComparison.ts)，本轮代码对照 | 保留左右来源、比较时版本和差异范围。对调后不沿用旧方向 |
| 工作流、定时、交付 | 适配。[工作流](../src/stores/workflows.ts)与 [自动化](../src/stores/workflowAutomation.ts)，本轮未跑 | 计划单次运行与重复通知分开。重试不重复交付。旧规则变化、漏触发与手动运行分别验证 |
| 归档资源库 | 直接接入。[取件](../src/stores/libraryRetrieval.ts)与等长换包实测 | 沿用版本和范围判断。跨入口不能抢占待办，索引过期允许刷新重选 |
| 完整性、诊断与修复 | 适配。普通解压 CRC 实测，[诊断](../src/views/DiagnosticView.vue)与 [校验工具](../src/views/FileIntegrityView.vue)待测 | 能列目录、选项可读和整包通过分开。损坏、缺卷、缺字典和未知原因不得互相替代，修复结果独立校验 |
| 密码保险箱、关联、备份 | 旁路。[密码管理](../src/stores/password.ts)未做真实数据测试 | 仅关联本次需要输入的状态。取消和换源后不串用材料。还原配置不能恢复执行授权 |
| 历史、事件中心、任务监控 | 直接接入。[历史](../src/views/HistoryView.vue)与事件中心实测 | 当次范围、最终原因、交付目录、重做输入一致。多项失败和部分交付可分别定位 |
| 设置、语言、主题、快捷键 | 旁路。[设置](../src/views/SettingsView.vue)，只观察中文页面与局部大字场景 | 当前显示与实际设置一致。深浅色、中英文、键盘和系统缩放另测。停止动画不应影响执行 |
| 内置与外部引擎、格式 | 适配。[引擎](../src-tauri/src/services/archive_engine.rs)和 [分卷检测](../src-tauri/src/services/split_archive_detector.rs)，有限样本实测 | 保留按方法、加密、卷型与外部工具可用性判断。缺工具、首尾受损、字典与别名继续按原矩阵验 |
| 调度、进度、输出与回滚 | 直接接入。[执行服务](../src-tauri/src/services/compression_service.rs)，测过交叉提交与校验失败 | 同目标争用、磁盘满、取消、部分发布和回滚失败独立测。空闲 CPU 和满队列基线须重跑，不预设收益 |
| SQLite、配置与草稿 | 适配。[历史结构](../src/types/taskHistory.ts)与 [恢复](../src/stores/pendingDrafts.ts)实测 | 新字段可选，旧记录信息不足时复核。升级、降级、分页、强退和异常关机另验 |
| Windows 入口、监控、托盘 | 适配。[系统集成](../src-tauri/src/system_integration/)只测应用接收端 | 真资源管理器菜单、拖放、二次启动转交、目录监控和托盘恢复各测一次，确认同一投递不会执行两次 |
| 安装、升级、卸载、更新 | 旁路。[更新](../src/stores/update.ts)，本轮未安装 | 从公开版升级，核对旧配置、历史、草稿、菜单及卸载后保留策略。延续 Windows N 暂不保证支持的决定 |

## 6. 可以开工的顺序和完成条件

| 顺序 | 工作范围 | 可观察的完成条件 |
| --- | --- | --- |
| 1 · 先写失败回归，再修入队 | 解压中心、双栏、资源库和应用接收端 | 第 1 节所有对照通过。健康包整包到寄送交付 2 份，原取件仍待办，主动开始后财务 1 份。坏包整包有独立失败，目标空，原取件仍能完成。相同请求重投仅执行一次，不同请求不串用设置 |
| 2 · 选择范围 | 压缩与解压的批次、切页、同名辨识 | 手选 1 项在切页和后台第三项结束后仍为 1，点击只处理该项。任务失效不能变成全部。两个同名任务在收起、窄窗大字、键盘下均能区分 |
| 3 · 历史与重试 | 实际位置、原始设置、CRC 证据及上轮 A1 至 A3 字典工作 | 不增加第二层同名目录，局部重做可明确选择。校验错误有最终原因。保留第五轮字典筛选 2/0/2、650 条混合历史和跨重启重选等全部用例 |
| 4 · 等待与恢复 | 分卷的共享检测和独立请求 | 四类三卷与数字 ZIP 分别验。财务、备用逐项保留，寄送另行执行。重启能复核待办，不自动执行或删源。原来的稳定性和缺尾检查仍通过 |
| 5 · 转换与格式入口 | 操作区分、两次打开、上轮 B 的七对别名 | 两种顺序分别确认行、实际格式和交付范围。原草稿编辑保留。14 份格式对照全部入队且解出正确内容，无关后缀不误收 |
| 6 · 逐模块扩展 | 按第 5 节补接工作流、编辑、阅读和其他系统。同上轮 C、D 先验证按动作查询和多字典原型 | 独立证明各模块适用的选择、取消、恢复和交付行为。多字典仍需原有内存、冲突、分帧与跨卷边界，用本轮普通 ZIP 结果不能宣称完成 |

每步先保存可失败的最小样本及期望清单，再改代码。验证时同时查按钮范围、任务 ID、历史、目的地和不该变化的源与其他目录。用状态同步覆盖先后顺序。UI 改动实看 760×520、920×620、宽窗、长路径和 125% 缩放。按现有流程复审差异、测试和推送，再进下一步。封板仍须全量回归、真实 Windows 入口、候选安装升级与既有性能检查。本表不替代既有验收。

## 7. 复核方法与限制

- Windows 上基于 [桌面脚本](../scripts/test-roadmap-desktop.mjs) 创建临时探针，以优化构建和已构建前端运行隔离 WebView2。11 组实验，含两次重开，共 13 个进程。进程正常退出只证明取证结束。使用合成文件、独立配置和输出目录，未触及用户的历史、密码库或安装目录。实测 JSON 保留可核对的观察和哈希，临时脚本、绝对路径和原始日志不入库。
- 部分起点由 Pinia 或应用上下文请求建立，目录选择用测试桥。资源库取件、双栏菜单、历史重做、事件中心等通过应用页面触发，执行经真实 IPC、Rust、SQLite 与文件系统。转换入口直接调用应用 store，不代表验证过 Windows 注册表、安装包或原生菜单。七张页面截图另由 Chromium 模拟 IPC 取得，窄窗用根字号 125%，不能替代系统 DPI。
- 7-Zip 26.04 以 ZIP 存储模式 `-mx=0` 打包两个无换行 ASCII 正文 `price` 与 `all`。损坏组仅把清单正文改成 `All`，保留原校验值。用 `7z t` 验证坏包返回 2 且命中清单，好包返回 0。换包组改为 `later` 并更新两处 CRC，两个均可测试通过，保持 362 字节与相同修改时间。三卷组另加入 172123 字节的图纸，按 65536 字节分卷，工具为 Bandizip 7.38、7-Zip 26.04 和 RAR 7.11。
- [记录](evidence/design-2026-12-27/round-6/observations.json) 中每组的 obs 是应用状态与历史，disk 为三个目标目录的相对文件名和内容比对，exact 表示文件 SHA-256 与对应样本相同，其他值为实测 SHA-256。check 为独立工具对照。转换写到来源旁，故看 check 和实际输出行。batch 中「独立」为空白保留目录，不计入结论。「重选」涉及同目标冲突，未用于推断执行时序。表单加载中的「正在更新」不作最终预览判断。
- 定向 Vitest 命中 10 个文件、331 项通过。它们没有阻止跨入口错误出现，后续应把本轮复现固化为回归，不能以通过数替代交付检查。复跑命令如下。

```powershell
node node_modules/vitest/vitest.mjs run DecompressView.test CompressionView.test DualPaneFileManager.test retrievalQueue.test waitingVolumes.test pendingDrafts.test HistoryExtractionDraft.test libraryRetrieval.test archiveSource.test contextActions.test taskHistory.test ArchiveBrowserView.test
```
