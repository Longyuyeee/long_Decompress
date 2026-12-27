# Long解压设计、系统接入与开发流程评审

2026-12-27 · 研究结论与实施建议 · 未改变产品行为

> 同日[第二轮评审](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_2.md)新增重叠目录规则的重复执行实证，调整了开发优先级。下文保留第一轮结论与基线。

**建议启动第一批正式开发。** 按补卷入口、自动化队列满额时的空闲开销、归档库筛选的顺序推进。三项都有可复现的场景和明确的验收条件。整套方案仍有未覆盖的环境和状态，不具备宣告全面兼容或封板的依据。

| 决策 | 判断依据 |
| --- | --- |
| 保留现有桌面架构、八个主入口和视觉风格 | 双栏、单条行内展开、多选弹窗、独立特殊压缩、按需解释、主题和低动效已经落地。用户痛点集中在跨页面动作、异常后的下一步和后台开销。 |
| 优先让同一个操作在不同入口给出一致结果 | 两个补卷按钮指向未注册命令，归档库查询会漏掉已索引的压缩包。先用短路径修复，再从真实用例提炼共享规则。 |
| 优先处理队列达到上限后的重复工作 | 本机暂停队列，200 份来源和 201 份来源只差一份，后者触发了可重复的 CPU 增量。不能用停止监听或拉长所有计时器解决。 |
| 暂不整体换 UI、迁移 Tauri 或替换压缩引擎 | 这些改动无法直接修复已复现的问题。后续按同一套用户场景独立对照，有净收益再引入。 |

## 1. 范围和证据

