# Long解压 · 弹窗与子界面设计审阅

**v1.10.0 设计稿**　[实际界面与验收记录](actual/README.md)　·　[离线图册](review.html)　·　[入口与源码清单](INVENTORY.md)　·　[主界面](../themes/README.md)

共 262 个设计场景，含同一入口的不同状态。每张 PNG 只展示一个界面，使用示例数据。可从下表直接打开原图。图册支持搜索和方向键翻页，界面中的控件均为静态示意。

## 推荐先看

[打开压缩包](wide/03.png)　·　[事件中心](wide/35.png)　·　[发现同名文件](wide/51.png)　·　[修改所选解压配置](wide/49.png)　·　[浏览压缩包](wide/F10.png)　·　[复核修改并另存](wide/12.png)　·　[纠正并接续运行](wide/57b.png)　·　[整理重复密码](wide/41e.png)　·　[设置默认打开方式](wide/47.png)　·　[正在下载更新](wide/54b.png)

## 统一布局与动效

- 弹窗将标题和主要操作固定在上下两端。只有正文可以纵向滚动。返回时焦点回到触发处，嵌套弹窗只关闭最上层。退出与安装等受限流程沿用当前的关闭规则。

- 单条任务原位展开，配置与执行日志等宽。多选配置弹窗只修改勾选的字段。双栏进入压缩包仍并排，窄窗优先隐藏次要信息。长路径允许换行，完整路径另有悬浮提示。

- 事件中心从右上角展开。常规菜单贴近触发处，遇到窗口边缘翻转或内收。通知沿用短反馈，需要操作的内容进入浮窗或二级弹窗。

- 建议打开弹窗用 204 毫秒淡入和 6 像素位移，关闭 160 毫秒。菜单和提示浮层用 150 至 185 毫秒。进度仅在任务运行并且窗口可见时轻扫。开启减少动态效果后保留静态反馈。这里描述动效意图，PNG 只呈现静止画面。

## 同一弹窗的九套主题

每个链接为“打开压缩包”的独立设计图。跟随系统复用亮色或暗色。

- [亮色](skins/03-light.png)　折纸层次和细边框
- [暗色](skins/03-dark.png)　水波与低亮度光晕
- [赛博粉蓝](skins/03-cyberpunk.png)　电路、切角和分段进度
- [暮色极光](skins/03-twilight.png)　弯月、极光与胶囊按钮
- [纸质护眼](skins/03-sepia.png)　山水、纸页线与书签
- [极地冰川](skins/03-glacier.png)　晶体折面与高光
- [雨林秘境](skins/03-forest.png)　枝叶、叶形边角和标签线
- [星云紫境](skins/03-nebula.png)　星环和圆形图标
- [曜石鎏金](skins/03-obsidian.png)　扇形金线、菱形和内嵌双边

## 尺寸与检查范围

常规窗口为 1280 × 800。每个场景另有 760 × 520 的 150% 小窗独立稿，13 个重点场景另存了 200% 图。主工作区根据可用宽度和高度换行或滚动。图片以 1.5 倍像素密度导出，显示像素与逻辑尺寸不同。

静态排版检查使用 Chromium，覆盖 1280 × 800、920 × 620 的 150%，以及 760 × 520 的 100%、125%、150%、200%。小窗 150% 和 200% 另覆盖九种主题。检查外框边界、横向溢出、标题与操作区相交、滚动末尾和三个双列场景的等宽关系。小窗缩放使用设计稿的正文基准字号，窗口装饰和侧栏仅示意位置。

双击打开压缩包时，四种去向和记住选择固定在可见区域。长文件名优先保留扩展名，窄窗省略中段，完整路径拟支持悬停与键盘聚焦查看。同名冲突在小窗同时保留两份文件的日期与大小。

长表单按需上下滚动。静态图显示初始位置。图册中的数字、简化列表和名称仅为展示。实测范围见[界面与动效记录](actual/README.md)。文案简写或示意状态不改变已有功能。

## 01 通用控件与浮层　·　15

| 编号 | 单张设计图 | 类型 | 主题 | 小窗 |
|---|---|---|---|---|
| B12 | [正在停止任务](wide/B12.png) | 对话框 | 暗色 | [150%](compact/B12.png) |
| B09 | [任务进度已收起](wide/B09.png) | 通知 | 暗色 | [150%](compact/B09.png) |
| B10 | [未读消息](wide/B10.png) | 右上浮窗 | 极地冰川 | [150%](compact/B10.png) |
| B11 | [暂无待处理事项](wide/B11.png) | 右上浮窗 | 雨林秘境 | [150%](compact/B11.png) |
| B01 | [选择目标格式](wide/B01.png) | 下拉菜单 | 极地冰川 | [150%](compact/B01.png) |
| B02 | [常用目录](wide/B02.png) | 下拉菜单 | 雨林秘境 | [150%](compact/B02.png) |
| B03 | [输出选项](wide/B03.png) | 下拉菜单 | 亮色 | [150%](compact/B03.png) |
| B04 | [更多结果操作](wide/B04.png) | 下拉菜单 | 暮色极光 | [150%](compact/B04.png) |
| B05 | [智能创建目录](wide/B05.png) | 提示浮层 | 纸质护眼 | [150%](compact/B05.png) |
| B06 | [完整路径](wide/B06.png) | 提示浮层 | 曜石鎏金 | [150%](compact/B06.png) |
| B07 | [压缩完成](wide/B07.png) | 通知 | 雨林秘境 | [150%](compact/B07.png) |
| B08 | [任务进度](wide/B08.png) | 下拉菜单 | 赛博粉蓝 | [150%](compact/B08.png) |
| 35 | [事件中心](wide/35.png) | 右上浮窗 | 曜石鎏金 | [150%](compact/35.png) · [200%](max/35.png) |
| 35b | [事件中心](wide/35b.png) | 右上浮窗 | 暗色 | [150%](compact/35b.png) |
| 35c | [消息详情](wide/35c.png) | 右上浮窗 | 暮色极光 | [150%](compact/35c.png) |

