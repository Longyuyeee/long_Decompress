// Run against the local Vite development server. Uses the real Vue routes, no CSS injection.
import { chromium } from 'playwright'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
const { version }=JSON.parse(readFileSync(new URL('../../package.json',import.meta.url),'utf8'))
const browser = await chromium.launch({headless:true,args:['--no-proxy-server']})
const [width,height]=(process.env.UI_SIZE||'1280x800').split('x').map(Number)
const deviceScaleFactor=Number(process.env.UI_DPR||2)
const target = process.env.CAPTURE_DIR || 'design/v1.10.0/matched'
mkdirSync(target,{recursive:true})
const names=['春季摄影展 · 原片.zip','产品说明书.7z','设计源文件.rar','历史资料.zip','客户交付.zipx','参考图集.zip','拍摄花絮.7z','活动现场照片.zip','剪辑工程.tar.gz','最终交付.zip','演示文稿.zip','文案及素材.zip']
const photos=['拂晓 · 海岸','松林小径','越过山脊','蓝色时刻','山间来信','向晚','云层之上','落日剧场','风吹过旷野','胶片习作']
const routes={queue:'decompress',compress:'compress',media:'special-compression',files:'browser',tools:'tools/compare',vault:'vault',records:'history',prefs:'settings'}
async function frame(page, key, theme){
  const chooseTheme = !['day','night'].includes(theme)
  const base = 'http://127.0.0.1:'+(process.env.UI_PORT||'1420')+'/#/'
  await page.goto(base+(chooseTheme ? routes.prefs : routes[key]),{waitUntil:'domcontentloaded',timeout:120000})
  await page.locator('.app-main h1').first().waitFor({timeout:90000})
  if(chooseTheme){
    await page.locator('.settings-theme-card[data-theme="'+theme+'"]').click()
    const mode = ['dark','light'].includes(theme) ? theme : 'mode-'+theme
    await page.locator('html.'+mode).waitFor({timeout:5000})
    if (key !== 'prefs') {
      await page.goto(base+routes[key])
      await page.locator('.settings-view').waitFor({state:'hidden'})
      await page.locator('.app-main h1').first().waitFor()
    }
    const art = await page.locator('.app-main').evaluate(async el => {
      const url = getComputedStyle(el,'::before').backgroundImage.match(/^url\("(.+)"\)$/)?.[1]
      if (!url) return false
      const image = new Image()
      image.src = url
      await image.decode()
      return image.naturalWidth>0
    })
    if(!art) throw new Error('Missing theme artwork on '+key)
  }
  await page.evaluate(async ({key,photos,names})=>{
    const ts=(await import('/src/stores/task.ts')).useTaskStore()
    if(key==='media'){
      const store=(await import('/src/stores/compression.ts')).useCompressionStore()
      store.imageGlobalSettings.outputFormat='webp'
      store.imageItems=photos.map((x,i)=>({
        id:'img'+i,name:x+'.jpg',path:'D:/摄影展/原片/'+x+'.jpg',inputFormat:'jpg',
        inputSize:Math.round((4.62-.32*i)*1048576),width:i%2?4000:3200,height:i%2?3000:2400,
        status:'ready',progress:0,expanded:false,
        previewUrl:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 84"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="'+['#638aa5','#89cfc1','#92b0d8','#323771','#eedaba'][i%5]+'"/><stop offset="1" stop-color="'+['#ffb088','#599492','#e6ecf5','#ebbdee','#9e8b7a'][i%5]+'"/></linearGradient></defs><path fill="url(#sky)" d="M0 0h120v84H0z"/><circle cx="80" cy="32" r="8" fill="#fff2cf"/><path d="M0 52L28 36L57 57L78 41L120 56V84H0Z" fill="#1f3d57" opacity=".56"/><path d="M0 54L28 69L51 55L72 67L106 48L120 62V84H0Z" fill="#213344" opacity=".7"/></svg>'),
      }))
    }
    if(key==='queue'||key==='compress'){
      const packed=key==='compress'
      const c=(await import('/src/stores/compression.ts')).useCompressionStore()
      const items=packed?['春季摄影展.7z','产品手册.zip','印刷源文件.7z','参考素材.zip','画册终稿.zip','海报与展板.7z','原稿备份.zip','宣传片.zip','媒体资料.zip','活动记录.zip','展位设计.zip','出片清单.zip']:names
      const ids=[]
      items.forEach((name,i)=>{
        const id='example-'+i,format=name.split('.').slice(1).join('.')
        const label=name.split('.')[0],path='D:\\工作室\\'+(packed?label:name)
        if(packed)c.addFile({name:label,path,size:324112,isDirectory:true,expanded:false})
        if(packed){
          const file=c.selectedFiles.find(x=>x.path===path)
          file.expanded=false
          file.settings={...c.getEffectiveSettings(),format}
          if(i<4)file.taskId=id
          else return
        }
        ids.push(ts.addTask({id,name,type:packed?'compression':'decompression',format,sourceFiles:[path],outputPath:'D:\\交付\\春季摄影展'+(packed?'\\'+name:'')}))
      })
      if(!packed)(await import('/src/stores/decompressionBatch.ts')).useDecompressionBatchStore().begin(ids)
      const [running,ready,locked,damaged]=ts.tasks
      Object.assign(running,{status:packed?'compressing':'extracting',stage:packed?'Compressing':'Extracting',progress:62,speed:'96 MB/s',currentFile:'作品集/海边日落_0382.jpg'})
      Object.assign(ready,{status:'completed',progress:100})
      Object.assign(locked,{status:'failed',error:packed?'输出冲突':'密码错误，请重试'})
      Object.assign(damaged,{status:'failed',error:packed?'源文件缺失':'[archive-inspection:damaged] ZIP 文件损坏或不完整，请核对来源'})
    }
    if(key==='tools'){
      const c=(await import('/src/stores/sourceComparison.ts')).useSourceComparisonStore()
      for(const side of ['left','right']){
        const left=side==='left',name=left?'春季摄影展':'备份.zip',path=(left?'D:/摄影展/交付/':'E:/归档/春季摄影展/')+name
        c.sides[side].path=path
        c.sides[side].source={name,source:{path,kind:left?'directory':'zip',revision:'sample'},entries:photos.map((n,i)=>({path:'展览原片/'+(i+1).toString().padStart(2,'0')+'/'+n+'.jpg',directory:false,selectable:true,size:left?6438256:5368709,modified:null})).filter((_,i)=>i%3!==(left?2:1))}
      }
    }
  },{key,photos,names})
  if(key==='media')for(const item of (await page.locator('.image-task input[type=checkbox]').all()).slice(0,2))await item.check()
  if(key==='files'){
    for(const side of ['right','left']){
      await page.getByTestId('file-pane-tools-'+side).click({timeout:8000})
      await page.getByText('新建标签',{exact:true}).click()
    }
    await page.evaluate(async()=> (await import('/src/stores/app.ts')).useAppStore().openArchiveInBrowser('D:/摄影展/春季摄影展.zip'))
    const pane=page.locator('[data-file-pane=left]')
    await pane.locator('[data-entry-path="海边日落.jpg"]').click({position:{x:55,y:20},timeout:12000})
    await pane.locator('[data-entry-path="山间来信.jpg"]').click({position:{x:55,y:20},modifiers:['Control'],timeout:8000})
  }
  if(key==='tools'){
    const stats=page.locator('.comparison-stats')
    await stats.locator('summary').click()
    await stats.getByTestId('comparison-changed-stat').click({timeout:5000})
    await page.getByTestId('comparison-filter').selectOption('all')
    if(await stats.evaluate(el=>el.open))throw new Error('Statistics menu did not close')
    await page.mouse.click(20,10)
    await page.locator('.comparison-page').evaluate(el=>el.scrollTo({top:0,behavior:'instant'}))
    const search=page.getByTestId('comparison-search')
    await search.click({position:{x:20,y:(await search.boundingBox()).height-4},trial:true,timeout:5000})
  }
  if(key==='records')await page.getByRole('button',{name:'更多结果操作'}).first().click()
  await page.mouse.move(2,2)
  if (key==='compress') {
    const more=page.locator('.compression-options > summary')
    await more.click()
    const panel=page.locator('.compression-options .options-panel')
    await panel.getByRole('button',{name:'更新 ZPAQ'}).waitFor()
    for (const button of await panel.getByRole('button').all()) await button.click({trial:true,timeout:5000})
    await more.press('Escape')
    await page.mouse.click(220,72)
    await panel.waitFor({state:'hidden'})
  }
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(900)
  await page.evaluate(()=>Promise.all([...document.querySelectorAll('.image-thumbnail')].filter(i=>i.getBoundingClientRect().top<innerHeight).map(i=>i.decode())))
  const bounds=await page.evaluate(()=>[...document.querySelectorAll('.app-main h1,.workspace-heading,.task-scope-bar,.special-compression-mode-switch,.tools-tabs,.settings-tabs,.settings-scroll,.history-filters,.pane-grid,.password-vault>.aero-card,.image-task:first-child,.history-row:first-child')].slice(0,6).map(el=>[el.classList[0],...['left','top','width','height'].map(x=>Math.round(el.getBoundingClientRect()[x]))]))
  console.log(theme,key,JSON.stringify(bounds))
  const overflow=await page.evaluate(()=>[...document.querySelectorAll('.app-main,.workspace-panel,.settings-scroll,.comparison-page,.task-row,.compression-job-row,.pane-grid,.image-row,.history-row,.vault-header')].filter(el=>el.clientWidth>0 && el.scrollWidth-el.clientWidth>2).map(el=>[el.classList[0],el.scrollWidth-el.clientWidth]))
  if(overflow.length)throw new Error(key+' horizontal overflow '+JSON.stringify(overflow.slice(0,3)))
  await page.screenshot({path:join(target,theme+'-'+key+'.png'),animations:'disabled'})
}
try{
 for (const theme of (process.env.SCHEMES||'night,day').split(',')){
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor,colorScheme:['light','day','sepia','glacier'].includes(theme)?'light':'dark'})
  await context.addInitScript(({theme,names,version})=>{
    window.__TAURI_IPC__=msg=>{
      const records=names.slice(0,7).map((name,i)=>({id:'archive-'+i,name,taskType:i%2?'decompression':'compression',format:name.split('.').at(-1),workloadKind:'archive',status:'completed',processedBytes:[326,126,258,216,312,128,152][i]*1048576,totalBytes:0,sourcePaths:['D:/摄影展/原片'],outputPath:'D:/摄影展/'+(i%2?'资料':'归档/'+name),completedAt:new Date(2026,11,15,17-i,24).toISOString(),durationMs:2540,logs:[]}))
      const replies={
        load_app_settings:JSON.stringify({theme:theme==='night'?'dark':'light',accentColor:theme==='night'?'#67dace':'#1368ce',autoCheckUpdates:false}),
        get_archive_engine_capabilities:{available:true,fullEngine:true,formats:[],browseExtensions:['zip'],nestedExtensions:['zip'],boundedPreviewFormats:['ZIP'],boundedTextPreviewFormats:['ZIP'],imagePreviewExtensions:['jpg'],textPreviewExtensions:['txt'],message:'ready'},
        browse_archive:{format:'ZIP',revision:'sample',totalFiles:5,totalDirectories:3,totalUncompressedSize:30670848,entries:['精选照片','拍摄花絮','展览说明','海边日落.jpg','山间来信.jpg','白色封面.jpg','作品清单.txt','光影.jpg'].map((name,i)=>({path:name+(i<3?'/':''),name,size:[0,0,0,8493465,6606029,5347738,2188,10221428][i],isDir:i<3,modified:'2026-12-15 11:31:00'}))},
        file_manager_locations:[{name:'展览原片',path:'D:/摄影展/展览原片',kind:'home'},{name:'交付',path:'E:/摄影展/交付',kind:'drive'}],
        list_files:['已确认','待修图','设计源文件','画册成品','封面设计.png','展览画册.pdf','摄影展.zip','文案终稿.txt'].map((name,i)=>({name,path:msg.path+'/'+name,size:(i+1)*2097152,isDir:i<4,modified:1797293460000,extension:name.split('.').pop()})),
        list_task_history_page:{records,nextCursor:null},is_encrypted_password_service_unlocked:true,
        list_encrypted_passwords:['项目交付','春季摄影展','工作室备份','客户资料','素材共享','春季摄影展 · 旧版','个人文件','归档文档','临时收件'].map((name,i)=>({id:'sample'+i,name,password:'fixture'+i,notes:['项目交付资料','照片与设计源文件','本地备份','合同与报价单','共享素材','已更新','个人资料','文档备份',''][i],tags:[],use_count:[46,32,24,16,12,8,7,3,2][i],created_at:'2026-01-01',usage_history:{}})),
        library_sources:[],take_pending_context_actions:[],load_history:[]
      }
      window['_'+msg.callback]?.(msg.message?.cmd==='getAppVersion'?version:replies[msg.cmd])
    }
  },{theme,names,version})
  for(const key of process.argv.length>2?process.argv.slice(2):Object.keys(routes)){
    const page=await context.newPage()
    page.on('pageerror',e=>{console.error(key,e.message);process.exitCode=1})
    try { await frame(page,key,theme) } catch(error){console.error(key,error);process.exitCode=1}
    await page.close()
  }
  await context.close()
 }
}finally{await browser.close()}
