# Long解压 v1.10.0 · 弹窗与子界面实测

[返回确认稿](../README.md)　·　[设计时的入口清单](../INVENTORY.md)　·　[新增界面测试](../../../../e2e/secondary-surfaces.spec.ts)

下列图片均由 Chromium 加载项目 Vue 组件后截取。每个链接只打开一张原图，数据由测试环境提供。截图里的文件、密码条目和版本号仅用于演示。

## 打开压缩包

[920 × 620 · 125%](archive-920.png)　·　[760 × 520 · 200%](archive-760.png)　·　[640 × 360 · 200%](archive-640.png)　·　[360 × 480 · 150%](archive-360.png)

短窗收起次要说明，解压到此处、同名文件夹、另选目录、双栏查看及记住选择都保留。长路径优先展示最后的目录，悬停可看完整路径。下拉菜单按触发位置选择展开方向。

| 外观 | 窗口细节 |
|---|---|
| [亮色](light.png) | 轻描边，浅色几何线条 |
| [暗色](dark.png) | 深色层次，标题图标带柔光 |
| [赛博粉蓝](cyberpunk.png) | 切角图标、线路纹理和双色边线 |
| [暮色极光](twilight.png) | 渐变标题带、圆角操作按钮 |
| [纸质护眼](sepia.png) | 纸面、书签、衬线标题和虚线分隔 |
| [极地冰川](glacier.png) | 雪峰与冰晶切面 |
| [雨林秘境](forest.png) | 叶片纹理与柔和弧角 |
| [星云紫境](nebula.png) | 星云光晕和细亮边 |
| [曜石鎏金](obsidian.png) | 几何金线与内描边 |

## 实际操作

- [选择格式](formats.png)　·　[同名文件 · 宽窗](conflict-1280.png)　·　[同名文件 · 小窗](conflict-560.png)　·　[另存为配置组](profile.png)
- [批量解压配置](decompression-batch-dialog-760.png)　·　[批量压缩配置](compression-batch-dialog-760.png)　·　[批量转换配置](conversion-batch-dialog-760.png)
- [历史统计](history-statistics-760.png)　·　[更新进度](update.png)

| 界面 | 1280 × 800 · 100% | 760 × 520 · 200% | 360 × 480 · 150% |
|---|---|---|---|
| 全局压缩设置 | [宽窗](GlobalSettingsModal-1280.png) | [高缩放](GlobalSettingsModal-760.png) | [窄窗](GlobalSettingsModal-360.png) |
| 创建 RAR 恢复卷 | [宽窗](RarRecoveryVolumesDialog-1280.png) | [高缩放](RarRecoveryVolumesDialog-760.png) | [窄窗](RarRecoveryVolumesDialog-360.png) |
| 整理 ZIP 内容 | [宽窗](ZipOrganizeDialog-1280.png) | [高缩放](ZipOrganizeDialog-760.png) | [窄窗](ZipOrganizeDialog-360.png) |
| 取回 ZPAQ 完整快照 | [宽窗](ZpaqRecoveryDialog-1280.png) | [高缩放](ZpaqRecoveryDialog-760.png) | [窄窗](ZpaqRecoveryDialog-360.png) |
| 整理归档资料 | [宽窗](LibraryOrganizeDialog-1280.png) | [高缩放](LibraryOrganizeDialog-760.png) | [窄窗](LibraryOrganizeDialog-360.png) |
| 添加目录规则 | [宽窗](WorkflowDirectoryRuleDialog-1280.png) | [高缩放](WorkflowDirectoryRuleDialog-760.png) | [窄窗](WorkflowDirectoryRuleDialog-360.png) |
| 添加定时规则 | [宽窗](WorkflowScheduleDialog-1280.png) | [高缩放](WorkflowScheduleDialog-760.png) | [窄窗](WorkflowScheduleDialog-360.png) |
| 创建密码 | [宽窗](PasswordEntryModal-1280.png) | [高缩放](PasswordEntryModal-760.png) | [窄窗](PasswordEntryModal-360.png) |
| 生成密码 | [宽窗](PasswordGeneratorDialog-1280.png) | [高缩放](PasswordGeneratorDialog-760.png) | [窄窗](PasswordGeneratorDialog-360.png) |
| 恢复密码备份 | [宽窗](VaultManager-1280.png) | [高缩放](VaultManager-760.png) | [窄窗](VaultManager-360.png) |

## 验收范围

| 核对项 | 已验证内容 |
|---|---|
| 通用控件 | 弹窗焦点、Tab 循环、帮助提示先关闭、键盘选择、常用目录、关闭后回到触发按钮、嵌套配置和禁止误关 |
| 压缩与解压 | 同名文件比较、单条展开和批量设置、转换、冲突操作、草稿从事件中心恢复、原密码需要重新确认 |
| 子页面 | 双栏浏览与预览回归、ZIP 编辑列表、ZPAQ 取回范围、资料标签、工作流表单、密码生成、备份导入、历史统计、默认打开方式和更新进度 |
| 尺寸与主题 | 9 种主题使用同一个打开压缩包场景检查。部分表单另测 3 档尺寸。界面测试包含 200% 应用缩放、特大字体和 2 倍设备像素比，长表单允许纵向滚动 |
| 构建 | Vue 类型检查、Vite 生产构建通过。16 个测试文件共 188 项单元测试和 41 项 Chromium 用例经分组执行、修正后定向复测通过 |

通用弹窗组件在 57 个 Vue 文件中有 76 处调用。这个数字表示采用通用布局的范围。设计图册的 262 张图包含重复入口、不同阶段、错误和空状态。尚未逐张复现所有状态。

### 动效观察

与 [打开压缩包设计稿](../wide/03.png) 相比，[纸质护眼实景](sepia.png) 保留四个选项、标题书签和底部记忆开关，窄窗优先显示路径尾部。[同名冲突设计稿](../wide/51.png) 中的新旧文件并排对照、两行操作与覆盖警示已用在[宽窗实景](conflict-1280.png)。[小窗实景](conflict-560.png) 将操作标题和说明排成一行，按钮始终可点击。

开合时只动透明度和垂直位置，文字保持原始大小。进入 204 ms，起点下移 6 px。退出 160 ms，终点下移 4 px。列表菜单根据展开方向移动，选项高亮只移动箭头，鼠标命中区域固定。系统或应用开启减少动画后取消位移。

同一台机器，920 × 620，Chromium 无头模式，等待字体就绪后再等待 500 ms。用 requestAnimationFrame 记录打开与关闭的帧间隔，每组四轮，以下为单次对照。

| 观察项 | 调整前 | 调整后 |
| --- | --- | --- |
| 首轮最长帧间隔 | 50.0 ms | 33.4 ms |
| 后三轮的第 95 百分位 | 33.4 ms | 33.4 至 33.5 ms |
| 后三轮最长帧间隔 | 50.1 ms | 50.0 ms |

首轮结果较好，连续开合未测得稳定提速。额外的交叉对照中，遮罩与内容分开淡入会出现更长的帧间隔，保留一起淡入。以上结果不代表 WebView2 实机帧率。

### 尚需在桌面端核对

这些记录来自项目实际 Vue 组件与模拟的 Tauri 接口。未执行真实系统安装、修改默认应用、压缩写盘或密码导入。无头浏览器的帧间隔不能代表 Windows WebView2 实机帧率。发布前仍需实机检查首次打开、跨屏 DPI 切换和原生文件选择器返回时的表现。