## 02 解压、进度与处理失败　·　24

| 编号 | 单张设计图 | 类型 | 主题 | 小窗 |
|---|---|---|---|---|
| 03c | [打开压缩包](wide/03c.png) | 对话框 | 暗色 | [150%](compact/03c.png) · [200%](max/03c.png) |
| D08 | [对比取回范围](wide/D08.png) | 展开区域 | 极地冰川 | [150%](compact/D08.png) |
| D09 | [快照取回范围](wide/D09.png) | 展开区域 | 曜石鎏金 | [150%](compact/D09.png) |
| D10 | [阅读取回范围](wide/D10.png) | 展开区域 | 暮色极光 | [150%](compact/D10.png) |
| D11 | [资料库取回范围](wide/D11.png) | 展开区域 | 雨林秘境 | [150%](compact/D11.png) |
| D12 | [输出位置预览](wide/D12.png) | 展开区域 | 纸质护眼 | [150%](compact/D12.png) |
| 03 | [打开压缩包](wide/03.png) | 对话框 | 纸质护眼 | [150%](compact/03.png) · [200%](max/03.png) |
| 03b | [打开多个压缩包](wide/03b.png) | 对话框 | 极地冰川 | [150%](compact/03b.png) · [200%](max/03b.png) |
| D01 | [任务设置与执行日志](wide/D01.png) | 子页面 | 暗色 | [150%](compact/D01.png) · [200%](max/D01.png) |
| D02 | [解压密码](wide/D02.png) | 展开区域 | 曜石鎏金 | [150%](compact/D02.png) |
| D03 | [密码验证中](wide/D03.png) | 展开区域 | 星云紫境 | [150%](compact/D03.png) |
| 48 | [压缩包内容](wide/48.png) | 宽对话框 | 亮色 | [150%](compact/48.png) |
| 49 | [修改所选解压配置](wide/49.png) | 宽对话框 | 雨林秘境 | [150%](compact/49.png) |
| 50 | [解压预览](wide/50.png) | 宽对话框 | 极地冰川 | [150%](compact/50.png) |
| 51 | [发现同名文件](wide/51.png) | 宽对话框 | 暮色极光 | [150%](compact/51.png) · [200%](max/51.png) |
| 52 | [处理本批失败项](wide/52.png) | 宽对话框 | 暗色 | [150%](compact/52.png) |
| 52b | [处理这条任务](wide/52b.png) | 对话框 | 纸质护眼 | [150%](compact/52b.png) |
| 36 | [等待补卷](wide/36.png) | 对话框 | 赛博粉蓝 | [150%](compact/36.png) |
| D04 | [解压结果](wide/D04.png) | 子页面 | 雨林秘境 | [150%](compact/D04.png) |
| D05 | [存储预检](wide/D05.png) | 展开区域 | 亮色 | [150%](compact/D05.png) |
| D06 | [移除任务？](wide/D06.png) | 确认框 | 纸质护眼 | [150%](compact/D06.png) |
| D07 | [批量处理结果](wide/D07.png) | 下拉菜单 | 暗色 | [150%](compact/D07.png) |
| 53 | [待处理任务](wide/53.png) | 对话框 | 雨林秘境 | [150%](compact/53.png) |
| 53b | [丢弃上次的待处理任务？](wide/53b.png) | 确认框 | 暮色极光 | [150%](compact/53b.png) |

## 03 压缩设置与配置组　·　31

