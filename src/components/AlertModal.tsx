import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'

export type AlertModalTone = 'request' | 'warning' | 'success' | 'error'

export function AlertModal({ message, tone, onClose, title = 'Notification', confirmLabel, cancelLabel, onConfirm, critical = false }: {
  message: string
  tone: AlertModalTone
  onClose: () => void
  title?: string
  confirmLabel?: string
  cancelLabel?: string
  onConfirm?: () => void
  critical?: boolean
}) {
  const dialog = useRef<HTMLElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const confirmButton = useRef<HTMLButtonElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const shell = document.querySelector<HTMLElement>('.app-shell')
    const wasInert = shell?.inert ?? false
    const previousOverflow = document.body.style.overflow
    if (shell) shell.inert = true
    document.body.style.overflow = 'hidden'
    ;(confirmButton.current ?? closeButton.current)?.focus()

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !critical) { event.preventDefault(); onClose(); return }
      if (event.key !== 'Tab') return
      const focusable = dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')
      if (!focusable?.length) { event.preventDefault(); dialog.current?.focus(); return }
      const first = focusable[0], last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (shell) shell.inert = wasInert
      document.body.style.overflow = previousOverflow
      previousFocus.current?.focus()
    }
  }, [critical, onClose])

  const icon = tone === 'error' ? 'close' : tone === 'success' ? 'box-check' : tone === 'request' ? 'external-link' : 'warning'
  return createPortal(<div className="alert-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !critical) onClose() }}>
    <section ref={dialog} className={`alert-modal-dialog ${tone}`} role={onConfirm ? 'alertdialog' : 'alertdialog'} aria-modal="true" aria-labelledby="alert-modal-title" aria-describedby="alert-modal-message" tabIndex={-1}>
      {!critical && <button ref={closeButton} type="button" className="alert-modal-close" aria-label="Close notification" onClick={onClose}><Icon name="close" size={18}/></button>}
      <div className="alert-modal-icon" aria-hidden="true"><Icon name={icon} size={27}/></div>
      <h2 id="alert-modal-title">{title}</h2>
      <p id="alert-modal-message">{message}</p>
      <div className="alert-modal-actions">
        {onConfirm && <button type="button" className="button secondary" onClick={onClose}>{cancelLabel ?? 'Cancel'}</button>}
        <button ref={confirmButton} type="button" className={`button ${tone === 'error' ? 'danger' : 'primary'}`} onClick={onConfirm ?? onClose}>{confirmLabel ?? 'OK'}</button>
      </div>
    </section>
  </div>, document.body)
}