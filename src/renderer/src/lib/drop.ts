/**
 * Chromium's default for a file dropped on the page is to open it in place of the app.
 * Cancel that everywhere; the main process also blocks the navigation as a second line.
 */
export function preventFileDrops(target: Window): () => void {
  const cancel = (e: Event) => e.preventDefault()
  target.addEventListener('dragover', cancel)
  target.addEventListener('drop', cancel)
  return () => {
    target.removeEventListener('dragover', cancel)
    target.removeEventListener('drop', cancel)
  }
}
