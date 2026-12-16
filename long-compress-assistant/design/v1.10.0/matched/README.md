# Long解压 · v1.10.0 界面截图

[最新主题实景](../themes/README.md)　·　[返回设计稿](../README.md)　·　[第一轮实现存档](../implementation/README.md)

以下为调整各套主题前的布局截图，使用示例数据。每张展示一个完整窗口，窗口尺寸为 1280 × 800。

## 解压中心

![解压中心深色界面](night-queue.png)

[浅色界面](day-queue.png)　·　[小窗实测](compact/night-queue.png)　·　[深色设计稿](../review/night-queue.png)　·　[浅色设计稿](../review/day-queue.png)

## 压缩中心

![压缩中心深色界面](night-compress.png)

[浅色界面](day-compress.png)　·　[小窗实测](compact/night-compress.png)　·　[深色设计稿](../review/night-compress.png)　·　[浅色设计稿](../review/day-compress.png)

## 特殊压缩

![特殊压缩深色界面](night-media.png)

[浅色界面](day-media.png)　·　[小窗实测](compact/night-media.png)　·　[深色设计稿](../review/night-media.png)　·　[浅色设计稿](../review/day-media.png)

## 双栏文件浏览器

![双栏文件浏览器深色界面](night-files.png)

[浅色界面](day-files.png)　·　[小窗实测](compact/night-files.png)　·　[深色设计稿](../review/night-files.png)　·　[浅色设计稿](../review/day-files.png)

## 工具中心

![工具中心深色界面](night-tools.png)

[浅色界面](day-tools.png)　·　[小窗实测](compact/night-tools.png)　·　[深色设计稿](../review/night-tools.png)　·　[浅色设计稿](../review/day-tools.png)

## 密码保险箱

![密码保险箱深色界面](night-vault.png)

[浅色界面](day-vault.png)　·　[小窗实测](compact/night-vault.png)　·　[深色设计稿](../review/night-vault.png)　·　[浅色设计稿](../review/day-vault.png)

## 历史任务

![历史任务深色界面](night-records.png)

[浅色界面](day-records.png)　·　[小窗实测](compact/night-records.png)　·　[深色设计稿](../review/night-records.png)　·　[浅色设计稿](../review/day-records.png)

## 设置中心

![设置中心深色界面](night-prefs.png)

[浅色界面](day-prefs.png)　·　[小窗实测](compact/night-prefs.png)　·　[深色设计稿](../review/night-prefs.png)　·　[浅色设计稿](../review/day-prefs.png)

## 对齐范围

- 常规窗口的侧栏宽 208 像素，标题与主面板都从左侧第 232 像素开始，面板上沿位于第 122 像素。设置、特殊压缩和工具中心的分类固定在面板首行，内容独立滚动。
- 两个任务中心沿用原有状态与排序。当前文件、进度和操作分区显示，在操作列点列表图标可直接打开日志。单项配置仍在行内展开，多选仍用弹窗。压缩中心的“更多”保留更新 ZPAQ、清理已结束任务及整批控制，按任务状态显示。
- 特殊压缩复用图片检查时生成的预览地址。双栏中左侧打开 ZIP 并选中两张图片，右侧保留文件夹。资料对比可在“差异统计”中筛选变更，原有核对和取回操作保留。
- 保险箱把搜索、管理和添加放在标题旁，使用统计在下方。历史保留再用、详情与更多结果操作。设置页保留所有主题、强调色和缩放控件。

## 如何看差异

设计稿展示的是理想状态。当前页面沿用实际文件名排序、任务进度精度和失败原因，保留批次筛选、拖放区、快捷键与完整工具入口，因此任务顺序、文字、按钮数量和位置会有差异。默认打开时，主题及强调色仍受已保存的偏好影响。

截图使用 [本地复现脚本](../capture-app.mjs) 运行开发版 Vue 路由。文件、密码、任务和图片均为示例数据，原生调用使用模拟响应。主题为深色配 `#67DACE` 或浅色配 `#1368CE`。页脚显示当前项目版本。截图关闭了动画，无法据此判断安装版帧率或真实文件的加载速度。

## 复现

在应用目录启动本地 Vite 服务，另开终端运行脚本。默认端口为 1420，可通过 `UI_PORT` 覆盖。

```powershell
node design/v1.10.0/capture-app.mjs
$env:UI_SIZE = '760x520'
$env:UI_DPR = '1'
$env:SCHEMES = 'night'
$env:CAPTURE_DIR = 'design/v1.10.0/matched/compact'
node design/v1.10.0/capture-app.mjs
```