- 正式基线为 [v1.10.1](https://github.com/Longyuyeee/long_Decompress/releases/tag/v1.10.1)，主线 `b8e4e651`。本次检查 [开发分支 5b971738](https://github.com/Longyuyeee/long_Decompress/commit/5b97173812909ad7181b70538feeb73b34eb2af2)，含两轮[空闲优化](IDLE_RESOURCE_USAGE.md)。[手动 CI 记录](https://github.com/Longyuyeee/long_Decompress/actions/runs/52055912594)验证的是开发构建打包，不能代替安装升级验证。
- 对照[导航](../src/utils/navigation.ts)、[路由](../src/router/index.ts)、Vue 组件、Pinia、[命令注册](../src-tauri/src/main.rs)、Rust 服务及 CI 和发布工作流进行检查。覆盖全部主入口、工具页和关键公共能力，未逐条运行所有命令、格式和硬件组合。
- 本轮在本机运行四次隔离的 Windows 优化版 desktop-e2e 实例，使用独立 WebView2、SQLite 和合成文件。沿用[桌面测试驱动](../scripts/test-roadmap-desktop.mjs)并在临时目录增加研究场景。调用实际 Rust 命令和自动化队列，未改安装版，未接触个人档案。四次退出码均为 0，采样未见测试进程残留。这表示观察完成，以下缺陷均未修复。
- 复看已有 920 × 620 的双栏、工作流、设置和混合结果截图，核对当前模板与测试。参考[界面实测索引](../design/v1.10.0/secondary/actual/README.md)。本轮没有修改页面，未将旧截图视作新版安装证据。竞品依据公开文档、仓库和包元数据，未在同机跑性能排名。

## 2. 三个可直接开发的问题

### 2.1 “我已经知道缺哪卷，点打开文件夹却没反应”

[事件中心](../src/components/layouts/EventCenter.vue#L73)的“打开分卷所在文件夹”和[失败重试](../src/components/tasks/FailedExtractionRetry.vue#L95)的“打开分卷目录”都调用 `open_folder_in_explorer`。主线和开发分支均如此。隔离实例传入存在的补卷目录，原生命令返回 `command open_folder_in_explorer not found`。这是命令级复现，尚未通过两个按钮操作真实资源管理器。

[注册表](../src-tauri/src/main.rs#L631)已有 `open_in_explorer`。[Windows 实现](../src-tauri/src/commands/system_integration.rs#L230)对文件执行定位，对目录执行打开。建议共用“打开来源所在目录”动作，复用 [parentDirectory](../src/utils/resultLocation.ts#L20)，保留调用方各自的错误反馈。目录失效要给出“来源目录已移走，可重新选择”，不要吞掉异常或跳去默认目录。

**验收**　用缺少 `.002` 的真实加密 ZIP，从事件中心和失败重试分别进入。检查打开的是同一个父目录，覆盖中文、空格、盘符根目录、断开共享、已移走目录。失败保留原任务、其他勾选和输出设置。补齐后只执行一次，校验输出内容，默认保留原卷。顺带回归历史定位文件与打开目录的区别。

### 2.2 “搜名字能找到，筛选压缩包反而消失”

在 ZIP 内放六项，调用 `library_add → library_index → library_search`，仅切换[归档资源库](../src/views/ArchiveLibraryView.vue#L150)的“文件类型”。四次结果一致。

| 包内条目 | 全部 | 压缩包 | 应有行为 |
| --- | --- | --- | --- |
| 内层.zip、图册.tar.gz | 2 | 2 | 保留 |
| 源码.tgz、目标.zipx | 2 | 0 | 两项都应被找到 |
| 笔记.txt、临时.exe | 2 | 0 | 继续排除，一般 EXE 不等同于自解压包 |

TGZ 由 TAR 再经 gzip 生成。ZIPX 是原脚本生成的 ZIP 家族容器使用 `.zipx` 文件名，仅验证文件分类，未验证 XZ 方法。另用内存 SQLite 复核 `.alz`、`.egg`、`.tar.lz4` 也不在现有筛选条件中，未用它们进行桌面解码测试。

[来源发现](../src-tauri/src/services/archive_library.rs#L44)复用引擎可浏览扩展名及分卷检测。[包内索引和筛选](../src-tauri/src/services/archive_library.rs#L223)保存末级后缀，只将 zip、tar、7z、rar、gz、xz、bz2、zst 归到“压缩包”。`.tar.gz` 恰好按 gz 命中，等价的 tgz 被漏掉。**来源能否浏览、包内文件属于哪一类、当前能否解压是三个问题。**

**验收**　先为常见归档和等价后缀统一分类，包括大写。保留文本、普通程序和文档反例。不能把引擎报告的所有后缀直接归为压缩包，例如它也能识别部分办公文档。复合后缀、数字卷和自解压候选另判。SQL 总数、分页、保存的搜索、收藏和标签筛选同时生效，测试跨 50 条边界。旧索引无须重建就能命中新增的单后缀。复杂后缀若需新增字段，先提供旧库读取和后台补齐方案。

### 2.3 “我已暂停下载目录的工作流，为什么还在用 CPU”

在同一台 16 逻辑处理器机器上，用实际 `repack` 方案和一个递归 ZIP 规则，稳定时间 3 秒，包含已有文件，队列暂停，输出目录在监控目录之外。每个来源为不同路径的有效 ZIP。保持测试窗口隐藏启动，不主动切前台。进程组包括程序及其 WebView2 子进程，核对各采样段进程集合相同。

| 运行 | 来源数 | 队列情况 | 实际秒数 | 进程组 CPU 毫秒 | 其中主进程毫秒 | 折算整机平均 CPU |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| A | 0 | 启用空目录规则 | 22.559 | 0 | 0 | 未计到增量 |
| A | 180 | 稳定等待 | 17.387 | 15.625 | 0 | 0.006% |
| B | 200 | 刚好达到上限 | 17.386 | 46.875 | 31.250 | 0.017% |
| A | 201 | 200 个等待，出现满额提示 | 17.390 | 500.000 | 468.750 | 0.180% |
| B | 201 | 同一规则再加一份 | 17.357 | 531.250 | 531.250 | 0.191% |
| B | 201 | 不再操作，重复取样 | 17.389 | 546.875 | 531.250 | 0.197% |

整机占比按进程组 CPU 时间除以实际时长和 16 计算。采样来自短时测试构建，隐藏启动时页面报告 `visibilityState=visible`，不能当作最小化、托盘或安装版数据。**差异可重复，绝对值不足以解释用户遇到的所有高占用。** 不推断其他机器的峰值。此前缺一卷的 2,176 文件场景已由约 1.21% 降到 0.006%，见[前一轮数据](IDLE_RESOURCE_USAGE.md#第二轮-cpu-排查)，两组负载不同。

**根因判断**　[自动化调度](../src/stores/workflowAutomation.ts#L14)在规则启用时约每两秒检查一次。暂停阻止派发，仍然观察新文件。[观察逻辑](../src-tauri/src/services/workflow_triggers.rs#L644)在第 201 个来源处触发上限错误。[轮询逻辑](../src-tauri/src/services/workflow_triggers.rs#L759)把观察错误转换为立即复查标记，下次又可能遍历目录、查询已见来源并重新写入排队项。静态路径与主进程增量吻合，尚未用逐函数采样确定每一步的开销比例。

**约束**　独立运行中取消一个已排队任务，约 2.64 秒后观察到唯一的新来源补位。继续等待 6.5 秒后仍有 200 个不同来源排队、1 个取消，满额提示消失，始终暂停。优化必须保住该语义，不能简单停止观察。

**建议实现顺序**

1. 区分等待文件写完、队列已满、目录不可访问、监听注册失败。队列已满时继续核对已入队来源，暂缓接纳新来源，避免遇到第一个超额来源就跳过后面的已有项。不得把未接纳来源标为已处理。
2. 容量释放时通知所有受该全局上限影响的规则。合并重复文件通知，文件变化、规则编辑、手动恢复和补卷能及时唤醒。保留周期补查与派发前来源复核。持续失败采用有上限的退避，文件写入稳定检查继续短周期运行。
3. 先测再改状态返回。[快照](../src-tauri/src/services/workflow_triggers.rs#L167)最多读取 701 项，正常轮询末尾返回规则、计划及队列，前端整体替换。无变化时考虑只返回变更序号和必要派发信号，序号丢失或重启则重新拉取。不能跳过到期计划、手动“立即运行”、补充密码和空闲执行器恢复。现有 `RUNS_CHANGED` 已跳过无变化的运行记录同步，应保留。
4. 保持[目录草稿监听](../src/App.vue#L481)与自动执行分离。前者目前按事件接收、约 60 秒补查，监听注册失败时约 1.5 秒轮询。后者有约 30 秒目录补查和 2 秒调度。只对重复失败和集中补查优化，不让节能模式改变执行授权。

**另一次独立查询实验**　预热 3 次，再串行调用 21 次 `workflow_trigger_poll`。空目录规则的返回状态重新编码为 UTF-8 JSON 后为 535 字节，往返中位数 0.70 ms。180 项时 289,542 字节，两组中位数均为 10.90 ms，P95 为 12.00 / 12.30 ms。包含每项的方案和路径。这里测的是返回对象大小和调用耗时，未测传输层实际字节，也未把主动循环混入上述自然轮询采样。

**建议验收目标，尚未达成**　以同机同构建的 200 项为对照，每组至少 3 次、每次 90 秒，覆盖周期补查。201 项稳定后不再每次轮询都完整扫描，无变化时不重复写同一排队项。补位在两个调度周期内可见，来源仍在写入时继续等待。覆盖多规则、取消、暂停恢复、目录断开再连接、漏通知和程序重启。记录进程组 CPU、扫描次数、队列更新次数、唤醒延迟和输出哈希，确保不漏、不重、不提前派发。

## 3. 哪些热门方案值得采用

2026-12-27 北京时间 12:37–12:51，通过 [GitHub 仓库 API](https://docs.github.com/en/rest/repos/repos#get-a-repository) 的 `stargazers_count` 和按星数排序的仓库搜索取样。筛选 [Vue 组件](https://github.com/topics/vue-components)、[文件管理](https://github.com/topics/file-manager)及归档相关项目，再补充原生桌面、自动化和直接竞品。Stars 是累计关注度，项目规模、历史和用户群不同，表内为相关样本，未统计近期增速或宣称全站排名。例如高星的 [Element](https://github.com/ElemeFE/element)（53,936）面向 Vue 2，直接接入现有 Vue 3 的优先级很低。

### 界面与交互

| 方案与 Stars | 可以拿来的设计 | 对 Long解压的判断 |
| --- | --- | --- |
| [shadcn/ui](https://github.com/shadcn-ui/ui) 131,713 · [shadcn-vue](https://github.com/unovue/shadcn-vue) 10,941 | [可组合的组件源码](https://ui.shadcn.com/docs)，业务控制外观和交互 | 沿用现有 Modal、HelpHint、ThemedSelect。借鉴插槽、键盘和状态示例。Vue 移植版另核对 Tailwind 版本、样式变量和维护成本。 |
| [Ant Design](https://github.com/ant-design/ant-design) 100,785 | [结果页](https://ant.design/components/result/)区分结论、描述和操作 | 套用在批次结果，优先显示“1 项缺卷，2 项已完成”和单一主操作。现有紧凑列表不需要每项铺大卡片。 |
| [Vuetify](https://github.com/vuetifyjs/vuetify) 41,061 · [Element Plus](https://github.com/element-plus/element-plus) 27,910 · [Quasar](https://github.com/quasarframework/quasar) 27,201 | [数据表](https://vuetifyjs.com/en/components/data-tables/basics/)、[虚拟化](https://element-plus.org/en-US/component/table-v2.html)、[虚拟滚动](https://quasar.dev/vue-components/virtual-scroll/) | 看数据窗口、选择和滚动的处理。双栏已有虚拟列表，先测拖放、展开行高度和键盘定位。引入整套主题会增加兼容工作。 |
| [Fluent UI](https://github.com/microsoft/fluentui) 20,493 | Windows 的[非阻塞提示](https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/infobar)和[进度反馈](https://learn.microsoft.com/en-us/windows/apps/design/controls/progress-controls) | 缺卷、排队已满保留原位操作，覆盖和删除需要确认。进度环外有明确命名的任务按钮。保留九种主题。 |
| [PrimeVue](https://github.com/primefaces/primevue) 14,449 · [Reka UI](https://github.com/unovue/reka-ui) 7,024 | [无样式模式](https://primevue.org/theming/unstyled/)和[弹窗焦点管理](https://www.reka-ui.com/docs/components/dialog) | 复杂弹窗若无法稳定处理嵌套、焦点归还、Esc，可单独试 Reka。已有 PrimeIcons，不代表装了 PrimeVue。先在一个非关键弹窗比较，不建议同时引入两套。 |

**接入成本核对**　锁文件为 [Vue 3.5.40、Pinia 2.3.1、Vue Router 4.6.4、Vite 8.2.1、Tailwind 3.4.19、Tauri JS API 1.6.0](../package-lock.json) 与 [Tauri Rust 1.8.3](../src-tauri/Cargo.lock)。查询 npm 声明，示例 [Reka UI 2.13.1](https://registry.npmjs.org/reka-ui/2.13.1) 要求 Vue ≥3.5.22，Nuxt 相关依赖可选，[PrimeVue 5.0.6](https://registry.npmjs.org/primevue/5.0.6) 要求 ^3.5.0，[Element Plus 2.14.10](https://registry.npmjs.org/element-plus/2.14.10) 要求 ^3.3.7。三者的 Vue 范围均匹配，未安装验证构建、体积、WebView2 或主题。现阶段优先完善已有组件。

### 真实软件的操作设计

| 对照对象 | 值得借鉴 | 我们下一处改动 |
| --- | --- | --- |
| [7-Zip](https://www.7-zip.org/) · [源码](https://github.com/ip7z/7zip) 4,905 | 明确区分创建和仅解包 | 设置页按“我想做什么”筛选，分别列出读取、创建、密码、文件名加密、分卷、预览、校验和修复。列出可用条件与当前设备缺什么。 |
| [Bandizip](https://www.bandisoft.com/bandizip/) | 预览、智能解压、文件名编码、损坏 ZIP 另存取回 | 在选定任务上预览最终目录、将合并的内容与异常，名称乱码时可改编码。智能目录由用户开启，手动选择不被覆盖。取回结果与完整解压分开。 |
| [WinRAR](https://www.win-rar.com/products-winrar.html?L=2) | 分卷、恢复记录 | 缺卷列出需补文件，损坏显示可用恢复依据、预计保留内容及限制。无证据时明确“暂不能确定”，创建 RAR 仍取决于 WinRAR。 |
| [PeaZip](https://peazip.github.io/) · [源码](https://github.com/peazip/PeaZip) 8,348 | 可在控制台复查并复用 GUI 定义的任务 | 复用配置组、草稿和工作流，显示可读的输入、输出、卷型和覆盖差异。计划中用“执行时提供”表示密码，不导出含凭据的命令行。 |
| [PowerToys](https://github.com/microsoft/PowerToys) 143,059 | [PowerRename](https://learn.microsoft.com/en-us/windows/powertoys/powerrename)预览原值与新值，能只看有变化的项 | 在现有整批预览增加“只看变化 / 只看冲突”，解释哪些被跳过。过滤只改变视图，不能改变执行勾选。 |
| [Files](https://github.com/files-community/Files) 47,555 · [Yazi](https://github.com/sxyazi/yazi) 44,333 | [双栏与标签](https://files.community/docs/features/dual-pane)、异步文件操作 | 突出当前栏、目标栏和所选项。切换预览只接纳最新请求，取消后回收句柄。从历史打开包，返回时恢复所在标签、滚动和选择。 |
| [NanaZip](https://github.com/M2Team/NanaZip) 17,149 | Windows 10/11 资源管理器入口 | 统一经典菜单、新版菜单、多选、首次启动与已运行转交的任务语义，安装态分别验证。不能根据开发窗口成功推断菜单已注册。 |
| [KeePassXC](https://github.com/keepassxreboot/keepassxc) 30,888 | [查看旧条目与恢复](https://keepassxc.org/docs/KeePassXC_UserGuide) | 利用已有旧密码关联和备份预览，合并前展示受影响的归档数量，恢复后验证关联。避免为此把敏感内容放到普通任务历史。 |
| [HandBrake](https://github.com/HandBrake/HandBrake) 25,583 | [逐项配置后排队](https://handbrake.fr/docs/en/latest/advanced/queue.html) | 图片、视频、PDF 继续独立展示。队列统一取消和定位，结果区分别说明实际大小、音轨保留、PDF 检查与跳过原因。 |

### 架构与流程

| 参考 | 取舍 |
| --- | --- |
| [Tauri](https://github.com/tauri-apps/tauri) 114,266 · [tauri-specta](https://github.com/specta-rs/tauri-specta) 824 · [ts-rs](https://github.com/Aleph-Alpha/ts-rs) 1,984 | 先对现有命令清单和 Vue 调用做自动核对。类型生成器先试一个不带敏感信息的响应，验证 serde 字段名、可空值和大文件字节数。Tauri 1 适配未验证。[迁移到 v2](https://v2.tauri.app/start/migrate/from-tauri-1/)涉及插件、权限、配置及更新路径，单独验证，不和队列修复绑定。 |
| [Syncthing](https://github.com/syncthing/syncthing) 92,207 · [notify](https://github.com/notify-rs/notify) 3,510 | 借鉴[变化通知、合并、错开全量补扫](https://docs.syncthing.net/users/syncing.html)。已有 notify，先区分目录变动、容量释放与时间到期，避免全部规则同时扫描。保留无通知环境的兜底。 |
| [XState](https://github.com/statelyai/xstate) 30,701 | 借鉴[带条件的状态转换](https://stately.ai/docs/guards)。用任务表和测试约束“缺卷不能派发，取消后迟到的完成事件不能改成成功”。沿用 Rust 执行与 Pinia 展示，避免出现两个调度器。 |
| [TanStack Virtual](https://github.com/TanStack/virtual) 7,273 · [tracing](https://github.com/tokio-rs/tracing) 7,107 | 先增加测试态的计数和分段耗时。仅在现有列表无法达到实测目标时对照 [Vue 虚拟化](https://tanstack.com/virtual/latest/docs/framework/vue/vue-virtual)。长期记录只保留耗时、数量和类型。 |
| [libarchive](https://github.com/libarchive/libarchive) 3,698 | 多格式流式读写可作为未来只读缺口的对照，先用有证据的样本验证。项目已有[定制 ZIP、7Z、RAR 依赖](../src-tauri/Cargo.toml#L136)，现有分卷、部分取回、取消和错误区分不能随引擎切换退化。 |

## 4. 每个系统怎样接入

建议保留现有入口，按三类信息对齐。**能力**回答这台机器对这份来源能做什么，**计划**说明这次会改变什么，**结果**说明实际发生了什么以及下一步。下面的“复用”只表示已有合适的接口，“适配”表示需要修改或验证，“独立”表示只共享部分行为。三类均不等同于本轮全量通过。

| 系统 | 现有接点与可复用内容 | 还需处理或验证 |
| --- | --- | --- |
| 解压中心、拖入、补卷 | [卷组识别](../src/utils/archiveSource.ts)、[等待补卷](../src/stores/waitingVolumes.ts) | **适配，优先**。从任一卷进入同一组，缺卷先补卷。有明确损坏证据时说明损坏，只有需要密码时才请求输入。遇到加密数据歧义保留不确定性。 |
| 压缩中心、配置组 | [格式表](../src/utils/compressionFormat.ts)、[压缩配置](../src/stores/compression.ts) | **适配**。格式、输入数量、引擎和密码共同决定可选项。区分标准多卷、原生卷、数字切片。旧配置不支持时提示受影响的项，禁止静默取消密码或分卷。 |
| 转换、ZIP 编辑、ZPAQ 增量 | [转换](../src/stores/archiveConversion.ts)、[另存](../src/stores/zipEdit.ts)、[包内浏览](../src/views/ArchiveBrowserView.vue) | **适配**。区分原包与新包密码，预览变更清单、卷名、快照、剩余空间与风险。目标冲突、取消或发布失败时核对原包与已发布文件。 |
| 特殊压缩 | [独立入口](../src/views/SpecialCompressionView.vue)、[媒体失败归类](../src/utils/mediaFailure.ts) | **独立**。图片判断跳过或保留原图，视频核对音轨与实际大小，PDF 核对签名及结果检查。共享取消、重试、进度和定位，不能套用归档密码、分卷或同一成功判断。 |
| 双栏文件浏览器、包内预览 | [双栏](../src/components/file-manager/DualPaneFileManager.vue)、[列表](../src/components/file-manager/FilePaneList.vue) | **复用**。已有超过 80 项启用虚拟列表、缓存标签。验证大目录与跨标签切换，旧请求不能覆盖新选择。对照快速连续预览、关闭 3 秒和 30 秒后的内存及帧时间。 |
| 工具中心 · 资料对比 | [对比状态](../src/stores/sourceComparison.ts)、[差异包](../src-tauri/src/services/comparison_package.rs) | **复用**。差异、不可读、未比较分别展示。只看变化时保留原选择。来源变化后重新核对再生成差异包。 |
| 工具中心 · 工作流 | [前端调度](../src/stores/workflowAutomation.ts)、[计划](../src-tauri/src/services/workflow_schedules.rs)、[恢复](../src-tauri/src/services/workflow_recovery.rs) | **适配，优先**。先处理满额与补位，再测无变化快照。保留重启、定时任务重叠、取消、凭据只在当前会话和前序产物复核。 |
| 工具中心 · 归档资源库 | [资源库](../src/stores/archiveLibrary.ts)、[取回](../src/stores/libraryRetrieval.ts) | **适配，优先**。分类改进不应改变格式可执行性。索引过期、源文件移走、同名不同来源、旧搜索和跨页计数均需回归。 |
| 工具中心 · 文件完整性 | [完整性界面](../src/views/FileIntegrityView.vue)、[校验操作](../src/composables/useChecksumOperation.ts) | **独立**。校验清单匹配、归档内数据校验、部分取回是三种证据。缺文件、不可读、值不符和取消要保留不同结果。 |
| 密码保险箱、关联、备份 | [归档身份](../src/utils/linkedArchive.ts)、[备份](../src/utils/vaultBackup.ts) | **独立**。统一条目引用，不统一存放明文。编辑后旧包、新包、合并失败重试及备份恢复分别核对。锁定、失焦、诊断导出后检查遮盖。 |
| 历史任务、事件中心、任务监控 | [历史](../src/stores/history.ts)、[任务](../src/stores/task.ts)、[最终原因](../src/utils/taskFailure.ts) | **适配**。同一任务在三个入口显示同一最终原因、实际产物和可用操作。只重试失败项，用户取消不能变成失败。历史 500 条窗口与全库查询范围分开。 |
| 设置、主题、快捷键、语言 | [设置](../src/views/SettingsView.vue)、[公共组件](../src/components/ui/)、[翻译](../src/i18n/index.ts) | **复用**。保留双语和主题，浅色、暗色、低动效、小窗口、长路径优先。检查下拉、弹窗返回焦点、隐藏提示后的键盘操作。 |
| 原生引擎、外部工具、格式检测 | [探测](../src-tauri/src/utils/archive_tools.rs)、[前端读取](../src/composables/useArchiveEngine.ts) | **适配**。7-Zip 缺失或无法启动时当前探测会提前返回，后续 ALZ、EGG、ZPAQ 独立工具未在此路径枚举。需在隔离包分别测试缺失、仅部分引擎、运行时刷新，不能推出其他引擎都失效。 |
| 任务调度、进度、输出与回滚 | [任务管理](../src-tauri/src/task_queue/task_manager.rs)、[解压事务](../src-tauri/src/services/extraction_transaction.rs)、[输出提交](../src-tauri/src/services/output_publish_transaction.rs) | **适配**。按任务和执行轮次处理事件，迟到进度不能改写终态。保留媒体与归档各自的提交检查。磁盘满、失败回滚不完整、任务成功但历史保存失败均要区分。 |
| SQLite、配置、待处理草稿 | [数据库](../src-tauri/src/database/)、[草稿](../src/stores/pendingDrafts.ts)、[输出定位](../src/utils/resultLocation.ts) | **复用**。旧记录字段缺失时允许只读，重新执行前检查来源、当前能力和目标。不能据计划路径显示实际产物。旧配置、备份和未完成任务用隔离副本验迁移。 |
| Windows 入口、监控目录、托盘 | [系统集成](../src-tauri/src/system_integration/)、[目录监控](../src-tauri/src/services/watch_folder_service.rs) | **适配**。文件关联、右键多选、拖放、剪贴板、启动转交共用来源识别。隐藏不影响派发、退出确认和恢复。多显示器及不同 DPI 下检查拖动、缩放和松键。 |
| 安装、卸载、更新 | [更新状态](../src/stores/update.ts)、[发布流程](../../.github/workflows/release.yml) | **独立**。按 Windows 10/11 x64 范围测试干净安装、旧版升级、更新失败、保留用户资料和卸载菜单残留。Windows N 维持暂不保证支持的决定。其他平台没有本次发布依据。 |

### 跨模块必须说清的三个问题

**能力从哪里来。** 前端格式表静态统计有 44 个可创建配置项，包含复合格式及加密变体，不能作为独立格式数。建议按“格式族、方法、卷型、密码类型、输入类型、操作、设备能力”查询。共享稳定的格式标识和分类别名，原生层返回当前设备条件，执行前复核真实来源。返回“可用 / 缺组件 / 需检查 / 不支持”和原因，分开处理，不用一个全局开关。示例为 TAR.GZ 与 TGZ 应归同类，ZIP 与 ZIPX 需要区分方法，RAR 读取能力不代表可创建，通用 EXE 不做默认关联。

**执行前用户看到什么。** 复用整批预览和配置组，显示来源、目标、会新增或合并的文件、预计卷名与跳过原因。对耗时或未检查的信息标明“执行时核对”。普通单项不增确认步骤。只有覆盖、删除源文件等有实际影响的动作明确确认。保留用户要求的独立特殊压缩、解释放问号、统计弹窗、长名称不遮后缀，不恢复已移除的快速打包勾选。

**失败后能否接着做。** [现有任务层](../src/stores/task.ts#L162)已补齐最终失败原因，[监控](../src/components/ui/GlobalProgressBar.vue#L429)有错误文本时会展示。既有小窗截图中只有“失败”，核对[测试数据](../e2e/task-summary-outcomes.spec.ts#L49)发现其直接写状态，未提供错误，不能据此判定真实失败任务都缺少原因。下一步用实际损坏包、缺卷、密码不符、磁盘满、权限不足、用户取消各跑一遍。展示层保留原因、受影响的对象、是否已写入和一个优先操作。重试创建新执行记录，不修改上一条失败原因。

## 5. 开发流程怎么改

### 先补测试能发现的缺口

- **命令接入。** 本次用 Vue SFC 编译器读取脚本并通过 TypeScript AST 枚举 `invoke` 和 `*.invoke`。在 `src` 下 252 个 TS/Vue 文件中，排除测试、声明文件，包含桌面测试桥。324 处调用中 6 处为动态参数。192 个不同的字面量命令中 191 个在 `generate_handler!` 找到，唯一缺失名出现在补卷的两个组件。Rust 入口静态列出 19 个命令模块、217 个注册名。字面量未引用的命令不代表无用，名字匹配也不能证明参数和返回值正确。把此次核对做成自动测试，动态的校验、工作流、嵌套解压、系统菜单、文件移动与更新逐一列出允许值，再跑真实调用。
- **界面一致性。** 130 个 Vue 文件的模板语法树中有 77 处 `Modal`、108 处 `HelpHint`，原生 `select` 和 `ThemedSelect` 各 50 处。这是代码使用点，不是屏幕控件数。先查长路径、禁用原因、键盘、弹层遮挡和列表滚动。按 [WAI 弹窗](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)、[选项列表](https://www.w3.org/WAI/ARIA/apg/patterns/listbox/)和[操作菜单](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/)分别核对。保留[现有焦点逻辑](../src/components/ui/Modal.vue#L138)，没有问题的原生控件不必为统一数量而替换。
- **测试可信度。** 前轮开发基线 `af328ad2` 与 `5b971738` 均留下两项 Playwright 失败。[分卷测试](../e2e/split-progress.spec.ts#L64)查找“查看产物”，[实际按钮](../src/components/compression/ArchiveOutputSummary.vue#L17)为“查看文件 · 2 卷”等。[混合结果测试](../e2e/task-summary-outcomes.spec.ts#L61)预期 920 × 620 有文字，[紧凑样式](../src/components/ui/GlobalProgressBar.vue#L496)在宽 ≤980 或高 ≤640 时隐藏文字。保留失败记录，改动前先确定小窗对失败与取消的可发现性。不能仅以隐藏的文本或 title 通过验收。按 [Playwright 建议](https://playwright.dev/docs/best-practices)检查用户动作、可访问名称与实际输出。小窗口须能识别异常、打开详情、查看两卷并定位正确文件。若无法区分状态要先改产品。
- **持续集成。** 现有 [CI](../../.github/workflows/ci.yml)负责 Windows 版本身份、NSIS 打包和可选隔离磁盘测试。建议 PR 增加类型检查、命令对照及受影响的前后端测试。依赖真实 WebView2、系统菜单、磁盘故障的案例按影响范围在隔离环境执行。打包成功和业务验证分别记录。
- **版本交接。** [文档导航](README.md)、[开发交接](DEVELOPMENT_HANDOFF.md)与[格式记录](FORMAT_SUPPORT_LEVELS.md)顶部曾分别停在 v1.7.40、v1.8.x 和 v1.7.40。已在入口标明日期及历史性质。保留历史封板结论，发布后用同一提交更新版本入口、功能边界和未测项目。旧规划如 [ZIPX 多流与填充](ARCHIVE_ROADMAP_1.8.2.md)先对照代码和样本，不按规划编号直接宣布已交付或重新排期。

### 分批交付，每批单独回归和审计

| 批次 | 先做什么 | 结束条件 |
| --- | --- | --- |
| 1A · 可开工 | 两个补卷入口改用同一个已注册动作，加入命令对照与目录失效处理 | 真实缺卷从两页打开正确目录，补齐后仅执行一次。查看成功和目录移走时的页面。 |
| 1B · 可开工 | 满额与临时观察失败分流，释放容量时及时补位 | 按第 2.3 节测试。满队列时不持续重扫，取消时补位，无遗漏和重复。保留现有空闲与后台任务回归。 |
| 1C · 可开工 | 修正压缩包分类，处理单后缀和复合后缀的边界 | 六项样本得到四项，跨页总数、旧索引、保存筛选和普通文档反例正确。 |
| 2 · 先用样本定边界 | 解压、压缩、转换、设置和归档库共用按操作查询的能力。完善批量变化预览与失败下一步 | 用完整、缺失、仅部分可用的引擎环境对照同一批样本。从右键、拖入、历史重做与工作流进入，结果和限制一致。 |
| 3 · 数据决定是否实施 | 快照按变化返回、错开周期补查、连续预览与组件局部试验 | 固定负载比较 CPU、延迟、内存、选择与焦点。收益不足保留原实现。Tauri 大版本迁移另立评审。 |

沿用[既有流程](PRODUCT_PLAN_1.9.2_TO_1.10.0.md#推进规则)。每批先记录用户操作和失败基线，再做局部设计和实现，审查变更范围、运行相关回归、亲看涉及页面、附证据提交。每批单独提交并推送，便于回退。若前置条件未满足，明确写“未测”及原因。

- **最小桌面回归**　在应用目录沿用 `npm run test:e2e:desktop:roadmap -- --optimized --only=idle` 和 `--only=cpu` 两个独立场景。第 2 节的新实验尚未纳入正式脚本，应在修复时增加可重复用例。命令检查、目录选择和 UI 操作都需真实桌面覆盖，只模拟响应不能证明连通。
- **界面改动**　查看 920 × 620 默认窗口、760 × 520 紧凑窗口、1280 × 800 展开窗口，交叉检查英文、长路径、125% / 150% Windows DPI、浅色与暗色。浏览器模拟尺寸与真实系统 DPI 分开记录。对照失焦、最小化、托盘和唤回。按 [WebView2 可见性](https://learn.microsoft.com/en-us/microsoft-edge/webview2/reference/win32/icorewebview2controller)与[内存目标](https://learn.microsoft.com/en-us/microsoft-edge/webview2/reference/win32/icorewebview2_19)分别验证，不能为了降低占用挂起需要继续派发任务的脚本。
- **正式发布前**　接续[桌面待验证项](PRODUCT_PLAN_1.9.2_TO_1.10.0.md#下次联调顺序)，复核隔离用户回收站、真实安装态经典与新版菜单、冷启动和已运行多选、退出告警 1412、可见构建大目录与预览后 GPU 内存、升级路径。保留主题与入口，不把单机 GPU 进程私有提交量当作物理显存或泄漏结论。核对版本、安装包、更新清单及说明后再判定发布。

**最终判断**　第一批有明确用户价值、复现证据、修改边界和验收方法，可以正式开发。其余系统已有接入路径，但完整兼容仍取决于真实格式样本、异常恢复、安装升级和硬件验证。此次评审没有进行产品修复、依赖升级、版本变更或发布。