| 编号 | 单张设计图 | 类型 | 主题 | 小窗 |
|---|---|---|---|---|
| C20 | [确认改为加密 7Z](wide/C20.png) | 对话框 | 极地冰川 | [150%](compact/C20.png) |
| C21 | [压缩预设](wide/C21.png) | 下拉菜单 | 雨林秘境 | [150%](compact/C21.png) |
| C16 | [保存压缩预设](wide/C16.png) | 确认框 | 暗色 | [150%](compact/C16.png) |
| C17 | [文件夹监控授权](wide/C17.png) | 展开区域 | 雨林秘境 | [150%](compact/C17.png) |
| C18 | [7Z 预处理](wide/C18.png) | 展开区域 | 极地冰川 | [150%](compact/C18.png) |
| C19 | [压缩前核对](wide/C19.png) | 宽对话框 | 曜石鎏金 | [150%](compact/C19.png) |
| 28 | [全局压缩设置](wide/28.png) | 宽对话框 | 暗色 | [150%](compact/28.png) · [200%](max/28.png) |
| C01 | [压缩配置与执行日志](wide/C01.png) | 子页面 | 赛博粉蓝 | [150%](compact/C01.png) |
| C02 | [高级压缩设置](wide/C02.png) | 展开区域 | 暮色极光 | [150%](compact/C02.png) |
| C03 | [按用途快捷配置](wide/C03.png) | 展开区域 | 极地冰川 | [150%](compact/C03.png) |
| C04 | [智能压缩分析](wide/C04.png) | 展开区域 | 雨林秘境 | [150%](compact/C04.png) |
| C05 | [压缩结果](wide/C05.png) | 子页面 | 曜石鎏金 | [150%](compact/C05.png) |
| 49b | [修改所选压缩配置](wide/49b.png) | 宽对话框 | 星云紫境 | [150%](compact/49b.png) |
| C06 | [将要修改的任务](wide/C06.png) | 展开区域 | 纸质护眼 | [150%](compact/C06.png) |
| C07 | [选择保险箱密码](wide/C07.png) | 下拉菜单 | 暗色 | [150%](compact/C07.png) |
| 26 | [选择配置组](wide/26.png) | 宽对话框 | 暮色极光 | [150%](compact/26.png) |
| C08 | [管理配置组](wide/C08.png) | 子页面 | 极地冰川 | [150%](compact/C08.png) |
| C09 | [保存为配置组](wide/C09.png) | 对话框 | 雨林秘境 | [150%](compact/C09.png) |
| 42 | [新建配置组](wide/42.png) | 宽对话框 | 亮色 | [150%](compact/42.png) |
| 42b | [编辑任务模板](wide/42b.png) | 宽对话框 | 纸质护眼 | [150%](compact/42b.png) |
| 43 | [导入任务模板](wide/43.png) | 宽对话框 | 极地冰川 | [150%](compact/43.png) |
| 44 | [创建待确认压缩草稿](wide/44.png) | 宽对话框 | 雨林秘境 | [150%](compact/44.png) |
| 45 | [文件夹规则只读预览](wide/45.png) | 宽对话框 | 暗色 | [150%](compact/45.png) |
| 46 | [删除配置组？](wide/46.png) | 确认框 | 曜石鎏金 | [150%](compact/46.png) |
| C10 | [删除监控授权？](wide/C10.png) | 确认框 | 亮色 | [150%](compact/C10.png) |
| C11 | [更多压缩操作](wide/C11.png) | 下拉菜单 | 曜石鎏金 | [150%](compact/C11.png) |
| 66 | [创建 RAR 需要编码器](wide/66.png) | 对话框 | 暗色 | [150%](compact/66.png) |
| C12 | [RAR 恢复设置](wide/C12.png) | 展开区域 | 纸质护眼 | [150%](compact/C12.png) |
| C13 | [ZIP 压缩算法](wide/C13.png) | 展开区域 | 极地冰川 | [150%](compact/C13.png) |
| C14 | [WIM 压缩算法](wide/C14.png) | 展开区域 | 暗色 | [150%](compact/C14.png) |
| C15 | [RAR 命令行确认](wide/C15.png) | 确认框 | 曜石鎏金 | [150%](compact/C15.png) |

## 04 转换、增量备份与特殊压缩　·　20

| 编号 | 单张设计图 | 类型 | 主题 | 小窗 |
|---|---|---|---|---|
| 24c | [转换进度](wide/24c.png) | 宽对话框 | 赛博粉蓝 | [150%](compact/24c.png) |
| 24d | [转换未完成](wide/24d.png) | 宽对话框 | 暗色 | [150%](compact/24d.png) |
| M08 | [单个文件的体积目标](wide/M08.png) | 展开区域 | 极地冰川 | [150%](compact/M08.png) |
| M09 | [PDF 分析结果](wide/M09.png) | 展开区域 | 暗色 | [150%](compact/M09.png) |
| 24 | [压缩包转换](wide/24.png) | 宽对话框 | 星云紫境 | [150%](compact/24.png) |
| 24b | [ZPAQ 备份更新](wide/24b.png) | 宽对话框 | 曜石鎏金 | [150%](compact/24b.png) |
| 27 | [转换默认配置](wide/27.png) | 宽对话框 | 亮色 | [150%](compact/27.png) |
| 27b | [修改所选转换配置](wide/27b.png) | 对话框 | 暮色极光 | [150%](compact/27b.png) |
| M01 | [转换单条配置](wide/M01.png) | 展开区域 | 极地冰川 | [150%](compact/M01.png) |
| M02 | [图片压缩详情](wide/M02.png) | 子页面 | 雨林秘境 | [150%](compact/M02.png) |
| 29 | [图片批量设置](wide/29.png) | 对话框 | 雨林秘境 | [150%](compact/29.png) |
| 29b | [设置所选图片的体积](wide/29b.png) | 对话框 | 暗色 | [150%](compact/29b.png) |
| M03 | [视频压缩](wide/M03.png) | 子页面 | 星云紫境 | [150%](compact/M03.png) |
| M04 | [视频压缩详情](wide/M04.png) | 展开区域 | 暗色 | [150%](compact/M04.png) |
| 33 | [视频批量设置](wide/33.png) | 宽对话框 | 暮色极光 | [150%](compact/33.png) |
| M05 | [确认视频流变化](wide/M05.png) | 对话框 | 曜石鎏金 | [150%](compact/M05.png) |
| M06 | [PDF 压缩](wide/M06.png) | 子页面 | 纸质护眼 | [150%](compact/M06.png) |
| 31 | [PDF 批量设置](wide/31.png) | 对话框 | 亮色 | [150%](compact/31.png) |
| M07 | [PDF 密码与压缩详情](wide/M07.png) | 展开区域 | 极地冰川 | [150%](compact/M07.png) |
| 30 | [处理失败项](wide/30.png) | 对话框 | 赛博粉蓝 | [150%](compact/30.png) |

