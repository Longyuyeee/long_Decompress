// Design audit only. Run from this directory. Parse Vue templates without importing application code.
import { parse } from '@vue/compiler-sfc'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
const root = '../../../src'
export const files = readdirSync(root, { recursive: true }).filter(p => p.endsWith('.vue')).sort()
export const surfaces = []
export const widgets = []
for (const file of files) {
  const source = readFileSync(join(root, file), 'utf8')
  const { descriptor, errors } = parse(source, { filename: file })
  if (errors.length) throw errors[0]
  const name = file.split(/[\\/]/).at(-1).slice(0,-4)
  function visit(node) {
    if(node.type === 1) {
      const props = Object.fromEntries(node.props.map(p => p.type === 6 ? [p.name,p.value?.content || ''] : [p.arg?.content || p.name,p.exp?.content || '']))
      const {tag} = node
      const loc = node.loc.start.line
      const label = (props.title || props['aria-label'] || props['data-testid'] || props.class || props.visible || '').slice(0,80)
      const entry = {file:file.replaceAll('\\','/'),name,loc,tag,label,role:props.role}
      if ((tag === 'Modal' || ['dialog','alertdialog'].includes(props.role) || tag === 'dialog') && name !== 'Modal') {
        surfaces.push(entry)
      } else if (['Teleport','OptionsDisclosure','details','Popover','TransitionGroup'].includes(tag) || ['menu','listbox','tooltip','alertdialog','tree','tablist'].includes(props.role) || props['aria-haspopup']) {
        widgets.push(entry)
      }
    }
    node.children?.forEach(visit)
  }
  if(descriptor.template) visit(descriptor.template.ast)
}
if (process.argv[2]==='list') {
  for(const [i,x] of surfaces.entries()) console.log(i+1,x.name,x.loc,x.label)
  console.log(files.length,'templates',surfaces.length,'dialogs',widgets.length,'other leads')
}
if (process.argv[2]==='widgets') for(const x of widgets) console.log(x.name,x.loc,x.tag,x.role||'',x.label)
