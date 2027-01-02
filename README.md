<div align="center">
  <img src="long-compress-assistant/src-tauri/icons/128x128.png" width="76" height="76" alt="Long解压图标">
  <h1>Long解压</h1>
  <p><strong>一站式管理归档密码的 Windows 解压缩工具</strong></p>

  [![下载 Windows 安装包](https://img.shields.io/badge/%E4%B8%8B%E8%BD%BD-Windows%20x64-5B50E6?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Longyuyeee/long_Decompress/releases/latest) [![最新版本](https://img.shields.io/github/v/release/Longyuyeee/long_Decompress?style=for-the-badge&label=%E6%9C%80%E6%96%B0%E7%89%88%E6%9C%AC&color=0F766E)](https://github.com/Longyuyeee/long_Decompress/releases/latest) [![MIT License](https://img.shields.io/badge/License-MIT-475569?style=for-the-badge)](LICENSE)

  [密码管理](#password-vault) · [操作指南](#quick-start) · [功能亮点](#features) · [格式支持](#formats) · [最近更新](#updates)
</div>

<a id="password-vault"></a>

## 一站式密码管理

<a href="docs/screenshots/readme-password-vault.png"><img src="docs/screenshots/readme-vault-hero.png" width="100%" alt="Long解压密码保险箱，演示条目显示名称、遮盖后的密码、备注和使用频率"></a>

给加密包保存一次密码，下次可以直接找到对应的保险箱条目。压缩完成后点「保存归档密码」，已有压缩包可在解压任务里点「关联密码」。从历史详情可以回到对应条目，也能解除关联。

| 你想做什么 | 可以怎么做 |
| --- | --- |
| 从一批常用密码里找到合适的一个 | 按目录、文件名、批次或工作流设置优先推荐条件，也可手动选择 |
| 清理重复密码 | 先核对重复项，选择要保留的条目，再合并 |
| 换电脑或备份 | 加密导出，导入时先预览并选择要新增的条目。自动备份仅在本次运行期间生效 |

密码匹配在本机完成。任务进度默认隐藏密码，保险箱临时显示的密码会自动遮盖。

<a id="quick-start"></a>

## 操作指南

### 选择适合你的版本

两个版本都支持 **Windows 10 / 11 x64**，需要 WebView2 运行时。

| 下载 | 适用场景 | 使用方法 |
| --- | --- | --- |
| [安装版 EXE](https://github.com/Longyuyeee/long_Decompress/releases/download/v1.10.14/Long-Decompress_1.10.14_x64-setup.exe) | 从资源管理器右键解压、关联文件、收进托盘并自动更新 | 运行安装程序 |
| [便携版 ZIP](https://github.com/Longyuyeee/long_Decompress/releases/download/v1.10.14/Long-Decompress_1.10.14_portable_x64.zip) | 免安装，独立保存设置、历史记录和保险箱 | 完整解压到可写目录，打开 `Long解压.exe` |

便携版的「设置中心 → 行为 → 打开资料文件夹」可直达程序旁的 `Data`。**升级时先退出，保留 Data，只替换程序和 resources 文件夹。** 请勿下载 `.nsis.zip` 作为便携版，它供安装版自动更新使用。

> **换电脑或 Windows 账户之前**，先在原账户打开「密码保险箱 → 管理 → 备份保险箱」，勾选「加密备份」。在新电脑全新解压一份便携版，通过「恢复备份」导入并核对密码，再处理旧资料。直接复制 Data 无法保证在其他账户打开保险箱。

### 第一次使用密码保险箱

<a href="docs/screenshots/readme-vault-guide.png"><img src="docs/screenshots/readme-vault-guide.png" width="100%" alt="四步使用密码保险箱：加入常用密码、解压时取用、开启自动保存成功密码、加密导出"></a>

1. 在「密码保险箱」点「添加」，或从「管理 → 恢复备份」导入已有密码。
2. 把加密包拖入「解压中心」，展开任务，点「关联密码」。选择「仅本次使用」或「使用并记住此包」。保险箱为空时可以直接添加密码。
3. 在「设置中心 → 行为」开启「自动保存成功密码」，以后解压成功即可在保险箱复用。备份时进入「管理 → 备份保险箱」，选择加密并设置备份密码。

<a id="screenshots"></a>

### 选择解压位置

从资源管理器右键选择「解压到此处」「解压到同名文件夹」或自行指定目录，软件会按这次选择执行。即使解压中心已有同一个压缩包的单独配置，原任务也会保留。

### 两个同名文件该留哪一份？

遇到同名文件时，先看两张文件卡。大小一样也可能是不同版本。点「核对内容」逐字节比较，再决定怎么处理。

- **自动重命名**　保留两份，适合暂时拿不准的情况。
- **跳过**　保留文件夹里的那份。
- **覆盖**　用压缩包里的文件替换现有文件。

逐项处理时，只有勾选「仅应用到此任务的所有后续冲突」才会对后面的文件沿用你的操作。

**一次跳过所有内容相同的文件**

1. 点「批量处理 → 核对剩余」，再选「内容相同」。
2. 在「处理方式」表头选「跳过」。这会应用到当前筛选的所有页，其他文件的选择不变。
3. 点底部「覆盖」检查哪些文件会被替换。**最终确认会处理整个列表**，包括筛选之外的文件。取消则返回逐项处理。

### 遇到缺卷、密码错误或空间不足

1. 开始前，在「解压中心 → 输出选项」打开批量预览，核对目标目录、已知的空间需求和同名文件。
2. 缺卷时可以先退出。重新打开后，进入右上角「事件中心 → 等待补卷」，补齐文件并核对输出位置，点「重新检查」。重启后默认只加入待处理队列，自动开始和回收源文件都要重新勾选。
3. 点左下角的任务监控，查看失败任务的具体原因。提示文件不完整时，先核对下载和分卷。只勾选需要处理的任务，更换本次密码或输出位置后重试。

<details>
<summary><strong>提示原包已变更、无法恢复原文件或需要 Zstandard 字典怎么办？</strong></summary>

- **原包已变更**　核对压缩包和分卷是否已下载完成，再重新添加任务。即使文件大小没变，内容也可能已被替换。
- **无法恢复原文件**　按提示打开恢复目录，对照备份和目标目录中的同名文件，确认需要保留的版本后再清理备份。
- **需要 Zstandard 字典**　请向发送方索取打包时用的字典，或请对方发一份普通 ZIP。展开解压任务或进入「处理失败项」，点「选择字典」，一次选齐所需文件。软件按编号匹配，重启后需要重选。

字典适用于目录完整、未加密的 ZIP Zstandard（方法 93），包括已集齐的数字分卷。每次最多选 8 份带编号的字典，单份不超过 8 MiB，合计不超过 16 MiB。

</details>

### 从多选配置到查看结果

<table>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/readme-181-batch-configuration.png"><img src="docs/screenshots/readme-181-batch-configuration.png" width="100%" alt="批量压缩弹窗，兼容分享方案已预填 ZIP，底部显示本次修改和应用按钮"></a>
      <p><strong>多选后按用途设置</strong></p>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/readme-181-result-menu.png"><img src="docs/screenshots/readme-181-result-menu.png" width="100%" alt="压缩结果旁的更多菜单，包含复制路径、加入资料库和生成校验清单"></a>
      <p><strong>完成后点「⋯」展开更多操作</strong></p>
    </td>
  </tr>
</table>

勾选多个待处理任务，点「修改所选配置」。选择用途后核对改动摘要，再点「应用到 N 项」。需要指定算法或编码时展开「高级设置」。单条任务可以直接点行展开。压缩或解压完成后就近打开结果，复制路径等操作在「⋯」里。

### 同时浏览几个压缩包

在「文件浏览器」点「打开压缩包」并多选。从历史任务打开原包编辑时，原来的标签和选择会保留。切换标签查看不同的包，按空格预览支持的文件。要把文件加入另一栏打开的 ZIP 或 ZIPX，可直接拖过去，再核对清单并另存新包。

[![星云紫境主题下的双栏文件浏览器](long-compress-assistant/design/v1.10.0/themes/screens/nebula-files.png)](long-compress-assistant/design/v1.10.0/themes/README.md)

[查看九种主题](long-compress-assistant/design/v1.10.0/themes/README.md) · [查看小窗口与高缩放实景](long-compress-assistant/design/v1.10.0/secondary/actual/README.md)

### ZIP 里的文件名看不懂？

在双栏浏览器里打开压缩包，点这栏右上角的「压缩包选项 → 修正文件名乱码」。如果已经把包放进解压中心，展开待处理任务，点「更多 → 修正文件名乱码」。

选择文件名编码，对照几项名称，确认能读懂后点「应用」。例如日文文件名里多出了一层奇怪的文件夹，可以试试 **日文（Shift-JIS）**。随时可以从同一入口恢复原名。修正不改写原包，也不改变密码设置。

<details>
<summary>查看日文文件名修正示例</summary>

![解压中心选择日文 Shift-JIS 后，乱码恢复为东京和封面的日文名称](docs/screenshots/readme-zip-names.png)

</details>

### 文件被占用或移走了怎么办？

| 遇到的情况 | 继续操作 |
| --- | --- |
| 复制或移动到一半，文件被其他程序占用 | 关闭占用文件的程序，在原弹窗里继续处理剩余文件 |
| 编辑 ZIP 时，准备加入的文件已移动 | 点「重新定位」找到新位置。若不再需要这份文件，点「撤销添加」后继续另存 |
| 恢复压缩或解压草稿后找不到移动盘 | 接回移动盘，点「重新检查」，核对待处理项和输出目录后再开始 |

### 从双栏发起压缩并定位新包

<a href="docs/screenshots/readme-181-browser-return.png"><img src="docs/screenshots/readme-181-browser-return.png" width="100%" alt="返回双栏后左侧恢复原目录和文件选择，右侧选中实际生成的压缩包"></a>

在「文件浏览器」的一栏选文件，另一栏放到目标目录，再点「压缩到另一栏」。运行中可返回发起位置继续整理，完成后点「在双栏定位结果」，软件会恢复原来的浏览位置并选中新包或首卷。

<details>
<summary><strong>预览包内文件、Windows 右键和工作流</strong></summary>

| 想做什么 | 从哪里开始 |
| --- | --- |
| 预览或提取包内文件 | 在「文件浏览器」双击压缩包。点眼睛预览图片或文本，选中文件后可提取到另一栏，或按 `Ctrl+C` 后粘贴到 Windows 文件夹 |
| 编辑 ZIP / ZIPX | 在包内选项点「编辑内容」，整理后另存新包。下次从「事件中心 → ZIP 编辑草稿」继续，密码需重新填写 |
| 检查分卷压缩结果 | 展开已完成的压缩任务，点「查看文件」核对各卷名称和大小，点「定位首卷」找到第一卷 |
| 按时间或目录变化处理 | 在「工具中心 → 工作流中心」保存方案，在「自动化与队列」添加规则。监控目录出现新文件后，等文件写完再处理。关掉主窗口后想继续接收，请保持应用驻留托盘 |
| 设置双击打开或右键 | 进「设置中心 → 行为」设置默认打开方式并到 Windows 设置确认。Windows 11 的完整右键入口在「显示更多选项 → Long解压」 |
| 切换主题 | 在「设置中心 → 外观」选主题或自选强调色 |
| 恢复草稿或查看任务提醒 | 点窗口右上角的铃铛，在「待处理」恢复上次未完成的工作，或在「消息」查看结果 |

</details>

<a id="features"></a>

## 功能亮点

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🗜️ 多格式压缩与解压</h3>
      <p>从 ZIP、7Z、RAR 到 TAR 系列和 WIM，覆盖日常归档、旧包读取及格式转换。常见密码包与分卷可直接处理，受支持的损坏包可检查并尝试取回完整成员。</p>
    </td>
    <td width="50%" valign="top">
      <h3>⚡ 批量处理与自动化</h3>
      <p>多选任务一次配置，单条任务可展开单独调整。把筛选、解压、压缩和转换保存为工作流，按目录变化或时间触发，逐步查看运行结果。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🎞️ 图片、视频和 PDF 优化</h3>
      <p>在「特殊压缩」批量设置图片目标大小，核对视频和 PDF 的体积。失败项可按原因处理，已成功的文件无需重做。</p>
    </td>
    <td width="50%" valign="top">
      <h3>📂 一站式文件管理</h3>
      <p>像打开文件夹一样进入压缩包，直接预览图文、提取所选文件或复制到 Windows。跨包搜索、资料对比、ZIP / ZIPX 内容编辑和文件校验都有各自的入口。</p>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%" align="center">
      <a href="docs/screenshots/readme-dual-pane.png"><img src="docs/screenshots/readme-dual-pane.png" width="100%" alt="星云紫境主题双栏浏览器左侧展示包内文件，右侧展示目标目录"></a>
      <p><strong>包内浏览</strong> · 星云紫境</p>
    </td>
    <td width="50%" align="center">
      <a href="docs/screenshots/readme-automation.png"><img src="docs/screenshots/readme-automation.png" width="100%" alt="极地冰川主题的工作流中心展示目录触发规则"></a>
      <p><strong>目录自动化</strong> · 极地冰川</p>
    </td>
  </tr>
</table>

<details>
<summary><strong>常用快捷键</strong></summary>

| 打开工作区 | 快捷键 |
| --- | --- |
| 解压中心 / 压缩中心 | `Ctrl+O` / `Ctrl+N` |
| 文件浏览器 / 特殊压缩 | `Ctrl+B` / `Ctrl+Shift+S` |
| 工具中心 / 工作流 | `Ctrl+Shift+T` / `Ctrl+Shift+W` |
| 密码保险箱 / 历史任务 / 设置 | `Ctrl+Shift+V` / `Ctrl+H` / `Ctrl+,` |

</details>

<a id="formats"></a>

## 格式支持

| 操作 | 代表格式与能力 |
| --- | --- |
| **创建与转换** | ZIP、ZIPX、7Z、RAR¹、ZPAQ、TAR 及常见压缩组合，GZ、BZ2、XZ、ZST、LZ4、Brotli、LZMA、LZIP、LZOP、WIM / ESD / SWM |
| **浏览与解压** | 常见归档格式、ALZ、EGG、ARJ、CAB、自解压归档与部分磁盘镜像。解压 ZIP Zstandard 时可选择外部字典 |
| **加密与分卷** | ZIP、7Z、RAR、ZPAQ 的密码和相应卷型，支持 Long AES 容器及数字切片 |
| **检查与取回** | 归档完整性检查、校验清单、带恢复记录的 RAR 修复¹，以及部分损坏的 ZIP / ZIPX、LZOP / TAR.LZO 文件恢复 |

¹ 创建 RAR 需要安装 WinRAR，修复需要本机 RAR 工具。各格式能否创建、浏览、提取、编辑或恢复，以功能清单为准。 [查看完整格式清单](long-compress-assistant/docs/FORMAT_SUPPORT_LEVELS.md)

<a id="faq"></a>

## 常见问题

<details>
<summary><strong>升级会保留设置和密码吗？</strong></summary>

正常覆盖安装保留设置、应用数据和常用密码。迁移到其他设备时，可通过密码保险箱加密导出备份。

</details>

<details>
<summary><strong>文件和密码在哪里处理？</strong></summary>

归档、媒体、校验和密码匹配在本机执行。应用内更新通过网络检查版本、下载安装包并显示进度。

</details>

## 反馈与开发

提交问题时请附软件版本、文件格式、操作步骤及诊断信息。项目采用 MIT License，随包引擎适用各自许可证。 [提交 Issue](https://github.com/Longyuyeee/long_Decompress/issues) · [开发说明](long-compress-assistant/README.md) · [产品路线](long-compress-assistant/docs/PRODUCT_ENHANCEMENT_ROADMAP.md) · [许可证](LICENSE)

<a id="updates"></a>

## 最近五个版本

| 版本 | 更新 |
| --- | --- |
| [v1.10.14](https://github.com/Longyuyeee/long_Decompress/releases/tag/v1.10.14) | 批量核对同名文件，确认前复核覆盖清单。双栏复制、移动中断后可继续，ZIP 编辑草稿可恢复和重试 |
| [v1.10.13](https://github.com/Longyuyeee/long_Decompress/releases/tag/v1.10.13) | 解压遇到同名文件时，可先核对内容，再决定保留两份、跳过或覆盖 |
| [v1.10.12](https://github.com/Longyuyeee/long_Decompress/releases/tag/v1.10.12) | 对照并修正旧 ZIP 的乱码文件名，按修正后的名称预览、解压或转换 |
| [v1.10.11](https://github.com/Longyuyeee/long_Decompress/releases/tag/v1.10.11) | 右键解压优先使用所选位置，保留同包的单独配置。重启后可从事件中心继续补卷 |
| [v1.10.9](https://github.com/Longyuyeee/long_Decompress/releases/tag/v1.10.9) | 新增 Windows 便携版，资料随程序保存，提供独立设置与手动更新入口 |

[查看全部版本](https://github.com/Longyuyeee/long_Decompress/releases)