## 05 文件、包内浏览与预览　·　31

| 编号 | 单张设计图 | 类型 | 主题 | 小窗 |
|---|---|---|---|---|
| F15 | [压缩包操作](wide/F15.png) | 下拉菜单 | 曜石鎏金 | [150%](compact/F15.png) |
| F16 | [读取压缩包](wide/F16.png) | 展开区域 | 暗色 | [150%](compact/F16.png) |
| F17 | [打开加密的内层归档](wide/F17.png) | 对话框 | 星云紫境 | [150%](compact/F17.png) |
| F18 | [包内筛选](wide/F18.png) | 下拉菜单 | 雨林秘境 | [150%](compact/F18.png) |
| F19 | [包内目录树](wide/F19.png) | 展开区域 | 纸质护眼 | [150%](compact/F19.png) |
| F20 | [密码与编码](wide/F20.png) | 展开区域 | 极地冰川 | [150%](compact/F20.png) |
| F01 | [文件操作](wide/F01.png) | 下拉菜单 | 暗色 | [150%](compact/F01.png) |
| F02 | [文件夹操作](wide/F02.png) | 下拉菜单 | 雨林秘境 | [150%](compact/F02.png) |
| F03 | [当前目录](wide/F03.png) | 下拉菜单 | 曜石鎏金 | [150%](compact/F03.png) |
| F04 | [新建文件夹](wide/F04.png) | 确认框 | 亮色 | [150%](compact/F04.png) |
| F05 | [重命名](wide/F05.png) | 确认框 | 暮色极光 | [150%](compact/F05.png) |
| F06 | [移到回收站？](wide/F06.png) | 确认框 | 暗色 | [150%](compact/F06.png) |
| F07 | [属性](wide/F07.png) | 对话框 | 纸质护眼 | [150%](compact/F07.png) |
| F08 | [快速定位](wide/F08.png) | 下拉菜单 | 极地冰川 | [150%](compact/F08.png) |
| F09 | [在当前目录查找](wide/F09.png) | 展开区域 | 雨林秘境 | [150%](compact/F09.png) |
| F10 | [浏览压缩包](wide/F10.png) | 子页面 | 星云紫境 | [150%](compact/F10.png) · [200%](max/F10.png) |
| F11 | [包内选项](wide/F11.png) | 下拉菜单 | 暮色极光 | [150%](compact/F11.png) |
| F12 | [包内文件操作](wide/F12.png) | 下拉菜单 | 暗色 | [150%](compact/F12.png) · [200%](max/F12.png) |
| F13 | [包内目录操作](wide/F13.png) | 下拉菜单 | 极地冰川 | [150%](compact/F13.png) |
| F14 | [嵌套压缩包](wide/F14.png) | 子页面 | 赛博粉蓝 | [150%](compact/F14.png) |
| 34 | [文本预览](wide/34.png) | 宽对话框 | 纸质护眼 | [150%](compact/34.png) |
| 34b | [图片预览](wide/34b.png) | 宽对话框 | 雨林秘境 | [150%](compact/34b.png) |
| 60 | [预览包内文件](wide/60.png) | 宽对话框 | 暗色 | [150%](compact/60.png) |
| 60b | [预览包内图片](wide/60b.png) | 宽对话框 | 极地冰川 | [150%](compact/60b.png) |
| 61 | [文件详细信息](wide/61.png) | 对话框 | 曜石鎏金 | [150%](compact/61.png) |
| 62 | [确认打开文件](wide/62.png) | 对话框 | 亮色 | [150%](compact/62.png) |
| 67 | [继续上次阅读](wide/67.png) | 对话框 | 暮色极光 | [150%](compact/67.png) |
| 02 | [归档图片阅读](wide/02.png) | 子页面 | 暗色 | [150%](compact/02.png) |
| 02b | [找图与选择](wide/02b.png) | 宽对话框 | 星云紫境 | [150%](compact/02b.png) |
| 02c | [图片暂时无法显示](wide/02c.png) | 对话框 | 暗色 | [150%](compact/02c.png) |
| 11 | [取回所选图片](wide/11.png) | 对话框 | 雨林秘境 | [150%](compact/11.png) |

