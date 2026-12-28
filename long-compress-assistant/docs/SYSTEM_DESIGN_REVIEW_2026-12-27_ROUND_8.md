# 第八轮设计评审 · 两个任务用到同一份文件时，如何保证交付正确

2026-12-27 · [v1.10.6 候选 PR #381](https://github.com/Longyuyeee/long_Decompress/pull/381) · [上一轮](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_7.md) · [Windows 实测](evidence/design-2026-12-27/round-8/observations.json) · [接入清单](evidence/design-2026-12-27/round-8/inventory.json) · [GitHub 采样](evidence/design-2026-12-27/round-8/github.json)

**可以正式开始第一批修复。当前候选不宜封板。** 最先处理解压覆盖原包和分卷、队列悄悄换源、清理早于其他任务读完。压缩、解压和历史还需要对“这次到底交付了什么”给出一致答案。下一步已经有可重复的例子和明确的通过条件，无须等另一轮选型。

**使用建议**　保留默认「询问」，遇到同名优先「自动重命名」。不同批次分目录，尤其不要把单包、标准卷和数字卷放到有同名残卷的目录。多处交付时先关闭两项自动清理，交付后逐份核对。恢复草稿后检查实际目录、格式、加密要求和数量。若已生成数字卷但提示缺 ZIP 终卷，先保留所有文件，单独复制本批完整数字卷到空目录，从 `.001` 检查，避免直接重跑或删除旧卷。

本轮只研究。核对时 PR 仍开放，代码基线 `8e1c10a6`，从第七轮 `53b8ebd8` 接续，中间差异仅文档和证据。所有写入、覆盖及删源试验只使用新建的合成样本。没有验证公开版 v1.10.1 存在同样问题，也没有用户资料受损的证据。

## 1. 这次在 Windows 实际观察到什么

### 1.1 不开自动回收，解压仍可能替换原件

> 我把发货.zip 解到当前目录，里面碰巧也有个发货.zip。我点了覆盖，为什么原来的大包没了？

构造可独立打开的内外两层 ZIP。外层含同名内包和说明。选择解压到此处，回收关闭。默认策略是[询问，并发 1](../src/stores/app.ts#L133)。以下自动覆盖组显式改过偏好，**默认设置下需要用户选择覆盖**。

| 试验 | 观察 | 修复后应有的行为 |
| --- | --- | --- |
| `self` 同名内包 | 手选覆盖和预设覆盖都显示完成，559 B 外包被 202 B 内包取代。重命名保留外包和 `发货 (1).zip` | 同一任务的源包禁止作为普通覆盖目标。默认保留两份，展示实际输出名 |
| `self` 另单.zip | 普通邻居文件按选择覆盖或保留两份。无重名时正常写入 | 保留普通文件现有选择，避免全面禁用覆盖 |
| `parts` 标准 ZIP | 从终卷打开，包内同名文件替换了 `发货.z01`。图纸字节正确，任务完成，Bandizip 再测原组失败 | 检查整组，包含未手动选择的首卷 |
| `parts` 数字 ZIP 和 7Z | 从 `.001` 打开，包内文件替换 `.002`。图纸正确，历史完成，7-Zip 再测原组失败 | 组内任一卷都受保护。三种重命名对照原卷都逐字节保留、原组均通过复测 |

[目标安全检查](../src-tauri/src/services/extraction_transaction.rs#L559)会检查路径边界和链接。[提交阶段](../src-tauri/src/services/extraction_transaction.rs#L855)依据冲突选择决定目标，备份旧目标并移动新文件。[询问分支](../src-tauri/src/services/extraction_transaction.rs#L767)使用来源信息，却没有在提交前排除整个输入卷组。成功提交后的原包替换与上轮「解压后回收」是两条不同路径，关掉清理只能避免其中一条。

实看[普通窗口](evidence/design-2026-12-27/round-8/same.png)和[小窗口放大字体](evidence/design-2026-12-27/round-8/compact.png)。路径、两个大小和三种选择均可见，红色「覆盖」没有指出现有文件就是正在解压的原件。建议只在受保护的目标显示“这是你正在解压的第 2 卷，已保留原卷”，提供「保留两份」「更换目录」「跳过」。对本任务其余冲突应用规则时，仍逐项执行原件检查。

### 1.2 并发已经是 1，仍然可能发错清单

> A.zip 和 B.zip 都已经排上了。我想把 B 的清单发给同事。两个都显示成功，为什么收到的是 A 里面那份？

| 试验 | 入队后发生什么 | 最终结果 |
| --- | --- | --- |
| `queue` 全队覆盖 | A 含另一份有效 B.zip，先解到两包所在目录。B 排队时已指向原包，输出另设为寄送 | 两条历史均完成，寄送得到 `incoming-order`，原定为 `old-order` |
| `queue` 手动确认 | 询问停在 A，采样时 B 已完成，再点覆盖 | 这次寄送是原清单，但所在目录的 B 已变。等待时序会改变结果，不能承诺手点覆盖必然交付哪版 |
| `queue` 重命名、独立目录 | A 改名或换目录 | 两次都交付原清单，原 B 保留 |
| `swap` 在排队时整理文件 | 调用文件管理器的改名、移动命令，移入另一份同名、同为 197 B 的有效包 | 未提醒就完成，报价从 `price-100` 变为 `price-950`。原件仍在新名字下。仅改名会正确报来源缺失，移回原件和不动均得到原报价 |
| `shared` 同一报价压两份 | 两个压缩目标不同，先执行的任务勾选完成后删源 | 第一份正确，第二份报文件不存在。两份均不删、仅末项清理、使用不同源的三组对照都得到两份正确内容 |

现有[并发控制](../src/utils/taskConcurrency.ts#L29)每次调用单独建限流器和等待表。[解压队列](../src/views/DecompressView.vue#L634)按输出目录串行，[压缩页面](../src/views/CompressionView.vue#L449)和 [Rust 输出占用检查](../src-tauri/src/commands/compression.rs#L143)能识别相同压缩目标。它们没有表达“A 要写入 B 正等待读取的文件”。[压缩清理](../src-tauri/src/services/compression_service.rs#L1253)按当前路径删除文件，也不了解另一份交付。即使全局只跑一个任务，先写后读仍会读错。

### 1.3 新包可读、历史成功和本软件能重开是三个检查

> 目录里还有上次没下完的交付.z01。我这次压的是数字卷，为什么报缺交付.zip？换成普通 ZIP 又为什么说完成了却打不开？

先用 Bandizip 制作并测试一组真实标准卷，只复制其首卷到交付目录。新材料是另一份 2,300,214 字节的图纸。每项独立生成样本，压缩后尝试从正常入口解到寄送目录，并用 7-Zip 独立读回逐字节比对。

| `mixed` 与 `again` | 压缩任务 | 磁盘及重开 |
| --- | --- | --- |
| 已有旧 `.z01`，新建数字 ZIP | 校验通过，日志先写压缩完成，最后报清单缺 ZIP 终卷并记为失败 | 新的三卷实际完整，7-Zip 和本软件从 `.zip.001` 都取回正确图纸。无论是否选清理，源图纸本次都保留，旧卷未动 |
| 已有旧 `.z01`，新建普通 ZIP，主动勾选清理 | 历史完成，源图纸已删除 | 7-Zip 读回正确。本软件认为新终卷和旧首卷冲突，没有创建解压任务。不能据此称新包损坏或内容已丢失 |
| 空目录创建标准 ZIP 和数字 ZIP | 均完成 | 两个工具都能读回正确图纸，按用户选项清理 |
| `publish` 先放同名占位文件 | 新标准卷遇旧 `.zip.001`、7Z 遇旧 `.7z.002` 均拒绝交付，反方向的数字 ZIP 遇 `.z01` 却先写后报错 | 5 组旧文件均未改写，3 组空目录新卷均可独立读回。占位文件只测名称冲突，不能充当有效旧卷 |

[数字卷发布](../src-tauri/src/services/output_publish_transaction.rs#L173)与[标准卷发布](../src-tauri/src/services/output_publish_transaction.rs#L249)检查的名称范围不同。[结果清单](../src-tauri/src/commands/compression.rs#L710)会从目录再次推断，[优先匹配标准卷](../src-tauri/src/services/archive_volumes.rs#L77)导致误读旧首卷。普通单包走另一条路径，清理发生在[服务返回前](../src-tauri/src/services/compression_service.rs#L1421)，[命令层汇总](../src-tauri/src/commands/compression.rs#L454)和[重开识别](../src-tauri/src/services/split_archive_detector.rs#L327)各用各的判断。保留读端对混批的拒绝，在写入前引导改名或换目录。不要删除旧卷来消除冲突。

### 1.4 我明明安排了两次交付，重开只剩一次

- `recovery` 通过压缩中心的资源管理器草稿构造函数建立 8 组。退出前的快照和重启后恢复入口均为 8 项。点击恢复，实际队列和再次保存均为 5 项。同名同源而目标不同、格式不同、分卷和加密预设不同的三对各少了一项。仅改组名的对照保留两项。仅恢复草稿，未执行压缩，未输入密码。
- `conversion` 上次保留 3 个转换，重启先新增 3 个，再恢复。恢复前合并快照有 6 个，恢复后和再次保存均为 4 个。两个来源相同但输出目录或格式不同的旧安排消失。没有运行转换。
- 实看[恢复前 8 项](evidence/design-2026-12-27/round-8/receive.png)和[恢复后 5 项](evidence/design-2026-12-27/round-8/restored.png)。事件中心称另外 3 项“已有”，实际没有对应任务。若两项确实争用同一个输出名，保留两张草稿，在有冲突的行提供「改名」或「选择目录」，不要擅自舍弃其中一个，尤其是要求加密的那项。

[保存时](../src/stores/pendingDrafts.ts#L126)压缩组和转换项按 ID 合并。[恢复时](../src/stores/pendingDrafts.ts#L187)压缩组改按组名与源文件集判断，[转换项](../src/stores/pendingDrafts.ts#L210)按来源、更新类别和快照判断。[异步补全来源](../src/stores/archiveConversion.ts#L169)还有二次合并，需一起修。可参考同文件中解压草稿的 ID 逻辑，保留不存密码和不自动启动的原约束。

## 2. 哪些成熟设计值得借鉴

2026-12-27 从 GitHub 仓库搜索按 Stars 降序取样，过滤归档仓库和派生仓库，7 个专题各前 10，另查 2 个专题近 90 个自然日新建项目各前 10，补查相关项目。星数是当日累计值。新建日期不能说明最近涨星，专题也会混入网页存档、AI 和教程项目。[完整查询与结果](evidence/design-2026-12-27/round-8/github.json)保留了这些项目。下表按问题选样，未将跨领域星数合成总榜。

| 方向与仓库星数 | 可核对的做法 | 应用到 Long 解压 |
| --- | --- | --- |
| [Files](https://github.com/files-community/Files) 47,563、[Yazi](https://github.com/sxyazi/yazi) 44,338 | [Files 状态中心](https://files.community/blog/posts/v3)展示进度和速度，[Yazi 任务系统](https://yazi-rs.github.io/features/)支持操作进度和取消 | 保留现有事件中心，优先展示哪份原件正被使用、哪些文件已落盘。没有活动时不采样曲线 |
| 近 90 天新建 [Arke](https://github.com/Koimsurai/Arke) 28,456、[rustyfiles](https://github.com/gelenmedya/rustyfiles) 24,014 | 项目介绍分别强调 Windows 响应性、双栏和归档内浏览 | 将切换双栏、改名后回到待办列为场景。未做两者性能实测，星数不足以支持迁移 UI 框架 |
| [NanaZip](https://github.com/M2Team/NanaZip) 17,163、[PeaZip](https://github.com/peazip/PeaZip) 8,349 | NanaZip 强调 Windows 集成。[PeaZip](https://peazip.github.io/how-to-extract-selected-files-from-archive.html)区分全部、已选和当前显示内容 | 右键和双栏显式携带范围。先确认交付范围，再判断是否可清理，承接[第六轮](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_6.md) |
| [Airflow](https://github.com/apache/airflow) 48,096、[Nx](https://github.com/nrwl/nx) 29,543 | [资源池和多槽任务](https://airflow.apache.org/docs/apache-airflow/stable/administration-and-deployment/pools.html)约束容量，[Nx](https://nx.dev/docs/reference/project-configuration)允许单机共享资源任务禁用并行 | CPU、磁盘预算和读写冲突分开做。资源不足才降并发，受保护文件不能靠排队顺序判定归属 |
| [Celery](https://github.com/celery/celery) 29,446、[Gradle](https://github.com/gradle/gradle) 18,990 | [Celery](https://docs.celeryq.dev/en/stable/userguide/tasks.html)强调重复执行不应产生额外副作用，[Gradle](https://docs.gradle.org/current/userguide/build_cache_concepts.html)说明共享输出会让归属和清理困难 | 重复恢复不新建第二份，用户主动发起两份则都保留。按实际提交清单重做，不按目录猜哪些文件可删除 |
| [Material UI](https://github.com/mui/material-ui) 99,595、[Fluent UI](https://github.com/microsoft/fluentui) 20,493 | [临时消息](https://mui.com/material-ui/react-snackbar/)适合普通反馈，[Fluent 对话框](https://fluent2.microsoft.design/components/web/react/core/dialog/usage)用于潜在损失，[消息栏](https://fluent2.microsoft.design/components/web/react/core/messagebar/usage)给出局部状态 | 原件冲突阻止写入并留在对应行，普通重命名只留结果。关闭弹窗后仍可回到待确认项，无须为每个文件增加一段说明 |

### 桌面软件实测和参考边界

- **7-Zip 26.04 和 Bandizip 7.38**。对两个命令行各提供独立同构的同名内外 ZIP，运行覆盖、自动改名、跳过。覆盖都退出 2，外包保持原样，只写出了说明。改名都退出 0 并保留两份，跳过都退出 0 但没有交付内包。由此要分别核对退出状态、实际写入和原件去向。没有推断两款软件的 GUI、所有版本或内部机制。[7-Zip 选项说明](https://7-zip.opensource.jp/chm/cmdline/switches/overwrite.htm)和 [Bandizip 参数](https://en.bandisoft.com/bandizip/help/parameter/)用于确认命令含义，现场结果见实测的 `controls.tools`。
- **[Directory Opus](https://docs.dopus.com/doku.php?id=file_operations:copying_moving_and_deleting_files:copy_queues)** 给同一归档的写操作独立排队，同盘普通目录可用另一队列。适合本项目用完整卷组来判断互斥，避免锁住整个盘。它的手册没有承诺解决本次跨任务换源问题。
- **[WinSCP](https://winscp.net/eng/docs/ui_queue)** 区分等待运行和需要用户处理，队列里可以重新打开问题。建议改用“发货.zip 等你选择存放位置”和“B.zip 在排队后已更换，请确认要用哪份”，不把可继续的等待写成最终失败。默认面板只列动作和影响，技术原因放详情。

## 3. 推荐方案与取舍

**先在已有 Rust 提交路径加保护，再扩展到共享调度。** 当前有可靠的暂存、回滚、校验、资料库版本信息和工作流核对逻辑。无需引入服务器、第三方任务引擎或第二套界面。

| 可选办法 | 能处理什么 | 本轮判断 |
| --- | --- | --- |
| 只调低并发或按磁盘串行 | 缓解资源竞争 | `queue` 和 `shared` 在并发 1 仍复现，无法阻止串行先写后读 |
| 把整份原件复制到私有目录再排队 | 可以固定某些输入 | 大卷会增加空间、等待和清理成本。仅在明示的特殊场景考虑 |
| 入队记住用户请求与来源，写入前核对原件，交付后保存实际清单 | 同时约束源、目标、恢复、清理 | 推荐。先局部实施，需要操作文件的模块再逐步接入 |

1. **入队**。同一请求重发使用原 ID，新的交付有新 ID，重试另记关联。记录任务读取哪些文件和卷、选取哪些条目、要写到哪里、是否有清理请求。识别卷组和判断两次交付是否相同是两个操作。[等待补卷](../src/stores/waitingVolumes.ts#L44)可以共用一次探测，每个目录和范围仍保留各自待办。
2. **准备读取**。入队时记录可获取的文件身份和变化信息，真正打开时再比较。在 Windows 可使用[卷序列号与文件 ID](https://learn.microsoft.com/en-us/windows/win32/api/winbase/ns-winbase-file_id_info)关联句柄，结合[现有变化时间](../src-tauri/src/services/file_change.rs#L6)、大小和必要的内容核对。[文件 ID 可能重用](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/ns-fileapi-by_handle_file_information)，同一文件也可能被原地改写。跨重启、网络盘、目录成员变化或证据不足时重新确认，无法证实时保留源。避免入队就把大卷全读一遍。
3. **准备写入**。前端预览提示，Rust 在实际移动前兜底。当前包和各卷、其他待办的输入、已保留的输出和清理目标纳入进程内共享检查。读取同一版可以并行。写入命中输入时优先保留两份或换目录，禁止覆盖本任务原件，避免两个任务互相等待。先用暂存得到完整目标列表，再按固定次序短时占用并复核。解析大小写、父目录、路径别名和同一文件的不同名称。外部软件不受进程内约束，最终写入沿用不替换和回滚并检查实际文件身份。
4. **等待与取消**。用户选冲突策略、补卷或输入密码期间释放 CPU 和执行名额。保留必要的请求记录，重新开始前复查来源和目标。若旧目标已被换过，旧的覆盖许可失效。终止、取消和失败只清理本任务可证明归属的暂存，重启不沿用旧锁和清理许可。
5. **交付**。发布过程返回实际落盘的完整列表、格式、卷类型、首个可打开文件、字节及跳过项。按同一规则验证可从入口识别。冲突早于首个文件发布就提示。已落盘却无法核对的，明确列出“已生成，待核对”，让用户打开目录或复核，不直接再跑、不清理。
6. **清理**。先核对交付，再核对输入是当初读到的版本，并确认没有其他待办需要它。首版策略是遇到共享来源就保留，告诉用户原因，不在最后一项结束时悄悄补删。任一卷改变、部分跳过、跨版本恢复或无法可靠绑定删除对象都保留原件。将最终结果和清理状态分别写进历史，重试不得重复清理。

**性能约束**　仅入队、启动、提交、恢复和用户主动复核时工作。复用已打开句柄和实际读取过程，目录枚举一次分发，保留现有[自动工作流轮询开关](../src/stores/workflowAutomation.ts#L23)。没有待办时不增设扫描、刷新定时器和哈希循环。测同机同样本的空闲 CPU、文件读取量、内存、启动延迟和处理时间，分别看窗口前台、最小化、托盘和等待冲突。沿用既有门槛，本轮没有重新测空闲功耗。

## 4. 全系统接入评估

从[路由](../src/router/index.ts)、[状态文件](../src/stores)和 [Tauri 注册表](../src-tauri/src/main.rs#L492)静态列出 12 个页面组件、23 个一级状态文件、19 个命令模块共 217 个注册项，含 5 个名称带 `desktop_e2e_` 的辅助项。详见[原始名录](evidence/design-2026-12-27/round-8/inventory.json)。这是接入面盘点，不能折算成测试覆盖率。例如 [task_queue.rs](../src-tauri/src/commands/task_queue.rs) 存在，但没有出现在该注册表，单改它无法覆盖当前入口。

17 组都有接入方式。下表中“实测”只指列出的路径，“回归”指复跑已有场景，“代码”指未对该项做本轮端到端验证。只读功能接入提示和核对即可，避免持有排他锁。

| 系统 | 本轮依据 | 接入方式与剩余验收 |
| --- | --- | --- |
| 解压、拖放、嵌套、补卷 | 实测同名、整组与队列，回归嵌套和补卷 | 先接提交检查，补首中末卷、拖放、嵌套同名、预设覆盖和批量应用 |
| 压缩、配置组、模板 | 实测两目标、同源清理、混合卷 | 输出计划提前核对，清理后置。配置组和模板不得替新任务授予删源权 |
| 转换、ZIP 编辑、ZPAQ | 实测转换恢复。[编辑检查](../src-tauri/src/commands/compression.rs#L508)和[转换选项](../src/stores/archiveConversion.ts#L420)为代码 | 区分用户明确的原地编辑和普通另存。追加用快照与执行记录防止重放，保留转换禁删约束 |
| 图片、视频、PDF | 回归单图、批量、签名 PDF、视频多音轨 | [图片](../src-tauri/src/services/image_compression_service.rs#L400)、[视频](../src-tauri/src/services/video_publish.rs#L49)复用发布检查，[PDF](../src-tauri/src/services/pdf_publish.rs#L161)保留目标预留和独立验证。补与归档同名并发 |
| 双栏、包内浏览、阅读 | 实测改名移动命令，回归浏览。[阅读范围](../src/types/archiveReading.ts#L4) | [双栏改名](../src/components/file-manager/DualPaneFileManager.vue#L647)、移动和回收提示受影响的待办。补外部换源与预览缓存失效 |
| 资料对比 | [两侧版本与条目](../src/types/sourceComparison.ts#L3)代码 | 复用两侧核对，不匹配时重选。补目录对子目录输出和左右交换 |
| 工作流、定时、交付 | [内容核对](../src-tauri/src/services/workflow_recovery.rs#L295)、[禁删](../src-tauri/src/services/workflows.rs#L181)代码 | 每次实际执行登记读写对象，保留原限制。验证计划重入、跨入口重复触发和只继续未交付项 |
| 归档资源库 | [已有来源版本](../src-tauri/src/services/archive_library.rs#L115)代码 | 复用元数据与变化时间，扩至整组。索引后单卷换版时停止提取并刷新 |
| 完整性、诊断与修复 | 真实样本独立校验，修复入口未专项跑 | 校验读、修复另存、导出清单分别声明。修复件不得替代原包或证明所有条目已交付 |
| 密码保险箱、关联、备份 | 回归保险箱与轮换、加密补卷 | 只传本次授权状态，换源后重核。恢复加密草稿仍需填写，导出文件也受目标检查约束 |
| 历史、事件中心、监控 | 实测 54 条任务历史和恢复消息 | 按请求、执行和实际文件关联。等待选择不写最终失败。重开历史时提示来源已变，修正“已有”计数 |
| 设置、主题、语言、快捷键 | 代码和中文页面实看 | 全局覆盖不能解除原件保护。补暗色、英文、键盘焦点、屏幕阅读和 Windows DPI |
| 内置与外部引擎、格式 | 桌面分卷、字典回归，CLI 对照 | 按格式记录真实卷表和检查入口，另补 RAR 恢复卷、ZIPX 同名、SWM、固实卷、外部工具取消和中断 |
| 调度、进度、输出与回滚 | 实测队列、混合卷，回归取消和暂存 | 共用读写登记和最终提交检查。补两个窗口、文件占用、断盘、部分写入、异名硬链接、互等及恢复 |
| SQLite、配置与草稿 | 两组真实进程重开，历史查询 | 草稿存于 localStorage，任务历史单独核对。兼容旧 ID、重试和缺字段。迁移失败保留旧快照，防止恢复后写回缩水 |
| Windows 入口、监控、托盘 | 回归打开文件，实测应用接收端。[监控批次](../src-tauri/src/commands/watch_folder.rs#L76)代码 | 补右键、二次启动、目录监控与托盘交错。给每份请求独立 ID，忽略自身未发布文件，不新增常驻扫描 |
| 安装、升级、卸载与更新 | 代码与[发布流程](../../.github/workflows/release.yml)，本轮未安装 | 同一提交验证安装升级、旧历史与待办、退出重开、归属不明文件保留。沿用 Windows N 暂不保证支持 |

## 5. 正式开发顺序和封板条件

| 顺序 | 最小改动 | 通过条件 |
| --- | --- | --- |
| P0-1 | 先为 `self`、`parts` 固定失败测试，补提交前的整组输入保护和冲突提示 | 手选、自动、批量应用、冲突后继续都不能替换原包及任一卷。保留两份时内容和新名字正确，原组可复测，普通非输入仍可覆盖 |
| P0-2 | 接入 `queue`、`swap`、`shared` 和[上轮清理问题](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_7.md)。登记排队输入并在读取、提交、清理时核对 | 并发 1 和多任务都只交付选定版本或暂停确认。共享源、等长替换、等待时改写、部分跳过和不完整卷均保留原件。无关任务仍能运行 |
| P0-3 | 统一 `publish`、`mixed`、`again` 的生成、清单和重开判断，交付确认早于清理 | 有歧义先提示改名或换目录，旧卷不变、无半套新卷、源仍在。改名后新包可由本软件和独立工具读回。历史、文件数、字节、清理记录一致 |
| P1-1 | 修复草稿身份、范围和两次合并，衔接[第六轮](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_6.md) | 压缩 8 项应保留 8 项，转换 3 加 3 应保留 6 项。相同 ID 重复恢复只保留一次。冲突任务待确认，密码不持久化，不自动开跑 |
| P1-2 | 更新待确认、跳过、失败及已经落盘的历史展示 | 页面逐项核对实际输出、未交付原因、原件去向，关闭后可找到继续入口。保留原有小窗、缩放、深浅色和键盘验收 |
| 接续 | 保留[字典计划](ZIP_ZSTD_1106.md)与[第五轮未完成项](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_5.md) | 核对字典 ID 展示、重启重选、同包多字典独立样本。尚未验证的密码、无目录恢复及写入能力不扩大发布承诺 |

每步先固定旧版失败样本，再实现、审查差异、验证、提交和推送。Rust 用受控事件停在读完、等待确认和提交前，覆盖不同执行顺序。前端测 ID、范围、语言和动作。Windows 桌面用真实文件逐字节比对，兼看历史、原件和暂存。将这些组合场景纳入[现有 Windows 回归](../../.github/workflows/ci.yml#L71)，不调低验收标准。现有 [CI 按分支取消重复运行](../../.github/workflows/ci.yml#L18)适合构建，用户发起的不同交付不能照搬取消规则。

封板复核同一提交的 Windows 回归、独立互读、界面、资源、安装升级及遗留项。上表是建议的后续开发顺序，不代表已经修复、合并、定版或发布。

## 6. 复核方法与边界

- [实测记录](evidence/design-2026-12-27/round-8/observations.json)含 10 组临时探针、12 次正常结束的隔离桌面进程、54 条历史摘要和 6 组外部命令行对照。桌面程序 SHA-256 为 `b6315f3fdf9777d3518acce914f9fc033af62bcf111e94cf529abd31c1a6b876`，复用已有优化测试程序，前端从当前工作树构建。各进程退出码和剩余进程数均为 0。这仅说明探针执行完毕。
- 临时脚本基于[原桌面脚本](../scripts/test-roadmap-desktop.mjs)替换样本和操作，使用隔离目录、WebView2、实际 Rust 读写和历史。通过应用接收端、状态构造函数或文件管理命令准备输入，使用队列按钮、冲突按钮与恢复入口。包含第一次错误地把压缩请求送到解压队列后停止的试跑说明，该次无结果且不计入 12 次。没有操作真实用户窗口。4 张页面截图来自 Chromium 的真实 Vue 组件和模拟 IPC，分别为 920×620、760×520 配 125% 根字号、1080×700 恢复前后，未将它们当成原生 DPI 或后端验证。
- `self`、`queue` 用 7-Zip 的 ZIP 存储模式制作内外包，内包正文为 `incoming-order`，旧 B 为 `old-order`，另放 `说明.txt`。外部工具同构样本内文为 `inner-order`，用 `x` 配合 `-aoa`、`-aou`、`-aos` 解到各自一次性目录。通过文件字节识别内外包。仅使用可丢弃的合成副本复现。
- `parts` 在包内加入与原卷同名、正文 `my-file` 的文件和 164,243 字节随机图纸，按 65,536 字节分卷。Bandizip 制标准卷，7-Zip 制数字卷，原组先通过各自的测试。解压后重测原组并对照每卷哈希。记录中的 `valid` 指原组可测，`payload` 指取出的图纸匹配。其余压缩分卷大小为 1 MiB。`mixed` 和 `again` 使用真实旧首卷，后者额外通过应用请求重开。
- 现有定向 Vitest 9 个文件 197 项通过，Rust 50 项通过。原桌面默认脚本 20 个命名检查点通过，另跑字典与 3 组分卷检查通过。按[样本定义](../scripts/volume-interop.mjs)为 ZIP/ZIPX 4、7Z 3、RAR 9 个补卷互操作样本，含密码和部分文件头加密。这些结果不能替代上述同名覆盖和跨任务验证。没有重跑全部 CI 或发布验证。
- 本分支保留报告、交接、脱敏数据和截图，未提交临时注入脚本、程序、用户配置和原始测试目录。以下命令复跑仓库已有对照。新增场景按第 1 节与本节复现，正式开发时应把它们固化为仓库可重跑测试。

```powershell
node node_modules/vitest/vitest.mjs run taskConcurrency.test pendingDrafts.test compression.test.ts CompressionView.test.ts DecompressView.test.ts contextActions.test ConflictResolutionModal.test
cargo test --manifest-path src-tauri/Cargo.toml --locked --lib -- extraction_transaction::tests output_publish_transaction::tests split_archive_detector::tests --test-threads=3
node scripts/test-roadmap-desktop.mjs --optimized --built
node scripts/test-roadmap-desktop.mjs --optimized --built --only=zstd-dictionary,volume-zip,volume-7z,volume-rar
```

首次运行桌面脚本去掉 `--built`。扩展分卷组需具备脚本指定的 Bandizip、7-Zip 与两代 RAR 工具。
