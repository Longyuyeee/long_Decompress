# 第三轮设计评审 · 用户选了什么，重启后能否照做

2026-12-27 · 正式版 v1.10.1，主线 `b8e4e651`。开发分支 `codex/idle-resource-usage` 评审基线 `d6393f34`，程序代码 `5b971738`。

**建议正式启动第一批修复，暂不封板。** 最急的是让用户指定的来源、输出位置和操作范围在确认、入队、重启、执行四个环节保持一致。继续沿用 Vue 3、Pinia、Tauri 1、Rust 与 SQLite。现有架构能支持分步修复，尚无依据做整体迁移或宣布全系统兼容。

[第二轮](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_2.md)确认一份输入可能处理两次。本轮还发现反方向的风险，有明确不同交付目标的两项工作会被当成一项。**先恢复被遗漏的交付，再扩大自动去重范围。** 本文记录修复前行为，未修改程序、版本、发布流程或现有测试。

## 1. 最影响用户的四件事

| 用户操作 | 本次实测 | 首批验收条件 |
| --- | --- | --- |
| “我刚把规则改成乙，按立即运行，为什么发出来还是甲？” | 旧项被复用。定时已暂停时，旧的自动项还能被改成主动运行 | 用户点的规则版本和最终执行版本一致。操作前能看到旧项，取消不改变旧项 |
| “我选了两个文件夹，明天打开后怎么只剩一个？” | 不重启能输出两份。重启恢复两次均只保留先选的一份 | 进程重启前后来源、条目、目标和策略逐项相符。恢复后仍等用户开始 |
| “界面说已经加入，第二个目录却空着。” | 归档库改目标仍提示加入成功。定时任务局部重叠时整批跳过 | 只对实际新增的任务计数。重叠时不丢未覆盖的输入，也不擅自拆散一个交付包 |
| “换了新版压缩包，搜出来的还是昨天的文件。” | 同大小同修改时间替换，库仍是旧文件，浏览和对比已是新文件。定时任务用新内容执行，目录规则却没发现变化 | 区分快速检查和内容确认。手动刷新能重新读取，来源变化时不沿用过期选择或承诺 |

### 1.1 规则改了，旧任务如何处理

**复现**（`realbtn3`、`promote3`）　全局暂停，用“解压后重新打包”安排甲.zip 到“交付”。第二组让定时规则自然到点后暂停该规则。通过编辑弹窗移除甲、选择乙.zip、改为“乙交付”并保存。展开详情能看到乙，点击“立即运行”后切回处理队列，再继续全局队列。