## 06 编辑压缩包与快照　·　22

| 编号 | 单张设计图 | 类型 | 主题 | 小窗 |
|---|---|---|---|---|
| 12c | [正在另存新包](wide/12c.png) | 宽对话框 | 雨林秘境 | [150%](compact/12c.png) |
| 12d | [已另存新包](wide/12d.png) | 对话框 | 极地冰川 | [150%](compact/12d.png) |
| Z01 | [编辑 ZIP 内容](wide/Z01.png) | 展开区域 | 极地冰川 | [150%](compact/Z01.png) |
| 17 | [整理 ZIP 内容](wide/17.png) | 宽对话框 | 亮色 | [150%](compact/17.png) |
| 17b | [批量重命名与移动](wide/17b.png) | 宽对话框 | 雨林秘境 | [150%](compact/17b.png) |
| 17c | [从新 ZIP 删除](wide/17c.png) | 对话框 | 纸质护眼 | [150%](compact/17c.png) |
| 12 | [复核修改并另存](wide/12.png) | 宽对话框 | 曜石鎏金 | [150%](compact/12.png) |
| 12b | [解决同名冲突](wide/12b.png) | 宽对话框 | 暮色极光 | [150%](compact/12b.png) |
| Z02 | [原包与新包的密码](wide/Z02.png) | 展开区域 | 暗色 | [150%](compact/Z02.png) |
| 13 | [放弃本次修改？](wide/13.png) | 确认框 | 纸质护眼 | [150%](compact/13.png) |
| 14 | [选择原包密码](wide/14.png) | 对话框 | 曜石鎏金 | [150%](compact/14.png) |
| 15 | [ZIP 编辑草稿](wide/15.png) | 对话框 | 暮色极光 | [150%](compact/15.png) |
| 16 | [放弃这份编辑草稿？](wide/16.png) | 确认框 | 暗色 | [150%](compact/16.png) |
| Z03 | [核对编辑来源](wide/Z03.png) | 展开区域 | 雨林秘境 | [150%](compact/Z03.png) |
| Z04 | [选择备份快照](wide/Z04.png) | 下拉菜单 | 赛博粉蓝 | [150%](compact/Z04.png) |
| 19 | [确认 ZPAQ 来源](wide/19.png) | 宽对话框 | 曜石鎏金 | [150%](compact/19.png) |
| 23 | [ZPAQ 快照对比](wide/23.png) | 宽对话框 | 极地冰川 | [150%](compact/23.png) |
| 18 | [快照文件检查](wide/18.png) | 宽对话框 | 暗色 | [150%](compact/18.png) |
| 18b | [检查受影响的数据块](wide/18b.png) | 宽对话框 | 赛博粉蓝 | [150%](compact/18b.png) |
| 20 | [取回完整快照](wide/20.png) | 对话框 | 雨林秘境 | [150%](compact/20.png) |
| 21 | [取回已校验文件](wide/21.png) | 对话框 | 暮色极光 | [150%](compact/21.png) |
| 22 | [部分取回说明](wide/22.png) | 宽对话框 | 纸质护眼 | [150%](compact/22.png) |

## 07 资料对比与归档资源库　·　22

| 编号 | 单张设计图 | 类型 | 主题 | 小窗 |
|---|---|---|---|---|
| T10 | [加入资料库](wide/T10.png) | 展开区域 | 雨林秘境 | [150%](compact/T10.png) |
| T11 | [处理来源变更](wide/T11.png) | 展开区域 | 亮色 | [150%](compact/T11.png) |
| T01 | [资料对比](wide/T01.png) | 子页面 | 极地冰川 | [150%](compact/T01.png) |
| T02 | [选择对比来源](wide/T02.png) | 展开区域 | 亮色 | [150%](compact/T02.png) |
| T03 | [差异统计](wide/T03.png) | 下拉菜单 | 暮色极光 | [150%](compact/T03.png) |
| T04 | [核对文件内容](wide/T04.png) | 展开区域 | 雨林秘境 | [150%](compact/T04.png) |
| 70 | [左侧来源密码](wide/70.png) | 对话框 | 暗色 | [150%](compact/70.png) |
| 04 | [从密码保险箱选择](wide/04.png) | 对话框 | 暮色极光 | [150%](compact/04.png) |
| 05 | [处理所选资料](wide/05.png) | 宽对话框 | 雨林秘境 | [150%](compact/05.png) |
| 05b | [生成对比结果 ZIP](wide/05b.png) | 宽对话框 | 曜石鎏金 | [150%](compact/05b.png) |
| T05 | [归档资源库](wide/T05.png) | 子页面 | 暗色 | [150%](compact/T05.png) |
| T06 | [我的资料](wide/T06.png) | 子页面 | 曜石鎏金 | [150%](compact/T06.png) |
| T07 | [来源详情](wide/T07.png) | 展开区域 | 极地冰川 | [150%](compact/T07.png) |
| T08 | [搜索筛选](wide/T08.png) | 下拉菜单 | 雨林秘境 | [150%](compact/T08.png) |
| T09 | [资料库维护](wide/T09.png) | 展开区域 | 赛博粉蓝 | [150%](compact/T09.png) |
| 63 | [保存这份搜索条件](wide/63.png) | 对话框 | 纸质护眼 | [150%](compact/63.png) |
| 64 | [选择要加入的资料](wide/64.png) | 宽对话框 | 亮色 | [150%](compact/64.png) |
| 65 | [移出资料库？](wide/65.png) | 确认框 | 暮色极光 | [150%](compact/65.png) |
| 06 | [读取加密资料](wide/06.png) | 对话框 | 暗色 | [150%](compact/06.png) |
| 07 | [选择资料库密码](wide/07.png) | 对话框 | 曜石鎏金 | [150%](compact/07.png) |
| 08 | [整理这份资料](wide/08.png) | 对话框 | 雨林秘境 | [150%](compact/08.png) |
| 09 | [批量取回所选文件](wide/09.png) | 宽对话框 | 星云紫境 | [150%](compact/09.png) |

