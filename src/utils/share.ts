// navigator.share arrived in Chrome 61 and needs a secure page, so older phones
// get a WhatsApp message with the same words and link instead.
export function shareLink(title: string, url: string): void {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    navigator.share({ title, text: title, url }).catch(() => {});
    return;
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(`${title}\n${url}`)}`, '_blank', 'noopener');
}
