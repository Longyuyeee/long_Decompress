// Run from the application directory with Node + Playwright Chromium.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
const root=fileURLToPath(new URL('.',import.meta.url))
const output=join(root,'review')
mkdirSync(output,{recursive:true})
const browser=await chromium.launch({headless:true,args:['--no-proxy-server']})
const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:process.env.DRAFT_FFMPEG?1:1.5})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const extra=["compress","media","tools","records","prefs"]
async function set(view,theme,small=false) {
  await page.setViewportSize(small ? {width:760,height:520} : {width:1280,height:800})
  const url=new URL('draft.html',import.meta.url)
  url.search=new URLSearchParams({view,theme,capture:'1'})
  await page.goto(url.href)
  await page.evaluate(()=>document.fonts.ready)
  const issues=await page.evaluate(()=>[...document.querySelectorAll('.body,.bar,main,header,.tabs,.row,footer,.pane,.filetabs,.frow,.vrow,.issue,.retryrow,.dialog,.btn,.actions,.nav,.address,.line,.strip,.itemline,.sample,.more .tab')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className+'+'+(el.scrollWidth-el.clientWidth)))
  if(await page.evaluate(()=>document.body.scrollWidth>window.innerWidth||document.body.scrollHeight>window.innerHeight))issues.push("window")
  if(issues.length) errors.push([view,theme,small,...new Set(issues)])
}
async function frame(view,theme,small=false) {
  await set(view,theme,small)
  const path=join(output,[theme,view,small?'small':''].filter(Boolean).join('-')+'.png')
  await page.screenshot({path,animations:'disabled'})
}
async function motion(binary){

  const ffmpeg=spawn(binary, ['-nostdin','-hide_banner','-v','error','-y','-f','image2pipe','-framerate','60',
    '-i','pipe:0','-an','-c:v','libx264','-preset','fast','-threads','3','-pix_fmt','yuv420p','-crf','15','-movflags','+faststart',
    join(output,'motion-additional.mp4')],{windowsHide:true,stdio:['pipe','ignore','inherit']})
  const done=once(ffmpeg,'exit')
  try{
    for(const view of extra) {
    await set(view, 'night')
    for(let i=0;i<84;i++){
      await page.evaluate(ms=>window.seekFrame(ms),1000*i/60)
      const frame=await page.screenshot({type:'png'})
      if(!ffmpeg.stdin.write(frame)) await once(ffmpeg.stdin,'drain')
    }
    }
  }finally{ ffmpeg.stdin.end() }
  if((await done)[0]!==0) throw Error('Video encoding failed')
}
try{
  if(process.env.DRAFT_FFMPEG) await motion(process.env.DRAFT_FFMPEG)
  else {
  for(const view of (process.argv.length>2 ? process.argv.slice(2) : extra)) {
    await frame(view,'night')
    await frame(view,'day')
    await frame(view,'day',true)
    await frame(view,'night',true)
  }
  }
  if(errors.length)throw Error(JSON.stringify(errors))
}finally{await browser.close()}
