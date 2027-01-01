// Feature-detected haptics. Android uses navigator.vibrate.
// iOS 18 Safari has no vibrate API; toggling a hidden switch input
// asks the system for the same light tap the Settings switches use.

export function hapticPlan(kind) {
  if (kind === 'correct') return [12, 28, 18];
  if (kind === 'wrong') return [22, 36, 22];
  if (kind === 'select') return 10;
  return 8;
}

export function canVibrate(nav = globalThis.navigator) {
  return typeof nav?.vibrate === 'function';
}

export function canIosSwitch(doc = globalThis.document) {
  try {
    if (!doc?.createElement) return false;
    const input = doc.createElement('input');
    input.type = 'checkbox';
    if ('switch' in input) return true;
    input.setAttribute('switch', '');
    return input.hasAttribute('switch');
  } catch {
    return false;
  }
}

export function createHaptics(options = {}) {
  const nav = options.navigator || globalThis.navigator;
  const doc = options.document || globalThis.document;
  let enabled = options.enabled !== false;
  let switchControl = null;

  function iosControl() {
    if (switchControl || !doc?.body) return switchControl;
    const label = doc.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.cssText = 'position:fixed;left:-48px;top:0;width:1px;height:1px;opacity:0.01;pointer-events:none;';
    const input = doc.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    label.appendChild(input);
    doc.body.appendChild(label);
    switchControl = label;
    return switchControl;
  }

  function pulse(kind) {
    if (!enabled) return false;
    const pattern = hapticPlan(kind);
    if (canVibrate(nav)) {
      try { nav.vibrate(pattern); return true; } catch { return false; }
    }
    if (!canIosSwitch(doc)) return false;
    const control = iosControl();
    if (!control) return false;
    const taps = Array.isArray(pattern) ? pattern.length : 1;
    try {
      control.click();
      for (let i = 1; i < taps; i++) {
        setTimeout(() => { try { control.click(); } catch {} }, i * 42);
      }
      return true;
    } catch {
      return false;
    }
  }

  return {
    pulse,
    setEnabled(on) { enabled = Boolean(on); },
    get enabled() { return enabled; },
    get mode() {
      if (canVibrate(nav)) return 'vibrate';
      if (canIosSwitch(doc)) return 'ios-switch';
      return 'none';
    }
  };
}
