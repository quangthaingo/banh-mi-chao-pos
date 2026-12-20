// Lucian UX/UI Prompt #290 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#290

const NOTIFY_PREF_KEY = 'bmc_pos_admin_notify_v1';
let sharedAudioCtx = null;

function unlockAudioCtx() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume();
    return sharedAudioCtx;
  } catch (e) {
    return null;
  }
}

function playSoftChime() {
  try {
    const ctx = unlockAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1174.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(0.001, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.26);
    });
  } catch (e) {}
}

function vibratePhone(kind = 'new_order') {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    const patterns = {
      new_order: [180, 90, 180],
      takeaway: [140, 70, 140, 70, 200],
      addon: [220, 100, 260],
      test: [120, 60, 120]
    };
    return navigator.vibrate(patterns[kind] || patterns.new_order);
  } catch (e) {
    return false;
  }
}

export function createAdminNotifier(rootEl, handlers = {}) {
  if (!rootEl) return null;

  const ok = rootEl.querySelector('.u290-ok');
  const lt = rootEl.querySelector('.u290-lt');
  const bw = rootEl.querySelector('.u290-bw');
  const al = rootEl.querySelector('.u290-al');
  const bk = rootEl.querySelector('.u290-bk');
  const nt = rootEl.querySelector('.u290-nt');
  const ntIco = rootEl.querySelector('.u290-nt-ico');
  const ntTitle = rootEl.querySelector('.u290-nt-title');
  const ntSub = rootEl.querySelector('.u290-nt-sub');
  const ntClose = rootEl.querySelector('.u290-nt-close');
  const fb = rootEl.querySelector('.u290-fb');
  const bi = rootEl.querySelector('.u290-bi');

  const rm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let hideTimer = null;
  let enabled = localStorage.getItem(NOTIFY_PREF_KEY) === 'on';
  let isAdminVisible = false;

  // Tự mở khóa AudioContext ở lần chạm đầu tiên để chuông kêu được khi đồng bộ nền 5s
  document.addEventListener('pointerdown', () => unlockAudioCtx(), { once: true, passive: true });

  function setAsk(v) {
    rootEl.classList.toggle('is-ask', v);
    bw.setAttribute('aria-hidden', String(!v));
    al.tabIndex = bk.tabIndex = v ? 0 : -1;
    if (v) {
      setTimeout(() => al.focus({ preventScroll: true }), rm() ? 0 : 400);
    }
  }

  function showBanner({ kind = 'new_order', title, detail, duration = 6000 }) {
    nt.classList.remove('kind-takeaway', 'kind-addon');
    if (kind === 'takeaway') {
      nt.classList.add('kind-takeaway');
      ntIco.textContent = '🛍';
    } else if (kind === 'addon') {
      nt.classList.add('kind-addon');
      ntIco.textContent = '+';
    } else {
      ntIco.textContent = '🔔';
    }
    ntTitle.textContent = title || 'Có đơn hàng mới';
    ntSub.textContent = detail || '';
    nt.classList.add('is-on');
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      nt.classList.remove('is-on');
    }, duration);
  }

  function applyStoredState() {
    const pref = localStorage.getItem(NOTIFY_PREF_KEY);
    if (pref === 'on') {
      enabled = true;
      rootEl.classList.add('is-on', 'is-later');
      bi.setAttribute('d', 'M6 14.5l5 5L22 8.5');
      fb.tabIndex = 0;
    } else if (pref === 'later') {
      enabled = false;
      rootEl.classList.remove('is-on');
      rootEl.classList.add('is-later');
      fb.tabIndex = 0;
    } else {
      enabled = false;
      rootEl.classList.remove('is-on', 'is-later');
      fb.tabIndex = -1;
    }
  }

  ok.addEventListener('click', () => {
    unlockAudioCtx();
    setAsk(true);
  });

  al.addEventListener('click', async () => {
    setAsk(false);
    enabled = true;
    localStorage.setItem(NOTIFY_PREF_KEY, 'on');
    rootEl.classList.add('is-on');
    bi.setAttribute('d', 'M6 14.5l5 5L22 8.5');

    if ('Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch (e) {}
    }

    playSoftChime();
    vibratePhone('test');
    setTimeout(() => {
      showBanner({
        kind: 'new_order',
        title: 'Đã bật chuông & rung báo đơn mới',
        detail: 'Sẽ báo góc phải trên, phát chuông & rung máy khi có đơn mới, mang về hoặc gọi thêm.',
        duration: 4200
      });
    }, rm() ? 0 : 450);

    // Gấp gọn thẻ hỏi thành nút chuông nhỏ sau khi xác nhận để không che khuất POS
    setTimeout(() => {
      rootEl.classList.add('is-later');
      fb.tabIndex = 0;
    }, rm() ? 600 : 1900);
  });

  bk.addEventListener('click', () => {
    setAsk(false);
    localStorage.setItem(NOTIFY_PREF_KEY, 'later');
    rootEl.classList.add('is-later');
    fb.tabIndex = 0;
  });

  lt.addEventListener('click', () => {
    localStorage.setItem(NOTIFY_PREF_KEY, 'later');
    rootEl.classList.add('is-later');
    fb.tabIndex = 0;
    fb.focus({ preventScroll: true });
  });

  fb.addEventListener('click', () => {
    unlockAudioCtx();
    rootEl.classList.remove('is-later');
    fb.tabIndex = -1;
    if (!enabled) ok.focus({ preventScroll: true });
    else {
      playSoftChime();
      vibratePhone('test');
      showBanner({
        kind: 'new_order',
        title: 'Thông báo & rung đơn mới đang bật',
        detail: 'Tự động báo góc phải trên, phát chuông & rung khi có đơn mới, mang về hoặc gọi thêm.',
        duration: 3400
      });
      setTimeout(() => {
        rootEl.classList.add('is-later');
        fb.tabIndex = 0;
      }, rm() ? 400 : 1600);
    }
  });

  ntClose.addEventListener('click', (e) => {
    e.stopPropagation();
    nt.classList.remove('is-on');
    if (hideTimer) clearTimeout(hideTimer);
  });

  nt.addEventListener('click', () => {
    nt.classList.remove('is-on');
    if (typeof handlers.onOpenBills === 'function') handlers.onOpenBills();
  });

  applyStoredState();

  return {
    setVisible(isAdmin) {
      isAdminVisible = Boolean(isAdmin);
      rootEl.hidden = !isAdminVisible;
      if (!isAdminVisible) {
        setAsk(false);
        nt.classList.remove('is-on');
      }
    },
    notifyOrder({ kind, title, detail }) {
      if (!isAdminVisible) return;
      showBanner({ kind, title, detail, duration: 6500 });
      if (enabled) {
        playSoftChime();
        vibratePhone(kind);
        if ('Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification(title, {
              body: detail,
              icon: 'assets/favicon.png',
              vibrate: kind === 'takeaway' ? [140, 70, 140, 70, 200] : [180, 90, 180]
            });
          } catch (e) {}
        }
      }
    }
  };
}
