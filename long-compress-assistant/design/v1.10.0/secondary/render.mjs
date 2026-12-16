// Run from the secondary design directory. No desktop bridge or product code.
import { chromium } from 'playwright'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { boards, themes } from './catalog.mjs'
import { frame } from './plates.mjs'
const items=boards(readFileSync('boards.txt','utf8'))
const sizes={wide:[1280,800,1],mini:[760,520,1],large:[760,520,1.25],compact:[760,520,1.5],max:[760,520,2],medium:[920,620,1.5]}
const target=process.argv[2]||'wide'
const want = process.argv.slice(3)
const subset=want.length?items.filter(s=>want.includes(s.id)):items, selected=['skins','stress'].includes(target)?Object.keys(themes).flatMap(skin=>subset.map(s=>({...s,skin}))):subset
if (!selected.length) throw Error('No matching plates')
const browser=await chromium.launch({args:['--no-proxy-server']})
const failures=[]
try {
 const page=await browser.newPage({deviceScaleFactor:['stress','measure'].includes(target)?1:1.5})
 await page.goto(new URL('plate.html',import.meta.url).href)
 for(const [mode,[width,height,scale]] of Object.entries(sizes)) {
   if(target==='skins'?mode!=='wide':target==='stress'?!['compact','max'].includes(mode):target!=='measure' && target!==mode && !(target==='publish' && ['wide','compact'].includes(mode)))continue
   await page.setViewportSize({width,height})
   const draw=!['measure','stress'].includes(target)
   const folder=process.env.PLATE_DIR||(target==='skins'?'skins':mode)
   if(draw)mkdirSync(folder,{recursive:true})
   let scroll=0
   const count = draw ? 1 : 24
   for(let i=0;i<selected.length;i+=count) {
    const data=selected.slice(i,i+count)
    const result=await page.evaluate(async html=>{
     document.body.innerHTML=html
     await Promise.all([...document.images].map(im=>im.decode()))
     await document.fonts.ready
     return [...document.querySelectorAll('main')].map(main=>{
       const el=(sel)=>main.querySelector(sel), rect=n=>n.getBoundingClientRect()
       const sheet=el('article'), body=el('.scroll'), box=rect(sheet), bounds=rect(main), err=[]
       if(box.top<bounds.top-1||box.left<bounds.left-1||box.right>bounds.right+1||box.bottom>bounds.bottom+1)err.push('frame')
       if(body.clientHeight<105 && body.scrollHeight>body.clientHeight)err.push('no useful scroll area')
       if(['F10','D01','C01'].includes(main.dataset.id)){const [a,b]=[...main.querySelectorAll('.col')].map(rect);if(Math.abs(a.width-b.width)>1||a.top!==b.top||a.right>b.left)err.push('split')} if(rect(body).top<rect(el('header')).bottom-1 || el('footer') && rect(body).bottom>rect(el('footer')).top+1)err.push('overlap')
       for(const part of main.querySelectorAll('article,article *:not(svg *):not(svg)')){
         if(part.clientWidth && part.scrollWidth>part.clientWidth+2)err.push('overflow '+part.className)
         if(part.matches('.btn,.keycap,.ext,header strong,.tabs span') && part.offsetHeight>parseFloat(getComputedStyle(part).lineHeight)*2.7)err.push('crowded '+part.textContent)
       }
       if(body.scrollHeight>body.clientHeight+2)body.classList.add('has-more');body.scrollTop=body.scrollHeight
       if(rect(el('.body')).bottom>rect(body).bottom+2)err.push('end inaccessible')
       body.scrollTop=0
       return [err,body.scrollHeight-body.clientHeight]
     })
    },data.map(s=>frame(process.env.SKIN?{...s,skin:process.env.SKIN}:s,scale)).join(''))
    result.forEach(([e,extra],j)=>{if(e.length) failures.push([mode,data[j].skin,data[j].id,[...new Set(e)]]);if(extra>2)scroll++})
    if(draw)await page.screenshot({path:folder+'/'+data[0].id+(target==='skins'?'-'+data[0].skin:'')+'.png',animations:'disabled'})
   }
   console.log(mode, selected.length, 'plates;',scroll,'with vertical scroll')
 }
}finally{await browser.close()}
if(failures.length){
 console.log('layout warnings',failures.length,JSON.stringify(failures.slice(0,10)))
 process.exitCode=1
}
