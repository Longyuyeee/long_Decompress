# 第七轮设计评审 · 用户改过文件以后，软件还能判断哪些原件可以清理吗

2026-12-27 · [v1.10.6 候选 8e1c10a6](https://github.com/Longyuyeee/long_Decompress/pull/381) · [上轮评审](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_6.md) · [隔离实测](evidence/design-2026-12-27/round-7/observations.json) · [GitHub 采样](evidence/design-2026-12-27/round-7/github.json)

**第一批修复可以正式开发，当前候选不建议封板。** 上轮已验证，同一来源的两次请求会串用范围。本轮看到另一种错误，同一路径上两次保存的文件会被当作同一个版本处理。先保护最新原件，再修第六轮的整包与局部取件问题。两项都应在继续扩展格式前完成。

**临时使用建议**　处理仍可能修改的文件，关闭压缩中心的「完成后删除源文件」和解压中心的「解压后移入系统回收站」。恢复旧草稿时再看一次。遇到同名文件优先保留两份，核对实际文件后再手动清理。默认普通新任务未主动打开清理时未复现删源。下述实测仅针对隔离候选，未验证公开版是否受影响，也没有证据表明用户的真实资料已受损。

## 1. 三项优先修复的发现

### 1.1 压缩期间保存了一次，新版文件可能被直接删除

> 我把报价和附件一起打包，勾了完成后删除源文件。压缩快结束时我又保存了报价。为什么压缩包里只有旧版，刚保存的那份也找不到了？

用同一组 13 字节报价和 64 MiB 测试附件创建 ZIP。收到真实 Verifying 事件时模拟保存，记录源文件已经改变、最终 ZIP 尚未出现。再用 7-Zip 独立测试产物并读回报价。详见 `packrun` 和 `equal`。

| 用户操作 | ZIP 内容 | 源目录的实际结果 |
| --- | --- | --- |
| 保留来源，校验期间写入更长的新版 | 测试通过，旧报价 | 新版报价和附件均保留 |
| 勾删除，校验期间写入更长的新版 | 测试通过，旧报价 | 新版报价与附件均消失 |
| 勾删除，改成等长的另一份报价 | 测试通过，旧报价 | 新版报价与附件均消失 |
| 勾删除，不修改来源 | 测试通过，旧报价 | 本次指定来源清理，符合选择 |
| 勾删除，另存不同文件名 | 测试通过，旧报价 | 新文件保留，原指定来源清理 |
| 勾删除，开始压缩后点停止 | 未发布，目标目录无文件 | 两份来源保留，历史为取消。但本次历史仍有 49 B 输出指标与节省比例 |

[界面](../src/components/compression/CompressionSettingsPanel.vue#L622) 勾选删除后强制完整性校验。[压缩执行](../src-tauri/src/services/compression_service.rs#L1359) 确实先校验并发布。随后 [清理列表](../src-tauri/src/services/compression_service.rs#L1222) 按当前路径重新定位文件，排除产物自身后[直接删除](../src-tauri/src/services/compression_service.rs#L1253)。本轮两个变更样本都验证了归档内仍是旧字节。**产物可读和此刻源文件的内容已收进包里，是两件要分别证明的事。** 这里使用文件删除接口，不能向用户承诺从系统回收站恢复。

建议先在现有流程加保留条件。对主动启用清理的任务，将实际读取的文件版本和归档条目关联，完成校验后再核对整组来源。发现任一项变化、缺失、替换、无法判断或仍有其他任务依赖时，先保留整组，显示「压缩包已生成，报价已更新，源文件已保留」。允许用户用新版本重新打包。已经生成的有效 ZIP 仍可打开。

### 1.2 解压时选择跳过，原包仍会被回收

[现有提示](../src/i18n/index.ts#L369) 承诺仅完整解压成功后才回收。用 ZIP 中的「报价.txt」5 B、「清单.txt」3 B，对照内容不同的已有同名文件。见 `receipt`。

| 冲突策略与清理设置 | 目标目录 | 日志和原包 |
| --- | --- | --- |
| 首次解压，无冲突，不回收 | 两份新文件 | 完成 8 B，原包保留 |
| 预设跳过并打开回收 | 两份旧文件未变 | 开始前拒绝，说明不允许该组合，原包保留 |
| 先询问，在弹窗跳过一项或全部跳过，关闭回收 | 部分跳过时只新增清单，全部跳过时未新增 | 分别完成 3 B、0 B，原包保留 |
| 先询问，勾应用到后续冲突，跳过两份，打开回收 | 仍是两份旧文件 | 完成 0 B，原包离开源目录，显示已移入系统回收站 |
| 先询问，只跳过已有报价，打开回收 | 旧报价和新清单 | 完成 3 B，原包也移入回收站 |
| 两份均保留副本，或明确覆盖，关闭回收 | 各得到两份新内容 | 完成 8 B，原包保留 |

[预检](../src-tauri/src/services/compression_service.rs#L2215) 和 [现有测试](../src-tauri/src/services/compression_service.rs#L5081) 覆盖的是启动时已知的跳过。弹窗选择靠[后续决定](../src-tauri/src/services/compression_service.rs#L482)传入。[冲突提交](../src-tauri/src/services/extraction_transaction.rs#L855) 跳过文件后只累计字节数，[完成处理](../src-tauri/src/services/compression_service.rs#L399) 仍按初始开关回收。保留现有预检。在最终处理前增加真实写入、跳过、失败和未知数量判断。即使跳过文件与归档恰巧同名同长，也不能推断已经交付。

### 1.3 等待用户决定期间，原包已被替换

`race` 在同名弹窗出现后将原路径更新成另一份有效 ZIP，清单正文从 `all` 改成 `revised-list`。用户选择自动重命名。关闭回收时，旧暂存结果发布，新 ZIP 仍在。开启回收时，发布的仍是旧清单，但被回收的是刚换到该路径的 ZIP。程序报告移入回收站，未在回收站内进一步操作。

[解压时有来源检查](../src-tauri/src/services/compression_service.rs#L2904)。进入等待后，[暂存任务](../src-tauri/src/services/compression_service.rs#L151) 保存路径、选项和已知目标的状态，未带入相同的来源版本证据。[回收前](../src-tauri/src/services/compression_service.rs#L2203) 又从现有路径识别卷组。分卷换包是待测风险，不能直接从单卷结果断言所有卷型都会回收错误。

建议保留原始卷清单和每卷版本，等待结束与清理前分别核对。来源改变就保留新包，提供「重新读取新版」或「仅保留已解出的旧版」。永远不能把重新发现的卷直接追加到旧任务的清理列表。

## 2. 冲突、取消与重启的实际体验

| 用户动作 | 观察 | 下一版应做到 |
| --- | --- | --- |
| 弹窗期间编辑已有目标，随后选覆盖 | `race` 重新询问，编辑结果未被覆盖，再选保留两份可完成 | 保留这条正确路径，重问时只作废发生变化的决定 |
| 只有报价冲突，等待期间另一个程序放入清单，不勾「应用后续」 | `only` 选覆盖报价后要求处理清单，选重命名清单后又问报价，再次选重命名又问清单。前三次没有写入，最后勾选应用后续才以全部重命名完成 | 已确认且目标未变化的逐项决定跨轮次保留，仍按最初要求覆盖报价、重命名清单。用户无需为退出循环扩大授权 |
| 相同场景，勾选应用后续并覆盖 | `extra` 连新出现的清单也覆盖。现有文案包含后续冲突 | 这是设计取舍。建议覆盖只作用于本轮展示过的集合，遇到新出现或已变化目标再确认，明确显示适用数量 |
| 原本就有两项，逐项选跳过和保留两份 | `race` 原有文件不变，新增清单副本 | 保留单轮正常行为。[前端收集决定](../src/views/DecompressView.vue#L702) 在重新询问时清空，[后端](../src-tauri/src/services/compression_service.rs#L486) 每次从本次请求构造选择表，需一起改 |
| 关闭冲突弹窗，再点击全部解压 | 可见 Chromium 页面中，仍显示等待中，按钮写全部解压 1 项。点击后未重新出现弹窗，任务仍有两项冲突 | [开始逻辑](../src/views/DecompressView.vue#L523) 已排除冲突项。主按钮计数也须排除。任务行改为「待处理 2 个同名文件 · 继续选择」，事件中心可定位。关闭等于稍后决定 |
| 中止正在等冲突的任务 | `cancelwait` 直接调用任务 store 返回取消成功，原目标未变，暂存仍在。显式调用原生取消后暂存消失。先调用原生取消的对照也能清掉暂存 | [普通待办取消](../src/stores/task.ts#L425) 和 [原生释放](../src-tauri/src/commands/compression.rs#L1234) 需接通。取消、移除和清空时等后端答复，再更新状态。此处测试的是接口能力，未声称当前弹窗有取消按钮 |
| 未决定冲突就退出，重开并恢复，关掉回收后重新执行 | `stay` 恢复普通待办，原回收开关仍为开。第一次重开有一份暂存，第二次进入冲突有两份，完成后旧暂存仍在 | 记录暂存归属和状态。启动只复核本应用登记的未结事务，明确取消后可清理。回滚不完整的恢复目录保留并提示，禁止按目录前缀全盘清扫 |
| 两个新草稿打开删除和回收，尚未执行就退出 | `recover` 经事件中心恢复两项，两个清理选项仍为开。没有自动启动 | 将偏好和这次清理决定分开。建议跨重启恢复的这两类草稿先保留原件，启动前让用户重新勾选。沿用 [历史压缩重试](../src/utils/compressionRetry.ts#L25) 的保护 |

页面核对　[默认尺寸](evidence/design-2026-12-27/round-7/conflict.png) · [760×520 大字](evidence/design-2026-12-27/round-7/compact.png) · [关闭之后](evidence/design-2026-12-27/round-7/dismiss.png) · [点击全部后](evidence/design-2026-12-27/round-7/again.png)。三种操作均能看见。窄窗保持左右文件信息，不另加整段解释。勾选回收时可把「跳过」的提示换为「保留已有文件和原包」。桌面隔离进程在后台存在离场动画停留，关闭后可见性结论采用Chromium 交互对照。真实 Windows 前台的键盘、焦点和关闭行为须复测。

## 3. 怎样才算这次任务完成

- **输出完整性**　`extra` 合法零字节文件确实创建成功，`receipt` 两份全跳过则没有新文件，两者日志均为 0 B。按文件数、目录数和跳过数区分，不能用字节数是否大于零代替。保留只选空目录的用例。
- **处理量与交付量**　全跳过的样本中，日志是 0 B，SQLite 的 processedBytes / totalBytes 为 3 / 8。部分跳过时实际新增 3 B，历史页行显示 8 B。[进度监听](../src/stores/task.ts#L257) 有意忽略部分零值，[列表](../src/views/HistoryView.vue#L379) 和 [统计](../src/views/HistoryView.vue#L132) 取两者较大值。可保留处理量，但另列本次实际写入。取消后无最终文件的中间写入量不得计入节省比例。[压缩历史](../src/types/taskHistory.ts#L64) 已对分卷有类似判断。
- **等待和失败**　冲突解决成功后，`extra` 的 historyLog 页面仍显示「最终失败原因」及 File conflict requires resolution，随后又显示解压完成。此时没有独立的失败详情卡。[命令](../src-tauri/src/commands/compression.rs#L196) 对错误统一写终态日志，前端把同一信号当等待。改用明确的等待结果，旧记录按实际状态解释。真实损坏仍要写明最终失败原因。
- **跨格式**　`formats` 用普通 7Z、三卷 7Z、标准三卷 ZIP、ZIPX 和原生三卷 RAR，目标预置两份旧文件，在弹窗对冲突全部跳过。五组均保留两份旧内容，写入 172123 字节图纸，三项合计 172131 字节。源文件与所有卷哈希不变。仅测了关闭回收的路径，没有把 ZIP 的回收结果扩大到其他格式。
- **保留正确的行为**　现有桌面用例 nested、retained、cancel 均通过。外层已交付但有内层未展开时有警告，取消后保留已发布的子包。新增结果要保留这种区分。

建议用最小增量改动衔接现有系统。

| 时间点 | 执行层要提供的事实 | 用户看到的结果示例 |
| --- | --- | --- |
| 开始 | 请求 ID、执行 ID、来源版本、明确范围、基础目录、清理选择。多卷绑定原成员清单 | 整包 → 寄送，保留原包 |
| 遇到冲突 | 归属任务、目标版本、已确认范围、剩余项、暂存归属 | 待处理 2 个同名文件 · 继续选择 |
| 提交结束 | 新建、覆盖、改名、跳过、失败、实际发布字节和目标。大批量只显示汇总，按需查看异常和改名去向 | 已写入 1 项，跳过 1 项，原包已保留 |
| 清理前 | 仅本次明确启用、范围完整、验证完成、无未决项、来源与实际读到的版本一致、无其他依赖才允许清理 | 报价已更新，源文件已保留 |
| 清理后 | 分开记录保留、已回收、已删除、失败和待核实。清理失败不能再执行整次压缩 | 已生成压缩包，2 个源文件未清理 |
| 重启 | 写入前、已发布待核对、确认结束及回滚不完整可区分。重开不盲目重做写入或删除 | 上次处理已中断，查看已生成文件 |

优先扩展 [事务返回值](../src-tauri/src/services/extraction_transaction.rs#L920)，给普通解压增加结果摘要。沿用 [资料对比已有的最终输出字节](../src/composables/useTauriCommands.ts#L434) 和 [嵌套结果](../src/composables/useTauriCommands.ts#L272)。旧命令返回路径和旧 SQLite 记录仍可读，缺少明细标为未知。普通小任务不要求额外全盘扫描。大目录按需记异常，不将全部成员名、密码或字典材料写入日志。

建议在源文件实际打开时获取身份和变化信息，可复用 [已有变化标记](../src-tauri/src/services/file_change.rs)。标记只能辅助判断，不能单独作为同一版本的保证。针对启用删除的任务，研究在读取时同步记录内容校验，确认清理时用同一文件句柄或等效机制避免核对后被再次替换。外部引擎、网络盘或云盘不能可靠证明时保留来源，允许用户另行处理。保留现有回滚逻辑，不新增常驻扫描器。若未来提供「撤销」，应限定在仍能核对原件和副本的动作，未经验证不承诺通用撤销。

## 4. 哪些方案值得参考

[GitHub 检索原始分组](evidence/design-2026-12-27/round-7/github.json) 于 2026-12-27 采集。对六个主题各取累计星数前 12，补充相关仓库和 Vue 组件样本。另按创建日期 2025-12-28 至 2026-12-27，对五个主题各取前 6。排除 fork 和已归档仓库。以下为相关项目选样，创建日期限制仅说明项目年龄，不代表过去一年净增星数。设计资料、网页保存工具与桌面归档器分开判断。

| 方向与实测星数 | 可借鉴的设计 | 在此项目的取舍 |
| --- | --- | --- |
| 近一年文件管理主题前两名 [Arke](https://github.com/Koimsurai/Arke) 28,443、[rustyfiles](https://github.com/gelenmedya/rustyfiles) 24,010 | 前者强调逐项暂停、撤销与重做，后者把文件操作移出窗口线程，用双栏和目录方式浏览归档 | 冲突只阻塞归属任务，其他任务按原有资源限制运行。先做可继续、可取消、可核对，暂不更换渲染栈或采纳自报跑分 |
| 近一年设计系统主题 [awesome-design-md](https://github.com/VoltAgent/awesome-design-md) 147,083。成熟组件 [Material UI](https://github.com/mui/material-ui) 99,596、[Fluent UI](https://github.com/microsoft/fluentui) 20,493 | 将设计规则写成可审阅文档。[Windows 对话框指南](https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/dialogs-and-flyouts/dialogs) 建议提供安全退出动作 | 固定一套中文动词和对应后果。保留紧凑弹窗和问号帮助，关键的原件去向直接显示。统一关闭、取消和稍后处理的含义 |
| [Syncthing](https://github.com/syncthing/syncthing) 92,222、[restic](https://github.com/restic/restic) 38,264 | [冲突副本](https://docs.syncthing.net/users/syncing.html)、[按范围与覆盖策略恢复](https://restic.readthedocs.io/en/stable/050_restore.html) | 保留不同版本并说明各自来源。只有能核实时才恢复旧选择，不能按同名或字节数合并 |
| [XState](https://github.com/statelyai/xstate) 30,704、[fast-check](https://github.com/dubzzz/fast-check) 5,497 | [按状态生成路径](https://stately.ai/docs/xstate/v6/model-based-testing) 与 [按操作序列缩小失败样本](https://fast-check.dev/docs/guides/model-based-testing/) | 把待办、已暂存、待确认、发布和清理分开测试。先用已有 Rust 和 Vitest 参数化表，无需引入状态机依赖 |
| [Playwright](https://github.com/microsoft/playwright) 103,583、[Cypress](https://github.com/cypress-io/cypress) 51,121 | [Playwright 条件断言](https://playwright.dev/docs/test-assertions) | 以出现具体弹窗、完成交付和重新读到历史为同步点。不能只等固定时长或只检查按钮可见 |
| [NanaZip](https://github.com/M2Team/NanaZip) 17,163、[PeaZip](https://github.com/peazip/PeaZip) 8,349、[Keka](https://github.com/aonez/Keka) 7,842 | 桌面归档器的可比样本。archiver 标签还混有网页归档类项目 | 不用项目星数代替格式兼容。每项能力按读、写、测试、密码、卷组与中断行为单独说明 |

**同机软件对照**　用相同两个文件和两种目标状态，实际运行 [7-Zip 的四种策略](https://7-zip.opensource.jp/chm/cmdline/switches/overwrite.htm) 与 [Bandizip 的三种策略](https://www.bandisoft.com/bandizip/help/parameter/)，共 14 组。两个工具的跳过模式在两项都已存在时均返回 0，已有内容不变。保留两份时 7-Zip 26.04 新文件名为「报价_1.txt」，Bandizip 7.38 为「报价 (2).txt」，本软件为「报价 (1).txt」。7-Zip 还支持改名旧文件。优先展示实际落盘文件名，保留本产品现有命名方式。对照没有打开删源，不能由此推断它们的删源行为。

**其他桌面参考**　[Directory Opus 无人值守模式](https://docs.dopus.com/doku.php?id=file_operations:copying_moving_and_deleting_files:copy_queues:unattended_operation) 将错误留给最后复查并支持重试，适合工作流。保留现有默认询问策略，后台只推进无冲突任务。[FreeFileSync 版本保留](https://freefilesync.org/manual.php?topic=versioning) 可另存被改写的内容。若要借鉴，应先定义空间上限、留存时间与恢复入口，首批不增加隐式备份。

## 5. 全系统接入和兼容边界

沿用第六轮的 17 组。共用请求身份、交付摘要和原件去向，保留各引擎对内容是否完整的判断。下面列出本轮证据和缺口。**没有给未跑的模块记通过。**

| 系统 | 本轮依据 | 接入与兼容测试 |
| --- | --- | --- |
| 解压、拖放、嵌套、补卷 | ZIP、7Z、ZIPX、RAR、嵌套和取消实测 | 未发起的项、内层未展开、部分跳过、缺卷与整组完整交付分开。拖放与首末卷入口另测 |
| 压缩、配置组 | ZIP 实测。[压缩设置](../src/views/CompressionView.vue#L596) | 单文件、目录、多源、加密包和分卷分别绑定实际读入版本。恢复配置组、书签和监控任务不能沿用旧清理授权 |
| 转换、编辑、ZPAQ | [转换](../src/stores/archiveConversion.ts#L420) 限制删源。其他代码对照 | 区分另存与原地编辑，快照追加记录目标版本，原地操作重开先检查结果。重复提交不得再次追加 |
| 图片、视频、PDF | [图片](../src-tauri/src/services/image_compression_service.rs)、[视频](../src-tauri/src/services/video_output_validation.rs)、[PDF](../src-tauri/src/services/pdf_publish.rs) 本轮未跑 | 共用最终输出与取消语义，保留各自可读性、页码、音轨等验证。临时编码文件不计交付或节省 |
| 双栏、包内浏览、阅读 | [第六轮双栏与局部重做](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_6.md) | 固定发起时目标和所选范围。只读预览、阅读缓存与最终提取结果分开，不得因局部成功清理整包 |
| 资料对比 | [前端已有输出字节](../src/composables/useTauriCommands.ts#L434) | 作为普通解压的参考。补条目数和跳过原因，对比后左右任一版本变化重新核对 |
| 工作流、定时、交付 | [工作流设置](../src-tauri/src/services/workflows.rs#L181) 关闭删除 | 保持该约束。独立任务可继续，受影响步骤暂挂。恢复时核对已发布目标，避免再交付或再清理 |
| 归档资源库 | [索引版本检查](../src-tauri/src/services/archive_library.rs#L115) 和上轮对照 | 复用单次打开的变化信息，过期结果重新选取，局部跳过保留原包 |
| 完整性、诊断与修复 | 7-Zip 独立读回，修复工具本轮未测 | 分开表达产物可读、内容匹配、用户选取完整。修复件单独验，不能据此清理原包 |
| 密码保险箱、关联、备份 | [待办清理密码](../src/stores/pendingDrafts.ts#L44) 与上轮字典计划 | 只提供本次输入状态。取消、换源和恢复后重新核对，密码、字典及临时解出内容不进入通用记录 |
| 历史、事件中心、任务监控 | 历史日志和恢复按钮实测。[批次状态](../src/stores/decompressionBatch.ts#L29) | 沿用等待选择标记，补继续和放弃动作。跳过、未交付、已保留与清理失败单列，主列表和统计同口径 |
| 设置、语言、主题、快捷键 | 中文默认与窄窗截图。[提示](../src/i18n/index.ts#L368) | 显式区分删除与系统回收。恢复值需复核。中英文、暗色、缩放、屏幕阅读、键盘 Tab、关闭后焦点仍待桌面复验 |
| 内置、外部引擎、格式 | 五类扩展样本和 14 组外部对照 | 对外部引擎区分退出码、输出清单和可证实来源。新增未知方法、密码、字典、固实卷和损坏样本前先声明证据边界 |
| 调度、进度、输出与回滚 | [发布事务](../src-tauri/src/services/output_publish_transaction.rs) 与定向 Rust 测试 | 按任务取消，明确已提交与未提交。空间不足、文件占用、覆盖回滚与不完整恢复目录分别保留测试。禁止用中间进度替代结果 |
| SQLite、配置与草稿 | `stay`、`recover` 和 [草稿构造](../src/stores/pendingDrafts.ts#L87) | 新字段可选、旧资料缺失标未知。已暂存和从未启动的待办分开。验证同 ID 重开、清理失败、跨版本读写与分页 |
| Windows 入口、监控、托盘 | 只测应用接收端。[后台活动检测](../src/App.vue#L168) | 右键、二次启动、托盘关闭与普通退出要分别测。只在事件或用户操作时核对，等待期间不持续计算哈希或刷新页面 |
| 安装、升级、卸载与更新 | [候选检查](https://github.com/Longyuyeee/long_Decompress/pull/381/checks)，本轮未安装 | 公开版升级到最终候选，旧草稿、配置、历史与有主的暂存均保留正确语义。卸载不碰未核对的用户目录，沿用 Windows N 暂不保证支持的决定 |

## 6. 开发顺序与审计办法

[候选 PR #381](https://github.com/Longyuyeee/long_Decompress/pull/381) 核对时仍开放，Windows package 和 Windows archive regressions 成功，Isolated archive I/O 跳过。[CI](../../.github/workflows/ci.yml#L92) 已含选定的队列、草稿、归档和回收测试，实际回收测试限定在一次性 GitHub 托管机器。[发布流程](../../.github/workflows/release.yml#L28) 检查版本与说明。本轮的重要缺口是跨阶段的用户操作。建议把下面的行为检查加入现有流程，沿用原来的性能、安装升级和界面验收。

| 顺序 | 开发与先固定的验收结果 |
| --- | --- |
| P0-1 压缩原件保护 | 先固定 `packrun` 与 `equal`。变长、同长、编辑器临时文件替换、同路径换文件和输入被其他任务占用时保留源。未变化且明确启用时照常处理。最先覆盖 ZIP，所有共用清理函数的格式一并复核 |
| P0-2 解压原包保护 | 固定 `receipt`、`race`。全跳过、部分跳过、补卷或换包后源文件保持原样。覆盖、改名、完整解压仍可按原选项使用。预设跳过的原拒绝用例继续通过。恢复草稿需重新确认清理 |
| P0-3 入口与范围 | 继续第六轮整包和局部取件。先排报价再请求整包，两个请求分别可追踪。坏清单必须使整包失败，原局部待办可继续 |
| P1-1 等待、恢复、取消 | `only` 新增冲突只问一次，已有选择仍有效。`cancelwait` 取消后后端和页面状态一致。`stay` 重开不能留下未解释的旧暂存，回滚不完整的证据不能误删。关闭后用户可重新进入 |
| P1-2 交付与历史 | 合法空文件和全部跳过可区分。成功日志没有伪最终失败。取消且无最终文件不算节省。未完成内层与真实失败继续可追踪。恢复旧格式展示需与新数据共存 |
| 然后接续原计划 | 批量选择、历史重做和字典输入、分卷目标、转换及七种别名按 [第六轮](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_6.md) 和 [第五轮](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_5.md) 对照完成，保留多字典原型边界 |

每次改动先用隔离样本在原提交复现，再提交能捕获该错误的回归。Rust 用确定性的「已读完」「待确认」「发布前」控制点替代猜延时，Vitest 验证任务状态和重做，浏览器检查用户文案及焦点，Windows 交叉检查真实源、目标、暂存、历史和体积。CI 用模拟清理接口记录意图并核对文件版本，真实回收另用一次性合成目录。每步审计差异、输出清单和原件哈希，推送后继续。封板时核对同一候选提交的安装包、回归和发布记录，跳过的检查单列。

## 7. 复核说明

- 在 Windows 上以 [项目桌面测试框架](../scripts/test-roadmap-desktop.mjs) 为基础，使用优化的隔离 WebView2 测试程序、Vite 构建页面、实际 Rust IPC、SQLite 和合成文件。10 组专项探针共 12 个进程，另跑原有桌面三个用例。部分入口通过应用请求或 Pinia 建草稿，操作按钮由页面事件触发。未使用用户资料、安装目录或原生右键。启用清理的实验只作用于专门生成的文件。退出使用测试桥，未覆盖安装版的每种退出途径。
- **复现压缩改写**　在独立目录创建 ASCII 无换行 `initial-quote` 的报价和 64 MiB 附件。进入 Verifying 事件后，将报价保存为 `revised-quote` 或 `revised-quote-from-receivable`。要求 intermediate 时来源为 new，最终目标尚未出现。若未命中该时序，不能判为已验证。完结后用 7-Zip 测试并读回报价，连同源目录现状记录。只对可丢弃样本打开清理。
- **复现解压**　用 7-Zip 以 ZIP 存储模式打包 `报价.txt` 的 `price` 与 `清单.txt` 的 `all`，目标原件为 `existing-` 加文件名。依第 1、2 节操作。多卷另加 172123 个值为 117 的字节，按 65536 字节分卷。制作工具为 Bandizip 7.38、7-Zip 26.04、RAR 7.11，先由 Bandizip 测试。对照工具仅在合成目录内运行覆盖与改名。
- [实测 JSON](evidence/design-2026-12-27/round-7/observations.json) 的 cases 各含 obs、disk 与 runs。obs 记录中途页面、应用状态和查询结果，disk 记录最终相对文件和内容或 SHA-256。parts 的布尔值表示卷哈希是否保持不变。controls 包含原项目测试和工具对照。截图用 Chromium 模拟 IPC，窄窗根字号 125%，不等价于 Windows 系统 DPI。桌面后台离场动画未作为前台实测。过滤了机器路径、磁盘容量和随机目录名。
- 初次采集超过临时报告接口的长度上限，另有探针错误等待空列表按钮，以及未能走完的逐项冲突组合。只调整临时采集方式并拆开重跑，未修改项目源码或测试标准。这些未完成的探针未计入结论。两次卡住的临时探针仅终止了核对过隔离参数和目录的对应测试进程。运行时探针放在本地测试输出目录，未进入仓库。此次没有重测空闲 CPU、全量格式、系统安装或发布。
- 定向 Vitest 7 个文件 172 项、Rust 41 项、Chromium 1 项及原有桌面三项通过。以上是原有测试结果。专项探针的进程正常退出表示取证完成，本报告列明的问题仍存在。以下命令用于复跑原有对照，专项用例需按上文复现并在修复时固化。

```powershell
node node_modules/vitest/vitest.mjs run DecompressView.test ConflictResolutionModal.test pendingDrafts.test taskHistory.test task.test HistoryView.test useTauriCommands.test
cargo test --manifest-path src-tauri/Cargo.toml --locked --lib -- extraction_transaction::tests pending_conflict_owns_staging_until_cancelled changed_conflict_can_be_reprompted conflict_confirmation_detects recycle_bin_rejects_every_partial incomplete_rollback_keeps_files io1516_terminal_io output_publish_transaction::tests --test-threads=3
node node_modules/@playwright/test/cli.js test e2e/conflict-compact.spec.ts --project=chromium --reporter=list --output=test-results/review7/pw
node scripts/test-roadmap-desktop.mjs --optimized --built --only=cancel,retained,nested
```

最后一项复用已构建的隔离桌面测试程序，首次准备时省略 `--built`。研究分支只提交报告、交接和脱敏证据，未改产品或发布。
