// Apps like X, Instagram and Facebook open links in their own built-in
// browser. Those forget logins when closed, and Google often refuses to
// sign in there at all, so we suggest opening the site in a real browser.
const UA = typeof navigator !== 'undefined' ? navigator.userAgent : ''

const APPS = [
  [/Twitter|TwitterAndroid/i, 'X'],
  [/Instagram/i, 'Instagram'],
  [/FBAN|FBAV|FB_IAB|FBIOS/i, 'Facebook'],
  [/LinkedInApp/i, 'LinkedIn'],
  [/musical_ly|TikTok|BytedanceWebview/i, 'TikTok'],
  [/Snapchat/i, 'Snapchat'],
  [/\bLine\//i, 'LINE'],
]

export const inAppName = (APPS.find(([re]) => re.test(UA)) || [])[1] || null

export const isAndroid = /Android/i.test(UA)
export const isIOS = /iPhone|iPad|iPod/i.test(UA)

// Try to reopen this page in the phone's normal browser
export function openInBrowser() {
  const url = window.location.href
  if (isAndroid) {
    // Chrome intent: opens the same address in Chrome (or asks which browser)
    const u = new window.URL(url)
    window.location.href =
      `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;S.browser_fallback_url=${encodeURIComponent(url)};end`
    return true
  }
  if (isIOS) {
    // iOS 17+ understands this and hands the page to Safari
    window.location.href = 'x-safari-' + url
    return true
  }
  return false
}

export async function copyLink() {
  try {
    await navigator.clipboard.writeText(window.location.origin + window.location.pathname)
    return true
  } catch (_) {
    return false
  }
}