## 08 工作流与自动化　·　24

| 编号 | 单张设计图 | 类型 | 主题 | 小窗 |
|---|---|---|---|---|
| 57d | [核对接续来源](wide/57d.png) | 对话框 | 极地冰川 | [150%](compact/57d.png) |
| W10 | [自动化队列详情](wide/W10.png) | 展开区域 | 暗色 | [150%](compact/W10.png) |
| 71 | [新建工作流方案](wide/71.png) | 宽对话框 | 雨林秘境 | [150%](compact/71.png) |
| 72 | [我的工作流方案](wide/72.png) | 宽对话框 | 极地冰川 | [150%](compact/72.png) |
| 73 | [删除这套方案？](wide/73.png) | 确认框 | 暗色 | [150%](compact/73.png) |
| W01 | [工作流步骤](wide/W01.png) | 子页面 | 暮色极光 | [150%](compact/W01.png) |
| W02 | [编辑步骤](wide/W02.png) | 展开区域 | 极地冰川 | [150%](compact/W02.png) |
| 57 | [确认并运行这套方案](wide/57.png) | 宽对话框 | 雨林秘境 | [150%](compact/57.png) |
| 57b | [纠正并接续运行](wide/57b.png) | 宽对话框 | 暗色 | [150%](compact/57b.png) |
| 57c | [本次会话密码](wide/57c.png) | 对话框 | 曜石鎏金 | [150%](compact/57c.png) |
| 58 | [选择工作流密码](wide/58.png) | 对话框 | 星云紫境 | [150%](compact/58.png) |
| W03 | [运行与结果](wide/W03.png) | 子页面 | 赛博粉蓝 | [150%](compact/W03.png) |
| W04 | [运行步骤详情](wide/W04.png) | 展开区域 | 极地冰川 | [150%](compact/W04.png) |
| W05 | [处理队列](wide/W05.png) | 子页面 | 暗色 | [150%](compact/W05.png) |
| W06 | [定时规则](wide/W06.png) | 子页面 | 暮色极光 | [150%](compact/W06.png) |
| W07 | [目录规则](wide/W07.png) | 子页面 | 雨林秘境 | [150%](compact/W07.png) |
| W08 | [规则操作](wide/W08.png) | 下拉菜单 | 曜石鎏金 | [150%](compact/W08.png) |
| W09 | [错过的定时任务](wide/W09.png) | 展开区域 | 纸质护眼 | [150%](compact/W09.png) |
| 55 | [删除定时规则？](wide/55.png) | 确认框 | 亮色 | [150%](compact/55.png) |
| 55b | [删除目录规则？](wide/55b.png) | 确认框 | 暗色 | [150%](compact/55b.png) |
| 56 | [添加目录规则](wide/56.png) | 宽对话框 | 雨林秘境 | [150%](compact/56.png) |
| 56b | [编辑目录规则](wide/56b.png) | 宽对话框 | 极地冰川 | [150%](compact/56b.png) |
| 59 | [添加定时规则](wide/59.png) | 宽对话框 | 暮色极光 | [150%](compact/59.png) |
| 59b | [编辑定时规则](wide/59b.png) | 宽对话框 | 暗色 | [150%](compact/59b.png) |

## 09 文件完整性与修复　·　16

