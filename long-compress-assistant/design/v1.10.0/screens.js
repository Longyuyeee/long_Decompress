// Static review frames only. All names and numbers are local samples.
const qp = new URLSearchParams(location.search)
const view=qp.get('view')||'queue', night=qp.get('theme')==='night'
const extraPage=({compress:1,media:2,tools:4,records:6,prefs:7})[view]
const clip=view==='motion', queue=extraPage===undefined && !['files','vault','profile'].includes(view)
const showEvents=view==='events'
const page=extraPage ?? (queue?0:view==='files'?3:5)
document.body.className=[night?'night':'day',view].join(' ')
const paths={
 open:'M3 18V6a2 2 0 0 1 2-2h4l3 3h6a2 2 0 0 1 2 2v1 M3 19l3-9h16l-3 9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z',
 folder:'M2.5 7v11a2 2 0 0 0 2 2h15a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2H12L9 4H4.5a2 2 0 0 0-2 2Z',
 box:'M12 2 2.8 7v10l9.2 5 9.2-5V7ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
 stars:'M10 4Q9 12 2 13q7 1 8 9 1-8 8-9-7-1-8-9ZM19 2v6m-3-3h6M4 3v3M2.5 4.5h3',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 shield:'M12 2 3.5 5.5V11q.5 7 8.5 11 8-4 8.5-11V5.5ZM9 12l2 2 4-4',
 history:'M3 4v5h5M3.2 9a9 9 0 1 1 0 6M12 7v5l3 2',
 gear:'M9.5 2h5l.7 3 2 .95 2.65-1L22 9l-2.15 2.1v2L22 15l-2.2 4-2.6-.9-2 1-.7 2.9h-5l-.7-2.9-2-1-2.6.9L2 15l2.15-2V11L2 9l2.15-4 2.65 1 2-1ZM16 12a4 4 0 1 0-8 0 4 4 0 0 0 8 0',
 bell:'M4 17h16l-1.9-3V9a6.1 6.1 0 0 0-12.2 0v5ZM10 20a2.3 2.3 0 0 0 4 0M12 3V2',
 line:'M4 12h16',win:'M4 4h16v16H4Z',x:'M5 5l14 14M19 5 5 19',check:'M4 12l5 5L20 6',down:'M6 9l6 6 6-6',up:'M6 15l6-6 6 6',
 right:'M9 6l6 6-6 6',arrow:'M4 12h16l-6-6m6 6-6 6',back:'M20 12H4l6-6m-6 6 6 6',parent:'M12 20V4l6 6m-6-6-6 6',
 pause:'M8 5v14m8-14v14', stop:'M6 6h12v12H6z', plus:'M12 4v16M4 12h16',search:'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM16 16l5 5',
 sliders:'M3 6h7m5 0h6M3 12h2m5 0h11M3 18h10m5 0h3M10 4h5v4h-5zM5 10h5v4H5zM13 16h5v4h-5z',
 log:'M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h4',
 clock:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M12 6v6l4 2',
 ok:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M8 12l3 3 5-6',
 alert:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M12 7v6m0 4v-.3',
 key:'M14 13a5.7 5.7 0 1 0-3-3l-8 8v3h4v-3h3v-3h2ZM17 7h.2',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
 eye:'M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 copy:'M9 8h12v13H9ZM5 16H3V3h12v2',
 chart:'M4 20V11m6 9V5m6 15v-7m5 7V2', star:'M12 2l3 6.5 7 .9-5 5 1.2 7L12 18l-6.2 3.4 1.2-7-5-5 7-.9Z',
 file:'M5 3h9l5 5v13H5ZM14 3v6h5M9 13h6m-6 4h4',photo:'M3 4h18v16H3ZM3 16l5-4 3 2 5-5 5 5M8 8h.2',
 refresh:'M20 10a8 8 0 1 0 0 5M20 4v6h-6',sync:'M3 8h18l-4-4m4 12H3l4 4',
 dots:'M5 12h.1m6.8 0h.2m6.8 0h.1',pencil:'M4 16 17 3l4 4L8 20l-5 1ZM14 6l4 4',
 download:'M12 2v14l5-5m-5 5-5-5M3 15v6h18v-6',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 zip:'M5 2.5h9l5 5v14H5ZM14 3v5h5M10 3v2m1 2v1m-1 2v1m1 2v1m-2 2h3v2H9Z'
}
function ic(name,size=17){if(!paths[name])throw Error(name);return '<svg viewBox="0 0 24 24" width="'+size+'" height="'+size+'" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+(name==='dots'?3.8:1.7)+'"><path d="'+paths[name]+'"/></svg>'}
const button=(icon,label,c='')=>'<div class="btn '+c+'">'+(icon?ic(icon):'')+label+'</div>'
const help='<i class="help">?</i>'
const nav=['解压中心','压缩中心','特殊压缩','文件浏览器','工具中心','密码保险箱','历史任务','设置中心']
const controls=['open','box','stars','folder','grid','shield','history','gear']
const shortcut=['O','N','Shift+S','B','Shift+T','Shift+V','H',',']
const sidebar='<aside><div class="brand"><img src="../../src/assets/long-jieya-icon.png"><b>Long解压</b></div><nav>'+nav.map((name,i)=>
  '<div class="nav '+(i===page?'active':'')+'">'+ic(controls[i],19)+'<b>'+name+'</b><small>Ctrl+'+shortcut[i]+'</small></div>').join('')+'</nav><div class="fill"></div>'+
  (queue?'<div class="meter"><div class="ring"><b>14<small>%</small></b></div><div><strong>1 个进行中</strong><small>96 MB/s</small></div>'+ic('right',14)+'</div>':'')+
  '<div class="version"><span>v1.10.0</span></div></aside>'
const titlebar='<div class="bar"><div class="eventsBtn">'+ic('bell',16)+'事件中心 <b>3</b></div><div class="win">'+ic('line',15)+ic('win',15)+ic('x',16)+'</div></div>'
const title=(t,actions)=>'<header><h1>'+t+'</h1>'+help+'<div class="fill"></div>'+actions+'</header>'
const chk=(on=false)=>'<i class="check '+(on?'on':'')+'">'+(on?ic('check',12):'')+'</i>'
const names=['春季摄影展 · 原片.zip','产品说明书.7z','设计源文件.rar','历史资料.zip','客户交付.zipx','参考图集.zip','拍摄花絮.7z','活动现场照片.zip','剪辑工程.tar.gz','最终交付.zip','演示文稿.zip','文案及素材.zip']
const badge=(t,c='')=>'<span class="badge '+c+'">'+t+'</span>'
const glyph=(name,kind)=>'<span class="fileicon '+kind+'">'+ic(name,18)+'</span>'
function row(name,i){
 const run=i===0, done=i===1, failed=i===2||i===3
 const format=name.split('.').slice(1).join('.').toUpperCase()
 const action=run?ic('pause')+ic('stop'):failed?ic('refresh'):done?ic('open'):ic('x',15)
 const desc=run?'<div class="flow"><div><b>解压中</b><span>96 MB/s</span><strong class="percent">62%</strong></div><div class="track"><div class="progress"></div></div></div>':
  done?badge(ic('ok',16)+'已完成','good'):failed?badge(ic(i===2?'key':'alert',16)+(i===2?'需要密码':'文件损坏'),i===2?'warn':'bad'):badge(ic('clock',15)+'等待中')
 return '<div class="row '+(run?'current':failed?'failed':'')+'">'+
  (i>3?chk():'<i></i>')+'<div class="filename">'+glyph('zip','t'+(format==='7Z'?1:format==='RAR'?2:0))+'<div><b>'+name+'</b>'+(run?'<small>海边日落_0382.jpg</small>':'')+'</div></div><span class="format">'+format+'</span><div class="status">'+desc+'</div><div class="actions">'+(i<4?'<span class="log">'+ic('log',15)+'</span>':'')+action+ic(run&&view==='expanded'?'up':'down',16)+'</div></div>'
}
function queuePage(){
 const tabs=['全部','待处理','进行中','成功结果','失败 / 取消'].map((label,i)=>'<div class="tab '+(!i?'selected':'')+'">'+label+'<em>'+[12,8,1,1,2][i]+'</em></div>').join('')
 const tools=button('pause','暂停全部')+button('stop','停止全部','danger')
 const head='<div class="row head">'+chk()+'<span>压缩包名称</span><span>格式</span><span>状态与进度</span><span>操作</span></div>'
 const bottom='<footer>'+button('folder','常用目录'+ic('down',13),'soft')+'<div class="destination">'+ic('open')+'<b>D:&#92;交付&#92;春季摄影展</b>'+ic('pencil',14)+'</div><div class="fill"></div>'+button('sliders','输出选项','soft')+button('plus','添加文件','soft')+'</footer>'
 return title('解压中心',tools)+'<div class="paper work"><div class="tabs">'+tabs+'<div class="fill"></div><div class="retryopen">'+ic('refresh',15)+'处理失败项</div></div>'+head+
 '<div class="scroll">'+names.map((n,i)=>row(n,i)+((view==='expanded'||clip)&&!i?'<div class="slide">'+detail()+'</div>':'' )).join('')+'</div>'+bottom+'</div>'
}
function detail(){
 return '<section class="detail"><article><h3>配置详情 <small>已提交</small></h3>'+
 [['输出目录','D:&#92;交付&#92;春季摄影展'],['解压密码','••••••••••'],['同名冲突','自动重命名'],['嵌套解压','仅本次 · 最多 2 层'],['源文件','保留原包']].map(([k,v])=>'<div class="pair"><span>'+k+'</span><b>'+v+'</b></div>').join('')+'</article>'+
 '<article><h3>执行日志 <small>'+ic('copy',14)+' 复制</small></h3>'+
 ['已完成空间检查','保险箱密码验证成功','正在读取 1,286 个文件','已解压 762 个文件','已解压 797 个文件','正在写入 海边日落_0382.jpg'].map((v,i)=>'<div class="logline"><time>14:05:'+['01','02','03','40','42','43'][i]+'</time>'+v+'</div>').join('')+'</article></section>'
}

function popover(){
 const item=(icon,label,desc,c)=>'<div class="issue">'+glyph(icon,c)+'<div><b>'+label+'</b><small>'+desc+'</small></div>'+ic('right',15)+'</div>'
 return '<section class="popover"><div class="listtabs"><b>待处理 <em>2</em></b><span>消息 <em>1</em></span><div class="fill"></div>'+ic('x',15)+'</div>'+
 item('box','等待补卷','1 组 · 备份.zip.002','orange')+item('refresh','解压失败','2 项 · 需要密码、文件损坏','pink')+'</section>'
}
function retry(){
 const failed=(i,label,c)=>'<div class="retryrow">'+chk(i===2)+'<b>'+names[i]+'</b>'+badge(label,c)+ic('down',15)+'</div>'
 return '<div class="shade"><section class="dialog"><h2>处理失败项<div class="fill"></div>'+ic('x',18)+'</h2>'+
 '<div class="line">'+button('sliders','需要密码'+ic('down',14),'soft')+'<div class="fill"></div>'+button('key','共用密码','plain')+button('open','共用目录','plain')+'</div>'+
 failed(2,'需要密码','warn')+failed(3,'文件损坏','bad')+
 '<footer>已选 1 / 2 项<div class="fill"></div>'+button('','取消')+button('','加入待处理 (1)','primary')+'</footer></section></div>'
}
function pane(left){
 const tabs=left?['春季摄影展.zip','资料.zipx']:['交付','归档']
 const data=left?[['精选原片',''],['拍摄花絮',''],['展览说明',''],['海边日落.jpg','8.2 MB'],['山间薄雾.jpg','6.7 MB'],['竹林听雨.jpg','5.1 MB'],['作品清单.txt','2.4 KB'],['摄影笔记.md','3.8 KB']]:
 [['已确认',''],['待印刷',''],['设计源文件',''],['现场记录',''],['展览手册.pdf','2.4 MB'],['封面设计.png','4.7 MB'],['交付清单.txt','1.2 KB'],['上期备份.zip','162 MB']]
 const top='<div class="filetabs">'+tabs.map((label,i)=>'<div class="'+(i?'':'pinned')+'">'+ic((left?'box':'folder'),15)+'<span>'+label+'</span>'+ic('x',12)+'</div>').join('')+ic('plus',15)+'</div>'
 const path=left?'D:&#92;收件箱&#92;春季摄影展.zip':'D:&#92;交付&#92;春季摄影展'
 const bar='<div class="pathbar">'+ic('back')+ic('arrow')+ic('parent')+'<div class="address">'+ic(left?'box':'folder',15)+'<span>'+path+'</span>'+ic('down',14)+'</div>'+ic('search',16)+ic('refresh',16)+ic('sliders',16)+'</div>'
 const crumbs='<div class="crumbs">D: '+ic('right',12)+(left?'收件箱':'交付')+ic('right',12)+'<b>春季摄影展'+(left?'.zip':'')+'</b><div class="fill"></div><span>8 项</span></div>'
 const entries=data.map(([name,sz],i)=>{
   const folder=!sz, pic=/jpg|png/.test(name),pack=name.endsWith('zip')
   const on=left&&(i===3||i===4)
   return '<div class="frow '+(on?'chosen':'')+'"><div class="fname"><span class="'+(folder?'folder':pic?'photo':pack?'pack':'doc')+'">'+ic(folder?'folder':pic?'photo':pack?'box':'file',18)+'</span><b>'+name+'</b>'+(pic||/txt|md/.test(name)?ic('eye',15):'')+'</div><span>'+(sz||'—')+'</span><span>12/'+(left?'12':'15')+' '+(i>5?'10':'11')+':'+(53-i*5)+'</span></div>'
 }).join('')
 return '<section class="paper pane '+(left?'focus':'')+'">'+top+bar+crumbs+'<div class="frow head"><span>名称 ↑</span><span>大小</span><span>修改时间</span></div><div class="scroll">'+entries+'</div><div class="panefoot">'+(left?'已选 2 项 · 14.9 MB':'4 个文件夹 · 4 个文件')+'</div></section>'
}
function files(){
 return title('双栏文件浏览器',button('box','打开压缩包','primary'))+
 '<div class="panes">'+pane(true)+pane(false)+'</div>'+
 '<div class="transfer"><span class="target">'+ic('folder')+'解压到 <b>D:&#92;交付&#92;春季摄影展</b>'+ic('pencil',14)+'</span><div class="fill"></div>'+button('download','解压到另一栏','primary')+'</div>'
}
function vault(){
 const data=[['项目交付','外部交付资料',46],['春季摄影展','原片与设计源文件',32],['工作室备份','季度归档',24],['客户资料','合同与报价单',16],['设计素材','图标与字体',12],['春季摄影展 · 旧版','保留给旧版压缩包',8],['个人文档','家庭资料',6],['工程文件','历史工程',4],['临时收件','待整理',2]]
 const acts='<div class="find">'+ic('search',16)+'搜索密码</div>'+button('sliders','管理'+ic('down',14))+button('plus','添加密码','primary')
 const header='<div class="vrow head"><span>名称</span><span>密码 '+ic('eye',15)+'</span><span>备注</span><span>使用次数</span><span>操作</span></div>'
 const entries=data.map(([n,note,count],i)=>'<div class="vrow '+(i===1?'over':'')+'"><div class="vname">'+glyph('key',i===5?'gray':'t0')+'<b>'+n+'</b></div><div class="secret"><b>••••••••</b>'+ic('eye',16)+ic('copy',15)+'</div><span>'+note+'</span><span class="hits">'+count+'</span><span>'+ic('dots',18)+'</span></div>').join('')
 return title('密码保险箱',acts)+'<div class="paper work">'+header+'<div class="scroll">'+entries+'</div><footer><span>9 个密码</span><div class="fill"></div><span class="link">'+ic('chart',14)+'150 次使用 '+ic('right',13)+'</span></footer></div>'
}
function profile(){
 const values=[1,2,0,4,0,2,3,1,0,1,3,6,2,4]
 return '<div class="shade"><section class="dialog profilecard"><h2>'+glyph('key','t0')+'春季摄影展<div class="fill"></div>'+ic('x',18)+'</h2>'+
 '<div class="stats"><div>累计使用<b>32 次</b></div><div>最近使用<b>今天 14:05</b></div><div>创建日期<b>2026/03/18</b></div></div>'+
 '<h3>最近 14 天</h3><div class="bars">'+values.map(n=>'<i style="height:'+Math.max(3,100*n/7)+'%"></i>').join('')+'</div><div class="axis"><span>12/02</span><span>12/08</span><span>12/15</span></div>'+
 '<h3>归档信息</h3><div class="pair"><span>备注</span><b>原片与设计源文件</b></div><div class="pair"><span>适用范围</span><b>D:&#92;交付&#92;春季摄影展</b></div></section></div>'
}
document.body.innerHTML=titlebar+'<div class="body">'+sidebar+'<main>'+(queue?queuePage():view==='files'?files():vault())+'</main></div>'+
 ((showEvents||clip)?popover():'')+((view==='retry'||clip)?retry():'')+(view==='profile'?profile():'')

// Demonstration timeline only. Production progress must come from the task.
if(clip){
  const get=s=>document.querySelector(s)
  const sheet=get('.slide'), pop=get('.popover'), panel=get('.dialog')
  const height=sheet.scrollHeight
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  function ease(x){return 1-Math.pow(1-Math.max(0,Math.min(1,x)),3)}
  function show(t,from,to,ms){return ease((t-from)/ms)*(1-ease((t-to)/(ms*.8)))}
  const beam=document.createElement('i')
  get('.progress').append(beam)
  const tip=get('.current .actions>svg:last-child')
  const last=sheet.querySelector('.logline:last-child')
  const pulse=get('.eventsBtn')
  function seek(t){
    const open=show(t,800,2600,245)
    sheet.style.height=height*open+'px'
    sheet.style.opacity=Math.min(1,open*1.4)
    tip.style.transform='rotate('+(open*180)+'deg)'
    const record=ease((t-1420)/170)
    last.style.transform='translateY('+(1-record)*4+'px)'
    last.style.opacity=record
    const ev=show(t,3370,4780,185)
    pop.style.opacity=ev
    pop.style.transform='translateY('+(-6+6*ev)+'px) scale('+(0.98+ev*.02)+')'
    pulse.style.backgroundColor=ev>.02?'var(--pale)':''
    get('.issue:last-child').style.backgroundColor=t>4110&&t<4920?'var(--pale)':''
    const dialog=show(t,4890,6600,204)
    get('.shade').style.opacity=dialog
    panel.style.transform='translateY('+((1-dialog)*7)+'px) scale('+(0.99+.01*dialog)+')'
    const progress=55+7*ease(t/1800)+8*ease((t-2600)/2500)+3*ease((t-5100)/2000)
    get('.progress').style.width=progress+'%'
    get('.percent').textContent=Math.round(progress)+'%'
    get('.ring').style.background='conic-gradient(var(--blue) '+(100+progress)/12+'%, var(--stroke) 0%)'
    get('.ring b').firstChild.nodeValue=Math.round((100+progress)/12)
    beam.style.transform='translateX('+(-100+420*(t%1850)/1850)+'%)'
    beam.style.opacity=progress>=73?0:.58
  }
  window.seekFrame=seek
  if(qp.has('capture'))seek(0)
  else{
    let start=performance.now(), frame
    const play=t=>{seek((t-start)%7200);frame=requestAnimationFrame(play)}
    function resume(){
      cancelAnimationFrame(frame)
      if(reduced.matches||document.hidden||!document.hasFocus())seek(2120)
      else{start=performance.now();frame=requestAnimationFrame(play)}
    }
    addEventListener('focus',resume);addEventListener('blur',resume)
    reduced.addEventListener('change',resume);document.addEventListener('visibilitychange',resume);resume()
  }
}
