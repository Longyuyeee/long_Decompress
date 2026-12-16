# Long解压 · v1.10.0 界面设计与实现

**弹窗与子界面**　[查看实际界面和动效记录](secondary/actual/README.md)　·　[打开单图审阅册](secondary/review.html)　·　[按模块查看 262 个场景](secondary/README.md)　·　[核对源码入口](secondary/INVENTORY.md)

以下保留设计阶段的原图。审阅册可以切换常规窗口与小窗，每次仅展示一张图。建议先看[打开压缩包的长路径](secondary/max/03c.png)、[同名冲突](secondary/max/51.png)与[事件中心](secondary/wide/35.png)。

[九套主题与八页实景](themes/README.md)　·　[设置中心](themes/screens/sepia-prefs.png)

[观看 7.2 秒动效样片](review/motion.mp4)　·　[对照当前界面](../release-1.9/README.md)　·　[功能验证记录](../../docs/PRODUCT_PLAN_1.9.2_TO_1.10.0.md)

**采用浅色稿的列表密度和深色稿的运行行强调。** 两套主题共用操作位置。进入压缩包、展开单条任务或从事件中心返回时，用户不需要重新寻找原来的位置。设计稿使用示例数据。[查看新增五页](#04其余五页和动效) · [查看实际页面截图](matched/README.md)

## 01　解压与进度

| 浅色 · 蓝白 | 深色 · 墨蓝与青绿 |
| --- | --- |
| [![浅色任务队列](review/day-queue.png)](review/day-queue.png) | [![深色任务队列](review/night-queue.png)](review/night-queue.png) |
| [![事件中心](review/day-events.png)](review/day-events.png) | [![深色事件中心](review/night-events.png)](review/night-events.png) |

同一批 12 项任务，按 1280 × 800 排版。原页面在列表上方单列“查看本批失败项”和“处理失败项”，初稿将“处理失败项”放到同一行右侧。实现时将两个入口一起保留在筛选区。首屏可完整看见 8 条。单条展开仍在原位置，配置和日志各占一半，长内容分别滚动。待处理任务的多选配置继续使用弹窗。

[![单条展开，配置及执行日志等宽](review/night-expanded.png)](review/night-expanded.png)

## 02　双栏与保险箱

| 浅色 | 深色 |
| --- | --- |
| [![包内多标签与磁盘目录](review/day-files.png)](review/day-files.png) | [![深色双栏](review/night-files.png)](review/night-files.png) |
| [![保险箱](review/day-vault.png)](review/day-vault.png) | [![深色保险箱](review/night-vault.png)](review/night-vault.png) |

- **双栏**　路径、返回、向上、搜索和刷新位置固定。包内选中两张图时，底部只突出“解压到另一栏”，目标路径就在旁边。收藏、选择模式和包内操作收进栏内菜单，已有快捷键与右键菜单继续可用。
- **保险箱**　每行保留查看、复制，编辑和删除收进更多操作。点击使用次数打开该条的使用档案。合并、备份和恢复沿用“管理”入口。所有示例均遮挡密码。
- **小窗**　优先显示导航文字、文件名和大小。窗口变窄时把路径栏移到工具下方，隐藏修改时间列，文件属性仍可从二级操作查看。

| 760 × 520 · 双栏 | 760 × 520 · 失败重试 |
| --- | --- |
| [![双栏小窗](review/night-files-small.png)](review/night-files-small.png) | [![按原因勾选](review/day-retry-small.png)](review/day-retry-small.png) |

失败弹窗先显示文件和原因，共用密码与目录按需打开。底部显示会加入队列的数量，用户手动开始。原任务与错误详情保留。

[![单条密码使用档案](review/day-profile.png)](review/day-profile.png)

## 03　动效与交互

[查看 60 fps 样片](review/motion.mp4)。逐帧渲染演示解压进度、行内展开、最新日志、事件浮窗和进入失败处理。视频帧率仅描述成片，桌面程序的实时帧率还需另测。

| 触发位置 | 建议节奏 | 停止与反馈 |
| --- | --- | --- |
| 点击任务行 | 展开 245 ms，收起 196 ms | 保持行首位置，箭头跟随转向。重复点击从当前进度反向。 |
| 解压运行中 | 已完成区内一次轻扫约 1.85 s，新增日志淡入 170 ms | 数字与填充长度跟随真实进度。暂停、结束、页面不可见时停止，滚动查阅时不抢位置。 |
| 右上角事件中心 | 185 ms 内下移 4 px 并淡入 | 浮窗锚定铃铛。点到待办进入弹窗，Esc 关闭后焦点返回触发处。 |
| 失败处理 | 弹窗 204 ms，收起约 160 ms | 标题与操作固定，只有列表区域滚动。 |
| 减少动态效果、失焦、托盘 | 关闭装饰运动 | 保持进度、文字、焦点和选中态。不为列表每行创建循环动画。 |

## 04　其余五页和动效

[观看五页动效样片](review/motion-additional.mp4)　·　[对照功能页面实测截图](matched/README.md)

| 页面 | 1280 × 800 | 760 × 520 | 图中演示 |
| --- | --- | --- | --- |
| 压缩中心 | [浅色](review/day-compress.png) / [深色](review/night-compress.png) | [浅色](review/day-compress-small.png) / [深色](review/night-compress-small.png) | 进度随任务变化，只在运行行强调。 |
| 特殊压缩 | [浅色](review/day-media.png) / [深色](review/night-media.png) | [浅色](review/day-media-small.png) / [深色](review/night-media-small.png) | 选中图片后出现设置体积入口。 |
| 工具中心 | [浅色](review/day-tools.png) / [深色](review/night-tools.png) | [浅色](review/day-tools-small.png) / [深色](review/night-tools-small.png) | 切换工具时保留页头，结果在来源下方。 |
| 历史任务 | [浅色](review/day-records.png) / [深色](review/night-records.png) | [浅色](review/day-records-small.png) / [深色](review/night-records-small.png) | 结果菜单在触发按钮附近出现，列表位置保持不变。 |
| 设置中心 | [浅色](review/day-prefs.png) / [深色](review/night-prefs.png) | [浅色](review/day-prefs-small.png) / [深色](review/night-prefs-small.png) | 选中主题时更新勾号，卡片大小不变。 |

| 特殊压缩 · 多选后 | 工具中心 · 两侧来源 |
| --- | --- |
| [![图片任务](review/night-media.png)](review/night-media.png) | [![资料对比](review/day-tools.png)](review/day-tools.png) |
| 历史任务 · 结果菜单 | 设置中心 · 主题预览 |
| [![历史](review/day-records.png)](review/day-records.png) | [![主题](review/night-prefs.png)](review/night-prefs.png) |

第二段样片为 1280 × 800、420 帧、7 秒。每页的动作按顺序播放，便于比较切换、选中和浮层出现的节奏。页面切换约 180 ms，分类指示条和结果菜单约 185 ms。画面里的文件、数量、进度和缩略图均为示例。

## 05　设计与实际页面的取舍

[同尺寸对照 8 个页面](matched/README.md)　·　[上一轮截图存档](implementation/README.md)


- 任务页保留“查看本批失败项”和“处理失败项”。前者限定本批次，跨批次查找失败和取消仍使用状态筛选。窗口窄时允许动作换行。
- 特殊压缩保留图片、视频、PDF 原有分析与批量设置。图片行复用检查文件时得到的本地预览地址，按需加载缩略图。没有预览的文件保留类型图标。压缩与解压的拖放区随高度收紧。
- 双栏保留原有目录和包内工具位置。保险箱沿用直接编辑、删除，鼠标移入或键盘焦点进入时显示。历史任务的结果菜单继续沿用原来的可用动作。
- 特殊压缩、工具和设置的分类都在面板首行，标题右侧留给当前操作。主题来自应用的 10 个原始选项，含跟随系统。每行卡片数按可用宽度调整。
- 小窗优先保留导航文字，完整快捷键放在悬停提示和辅助标签里，快捷键仍可使用。

## 06　复现

在应用目录运行 `node design/v1.10.0/render.mjs` 和 `node design/v1.10.0/render-additional.mjs`，分别生成第一组和第二组 PNG。设置环境变量 `DRAFT_FFMPEG` 指向支持 libx264 的 FFmpeg 后，运行对应命令导出样片。独立稿不引入 Tauri、保险箱或真实用户数据。