| 编号 | 单张设计图 | 类型 | 主题 | 小窗 |
|---|---|---|---|---|
| 32b | [正在生成恢复卷](wide/32b.png) | 对话框 | 赛博粉蓝 | [150%](compact/32b.png) |
| 32c | [恢复卷已生成](wide/32c.png) | 对话框 | 暗色 | [150%](compact/32c.png) |
| I08 | [检查文件影响](wide/I08.png) | 展开区域 | 极地冰川 | [150%](compact/I08.png) |
| I09 | [计算结果与清单](wide/I09.png) | 展开区域 | 暗色 | [150%](compact/I09.png) |
| I01 | [计算文件校验值](wide/I01.png) | 子页面 | 极地冰川 | [150%](compact/I01.png) |
| I02 | [核对校验清单](wide/I02.png) | 子页面 | 暗色 | [150%](compact/I02.png) |
| I03 | [归档诊断](wide/I03.png) | 子页面 | 纸质护眼 | [150%](compact/I03.png) |
| I04 | [批量检查与修复](wide/I04.png) | 子页面 | 雨林秘境 | [150%](compact/I04.png) |
| 25 | [修改检查与恢复配置](wide/25.png) | 对话框 | 亮色 | [150%](compact/25.png) |
| I05 | [修复结果](wide/I05.png) | 子页面 | 雨林秘境 | [150%](compact/I05.png) |
| I06 | [使用新收到的清单？](wide/I06.png) | 对话框 | 极地冰川 | [150%](compact/I06.png) |
| I07 | [使用收到的文件](wide/I07.png) | 对话框 | 暗色 | [150%](compact/I07.png) |
| 10 | [部分取回](wide/10.png) | 宽对话框 | 曜石鎏金 | [150%](compact/10.png) |
| 32 | [创建 RAR 恢复卷](wide/32.png) | 宽对话框 | 赛博粉蓝 | [150%](compact/32.png) |
| 37 | [检查修复工作区](wide/37.png) | 对话框 | 暮色极光 | [150%](compact/37.png) |
| 37b | [丢弃上次检查记录？](wide/37b.png) | 确认框 | 亮色 | [150%](compact/37b.png) |

## 10 密码保险箱与密码工具　·　21

| 编号 | 单张设计图 | 类型 | 主题 | 小窗 |
|---|---|---|---|---|
| V01 | [管理保险箱](wide/V01.png) | 下拉菜单 | 曜石鎏金 | [150%](compact/V01.png) |
| V02 | [密码条目操作](wide/V02.png) | 下拉菜单 | 纸质护眼 | [150%](compact/V02.png) |
| V03 | [密码保险箱暂时不可用](wide/V03.png) | 对话框 | 暗色 | [150%](compact/V03.png) |
| 40 | [添加密码](wide/40.png) | 对话框 | 曜石鎏金 | [150%](compact/40.png) |
| 40b | [编辑密码](wide/40b.png) | 对话框 | 极地冰川 | [150%](compact/40b.png) |
| 40c | [密码适用范围](wide/40c.png) | 展开区域 | 雨林秘境 | [150%](compact/40c.png) |
| 38 | [密码生成器](wide/38.png) | 对话框 | 星云紫境 | [150%](compact/38.png) · [200%](max/38.png) |
| 38b | [生成词组密码](wide/38b.png) | 对话框 | 雨林秘境 | [150%](compact/38b.png) |
| 38c | [生成数字 PIN](wide/38c.png) | 对话框 | 极地冰川 | [150%](compact/38c.png) |
| 39 | [归档密码](wide/39.png) | 对话框 | 曜石鎏金 | [150%](compact/39.png) |
| 39b | [已关联的归档密码](wide/39b.png) | 对话框 | 暗色 | [150%](compact/39b.png) |
| 41 | [恢复备份](wide/41.png) | 对话框 | 极地冰川 | [150%](compact/41.png) |
| 41b | [确认恢复备份](wide/41b.png) | 宽对话框 | 暗色 | [150%](compact/41b.png) |
| 41c | [备份保险箱](wide/41c.png) | 对话框 | 曜石鎏金 | [150%](compact/41c.png) |
| 41d | [自动备份](wide/41d.png) | 对话框 | 雨林秘境 | [150%](compact/41d.png) |
| 41e | [整理重复密码](wide/41e.png) | 宽对话框 | 纸质护眼 | [150%](compact/41e.png) |
| 41f | [未加密备份](wide/41f.png) | 对话框 | 亮色 | [150%](compact/41f.png) |
| 69 | [使用统计](wide/69.png) | 宽对话框 | 星云紫境 | [150%](compact/69.png) |
| 69b | [密码使用档案](wide/69b.png) | 宽对话框 | 曜石鎏金 | [150%](compact/69b.png) |
| V04 | [清空密码保险箱？](wide/V04.png) | 确认框 | 亮色 | [150%](compact/V04.png) |
| V05 | [删除这条密码？](wide/V05.png) | 确认框 | 暗色 | [150%](compact/V05.png) |

## 11 历史任务与再次处理　·　10

