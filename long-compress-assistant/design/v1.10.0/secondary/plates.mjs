import {themes, kinds} from './catalog.mjs'
const pi = name => '<i class="pi pi-'+name+'"></i>'
const art = (theme) => '<img class="art" src="../../../src/assets/themes/'+theme+'.svg">'
const label = (s,cl='')=>'<span class="'+cl+'">'+s+'</span>'
const glyph = n => label(pi(n),'glyph')
const stack = (name,sub) => '<div class="copy"><strong>'+name+'</strong>'+(sub?'<small>'+sub+'</small>':'')+'</div>'
const panel = (cls,content)=>'<div class="'+cls+'">'+content+'</div>'
const renderList = (list,cls,fn) => panel(cls,list.map(fn).join(''))
const nav = [['解压中心','folder-open'],['压缩中心','box'],['特殊压缩','sparkles'],['文件浏览器','folder'],['工具中心','th-large'],['密码保险箱','shield'],['历史任务','history'],['设置中心','cog']]
const context={
 '解压中心':['摄影展原片.zip','宣传物料.7z','展览手册.zip','冬日海岸.tar.gz','工作室备份.rar'],
 '压缩中心':['原片备份','海报与展板','场地记录','摄影展交付','合作资料'],
 '文件浏览器':['设计稿','海报终稿.pdf','摄影展原片.zip','展览手册.pdf','工作室备份'],
 '特殊压缩':['海边日落.jpg','晨间松林.jpg','山海之间.png','原片_002.jpg','夏季海报.jpg'],
 '密码保险箱':['摄影展交付','项目备份','共享资料','物料交接','长期归档'],
 '工具中心':['资料对比','工作流中心','归档资源库','文件完整性'],
 '历史任务':['摄影展原片.zip','宣传物料.7z','项目手册.zip','海边日落.jpg','交付清单.zip'],
 '设置中心':['外观','辅助显示','压缩与解压','行为','软件更新','格式支持']
}
function media(kind){
 if(kind==='image') return panel('landscape','<svg viewBox="0 0 660 250" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#91aacb"/><stop offset=".48" stop-color="#ffe3ba"/><stop offset=".53" stop-color="#ffcfad"/><stop offset="1" stop-color="#5d829e"/></linearGradient></defs><path fill="url(#sky)" d="M0 0h660v250H0z"/><circle cx="422" cy="81" r="23" fill="#fff6d3"/><path fill="#a9959b" d="M0 69L90 91 187 55 301 114 380 91 434 113 546 48 660 90V130H0Z"/><path fill="#667d93" d="M0 116L101 78 249 124 298 117 346 134H0ZM660 70L501 117 451 113 390 131H660Z"/><path fill="#27465c" d="M0 66L60 85 113 123 205 153 0 174ZM660 93L573 128 524 138 490 151 660 158Z"/><path stroke="#ffdfbe" stroke-width="2" opacity=".8" d="M363 142h92m-54 7h49m-61 7h52m-31 8h29m-93 10h83m-35 6h39m-25 21h44m-74-7h29m-89 14h24"/><path fill="#192f40" d="M660 161L551 200 415 250H660ZM0 190L88 204 205 250H0Z"/></svg>')
 if(kind==='text')return panel('document','<strong>春季摄影展 · 资料交付说明</strong><p>请按下列目录核对交付文件。</p><p>01　展览手册　/　印刷版与电子版<br>02　布展物料　/　海报与展板<br>03　原片　　　/　已确认的摄影作品</p><p>最后更新　2026-12-12</p>')
 if(kind==='colors')return renderList(['#0ea5e9','#6264ec','#8b5cf6','#d254f0','#ec4899','#e2454a','#f67430','#e99a26','#8dbf2e','#15b880','#18b7b5','#16b1cc','#64748b'],'colors',c=>'<b style="background:'+c+'"></b>')
 if(kind==='themes')return renderList(Object.entries(themes),'themes',([t,v])=>'<span style="background:'+v[2]+';color:'+v[4]+'">'+art(t)+v[0]+'</span>')
 if(kind==='formats')return renderList('ZIP 7Z RAR ZIPX TAR GZ BZ2 XZ ZST TGZ TBZ2 TXZ LZ LZO LZ4 BR CAB ARJ ALZ EGG ZPAQ'.split(' '),'formats',(ext,i)=>panel('ext '+(i<6?'chosen':''),pi(i<6?'check-square':'stop')+ext))
 throw Error(kind)
}
function unit(src){
 const kind = src[0], data = src.slice(1)
 const [x,y,z] = kind==='%'?data.split(':'):data.replace(/([CDE]):(?=\\)/g,'$1∶').replace(/(\d):(?=\d\d\b)/g,'$1∶').split(':').map(v=>v.replaceAll('∶',':'))
 switch(kind) {
  case '~': return panel('heading',label(x)+ (y?label(y,'mini'):''))
  case '@': return panel('field',label(x,'key')+panel('input',label(y)+pi(z||'angle-down')))
  case '?': return panel('input search',pi('search')+label(x))
  case '$': return panel('path',pi('folder-open')+label(data))
  case '#': return renderList(data.split(','),'tabs',(t,i)=>label(t,i?'':'selected'))
  case '^': return panel('line chk '+(y==='是'?'chosen':''),pi(y==='是'?'check-square':'stop')+label(x))
  case '=': return panel('line switch',label(x)+'<b class="'+(y==='开'?'on':'')+'"></b>')
  case '/': return panel('item',pi(z||y)+label(x)+(z?label(y,'keycap'):''))
  case '+': case '_': return panel('row selectable '+(kind==='+'?'chosen':''),pi(kind==='+'?'check-square':'stop')+label(x)+(y?label(y,'end'):''))
  case '>': case '.': return panel(kind==='>'?'row link':'row',glyph(z||'file')+stack(x,y)+(kind==='>'?pi('angle-right'):''))
  case '*': case '!': case '-': return panel('note '+(kind==='!'?'warn':kind==='*'?'ok':''),pi(kind==='!'?'exclamation-triangle':kind==='*'?'check-circle':'info-circle')+label(data))
  case '&': return renderList(data.split(','),'metrics',t=>{ const [a,b]=t.split('/');return panel('stat','<small>'+a+'</small><b>'+b+'</b>')})
  case '%': return panel('progress',panel('line',label(y)+'<strong>'+x+'%</strong>')+panel('track','<b style="width:'+x+'%"></b>'))
  case '{': return panel('chart',label(x)+renderList([20,35,46,30,60,57,80,30,55,83,60,72,51,97],'bars',v=>'<b style="height:'+v+'%"></b>'))
  case '[': return media(data)
  default: throw Error(src)
 }
}
const blocks = s => s.split(';').filter(Boolean).map(unit).join('')
function body(text){
 const [before,left,right,after] = text.split('§')
 if(!left) return blocks(before)
 if(after===undefined)throw Error(text)
 return blocks(before)+panel('pair',panel('col',blocks(left))+panel('col',blocks(right)))+blocks(after)
}
function footer(actions) {
 if(!actions) return ''
 const a=actions.split(',')
 return '<footer>'+a.map((s,i)=>'<div class="btn '+(s.startsWith('!')?'danger':i===a.length-1?'primary':'')+'">'+s.replace(/^!/,'')+'</div>').join('')+'</footer>'
}
function outside(s){
 const {parent,kind,skin}=s
 const isSub=['p','i'].includes(kind)
 const rows=context[parent]
 const navUI=renderList(nav,'nav',([n,ic])=>panel('navItem '+(n===parent?'current':''),pi(ic)+label(n)+(n===parent?'<b class="mark"></b>':'')))
 const list=isSub?'':panel('faint',panel('bar',pi('search')+label('搜索')+pi('sliders-h'))+rows.concat(rows).map((name,i)=>panel('fake',pi(nav.find(n=>n[0]===parent)[1])+label(name)+'<span class="metadata">'+(parent==='密码保险箱'?'••••••••':parent==='设置中心'||parent==='工具中心'?'':(['12.4 MB','8.7 MB','3.8 MB','124 MB','61 MB'][i%5]))+'</span>'+pi('ellipsis-h'))).join(''))
 return '<section class="desk"><div class="window">'+pi('bell')+'事件中心 '+pi('minus')+pi('stop')+pi('times')+'</div><aside><div class="brand"><img src="../../../src/assets/long-jieya-icon.png">Long解压</div>'+navUI+'</aside><div class="workspace"><div class="pageTitle">'+parent+art(skin)+'</div>'+list+'</div></section>'
}
const fx={slide:'折页',glow:'水波',line:'电路线',moon:'弯月',ribbon:'书签',prism:'冰晶',leaf:'叶片',orbit:'星环',facet:'鎏金'}
export function frame(s,scale=1) {
 const {title,kind,icon,actions,skin}=s;const remember=s.id.startsWith('03')||s.id==='51'; const content=s.id==='03c' && scale>1?s.body.replace(/摄影展_协作方审阅_第三批_最终修订_20261216_完整版/g,'摄影展_协作方审阅_…_完整版').replace(/D:\\摄影展\\交付资料\\联合摄影工作室\\审阅与最终版\\高清文件与说明\\摄影展_协作方审阅_…_完整版/,'D:\\摄影展\\…\\摄影展_…_完整版').replace(/\\交付资料\\联合摄影工作室\\审阅与最终版/,'\\…'):s.body
 const [name,bg,card,input,ink,muted,line,a,on,green,red,r,btn,tile,motif]=themes[skin]
 const cls=['i','p'].includes(kind)?'inPage':['u','h','e','t'].includes(kind)?'floating':'overlay'
 const noX=['01','B12','54b','u','h','t','p'].some(k=>k===s.id||k===kind)
 const head = '<header>'+glyph(icon)+'<strong>'+title+'</strong>'+(!noX?pi(kind==='i'?'chevron-up':'times'):'')+(cls==='overlay' && !['q'].includes(kind)?art(skin):'')+'</header>'
 const vars = {bg,card,input,ink,muted,line,a,on,green,red,r,btn,tile}
 const style = Object.entries(vars).map(([k,v])=>'--'+k+':'+v).join(';')
 return '<main class="'+skin+' '+cls+' kind-'+kind+'" data-id="'+s.id+'" data-skin="'+fx[motif]+'" style="'+style+';font-size:'+(scale===1?15:14*scale)+'px">'+outside(s)+'<div class="stage"><article>'+head+'<div class="scroll"><div class="body">'+body(remember?content.split(';^')[0]:content)+'</div></div>'+(remember?'<footer class="remember">'+unit('^'+content.split(';^').at(-1))+(s.id==='51'?'':pi('question-circle'))+'</footer>':footer(actions))+'</article></div></main>'
}
