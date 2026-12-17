// Phone vibration that also works on iPhone.
//
// Android browsers have navigator.vibrate(). iPhone Safari does not, and a
// website cannot make an iPhone buzz for a set time. What iOS 18 and later
// do have is a little "tick" when a switch-style checkbox is toggled, so on
// iPhone each buzz becomes one or more of those ticks. Older iPhones simply
// stay silent; nothing breaks.

const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'

let switchLabel = null
function tick() {
  if (typeof document === 'undefined') return
  if (!switchLabel) {
    // A hidden <label> wrapping an <input type="checkbox" switch>; clicking
    // the label toggles the switch, and iOS plays its haptic for that.
    // It lives in <head>, outside the React tree, so its clicks never reach
    // the game's tap handler.
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.setAttribute('switch', '')
    switchLabel = document.createElement('label')
    switchLabel.setAttribute('aria-hidden', 'true')
    switchLabel.style.display = 'none'
    switchLabel.appendChild(input)
    document.head.appendChild(switchLabel)
  }
  try { switchLabel.click() } catch (_) { /* ignore */ }
}

// Same arguments as navigator.vibrate: a length in ms, or an on/off pattern.
// 0 stops any vibration (iPhone ticks are too short to need stopping).
export function vibrate(pattern) {
  if (canVibrate) {
    try { navigator.vibrate(pattern) } catch (_) { /* ignore */ }
    return
  }
  const steps = Array.isArray(pattern) ? pattern : [pattern]
  let at = 0
  steps.forEach((ms, i) => {
    // Even entries buzz, odd entries are pauses
    if (i % 2 === 0 && ms > 0) {
      // A long buzz becomes a quick run of ticks (one every 80 ms, max 4)
      const ticks = Math.min(4, Math.max(1, Math.round(ms / 80)))
      for (let t = 0; t < ticks; t++) {
        const delay = at + t * 80
        if (delay === 0) tick()
        else setTimeout(tick, delay)
      }
    }
    at += ms
  })
}