| 编号 | 单张设计图 | 类型 | 主题 | 小窗 |
|---|---|---|---|---|
| H09 | [再次转换](wide/H09.png) | 展开区域 | 暮色极光 | [150%](compact/H09.png) |
| 68 | [统计与趋势](wide/68.png) | 宽对话框 | 极地冰川 | [150%](compact/68.png) |
| H01 | [更多筛选](wide/H01.png) | 下拉菜单 | 暗色 | [150%](compact/H01.png) |
| H02 | [历史任务详情](wide/H02.png) | 宽对话框 | 暮色极光 | [150%](compact/H02.png) |
| H03 | [失败任务详情](wide/H03.png) | 宽对话框 | 暗色 | [150%](compact/H03.png) |
| H04 | [再次解压](wide/H04.png) | 展开区域 | 雨林秘境 | [150%](compact/H04.png) |
| H05 | [再次压缩](wide/H05.png) | 展开区域 | 赛博粉蓝 | [150%](compact/H05.png) |
| H06 | [再次处理媒体](wide/H06.png) | 展开区域 | 亮色 | [150%](compact/H06.png) |
| H07 | [清空历史任务？](wide/H07.png) | 确认框 | 纸质护眼 | [150%](compact/H07.png) |
| H08 | [部分取回记录](wide/H08.png) | 展开区域 | 曜石鎏金 | [150%](compact/H08.png) |

## 12 设置、更新与退出　·　26

| 编号 | 单张设计图 | 类型 | 主题 | 小窗 |
|---|---|---|---|---|
| S17 | [密码保存偏好](wide/S17.png) | 展开区域 | 曜石鎏金 | [150%](compact/S17.png) |
| S12 | [归档默认设置](wide/S12.png) | 展开区域 | 雨林秘境 | [150%](compact/S12.png) |
| S13 | [任务性能](wide/S13.png) | 展开区域 | 暗色 | [150%](compact/S13.png) |
| S14 | [关闭与文件处理](wide/S14.png) | 展开区域 | 极地冰川 | [150%](compact/S14.png) |
| S15 | [默认打开后的操作](wide/S15.png) | 下拉菜单 | 曜石鎏金 | [150%](compact/S15.png) |
| S16 | [本地词表](wide/S16.png) | 展开区域 | 纸质护眼 | [150%](compact/S16.png) |
| S01 | [外观](wide/S01.png) | 子页面 | 纸质护眼 | [150%](compact/S01.png) |
| S02 | [辅助显示](wide/S02.png) | 子页面 | 极地冰川 | [150%](compact/S02.png) |
| S03 | [压缩与解压](wide/S03.png) | 子页面 | 雨林秘境 | [150%](compact/S03.png) |
| S04 | [行为](wide/S04.png) | 子页面 | 曜石鎏金 | [150%](compact/S04.png) |
| S05 | [默认打开压缩包](wide/S05.png) | 展开区域 | 暮色极光 | [150%](compact/S05.png) |
| 47 | [设置默认打开方式](wide/47.png) | 宽对话框 | 纸质护眼 | [150%](compact/47.png) · [200%](max/47.png) |
| 47b | [确认默认应用变更](wide/47b.png) | 对话框 | 极地冰川 | [150%](compact/47b.png) |
| S06 | [用 Long解压打开压缩包](wide/S06.png) | 通知 | 雨林秘境 | [150%](compact/S06.png) |
| S07 | [资源管理器右键菜单](wide/S07.png) | 展开区域 | 暗色 | [150%](compact/S07.png) |
| S08 | [软件更新](wide/S08.png) | 子页面 | 星云紫境 | [150%](compact/S08.png) |
| S09 | [格式支持](wide/S09.png) | 子页面 | 亮色 | [150%](compact/S09.png) |
| S10 | [格式与引擎详情](wide/S10.png) | 展开区域 | 极地冰川 | [150%](compact/S10.png) |
| S11 | [恢复默认设置？](wide/S11.png) | 确认框 | 纸质护眼 | [150%](compact/S11.png) |
| 54 | [发现新版本](wide/54.png) | 对话框 | 雨林秘境 | [150%](compact/54.png) |
| 54b | [正在下载更新](wide/54b.png) | 对话框 | 赛博粉蓝 | [150%](compact/54b.png) · [200%](max/54b.png) |
| 54c | [暂时无法检查更新](wide/54c.png) | 对话框 | 亮色 | [150%](compact/54c.png) |
| 54d | [已是最新版本](wide/54d.png) | 确认框 | 暗色 | [150%](compact/54d.png) |
| 54e | [正在检查更新](wide/54e.png) | 确认框 | 暮色极光 | [150%](compact/54e.png) |
| 54f | [等待任务完成](wide/54f.png) | 对话框 | 曜石鎏金 | [150%](compact/54f.png) |
| 01 | [退出 Long解压？](wide/01.png) | 对话框 | 暗色 | [150%](compact/01.png) · [200%](max/01.png) |

## 复现设计检查

在此目录中运行下列命令，使用项目已安装的 Vue 编译器和 Playwright。脚本仅渲染静态画稿，不连接桌面接口。

~~~powershell
node render.mjs measure
node render.mjs stress
node render.mjs publish
node render.mjs max 35 03c 03 03b D01 51 28 F10 F12 38 47 54b 01
node render.mjs skins 03
node index.mjs
~~~
