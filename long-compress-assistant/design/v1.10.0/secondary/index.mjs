// Produce the static review atlas, the source audit and the link-only index.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { files, surfaces, widgets } from './scan.mjs'
import { boards, themes, kinds } from './catalog.mjs'
import { frame } from './plates.mjs'
const read = f => readFileSync(f,'utf8')
const items = boards(read('boards.txt'))
const owners = Object.fromEntries(read('sources.txt').trim().split(/\r?\n/).map(l=>{const [n,...ids]=l.split(' ');return [n,ids]}))
const expect=(condition,msg)=>{if(!condition)throw Error(msg)}
const refMap=Object.fromEntries(items.map(s=>[s.id,s]))
const src=(file,line)=>'['+file.split('/').at(-1)+(line?' L'+line:'')+'](../../../src/'+file+(line?'#L'+line:'')+')'
const pic=(id,alt=id,dir='wide')=>'['+alt+']('+dir+'/'+id+'.png)'
const links=ids=>ids.map(id=>id==='-'?'不在当前路由，仅登记':pic(id)).join(' · ')
const sourceMap=new Set(Object.values(owners).flat())
const icons=read('../../../node_modules/primeicons/primeicons.css')
const verify=(path,width,height)=>{
 const image=readFileSync(path)
 expect(image.toString('ascii',1,4)==='PNG' && image.readUInt32BE(16)===width && image.readUInt32BE(20)===height && image.subarray(-8,-4).toString()==='IEND',path)
}
for(const s of items) {
 expect(sourceMap.has(s.id),'unmapped scene '+s.id)
 const markup=frame(s)
 expect(!/undefined|NaN|\[object Object\]/.test(markup),'broken labels '+s.id)
 for(const [,icon] of markup.matchAll(/pi pi-([^"]+)"/g))expect(icons.includes('pi-'+icon+':before'),s.id+' '+icon)
 verify('wide/'+s.id+'.png',1920,1200)
 verify('compact/'+s.id+'.png',1140,780)
 s.max=existsSync('max/'+s.id+'.png')
 if(s.max)verify('max/'+s.id+'.png',1140,780)
}
for(const skin of Object.keys(themes)) verify('skins/03-'+skin+'.png',1920,1200)
for(const id of sourceMap) expect(id==='-'||refMap[id],id)
const groupItems = Object.groupBy(items,s=>s.group)
const counts=items.filter(s=>s.max).length
const out = []
out.push('# Long解压 · 弹窗与子界面设计审阅','**设计阶段 · 待确认**　[离线图册](review.html)　·　[入口与源码清单](INVENTORY.md)　·　[主界面](../themes/README.md)',
 '共 '+items.length+' 个设计场景，含同一入口的不同状态。每张 PNG 只展示一个界面，使用示例数据。可从下表直接打开原图。图册支持搜索和方向键翻页，界面中的控件均为静态示意。',
 '## 推荐先看',
 ['03','35','51','49','F10','12','57b','41e','47','54b'].map(id=>pic(id,refMap[id].title)).join('　·　'),
 '## 统一布局与动效',
 '- 弹窗将标题和主要操作固定在上下两端。只有正文可以纵向滚动。返回时焦点回到触发处，嵌套弹窗只关闭最上层。退出与安装等受限流程沿用当前的关闭规则。',
 '- 单条任务原位展开，配置与执行日志等宽。多选配置弹窗只修改勾选的字段。双栏进入压缩包仍并排，窄窗优先隐藏次要信息。长路径允许换行，完整路径另有悬浮提示。',
 '- 事件中心从右上角展开。常规菜单贴近触发处，遇到窗口边缘翻转或内收。通知沿用短反馈，需要操作的内容进入浮窗或二级弹窗。',
 '- 建议打开弹窗用 204 毫秒淡入和 6 像素位移，关闭 160 毫秒。菜单和提示浮层用 150 至 185 毫秒。进度仅在任务运行并且窗口可见时轻扫。开启减少动态效果后保留静态反馈。这里描述动效意图，PNG 只呈现静止画面。',
 '## 同一弹窗的九套主题',
 '每个链接为“打开压缩包”的独立设计图。跟随系统复用亮色或暗色。',
 Object.entries(themes).map(([key,t],i)=>'- ['+t[0]+'](skins/03-'+key+'.png)　'+['折纸层次和细边框','水波与低亮度光晕','电路、切角和分段进度','弯月、极光与胶囊按钮','山水、纸页线与书签','晶体折面与高光','枝叶、叶形边角和标签线','星环和圆形图标','扇形金线、菱形和内嵌双边'][i]).join('\n'),
 '## 尺寸与检查范围',
 '常规窗口为 1280 × 800。每个场景另有 760 × 520 的 150% 小窗独立稿，'+counts+' 个重点场景另存了 200% 图。主工作区根据可用宽度和高度换行或滚动。图片以 1.5 倍像素密度导出，显示像素与逻辑尺寸不同。',
 '静态排版检查使用 Chromium，覆盖 1280 × 800、920 × 620 的 150%，以及 760 × 520 的 100%、125%、150%、200%。小窗 150% 和 200% 另覆盖九种主题。检查外框边界、横向溢出、标题与操作区相交、滚动末尾和三个双列场景的等宽关系。小窗缩放使用设计稿的正文基准字号，窗口装饰和侧栏仅示意位置。',
 '双击打开压缩包时，四种去向和记住选择固定在可见区域。长文件名优先保留扩展名，窄窗省略中段，完整路径拟支持悬停与键盘聚焦查看。同名冲突在小窗同时保留两份文件的日期与大小。', '长表单按需上下滚动。静态图显示初始位置。图册中的数字、简化列表和名称仅为展示。真实 Windows DPI、WebView2、键盘焦点、动效与现有命令执行均待确认后进入开发和验证。文案简写或示意状态不改变已有功能。')
for(const [group,list] of Object.entries(groupItems)){
 out.push('## '+group+'　·　'+list.length,
 '| 编号 | 单张设计图 | 类型 | 主题 | 小窗 |\n|---|---|---|---|---|\n'+list.map(s=>'| '+s.id+' | '+pic(s.id,s.title)+' | '+kinds[s.kind]+' | '+themes[s.skin][0]+' | '+pic(s.id,'150%','compact')+(s.max?' · '+pic(s.id,'200%','max'):'')+' |').join('\n'))
}
out.push('## 复现设计检查','在此目录中运行下列命令，使用项目已安装的 Vue 编译器和 Playwright。脚本仅渲染静态画稿，不连接桌面接口。','~~~powershell\nnode render.mjs measure\nnode render.mjs stress\nnode render.mjs publish\nnode render.mjs max '+items.filter(s=>s.max).map(s=>s.id).join(' ')+'\nnode render.mjs skins 03\nnode index.mjs\n~~~')
writeFileSync('README.md',out.join('\n\n')+'\n')
const inv=[]
inv.push('# 入口核对记录 · v1.10.0 二级界面','[查看设计稿目录](README.md)　·　[离线图册](review.html)',
 '已读取当前工作区 src 下 '+files.length+' 个 Vue 文件。按模板语法树记录 Modal 调用和声明 dialog 角色的入口，另外追踪悬浮菜单、内联遮罩、展开区、动态状态、路由和系统接口。组件调用、功能场景和图片数量各有不同的统计单位。此表对应本次源码快照。',
 '## 直接声明的弹窗与浮窗',
 '共 '+surfaces.length+' 个入口，其中 '+surfaces.filter(x=>x.tag==='Modal').length+' 处使用共享弹窗。下表按源码行定位，编号后的字母表示同一入口的不同状态。',
 '| 编号 | 来源 | 方式 | 设计状态 |\n|---|---|---|---|\n'+surfaces.map((s,i)=>{
 const id=String(i+1).padStart(2,'0')
 expect(owners[s.name]?.includes(id),'check source mapping '+id+' '+s.name)
 return '| '+id+' | '+src(s.file,s.loc)+' | '+(s.tag==='Modal'?'Modal':s.role)+' | '+items.filter(t=>t.id.startsWith(id)).map(t=>pic(t.id,t.title)).join(' · ')+' |'
 }).join('\n'),
 '## 容易遗漏的入口',
 '- [解压任务移除](wide/D06.png)、[预设命名](wide/C16.png)、[保存配置组](wide/C09.png)、[历史详情](wide/H02.png)、[清空历史](wide/H07.png)、[清空保险箱](wide/V04.png)、[删除密码](wide/V05.png)、[恢复默认](wide/S11.png)使用页内条件层。',
 '- 双栏菜单按文件、文件夹、压缩包与空白区域区分。编辑名称、新建目录、移入回收站和属性另有面板。包内右键和本机文件右键的操作范围不同。',
 '- 从同一位置打开的不同内容单独登记。例如工作流接续复用运行弹窗，媒体压缩按图片、视频、PDF 分开。重复调用的通用提示、选择器及错误状态按同一布局归并。',
 '## 其他模板线索',
 '检查到 '+widgets.length+' 处原生展开区、Teleport、菜单、提示及标签切换等线索。它们中有容器与同一个浮层的重复声明。下表给出对应组件的相关设计，不将每一条都算作独立窗口。',
 '| 位置 | 模板线索 | 相关稿件 |\n|---|---|---|\n'+widgets.map(w=>'| '+src(w.file,w.loc)+' | '+w.tag+(w.role?' · '+w.role:'')+' | '+links(owners[w.name])+' |').join('\n'),
 '## 应用与系统的边界',
 '- 文件、目录和另存为选择器，Windows 默认应用确认、资源管理器右键菜单、系统托盘、系统错误提示和安装器由系统或原生程序绘制。图中展示应用侧的入口和交接状态。系统窗口本身未重绘。',
 '- [更换为加密 7Z](wide/C20.png)、[RAR 提示](wide/C15.png)、[视频流变化](wide/M05.png)、[删除监控授权](wide/C10.png)展示拟议的提示内容。现有调用中含原生询问和浏览器确认框，是否更换承载方式留待确认。',
 '- [桌面接口](../../../src/composables/useTauriCommands.ts)中保留的系统信息框、旧版密码导入导出询问及口令输入属于原生交接。保险箱当前备份与恢复流程见 41 系列。',
 '- [路由表](../../../src/router/index.ts)不挂载 DiagnosticView。PerformanceMeter 未发现业务引用。两项仍列入来源表，不将调试页面作为用户入口。',
 '## 全部 Vue 文件归属',
 '每个文件关联一个或多个示意场景。共用组件标出代表性使用位置。全局导航和标题栏沿用主界面稿，部分背景已简化。',
 '| 文件 | 对应画稿 |\n|---|---|\n'+files.map(f=>{const file=f.replaceAll('\\','/'),n=file.split('/').at(-1).slice(0,-4);expect(owners[n],n);return '| '+src(file)+' | '+links(owners[n])+' |'}).join('\n'))
writeFileSync('INVENTORY.md',inv.join('\n\n')+'\n')
const data=items.map(({id,title,group,skin,parent,kind,max})=>({id,title,group,skin,parent,kind:kinds[kind],max}))
const names=Object.fromEntries(Object.entries(themes).map(([id,row])=>[id,row[0]]))
writeFileSync('review.html',read('review-template.html').replace('__DATA__',JSON.stringify(data)).replace('__THEMES__',JSON.stringify(names)))
for (const file of ['README.md','INVENTORY.md']) for (const [,url] of read(file).matchAll(/\]\(([^)]+)\)/g)) expect(existsSync(url.split('#')[0]),url)
console.log({scenes:items.length,sources:files.length,surfaces:surfaces.length,widgets:widgets.length,images:['wide','compact','skins','max'].reduce((a,d)=>a+readdirSync(d).length,0)})
