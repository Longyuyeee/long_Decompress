// Supplemental, self-contained design states. No access to real tasks.
if (extraPage !== undefined) {
 const wrap=body=>'<div class="paper work more">'+body+'</div>'
 const band=body=>'<div class="strip">'+body+'</div>'
 const tabs=labels=>'<div class="tabs">'+labels.map((x,i)=>'<div class="tab '+(!i?'selected':'')+'">'+x+'</div>').join('')+'</div>'
 const cell=(name,sub)=>'<div class="cut"><b>'+name+'</b><small>'+sub+'</small></div>'
 const fill='<div class="fill"></div>'
 const scroll=body=>'<div class="scroll">'+body+'</div>'
 const find=text=>'<div class="finder">'+ic('search',16)+text+'</div>'
 const box=(text)=>button('',text+ic('down',14),'soft')
 const settled=badge(ic('ok',16)+'已完成','good')
 const line=body=>'<div class="itemline">'+body+'</div>'
 const photos=['拂晓 · 海岸','松林小径','越过山脊','蓝色时刻','山间来信','向晚','云层之上','落日剧场','风吹过旷野','胶片习作']
 const sample={
  compress(){
   const group=['春季摄影展.7z','产品手册.zip','印刷源文件.7z','参考素材.zip','画册终稿.zip','海报与展板.7z','原稿备份.zip','宣传片.zip','媒体资料.zip','活动记录.zip','展位设计.zip','出片清单.zip']
   return title('压缩中心',button('sync','转换压缩包')+button('gear','全局设置'))+wrap(
    tabs(['全部　12','待处理　8','进行中　1','成功结果　1','失败 / 取消　2'])+
    '<div class="row head">'+chk()+'<span>压缩包名称</span><span>源文件路径</span><span>状态与进度</span><span>操作</span></div>'+
    scroll(group.map((n,i)=>row(n,i).replace('解压中','压缩中').replace('需要密码','输出冲突').replace('文件损坏','源文件缺失').replace(/<span class="format">.*?<\/span>/,'<span class="format">D:&#92;工作室&#92;'+n.split('.')[0]+'</span>')).join(''))+
    '<footer>'+button('plus','添加文件','soft')+button('folder','添加文件夹','soft')+fill+button('stop','停止全部','danger')+'</footer>')
  },
  media(){
    return title('特殊压缩',button('sliders','批量设置')+button('photo','开始图片压缩','primary'))+wrap(
     tabs(['图片压缩','视频压缩','PDF 压缩'])+
     band('图片任务 <b>10</b>'+fill+'<span class="apply">'+button('sliders','设置体积（2）','plain')+'</span>'+button('trash','清空','soft'))+
     scroll(photos.map((x,i)=>line(chk(i<2)+'<div class="art a'+(i%5)+'"><i></i></div>'+cell(x+'.jpg',i%2?'4000 × 3000':'3200 × 2400')+fill+'<span class="digits">'+(4.62-i*.32).toFixed(2)+' MB</span><span class="kind">WebP</span>'+badge(ic('clock',15)+'待处理')+ic('down',15))).join('')))
  },
  tools(){
   const dir=(t,v)=>'<div class="side">'+ic('folder',19)+cell(t,v)+ic('down',15)+'</div>'
   return title('工具中心',button('history','取回任务'))+wrap(tabs(['资料对比','工作流中心','归档资源库','文件完整性'])+
    band(dir('春季摄影展','D:&#92;摄影展&#92;交付')+ic('sync')+dir('备份.zip','E:&#92;归档&#92;春季摄影展')+button('refresh','读取','primary'))+
    band(find('搜索相对路径')+fill+box('全部差异')+button('check','核对当前筛选'))+
    scroll(photos.map((x,i)=>line(glyph('photo','t'+(i%3))+cell(x+'.jpg','展览原片 / '+(i+1).toString().padStart(2,'0'))+fill+
    '<span class="digits">'+(i%3===2?'—':'6.14 MB')+'</span><span class="digits">'+(i%3===1?'—':'5.12 MB')+'</span>'+
    '<span class="kind">'+badge(['内容不同','仅左侧','仅右侧'][i%3],i%3?'':'warn')+'</span>'+ic('right',14))).join('')))
  },
  records(){
   return title('历史任务',button('chart','统计')+button('refresh','刷新'))+wrap(band(find('搜索全部历史')+fill+box('全部状态')+button('sliders','更多筛选'))+
    scroll('<div class="date">今天 · 12 月 15 日</div>'+names.slice(0,7).map((n,i)=>
     line(glyph(i%2?'open':'box',i%2?'t1':'t0')+cell(n,'D:&#92;摄影展&#92;'+(i%2?'资料':'归档'))+fill+'<span class="digits secondary">'+[326,126,258,216,312,128,152][i]+' MB</span>'+settled+
     '<span class="secondary">1'+(7-i)+':24</span>'+button('open','打开结果位置','soft')+button('',i%2?'再次解压':'再次压缩','plain')+ic('dots',18)+ic('right',15))).join(''))+
     '<div class="fly">'+['复制路径','加入 / 刷新资料库','生成校验清单'].map((x,i)=>'<div>'+ic(['copy','box','check'][i],16)+x+'</div>').join('')+'</div>')
  },
  prefs(){
   const labels=['亮色','暗色','赛博粉蓝','暮色极光','纸质护眼','极地冰川','雨林秘境','星云紫境','曜石鎏金','跟随系统']
   const values=['ffffff e2e8f0 0ea5e9','0b0e14 263245 38bdf8','0d0221 44205c 00f2ff','1e1e2e 414664 b4befe','f4ecd8 d9c7a3 94713d','eef7fc bedeea 087fa1','0d1a17 25483d 6bd4a1','171226 44305f e2a4ee','141414 38332a d9b76f','f8fafc 334155 0ea5e9']
   return title('设置中心',button('refresh','恢复默认'))+wrap(tabs(['外观','辅助显示','压缩与解压','行为','软件更新','格式支持'])+
    scroll('<div class="palette"><b>主题模式</b><div class="swatches">'+values.map((x,i)=>{
     const [base,tile,accent]=x.split(' ')
     return '<div class="sample '+(i===Number(night)?'chosen':'')+'" style="--s:#'+base+';--p:#'+tile+';--a:#'+accent+'"><div><i></i><i></i></div><span>'+labels[i]+(i===Number(night)?ic('ok',15):'')+'</span></div>'
    }).join('')+'</div></div>'+
    line('强调色'+fill+['1c89ec','675eee','eb5488','eb8d3e','41b58a','57d7ce'].map(c=>'<i class="dotchip" style="background:#'+c+'"></i>').join('')+button('pencil','自定义','soft'))+
    line('语言'+fill+box('简体中文'))+line('界面缩放'+fill+box('100%'))))
  },
 }
 document.querySelector('main').innerHTML=sample[view]()
 const get=s=>document.querySelector(s)
 const ease=n=>1-(1-Math.max(0,Math.min(n,1)))**3
 window.seekFrame=ms=>{
   const f=ease(ms/185)
   const item=get('.more')
   item.style.transform='translateY('+(1-f)*4+'px)'
   item.style.opacity=f
   if(view==='compress'){
    get('.progress').style.width=Math.min(62,42+ms/55)+'%'
    get('.percent').textContent=Math.round(Math.min(62,42+ms/55))+'%'
   }
   const sel={records:'.fly',media:'.apply',prefs:'.chosen span svg',tools:'.more .scroll'}[view]
   if(!sel)return
   const a=get(sel),k=ease((ms-370)/(view==='records'?185:170))
   a.style.opacity=k
   a.style.transform='translateY('+(-5*(1-k))+'px) scale('+(view==='records'?(.978+.022*k):1)+')'
 }
}