- 两次都复用了原来的队列编号，首先只执行甲。自然到点一组的规则始终暂停，旧项从 `explicit=false` 变成 `true`，最终包只有甲展示.txt。规则允许主动运行，问题在于这次授权指向了旧内容。
- 第一组继续在“全部记录”对甲点“重新加入队列”，产生了新编号，实际打包乙展示.txt 并写入乙交付。相邻两个入口对“当前”和“原来”的理解相反。
- [入队时](../src-tauri/src/services/workflow_schedules.rs#L178)按规则编号返回任何未运行的等待项，[立即运行](../src-tauri/src/services/workflow_schedules.rs#L345)可直接提升它的执行权限。[旧记录重试](../src-tauri/src/services/workflow_triggers.rs#L901)按现行规则重新取值。[队列行](../src/components/workflows/WorkflowAutomationPanel.vue#L45)展示第一个来源及数量，未显示实际保存位置。[原规划](ARCHIVE_ROADMAP_1.5.52.md)要求旧项不被暗改，应保留。

**设计**　规则页用“按当前规则运行”，旧记录用“按原设置重做”。仅出现实质差异时，列出“排队时 / 现在”两列的来源、目标、方案变化。例如“甲.zip 已排队。本次将把乙.zip 保存到乙交付。”可选“另建乙的任务”“查看原任务”“返回”。默认保留旧项和暂停状态。凭据只在当前会话按适用范围重新确认。文件历史版本没有留存时，明确说明只能读取当前文件。复用[已有纠正接续](ARCHIVE_ROADMAP_1.5.51.md)，不要把“重做”解释成恢复历史文件。

[规则页显示乙](evidence/design-2026-12-27/round-3/detail-920.png) · [队列仍显示甲](evidence/design-2026-12-27/round-3/row-920.png)。这两张图用真实 Vue 页面回放同类状态。实际执行依据在桌面记录中。

### 1.2 一份资料交付到两处

**复现**　在资料对比左右打开甲.zip、乙.zip。选择左侧甲展示.txt，保留默认子目录与同名改名，依次加入两处保存位置。分直接开始、重启后从事件中心恢复、反序重启三种场景。均由解压中心开始，核对磁盘上的文件。

| 场景 | 入队 | 恢复提示 | 开始前任务 | 交付 | 乙交付 |
| --- | ---: | ---: | ---: | --- | --- |
| `directui3` 直接执行 | 2 | 无需恢复 | 2 | 有 | 有 |
| `restoreui3` 先选交付再选乙交付 | 2 | 2 | 1 | 有 | 空 |
| `reverseui3` 先选乙交付再选交付 | 2 | 2 | 1 | 空 | 有 |

[资料对比入队](../src/stores/sourceComparison.ts#L71)比较输出路径和选择内容。[草稿保存](../src/stores/pendingDrafts.ts#L90)记录了输出路径，但[恢复时的重复判断](../src/stores/pendingDrafts.ts#L191)没有比较它，跳过后仍[清除恢复入口](../src/stores/pendingDrafts.ts#L215)。混合场景 `reopen3` 中，资料库一项、对比两项，重启提示三项，恢复两项。此次没有发现删除原文件。

**归档库更早就会丢掉第二个目的地。** `libtargets3` 先后选择原位置、重复原位置、新位置、新位置并改为跳过同名。四次都提示加入一项，始终只有第一项，执行后第二个位置为空。[资料库](../src/stores/libraryRetrieval.ts#L52)只比较来源编号、版本与条目，[计数](../src/stores/libraryRetrieval.ts#L59)在未创建任务时仍增加。资料对比重复提交完全相同选择时也有计数偏差。对照[资料库原始范围](ARCHIVE_ROADMAP_1.5.49.md)和[对比原始范围](ARCHIVE_ROADMAP_1.5.54.md)。

**设计**　先保住用户已确认的独立任务。恢复时首先按原始任务编号识别同一份草稿，不能因内容相似合并两个已确认的任务。无可靠编号的老草稿需要核对执行参数，不能确定时保留待确认项。相同请求重复点击只建一项，提示“已在队列，查看任务”。同一输出位置只有策略变更时提示“更新原任务 / 保留原设置”。报告新增、已有、待确认三种数量。恢复结束后这些数量应等于待恢复数，未处理项仍可找到。

### 1.3 只重叠一部分也被当成重复

`overlapdiff3` 全局暂停，分别保存五条定时规则并主动运行。相同方案下，先排甲，再排相同甲、另存到乙交付的甲、甲＋乙整批、独立丙。实际只有甲和丙完成，另三项均显示相同原因并跳过。用独立实例 `bothinputs3` 只排甲＋乙，得到一个包含两份文件的 7Z。原来的单份甲不能替代这份整包。

[路径交集](../src-tauri/src/services/workflow_schedules.rs#L161)适合发现冲突，[排重判断](../src-tauri/src/services/workflow_schedules.rs#L210)却据此决定整项跳过。源文件相同而目标不同的行为需补充到[原定时规划](ARCHIVE_ROADMAP_1.5.53.md)。`dircancel3` 还确认了定时先排、目录跳过、取消定时、重新启用目录不会自动补跑，手动重试可重入队。应保留取消的效力，显示“关联任务已取消，未生成结果”，避免跳过被理解成已完成。

**设计**　有交集的任务可串行执行，只有完整输入、版本、有效方案、保存位置和策略都等价，且属于同一自动处理请求时才共享执行。保留命中规则列表和最终结果。用户主动重做生成有来源的新请求。组合打包保持整批，单件逐一处理才允许按项合并。缺一个来源不能自动缩减用户要求的整包。

### 1.4 同名、同大小、同修改时间，包内文件已更换

在 NTFS 隔离目录建立两份 193 字节的有效 ZIP，分别包含旧稿.txt、新稿.txt，修改时间固定相同，原包 SHA-256 不同。将同一路径替换为新稿，再用 197 字节、相同修改时间的加长稿作对照。属于可构造的边界情形，未测日常发生频率。

| 系统 | 193 → 193 字节 | 197 字节对照或复核 |
| --- | --- | --- |
| 目录自动化 `revchg3` | 处理旧稿后替换，关闭再启用规则，等待约 8.6 秒，无新项 | 正常产生第二项，最终两个包分别含旧稿、加长稿 |
| 定时规则的主动排队 `beforechg3 / beforectrl3` | 排队后替换，再开始，实际压出新稿，没有来源变更提示 | 更换为加长稿时派发前提示变化，无运行和产物 |
| 资源库 `libinfo3` | 点击检查来源、刷新索引、刷新结果，仍显示旧稿和上次检查可用。普通索引返回跳过 | 显式调用现有强制索引才读到新稿。换加长稿后普通检查标记变化并正常更新 |
| 包内浏览、资料对比、工作流接续校验、密码关联识别 | 前两处重新读到新稿。接续校验的元数据相同但内容摘要不同，密码关联身份也不同 | 浏览和对比同步读到加长稿。本轮只调用身份计算，没有尝试密码或验证实际关联恢复 |

[目录观察](../src-tauri/src/services/workflow_triggers.rs#L279)、[定时复核](../src-tauri/src/services/workflow_schedules.rs#L248)和[资料库](../src-tauri/src/services/archive_library.rs#L92)依赖元数据。[界面单项刷新](../src/views/ArchiveLibraryView.vue#L92)默认允许[沿用索引](../src-tauri/src/services/archive_library.rs#L206)。[接续校验](../src-tauri/src/services/workflow_recovery.rs#L295)和[主动关联](../src/utils/linkedArchive.ts)已有内容核对可参考，但全量读取成本和用途不同。

**设计**　单项“刷新索引”明确重新读取，批量操作分为“检查更新”和“重建所选”。索引显示检查时间和核对方式。目录通知保留受影响路径，稳定后只复核可疑来源或卷组，沿用事件合并与周期补查。需要保证使用排队时内容时，在排队建立校验依据，派发前复核。缺乏旧依据只能提示“无法确认是否变更”。不要对全部目录每两秒读一遍文件。大文件、写入未完、共享盘断开、漏通知、替换后改回和只换一卷分别量测。

## 2. 热门设计和桌面软件，哪些值得学

2026-12-27 北京时间 13:25–13:39，按 [GitHub 仓库搜索](https://github.com/search?q=topic%3Aworkflow-engine&type=repositories&s=stars&o=desc) 的累计 Stars 降序，查看 `design-system`、`ui-components`、`workflow-engine`、`archiver`、`7zip`、`backup` 等主题，补查相关仓库的 `stargazers_count`。下列为相关样本，未计算增长率，各类项目不可直接按星数选型。[设计系统主题](https://github.com/search?q=topic%3Adesign-system&type=repositories&s=stars&o=desc)还包含系统设计教材和设计资料集。与前两轮相比，这里重点评估能否解决这次复现的问题。

| 参考与当时 Stars | 学到的设计 | 具体取舍 |
| --- | --- | --- |
| [awesome-design-md](https://github.com/VoltAgent/awesome-design-md) 146,891、[taste-skill](https://github.com/Leonxlnx/taste-skill) 133,954 | 把设计原则写成仓库中可检查的示例，结合真实页面复核 | 补充“空、正常、重复、变更、部分恢复、已取消”六种状态示例，沿用现有设计图。没有安装外部技能或套用其他品牌风格 |
| [shadcn/ui](https://github.com/shadcn-ui/ui) 131,712、[Ant Design](https://github.com/ant-design/ant-design) 100,787、[Element Plus](https://github.com/element-plus/element-plus) 27,910 | [确认对话框](https://ui.shadcn.com/docs/components/radix/alert-dialog)只拦截需决定的动作，[抽屉](https://ant.design/components/drawer/)和 [Vue 抽屉](https://element-plus.org/en-US/component/drawer.html)保留页面上下文 | 紧凑行显示结果和一个主动作，长列表按需查看。沿用 Modal、HelpHint 和主题变量。先验证现有组件，避免新增第二套全局样式 |
| [Kubernetes](https://github.com/kubernetes/kubernetes) 127,927、[Conductor](https://github.com/conductor-oss/conductor) 32,613 | [定时并发控制的范围](https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/)、[可指定工作流版本](https://docs.conductor-oss.org/documentation/configuration/workflowdef/index.html) | 分开回答“能否同时执行”“是否同一份请求”“应使用哪个版本”。复用本地队列和运行记录，不新增后台服务 |
| [LocalSend](https://github.com/localsend/localsend) 106,574、[DBeaver](https://github.com/dbeaver/dbeaver) 52,821 | [传输协议](https://github.com/localsend/protocol)能逐项接收请求，[导出向导](https://dbeaver.com/docs/dbeaver/Data-export/)执行前复核选择并允许保存任务 | 对可分开提取的文件给出每项去向和结果。对必须整包输出的操作保留完整输入。配置组只存参数，排队项再绑定实际文件与目录 |
| [Terraform](https://github.com/hashicorp/terraform) 50,642、[XState](https://github.com/statelyai/xstate) 30,702 | [计划与执行分开](https://developer.hashicorp.com/terraform/cli/commands/plan)，用[路径遍历](https://stately.ai/docs/graph)覆盖状态转换 | 使用已有 Rust 任务记录和 Pinia 展示。重点测“编辑后运行、暂停后重试、两次恢复、取消后收到迟到事件”。不在前后端各维护一个调度器 |
| [Immich](https://github.com/immich-app/immich) 124,334、[restic](https://github.com/restic/restic) 38,253、[Kopia](https://github.com/kopia/kopia) 15,193 | [外部资料库监听和周期检查](https://docs.immich.app/features/libraries/)、[强制重读](https://restic.readthedocs.io/en/stable/040_backup.html)、[可选比例的重新校验](https://kopia.io/docs/reference/command-line/common/snapshot-create/) | 监听提高响应速度，保留用户要求立即重读的入口。抽样适合估计变化风险，不能用于承诺某个具体文件没变 |
| [Playwright](https://github.com/microsoft/playwright) 103,541、[Cypress](https://github.com/cypress-io/cypress) 51,120 | [记录操作前后页面](https://playwright.dev/docs/trace-viewer)，[划分可重查的条件和单次操作](https://docs.cypress.io/app/core-concepts/retry-ability) | 沿用 Playwright 和 Windows 驱动。等待状态可以多次查询，点击开始、确认、回收等动作执行一次。验收还要查落盘结果。只在合成数据中保存轨迹 |

**同类软件和平台的直接启发**

- [Keka](https://www.keka.io/en/)（[7,842](https://github.com/aonez/Keka)）把常用入口做成拖放。[WinRAR 对逐件建包的说明](https://www.win-rar.com/singlenewsview.html?L=0&tx_ttnews%5Btt_news%5D=116)体现了“每个文件单独建包”与整批处理的区别。建议我们拖入后先展示“3 份来源 → 1 个包”或“3 份来源 → 3 个包”，分卷另列卷数，不把卷当作三次交付。
- [FreeFileSync](https://freefilesync.org/manual.php?topic=comparison-settings)区分按时间大小比较与实际内容比较。[WinSCP](https://winscp.net/eng/docs/ui_synchronize_checklist)允许先检查拟执行动作、再选择行。资料库和对比共用“上次索引 / 已重新读取 / 已核对内容”的说明。执行前能只看有变化的项，切换筛选保留原勾选。
- [7-Zip ZS](https://github.com/mcmilk/7-Zip-zstd) 7,689 把算法支持单独列出。[HatchZip](https://github.com/xevrion/hatchzip) 4,111 强调低可用空间。建议先完善“扩展名 × 方法 × 加密 × 卷型 × 操作”的样本表及暂存空间提示，保留原件和提交失败回滚。未在本机测试这两个程序，不据此承诺新格式或改为原地改写。
- [GitHub Actions 的重新运行](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs)沿用原事件版本。[Windows 对话框指南](https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/dialogs-and-flyouts/dialogs)建议按钮明确表达动作。将“按原设置重做”和“按现有规则新建”分开，重要差异放在动作旁，问号只收纳解释。

## 3. 全系统接入判断

建议共享三类信息。第一类是**用户本次选择**，包括完整来源及卷组、条目范围、有效参数、方案版本、实际目标与冲突处理。第二类是**处理记录**，包括原请求、触发原因、运行编号、尝试次数和提交状态。第三类是**来源检查依据**，标明检查时间、检查了什么、仍不确定什么。一个请求可有多次明确的尝试，多条等价自动规则可指向同一次执行。原始路径和条目名保留展示，比较使用规范化表示，禁止把密码或密码派生值当作任务编号。

对照[第一轮的 17 组接入点](DESIGN_INTEGRATION_REVIEW_2026-12-27.md)及[现有路由](../src/router/index.ts)。下表的“实测”限本文场景，“页面”指实际 Vue 页面观察，“待验”指仅审核接口或沿用历史证据。不能将类别相加换算成完成百分比。

| 系统 | 可以接入的位置 | 兼容性缺口与验证 |
| --- | --- | --- |
| 解压中心、拖放、补卷 | 保存条目范围、有效目标与来源版本 | 实测双目标恢复漏项。还要覆盖整包与选取、等待补卷、右键和手动重做 |
| 压缩中心、配置组 | 保存强度、方法、卷型、文件名加密与交付粒度 | 页面。逐件与整批、相同来源不同目标、配置组改动、不同密码授权待验 |
| 转换、ZIP 编辑、ZPAQ | 记录新包参数、原归档版本、快照和变更范围 | 待验。另存、原位置更新和指定快照分开，失败不得重复写回 |
| 图片、视频、PDF | 复用任务编号、输出位置、取消和实际结果 | 页面。各自保留跳过、音轨和签名规则。本轮未跑媒体处理 |
| 文件浏览器、双栏、嵌套包 | 读取来源版本与选择列表，标出当前栏 | 实测重新浏览看到新版。快速切换、嵌套、超大目录、预览释放待验 |
| 资料对比 | 入队与恢复采用相同的范围、策略、目标 | 实测重启前后不一致。补测两侧重名、相同位置不同策略 |
| 工作流、监控、定时 | 绑定方案快照，分清自动、补跑、主动新建、重做 | 实测旧项被提升及部分交集整批跳过。保留既有草稿与自动执行的区别 |
| 归档资源库 | 检查来源、刷新索引、批量选取和任务统计 | 实测同长替换漏更新、第二目标未建任务。还需补筛选及初次 ZIPX 标签 |
| 文件完整性、修复 | 共享校验依据，标明完整校验、部分取回和失败 | 页面。元数据相同不能当作完整校验，损坏与缺卷结果不能冒充密码错误 |
| 保险箱、关联与备份 | 只引用已授权凭据与可用状态 | 实测内容变化可区分身份。条目换密、锁定、旧备份恢复待验，重启重新授权 |
| 历史、任务监控、事件中心 | 沿用实际运行、最终原因、原设置和实际产物 | 实测事件恢复。历史重做应沿用[草稿确认](../src/components/tasks/HistoryExtractionDraft.vue)，只重试失败项 |
| 设置、主题、语言、热键 | 共享原因代码、参数和按语言显示的动作 | 页面。英文模式多处混用中文。两种语言、长路径、缩放、键盘和减弱动效复查 |
| 原生及外部格式引擎 | 按操作查询本机能力，执行前再查 | 待验。单独验证缺 7-Zip 时 ALZ、EGG、ZPAQ 探测，区分读取和创建 |
| 调度、进度、事务和回滚 | 记录等待、已接纳、运行、已提交和收尾失败 | 实测产物数。中断、磁盘满、提交后历史保存失败待验。先查结果再决定是否重跑 |
| SQLite、配置、草稿 | 兼容旧记录并保留不能恢复的项 | 实测 WebView 草稿和后端队列，需补旧版迁移、同任务多次恢复、存储失败 |
| Windows 菜单、托盘、启动 | 与拖放共用入口解析，保留不同的启动授权 | 待验。安装态冷启动、多选、托盘唤回、回收站和真实 DPI 需独立实测 |
| 安装、升级、卸载 | 做独立版本和数据迁移检查 | 待验。Windows 10/11 x64 维持原范围，Windows N 暂不保证支持。未验证其他操作系统 |

**对性能的约束**　[通知回调](../src-tauri/src/services/workflow_triggers.rs#L86)当前把变化折成一个布尔值。建议仅在活动规则上记录有限数量的变化路径，溢出或不确定时标记需补查。[Windows 目录通知](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-readdirectorychangesw)存在缓冲区溢出的情况。[卷号与文件标识](https://learn.microsoft.com/en-us/windows/win32/api/winbase/ns-winbase-file_id_info)可辅助识别替换，[ChangeTime](https://learn.microsoft.com/en-us/windows/win32/api/winbase/ns-winbase-file_basic_info)可提供额外信号，均不能证明内容相同。严格核对只在有需要的操作执行，提供进度和取消。沿用[空闲基线](IDLE_RESOURCE_USAGE.md)，本轮没有新增 CPU 降幅数据。

**页面检查**　通过真实导航点击八个主入口和四个工具按钮，三种环境共 36 次导航，每种 11 个不同路由，工具中心默认进入资料对比。760×520、125% 黑金英文，920×620、100% 浅色中文，1280×800、100% 雨林英文。主容器和页面未测到横向溢出。只代表采样时的外层尺寸。英文的[特殊压缩](evidence/design-2026-12-27/round-3/nav-SpecialCompression-760.png)、[资料库](evidence/design-2026-12-27/round-3/tool-ArchiveLibrary-760.png)、[历史](evidence/design-2026-12-27/round-3/nav-History-760.png)、[队列](evidence/design-2026-12-27/round-3/row-760.png)仍可见中文命令，浏览器、完整性、设置和两中心亦有遗漏。文件名与用户自定义名称保持原样。按[本地化指南](https://learn.microsoft.com/en-us/windows/apps/design/globalizing/prepare-your-app-for-localization)为不同语境设置文案，沿用[现有翻译](../src/i18n/index.ts)，补齐页签、空态、错误、帮助和可访问名称。未穷举所有主题与内部弹窗。

## 4. 开发顺序和验收

| 顺序 | 先补的回归场景 | 通过条件 |
| --- | --- | --- |
| 1A 草稿恢复与资料库入队 | 直接执行、重启、反序重启、混合来源、重复点击、相同目标改策略、旧版草稿 | 两个不同目标都有正确内容，重复请求只有一项，提示计数与实际变化一致，不能恢复的仍可处理 |
| 1B 当前规则与旧任务 | 自动到点和主动排队各一组。编辑来源、输出、方案，暂停后再点立即运行，从原记录重做 | 任何执行都能追溯到用户确认的版本。取消确认不改变旧项，凭据不会在未经确认时用于另一份任务 |
| 1C 完整范围和跨规则重复 | 同源不同目标、甲与甲＋乙、同一卷组不同入口、父子目录、暂停一条、取消、执行中重启 | 等价自动请求只执行一次，独立交付仍保留。无法确认提交时保留核对入口 |
| 2 来源变化与补查 | 193 → 193 → 197 字节、只换一卷、同名条目改内容、断线重连、无旧依据 | 刷新可纠正旧索引，关键操作能指出需要复核的范围。正常空闲不循环读文件 |
| 3 容量与资源 | 接[第二轮](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_2.md)的 200 / 201 项、89 / 90 / 91 秒、单次结束、托盘和等密码 | 不漏尾项、两个调度周期内可见补位、原因准确。每组至少三次各 90 秒，核对 CPU、读写、唤醒和派发延迟 |
| 4 入口与格式兼容 | 两处补卷目录、TGZ / ZIPX 筛选、卷序标签、缺引擎、中文和英文用户流程 | 各入口显示一致，单独核验真实样本、输出、用户可执行动作和相关页面 |
| 发版前 | [安装态联调](PRODUCT_PLAN_1.9.2_TO_1.10.0.md#下次联调顺序)、旧数据升级、发布身份、已知页面失败项 | Windows 桌面与候选安装包分别留证。未关闭的失败项要说明影响，不能因打包成功宣布封板 |

**每一步怎么做**　先在当前代码上增加能复现问题且预期为正确行为的测试，再改一次完整操作。代码审计同时看“用户确认了什么、实际排了几项、退出留下什么、最终落盘是什么”。修改 UI 时回看页面和操作前后状态。按影响运行单元、页面、真实桌面与安装态测试，记录未测范围，复查变更并单独推送。建议在[根目录 CI](../../.github/workflows/ci.yml)的 Windows 打包之外增加上述受影响测试，把真重启对照纳入桌面回归。当前分支推送本身不触发该工作流。保留原测试，定位失败原因后再调整过期断言。

**现有测试为什么不够**　六个文件共 79 项 Vitest 全通过。[草稿测试](../src/stores/__tests__/pendingDrafts.test.ts#L44)已覆盖不同来源版本，[对比测试](../src/stores/__tests__/sourceComparison1554.test.ts)验证相同请求不重复。两者都不能证明同版本、同一条目、不同输出能跨重启保留。下次应将本轮三组顺序对照转成长期回归。其余四个文件为 [archiveLibrary1547](../src/stores/__tests__/archiveLibrary1547.test.ts)、[archiveLibrary1549](../src/stores/__tests__/archiveLibrary1549.test.ts)、[workflowAutomation1552](../src/stores/__tests__/workflowAutomation1552.test.ts)、[workflowAutomation1553](../src/stores/__tests__/workflowAutomation1553.test.ts)。

### 证据边界

[原始观测摘要](evidence/design-2026-12-27/round-3/observations.json)含 14 组隔离场景、17 次进程启动与退出、页面采样。使用[项目桌面测试驱动](../scripts/test-roadmap-desktop.mjs)及临时研究脚本，复用 `--optimized --built` 的 desktop-e2e 二进制。每组使用独立目录、数据库和 WebView2 配置，组内重启沿用同一配置。没有操作已安装应用、个人归档或线上服务数据。

- 定时编辑、资料库刷新和批量入队、对比双目标三组均触发真实 Vue 按钮。初始规则、索引或输入由测试准备，系统选取框由测试接口提供路径。部分对照直接走 Pinia 或 Rust 命令。`reopen3` 调用草稿恢复方法，顺序与反序两组则经过事件中心和恢复按钮。测试窗口隐藏，未实测原生鼠标命中或系统文件选择器。
- 磁盘复查使用随附 7-Zip 对 9 份 7Z 运行完整性测试，逐个读出其中的文本文件，并对 5 份直接提取的文件与对应输入逐一比对 SHA-256，已生成的文件内容均符合各自样本。核对结果同时说明缺少了哪些目标，不能据产物可读推断用户要求的每一份都已生成。
- 页面证据另用 Chromium、真实 Vue 路由和模拟 IPC，未替代桌面执行证据。这里只归档去除本机路径的摘要与六张图片，没有提交临时驱动、测试数据库或安装包。本轮研究不能作为修复后的通过证据。
