export const themes = {
  light: ['亮色','#eff5fc','#ffffff','#f5f8fc','#192e4c','#526a86','#dce6f2','#1368ce','#fff','#167964','#ae3b4b','16px','10px','9px','slide'],
  dark: ['暗色','#0f1522','#1a2435','#121a2a','#edf5ff','#a7bad1','#303e54','#67dace','#0d2525','#86dfb2','#ff959e','16px','10px','9px','glow'],
  cyberpunk: ['赛博粉蓝','#100920','#1d1432','#150f29','#f4f3ff','#c0b3da','#503663','#43e8fb','#0d1725','#73e9bc','#ff97c0','6px','4px','3px','line'],
  twilight: ['暮色极光','#202134','#282c44','#1f2237','#ebeefe','#b8c0df','#434a66','#bdc4ff','#222238','#90e1c6','#ffaaae','24px','16px','14px','moon'],
  sepia: ['纸质护眼','#f2e9d6','#fff8e7','#f6eeda','#402e20','#765e45','#e2d3b5','#88502d','#fff','#30745b','#ad3928','9px','7px','5px','ribbon'],
  glacier: ['极地冰川','#e4f1f7','#f9fdff','#ecf6fa','#173d51','#416574','#c7dfe9','#087790','#fff','#007564','#b33749','13px','9px','6px','prism'],
  forest: ['雨林秘境','#0d1a17','#162a22','#0f201a','#e9f5e3','#a7c7b7','#31493f','#79dfaa','#102818','#beea90','#ffa7a5','24px 10px','14px 6px','14px 4px','leaf'],
  nebula: ['星云紫境','#171226','#271f3e','#1e1731','#f6efff','#c6b9e3','#493b60','#e2a4ee','#281b38','#91ddc9','#ffacb3','20px','14px','50%','orbit'],
  obsidian: ['曜石鎏金','#141414','#22211f','#191917','#f4efdf','#c8baa0','#423b2d','#dfbd78','#211c14','#9ed8b2','#ffa69e','11px','7px','6px','facet']
}
export const groups = {
 B:'通用', D:'解压中心', C:'压缩中心', M:'特殊压缩', F:'文件浏览器', Z:'文件浏览器', T:'工具中心', W:'工具中心', I:'工具中心', V:'密码保险箱', H:'历史任务', S:'设置中心',
}
export const kinds = {m:'对话框',w:'宽对话框',i:'展开区域',p:'子页面',e:'右上浮窗',t:'通知',q:'确认框',u:'下拉菜单',h:'提示浮层'}
export function boards(text){
  let group,section,theme
  const result = []
  for(const row of text.trim().split(/\r?\n/)){
    if(row.startsWith('@')){ [group,section,,theme] = row.slice(1).split('|'); continue }
    if(!row)continue
    const [id,title,kind,body,actions,icon,skin] = row.split('|')
    if (!skin || !themes[skin] || !kinds[kind] || result.some(s=>s.id===id)) throw Error(row)
    const parent = /^B0[34]|^(0[13]|35|53|36)/.test(id)?'解压中心': /^B0[18]|^(24|27|M01)/.test(id)?'压缩中心':/^B02|^B06/.test(id)?'文件浏览器':section
    result.push({id,title,kind,body,actions,icon,skin:skin||theme,group,parent})
  }
  return result
}
