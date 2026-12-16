# Long解压 · 主题实景

[界面设计](../README.md)　·　[上一轮八页布局](../matched/README.md)　·　[外观设置](screens/sepia-prefs.png)　·　[小窗设置](screens/compact/cyberpunk-prefs.png)

## 切换主题

进入 **设置中心 → 外观**。预览卡使用与页面同一幅图案，悬停或键盘聚焦时图案略微放大。选择七套特色主题时会带入推荐强调色，选好后可单独换色。选“跟随系统”时，应用会随系统在亮色和暗色之间切换。

图片来自实际 Vue 页面，使用示例任务与模拟桌面接口。每张图只展示一个界面。截图中侧栏显示当前开发基线的版本号。

![设置中心 · 九套主题和跟随系统](screens/sepia-prefs.png)

## 按页面查看

[解压中心](screens/dark-queue.png)　·　[压缩中心](screens/cyberpunk-compress.png)　·　[特殊压缩](screens/forest-media.png)　·　[双栏文件浏览器](screens/nebula-files.png)　·　[工具中心](screens/glacier-tools.png)　·　[密码保险箱](screens/obsidian-vault.png)　·　[历史任务](screens/twilight-records.png)　·　[设置中心](screens/dark-prefs.png)

## 按主题查看

同一批任务、相同的 1280 × 800 窗口。下方大图均为前端实现，设计稿单独保留。所有主题沿用同一套工具栏和操作位置。

### 亮色

页头用折纸山脊，主面板用两层薄边。左侧选中项带细线框，切换时短竖线从中间展开。

[设计稿](drafts/light-queue.png)　·　[解压中心原图](screens/light-queue.png)

![亮色 · 解压中心](screens/light-queue.png)

### 暗色

水波延伸到深蓝底色，短竖线带柔光。运行中的一行从左向右渐亮，进度光带每 2.1 秒扫过一次。

[设计稿](drafts/dark-queue.png)　·　[解压中心原图](screens/dark-queue.png)

![暗色 · 解压中心](screens/dark-queue.png)

### 赛博粉蓝

电路线和切角文件图标呼应。点击导航时分段灯带自上而下点亮，任务进度条也按段显示。

[设计稿](drafts/cyberpunk-queue.png)　·　[解压中心原图](screens/cyberpunk-queue.png)　·　[压缩中心](screens/cyberpunk-compress.png)　·　[小窗任务](screens/compact/cyberpunk-queue.png)　·　[小窗设置](screens/compact/cyberpunk-prefs.png)

![赛博粉蓝 · 解压中心](screens/cyberpunk-queue.png)

### 暮色极光

山脊上方保留弯月，侧栏选中项右侧浮出小月牙。按钮边角更圆，进度条在青、紫、粉之间过渡。

[设计稿](drafts/twilight-queue.png)　·　[解压中心原图](screens/twilight-queue.png)　·　[历史任务](screens/twilight-records.png)

![暮色极光 · 解压中心](screens/twilight-queue.png)

### 纸质护眼

水墨山景配纸页双线边框，列表用细虚线分隔。选中页签时，朱红书签从上缘落下。

[设计稿](drafts/sepia-queue.png)　·　[解压中心原图](screens/sepia-queue.png)　·　[设置中心](screens/sepia-prefs.png)　·　[小窗任务](screens/compact/sepia-queue.png)　·　[小窗设置](screens/compact/sepia-prefs.png)

![纸质护眼 · 解压中心](screens/sepia-queue.png)

### 极地冰川

雪峰折面延伸到侧栏的斜面高光，切换时棱形标记从下方显现。面板上沿保留冰晶般的窄亮边。

[设计稿](drafts/glacier-queue.png)　·　[解压中心原图](screens/glacier-queue.png)　·　[工具中心](screens/glacier-tools.png)

![极地冰川 · 解压中心](screens/glacier-queue.png)

### 雨林秘境

叶片向两侧舒展，侧栏和图标用不对称的圆角。叶形标记从叶柄处展开，分类下划线收成叶尖。

[设计稿](drafts/forest-queue.png)　·　[解压中心原图](screens/forest-queue.png)　·　[特殊压缩](screens/forest-media.png)　·　[小窗任务](screens/compact/forest-queue.png)　·　[小窗设置](screens/compact/forest-prefs.png)

![雨林秘境 · 解压中心](screens/forest-queue.png)

### 星云紫境

圆形文件图标和柔光选中行与星球呼应。切换时小星环转入，分类标线从中心向两侧变淡。

[设计稿](drafts/nebula-queue.png)　·　[解压中心原图](screens/nebula-queue.png)　·　[双栏文件浏览器](screens/nebula-files.png)

![星云紫境 · 解压中心](screens/nebula-queue.png)

### 曜石鎏金

页头采用扇形金线，面板内侧保留细双线。选中标记转成空心描边的菱形，运行行带金属反光。

[设计稿](drafts/obsidian-queue.png)　·　[解压中心原图](screens/obsidian-queue.png)　·　[密码保险箱](screens/obsidian-vault.png)　·　[小窗任务](screens/compact/obsidian-queue.png)　·　[小窗设置](screens/compact/obsidian-prefs.png)

![曜石鎏金 · 解压中心](screens/obsidian-queue.png)

## 动效与小窗

- 页头图案保持静止，不拦截点击。选中标记只在切换时播放一次，175 至 380 毫秒内结束。
- 仅窗口获得焦点时，运行中的任务才显示循环进度光带。开启减少动效时保留进度数值和填充长度。高对比度下隐藏页头图案。
- 窗口变窄时先淡化图案，侧栏收紧标记以留出标签空间。小窗截图使用 760 × 520。界面测试另覆盖 125% 和 150% 的应用缩放。

## 复现截图

从前端项目目录启动 Vite 后，在另一个 PowerShell 窗口运行下列命令。默认开发端口为 1420，可用 `UI_PORT` 指定端口。

```powershell
$env:SCHEMES = 'light,dark,cyberpunk,twilight,sepia,glacier,forest,nebula,obsidian'
$env:CAPTURE_DIR = 'design/v1.10.0/themes/screens'
$env:UI_DPR = '1'
$env:UI_SIZE = '1280x800'
node design/v1.10.0/capture-app.mjs queue
```

截图脚本从设置页选择主题，再进入目标页。也可以把 `queue` 换成 `compress`、`media`、`files`、`tools`、`vault`、`records` 或 `prefs`。
