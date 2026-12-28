export function topDialog() {
  const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]:not(.fade-leave-active):not(.history-drawer-leave-active)')
  // Avoid forcing a style/layout pass when the first sheet is still mounting.
  if (dialogs.length <= 1) return dialogs[0]
  let top: HTMLElement | undefined
  let highest = -Infinity
  for (const dialog of Array.from(dialogs)) {
    if (dialog.checkVisibility?.() === false) continue
    const z = Number.parseInt(getComputedStyle(dialog).zIndex) || 0
    if (z >= highest) { top = dialog; highest = z }
  }
  return top
}

export function cycleDialogFocus(panel: HTMLElement, e: KeyboardEvent) {
  const focusable = Array.from(panel.querySelectorAll<HTMLElement>(
    'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [href], [tabindex]:not([tabindex="-1"])'
  )).filter(element => !element.matches(':disabled') && !element.closest('[inert], [aria-hidden="true"]') &&
    element.checkVisibility?.() !== false && getComputedStyle(element).visibility !== 'hidden')
  if (focusable.length === 0) {
    e.preventDefault()
    panel.focus()
    return
  }

  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (!panel.contains(document.activeElement)) {
    e.preventDefault()
    const target = e.shiftKey ? last : first
    target.focus()
  } else if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}
