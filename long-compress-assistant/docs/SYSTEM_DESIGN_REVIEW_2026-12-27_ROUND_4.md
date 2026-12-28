# 第四轮设计评审 · 如何确认解压的是用户选中的那一层

2026-12-27 · 正式版 v1.10.1，主线 `b8e4e651`。评审分支 `codex/idle-resource-usage`，基线 `8ec63b51`，程序代码 `5b971738`。本轮仅研究和复现，未修改产品、版本或现有测试。

**可以正式开发首批修复，当前不能封板。** 这次把“确认外层 ZIP 是否完整”放到[第三轮的双目标恢复](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_3.md)之前。理由是来源一旦读错，哪怕交付到两个位置、重启恢复和重试都做对了，仍会交付错误内容。第一批的范围已足够明确，可以停止通用选型，按下面的样本直接开发。

[隔离实测记录](evidence/design-2026-12-27/round-4/observations.json)中 `split` 和 `workflow` 是真实分卷，`zip` 和 `cross` 是普通 ZIP 截断，`sameBytes` 是同一份内容换存放方式。以下均为修复前结果。

## 1. 用户收到两卷，只下载好第一卷

外包不加密，包含清单和一个按“存储”方式放进去的 ZIP。把外包按 64 KiB 数字切卷，特意让末卷只剩 225 字节。分别用明文子包和有密码子包，保留完整组作对照。用解压中心处理右键“解压到此处”的请求，未启用递归解压。

| 实际收到 | 浏览与完整性检查 | 解压结果及历史 | 工作流“解压后重新打包” |
| --- | --- | --- | --- |
| 明文子包，2/2 卷 | 清单、明文.zip，校验通过 | 两件齐全，内容相符 | 新包包含两件 |
| 明文子包，1/2 卷 | 只列出子包里的交付说明.txt，校验仍通过 | 只写出交付说明.txt，历史显示成功 | 两步都显示完成，197 字节的新包只有交付说明.txt |
| 加密子包，5/5 卷 | 清单、资料.zip，校验通过 | 外包无需密码，两件内容相符 | 新包包含两件 |
| 加密子包，4/5 卷 | 只列出子包里的资料.bin，校验要求密码 | 解压失败，历史类别未分类，提示输入密码 | 解压步骤失败，未打包 |

四组的分卷检测都返回 `is_complete=true`。随附 7-Zip 26.04 对两份完整输入返回 0，两份少尾输入均返回 2，提示归档提前结束。用 7-Zip 独立列出工作流输出，证实少尾明文组确实只打包了子包内文件。**新包本身可读，交付内容却错了。** 测试中未开启删除来源。未观察到实际删除行为。

另有三组交叉证据。

- **无分卷也会发生。** 普通 ZIP 包含外层清单和存储的子包，截去最后 10 或 22 字节。明文子包出现同样的“通过”，加密子包则要求密码。转换普通 ZIP 到新 ZIP 时，少 10 字节的明文组也生成了仅含子包内容的新文件。原始输入仍在。无嵌套的普通包与加密包截掉相同字节均被识别为结构异常。不能据此推断所有密码失败都源于这一问题。
- **同样的内容，索引结论随分片改变。** 取缺尾的 65,536 字节，分别存为普通 ZIP、一片 .001、两片各 32 KiB。按顺序拼接的 SHA-256 完全相同。三个入口浏览均误列子包，完整性检查均通过。资料对比三次都拒绝，归档库前两次拒绝、两片时却建库成功并收录交付说明.txt。另一组加密子包少末卷时，归档库状态是“需要密码”。
- **合法对照不能被拦截。** 只有 .001 但内容完整、最后一片只有 10 字节且尾记录跨片，均可校验、解压并匹配原文件。带合法包注释的整包能浏览、校验、对比和建库。另测完整 ZIP 后追加同样文本，7-Zip 测试返回 0，当前浏览与校验可用，对比和建库会拒绝。追加数据需要区分具体格式和操作，不能把所有尾后字节都当作损坏。

### 为什么会这样

1. [分卷检测](../src-tauri/src/services/split_archive_detector.rs#L433)按已有编号找间隙。缺 .002、同时存在 .003，有证据指出缺 .002。缺最后一片时，连续编号本身无法证明还有下一片。[解压中心](../src/views/DecompressView.vue#L306)据此决定进入等待补卷还是建立任务。
2. [逻辑输入流](../src-tauri/src/services/numeric_volume_reader.rs#L53)支持单文件、数字片、标准 ZIP 多卷等。[当前 ZIP 依赖](../src-tauri/vendor/zip/src/spec.rs#L805)从后向前查找中央目录结束记录（EOCD），解析候选失败会继续，兼容注释后有数据的文件，并支持推算起始偏移。若外层尾部不完整，存储的子包仍保留一份可解析的目录。这与本轮读到的文件名和加密标志吻合。没有逐指令追踪每个候选。
3. [浏览](../src-tauri/src/services/archive_browser.rs#L79)、[密码预检](../src-tauri/src/services/universal_engine.rs#L99)、[条目选择](../src-tauri/src/services/zip_selection.rs#L49)、[完整性检查](../src-tauri/src/services/compression_verification.rs#L93)都可能基于这份目录。即使读完它的所有条目，也不能证明读到了用户选择的外包。[工作流](../src/stores/workflows.ts#L279)和[转换](../src/stores/archiveConversion.ts#L398)会继续消费结果。
4. [资料对比](../src-tauri/src/services/source_comparison.rs#L345)还校验逻辑流末端的声明条目数。[归档库](../src-tauri/src/services/archive_library.rs#L211)只对单成员且非 MZ 的 ZIP 再做这项检查，且[根据错误文字推断是否上锁](../src-tauri/src/services/archive_library.rs#L181)。[编辑检查](../src-tauri/src/services/zip_edit.rs#L78)能拦住这些损坏样本，但有独立 ZIP 等限制，直接套用会连正常多卷也拒绝。

### 首批设计与用户提示

沿用现有读取器，在 Rust 正常读取入口先确认**选中的归档范围**，让浏览、预检、校验、转换和解压使用同一个结论。前端负责说明和下一步。操作能力、分卷状态、目录可信度、内容校验结果分开保存。

| 证据 | 推荐用户提示和操作 | 执行限制 |
| --- | --- | --- |
| 中间编号缺失或标准卷缺已知终卷 | “还缺 工作.zip.002，放到同一文件夹后重新检查。”提供打开目录、重新检查 | 进入补卷，保留目标与手动选择 |
| 数字卷连续，读不到可靠的外层目录 | “压缩包末尾不完整。请检查是否还有分卷，或重新下载。” | 不虚构下一卷名，不尝试密码、不自动启动，不把推测写成已证实的缺卷 |
| 终卷声明与额外同名文件冲突 | “同目录有同名分卷，卷数与压缩包不一致。”列出冲突文件，允许选另一目录重检 | 不自动拼接、删除、改名或忽略。普通单包可单独验证后让用户明确选择 |
| 只读到子包，无法确认外层 | “只能读到包内的一份压缩包，外层目录不完整。”可另行进入已有恢复流程 | 常规校验、转换、索引和自动任务停止。恢复结果应单列，不能标成整包成功 |
| 已确认外层与所选条目，需要凭据 | 明确显示哪一层需要密码，普通解压只取出内包时不询问内包密码 | 仅在用户选择对应层时进入现有密码流程。未知原因保留技术详情 |

按逻辑流核对结束记录、注释范围、目录位置及条目范围，区分普通 ZIP、ZIP64、前置自解压段、已识别的附加数据、标准多卷和数字切片。要检验候选是否落在外层某个存储条目的数据范围内。证据不足时保留“无法确认”，不能仅靠扫描签名或要求偏移为零一刀切。复用已有分卷及 ZIP64 解析，避免在 Vue 再写解析器。正常路径优先做有界的尾部与目录读取，复杂冲突再深入检查，测量额外 I/O。来源修订变化后提交前重查。恢复模式保留独立的部分读取能力。

[PKWARE ZIP 规范 §4.1.12、§4.3.1](https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT)允许 ZIP 内包含 ZIP，且每个 ZIP 都有自己的目录结束记录。不能以文件中出现多个结束签名直接判坏。已知兼容样本与有歧义的输入需分别处理。

## 2. 压缩、密码分卷、历史重做

用同一个 2,212,584 字节的随机文件，转换的来源是包含它的 ZIP。取三条路径对照。标准 ZIP 选 Deflate，使用已知测试密码。

| 操作 | 压缩中心 | 转换 | 工作流 |
| --- | --- | --- | --- |
| 标准 ZIP 每卷 1 MiB | .z01、.z02、.zip | 同左 | 同左 |
| 标准 ZIP 每卷 4095 MiB | 完成，单文件 | 同左 | 同左 |
| 标准 ZIP 每卷 4096 MiB | 创建任务后失败 | 提交前提示，无新任务 | 创建任务后失败 |
| 数字切卷每卷 4096 MiB | 完成，一片 .001 | 同左 | 同左 |
| 7Z 每卷 1 MiB，输入中保留 ZIP 标准卷参数 | 实际输出 .001～.003 | 同左 | 同左 |

- 三份 1 MiB 标准分卷解压后 SHA-256 与来源相同。通过历史页“再次压缩”确认保留卷型和大小，密码框为空，未填时阻止创建，重新填写、换一个目录并启动后生成三卷，内容再次匹配。四条历史的返回值不含样本密码。7Z 记录中保留了与本次输出无关的 ZIP 卷型，只能据实际格式解释，未观察到 7Z 被错误写为标准 ZIP。
- 4095/4096 测的是配置边界，样本很小，未写入数 GiB 文件。[转换](../src/stores/archiveConversion.ts#L352)和[标准 ZIP 写入器](../src-tauri/src/services/standard_zip_writer.rs#L287)要求 64 KiB ≤ 每卷大小 < 4 GiB。[用途预设](../src/utils/compressionPurpose.ts#L23)、[配置面板](../src/components/compression/CompressionSettingsPanel.vue#L560)、[工作流](../src/utils/workflow.ts#L24)在提交前没有统一检查该上限。
- 建议统一按字节判断，整 MiB 输入时显示“标准 ZIP 每卷可填 1–4095 MiB”，保留转换入口已有小数能力。校验随格式、卷型、预设和重做参数更新，输入错误在字段旁提示，详细原因用问号。提交时定位第一个无效字段，阻止创建无效任务。保留后端校验。数字切卷、7Z、SWM 各按自己的规则，不能全局设 4095。
- 标准 ZIPX 缺 .zx01、.zx02 或 .zipx 时均能指出所缺文件。补齐中间数字卷或 ZIPX 终卷后，等待项可回到待执行。加一份多余的 .zx03 或给完整单包旁放同名旧 .z01 时，[检测器](../src-tauri/src/services/split_archive_detector.rs#L302)取实际最高编号与声明编号的较大值，连续就报告齐全，[读取器](../src-tauri/src/services/standard_zip_reader.rs#L189)随后拒绝。应先列出冲突文件，避免让用户再去找不存在的缺卷。

**界面核对**　在真实压缩页组件填入 4096 再按 Tab。三档均无字段上限、浏览器有效性为真、启动按钮可用。分卷区未横向溢出。两档英文仍有“每卷大小”“ZIP 卷型”“转换压缩包”等中文。窄窗要为字段错误留换行空间，焦点及错误都要能滚到可见区域，不能靠挤小字号解决。

[760×520，125%，英文深色](evidence/design-2026-12-27/round-4/split-760.png) · [920×620，100%，中文浅色](evidence/design-2026-12-27/round-4/split-920.png) · [1280×800，100%，英文森林](evidence/design-2026-12-27/round-4/split-1280.png)

## 3. 热门设计与同类软件

2026-12-27 13:47（UTC+8）按 GitHub 的 zip、archiver、设计系统等主题筛选并补充 Windows、Vue 和测试项目，用[仓库 API](https://docs.github.com/en/rest/repos/repos#get-a-repository)逐项读取累计星数。下表按用途选样，完整数字在证据的 `github` 字段。累计星数反映关注度，无法据此推断本周增速、正确率或本机性能。软件功能参照官方说明，实际在本机对照运行的是 7-Zip。

| 参考对象及星数 | 可借鉴的具体做法 | 在本项目中的决定 |
| --- | --- | --- |
| [shadcn/ui](https://github.com/shadcn-ui/ui) 131,713、[Ant Design](https://github.com/ant-design/ant-design) 100,787 | [Field](https://ui.shadcn.com/docs/components/base/field)关联控件、错误和辅助说明，[Form](https://ant.design/components/form/)支持字段依赖校验 | 格式与卷型变更后即重算大小限制，同一份错误同时支持键盘和读屏，保留现有 Vue 组件 |
| [Element Plus](https://github.com/element-plus/element-plus) 27,910、[Fluent UI](https://github.com/microsoft/fluentui) 20,493、[Reka UI](https://github.com/unovue/reka-ui) 7,024 | [表单规则](https://element-plus.org/en-US/component/form.html)、[字段与帮助按钮](https://fluent2.microsoft.design/components/web/react/core/field/usage)、[本地化数字输入](https://www.reka-ui.com/docs/components/number-field) | 常规解释放问号，阻塞原因始终可见，数值和单位分开。先改分卷这一处，验证英中文、缩放、键盘，再推广 |
| [NanaZip](https://github.com/M2Team/NanaZip) 17,149、[PeaZip](https://github.com/peazip/PeaZip) 8,348、[Keka](https://www.keka.io/en/) [7,842](https://github.com/aonez/Keka) | Windows 集成、卷组与加密能力、按交付限制切分 | 右键、拖入和手动添加用同一次预检。发给别人时明确列出要一起发送的卷、接收方应打开哪一卷 |
| [7-Zip-zstd](https://github.com/mcmilk/7-Zip-zstd) 7,689、[7-Zip](https://github.com/ip7z/7zip) 4,905 | 同一容器存在不同方法和不同读写实现 | 格式表按操作、方法、加密、卷型、引擎版本记录验证结果。先补 ZIP 样本，后续再扩方法，不能按后缀承诺全能力 |
| [JSZip](https://github.com/Stuk/jszip) 10,411、[zip.js](https://github.com/gildas-lormeau/zip.js) 3,924 | [JSZip 的公开限制](https://stuk.github.io/jszip/documentation/limitations.html)包含加密和多卷，[zip.js](https://github.com/gildas-lormeau/zip.js)列有分卷、加密与流式支持 | 借鉴公开能力边界。没有理由把归档再读到 WebView，也不为增加格式直接换库 |
| [Playwright](https://github.com/microsoft/playwright) 103,545、[Vitest](https://github.com/vitest-dev/vitest) 17,695 | [浏览器参数化](https://playwright.dev/docs/test-parameterize)、[表驱动测试](https://vitest.dev/api/test.html) | 复用一张输入和期望清单，分别跑 Rust、桌面、页面。只有磁盘和历史都正确才通过 |

- [WinZip 卷型说明](https://kb.winzip.com/hc/en-us/articles/55550889781012-Split-Zip-file-compatibility-information)和 [Bandizip 的 Z01 指引](https://en.bandisoft.com/bandizip/howto/open-z01/)都明确同组成员与入口。建议交付时直接显示“共 3 个文件，请一起发送，收件人打开 分开.zip”。数字切卷则标出 .001。
- [Bandizip 批量测试](https://en.bandisoft.com/bandizip/help/how-to-test-multiple-archives/)把校验放到文件操作入口。我们已有右键测试，优先让同一包从右键和主界面得到相同原因，批量场景保留每组的独立结果。
- [7-Zip 的 7z 恢复说明](https://www.7-zip.org/recover.html)区分头部、尾部和可恢复数据。借鉴其普通读取和救援的区分。ZIP 的证据按自身格式处理。独立工具放在回归验证中，避免日常解压重复读全包、增加空闲 CPU。

## 4. 17 个系统如何接入

沿用[第一轮系统表和代码入口](DESIGN_INTEGRATION_REVIEW_2026-12-27.md)。下表“实测”仅指本轮具体路径。“复核”基于代码或前三轮证据。“独立”保留各自处理流程。每项都有接入方式，不能据此宣布已全量适配。

| 系统 | 证据与接入方式 | 需要守住的兼容性 |
| --- | --- | --- |
| 解压、拖入、补卷 | 实测右键请求、等待组、复查。共用外层范围与卷组结论 | 补齐后重新读取，不丢用户目录，不把待核实状态当作自动开工 |
| 压缩、配置组 | 实测压缩按钮与历史重做。共用格式参数检查 | 旧配置可读，显示实际卷型，数字卷保留原上限 |
| 转换、ZIP 编辑、ZPAQ | 实测转换，复核编辑。读源与写目标分开校验 | 只读兼容与可编辑条件分开，ZPAQ 快照继续单独判断 |
| 图片、视频、PDF | 独立。只接任务结果、失败步骤和重做 | 不走 ZIP 分卷规则，跳过任务不显示假产物 |
| 文件浏览、包内预览 | 实测浏览命令，复核预览读取器 | 同层同名同路径，部分恢复单独标识，不用子包目录替代父包 |
| 资料对比 | 实测单包与多片。保留重复路径与条目限制 | 不用“不能编辑”解释对比失败，不丢另一交付目标 |
| 工作流 | 实测解压再打包。源检查失败即停止后续步骤 | 保存触发版本、来源与目标，恢复前复核，不扩大凭据用途 |
| 归档资源库 | 实测建库与搜索。对逻辑流统一验证，取消仅单文件检查的差异 | 完整性与是否需要凭据分开记录。下次刷新复核旧索引，不静默丢掉用户标签 |
| 文件完整性 | 复核 [checksumSources](../src/utils/checksumSources.ts)。实测归档内容校验命令 | 单片散列、整组散列与内部条目校验分开命名 |
| 密码保险箱、关联、备份 | 实测历史重输，复核 [linkedArchive](../src/utils/linkedArchive.ts) | 外层确认后才查对应层，备份和解锁不变。未测试个人保险箱 |
| 历史、事件、任务监控 | 实测失败详情和再次压缩。共同展示原因、阶段和下一步 | 保留原失败记录，旧版无阶段时不编造，技术错误移入详情 |
| 设置、主题、语言、快捷键 | 实测三档压缩页。复用字段错误与问号组件 | 中英文、键盘、缩放与主题对照，沿用当前默认开关 |
| 原生引擎、外部工具、格式 | 实测原生 ZIP 及外部 7-Zip 对照 | 区分缺卷、结构证据不足、方法不支持、需要凭据。保留 7Z、RAR 等专属路径 |
| 调度、进度、发布与回滚 | 实测输出文件与历史，复核事务 | 源层未确认时不能发布新包、清理源或继续自动任务。取消与断电另测 |
| SQLite、配置与草稿 | 实测历史返回值，复核前轮重启证据 | 兼容旧记录，重启不得把两个交付地址合并，保存原因而非密码 |
| Windows 入口、监控目录、托盘 | 实测右键动作入队后的链路，复核监控 | 文件变化触发复核，保留低频补查，暂停与过期规则不持续扫盘 |
| 安装、卸载、更新 | 独立。封板时验证安装后引擎和旧库迁移 | 新装、覆盖升级、引擎缺少时的退路单独验证，沿用现有 Windows 支持范围 |

## 5. 开发顺序和完成标准

| 批次 | 开发与审核重点 | 本批通过条件 |
| --- | --- | --- |
| 0A 外层目录和密码前置判断 | 先把下方样本转成失败测试。统一正常读取，保留已有救援通路。先处理普通 ZIP 与数字切卷 | 完整组返回准确外层清单，损坏组不报告通过、不向子包索要密码、不产生最终文件。补齐末卷后无需密码取出两件。覆盖文件注释、空 ZIP、合法自解压、ZIP64、嵌套、尾后数据与跨片目录 |
| 0B 同一来源跨入口 | 同一字节串走浏览、历史、直接解压、校验、转换、工作流、资料对比和索引。分离原因与操作限制 | 缺尾的单文件、一片、两片都不把内层记为正常来源，旧索引可复核。结构失败后没有错误交付或自动清理。完整包即使有加密子包也能原样交付 |
| 0C 卷组与分卷参数 | 处理多余旧卷，修复两个[打开目录入口](DESIGN_INTEGRATION_REVIEW_2026-12-27.md)，统一预设、批量、转换、重做、工作流校验与翻译 | 额外卷可定位，已知缺卷可补齐，未知缺尾不猜卷号。标准 ZIP、ZIPX 以 64 KiB 与 4 GiB 两侧验证，保留 4096 MiB 数字卷。键盘及错误状态复看三档页面 |
| 1A–1C 延续前轮 | 双目标恢复与计数、规则版本、部分重叠与完整范围 | 按[第三轮验收](SYSTEM_DESIGN_REVIEW_2026-12-27_ROUND_3.md)做直接、重启、反序三组对照。完成后再优化同名替换、容量补位、重复调度和空闲 CPU |
| 后续兼容扩展 | 先扩到真实标准 ZIP/ZIPX、7Z、RAR 多卷，再逐项验证其他容器和方法。按操作维护能力表 | 每新增一项都记录创建工具、方法、密码、卷型、读写范围、失败退路和跨工具结果。未通过的能力保持限制说明 |

**每批开发流程**　先固定用户选中的来源、目标和应该出现的文件清单，再写失败用例。Rust 测目录和卷组，Vitest 测状态、重做与错误字段，Playwright 看实际页面，Windows 隔离桌面测入队、磁盘、历史和重复操作。对照原始来源和独立工具，既检查所有应有文件，也检查不该出现的文件。对照空闲、任务执行中和大目录的 CPU、等待时长、读取字节数。逐批审查变更、记录证据、提交和推送。[现有 CI](../../.github/workflows/ci.yml)的分支触发范围不包括直接推送本开发分支；建议在 PR 中加受影响的回归项。最后重建候选安装包再验收。

### 最小复现

在应用子目录用 PowerShell 执行下段。只在新建的 `test-results` 子目录中生成文件，完整组和缺尾组各一份。已复跑，随附 7-Zip 返回码依次为 0、2，两个分卷分别 65,536 和 225 字节。

```powershell
@'
const fs = require('node:fs'), p = require('node:path')
const {execFileSync, spawnSync} = require('node:child_process')
const assert = require('node:assert/strict')
const engine = p.resolve('src-tauri/resources/archive-engine/7z.exe')
fs.mkdirSync('test-results', {recursive:true})
const cwd = fs.mkdtempSync(p.resolve('test-results/zip-layer-'))
const file = name => p.join(cwd, name)
const write = (name, data) => fs.writeFileSync(file(name), data)
const read = name => fs.readFileSync(file(name))
const run = {cwd, windowsHide:true, stdio:'pipe'}
const pack = (...args) => execFileSync(engine, ['a','-tzip','-mx=0',...args],run)
write('交付说明.txt', '2026 年度交付内容\n'.repeat(40))
pack('明文.zip','交付说明.txt')
write('清单.txt',Buffer.alloc(200,65))
pack('试包.zip','清单.txt','明文.zip')
const trial = read('试包.zip')
const cd = trial.readUInt32LE(trial.length-6)
write('清单.txt',Buffer.alloc(200+65536-cd-15,65))
pack('-v64k','交付.zip','清单.txt','明文.zip')
fs.mkdirSync(file('未收齐'))
fs.copyFileSync(file('交付.zip.001'), file('未收齐/交付.zip.001'))
for (const name of ['交付.zip.001','未收齐/交付.zip.001']) {
  const result = spawnSync(engine,['t','-y',name],run)
  assert.equal(result.status,name.startsWith('未') ? 2 : 0)
  console.log(name,result.status)
}
console.log(cwd,read('交付.zip.001').length,read('交付.zip.002').length)
'@ | node --input-type=commonjs
```

从两处分别选中 .001，用不同空目录按普通解压处理，关闭递归和源文件清理。完整组应有清单.txt 与明文.zip。缺尾组不允许仅取出交付说明.txt 并报成功。随后把 .002 复制到“未收齐”内再次检查，预期恢复相同的两件文件。再走一遍解压后重新打包，核对输出条目。补齐嵌套组的重试属于修复验收项。

### 证据范围

- 16 次隔离桌面进程，均正常退出，无遗留进程。使用[项目桌面驱动](../scripts/test-roadmap-desktop.mjs)的临时研究副本及 `--optimized --built` 测试二进制，摘要记录二进制 SHA-256。每次使用新目录、测试数据库与隐藏 WebView2，来源为合成文件和仓库 ZIPX 样本。未操作个人记录、系统安装版或原生右键注册。解压触发点为进入应用后的上下文请求，压缩和历史重做触发 Vue 按钮，转换、建库、对比、工作流和部分对照通过 Pinia 或 Tauri 调用。
- `parts` 包含 14 组检测、浏览、完整性检查及其他对照，`variants` 覆盖 3 种来源 × 6 个截断长度 × 2 种文件名。状态、目录、磁盘、历史分别核对。独立工具用随附 7-Zip 测输入并列出转换与工作流产物。只保留脱敏后的记录、复现方法和三张页面截图。
- Chromium 使用项目实际页面和模拟 IPC，三张截图均逐张查看。未实测不同物理 DPI 或真实系统文件选取框。8 个文件共 175 项现有 Vitest 通过，范围为 `archiveSource`、`taskFailure`、`archiveIoFailure`、`failureRecovery1542`、`archiveConversion`、`HistoryCompressionDraft`、`workflows1550`、`workflows1551`。这些测试未阻止本轮复现。没有重建发布版，没有宣称已修复或所有格式通过。
