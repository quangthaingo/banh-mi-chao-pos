/* Lucian UX/UI Prompt #040 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#040 */

const STORAGE_KEY = 'bmc_pos_rail_wide_v1';

export function createExpandingSideRail(root, { onSelectView } = {}) {
  const tog = root.querySelector('.u040-tog');
  const hl = root.querySelector('.u040-hl');
  const nav = root.querySelector('.u040-nav');
  const crumb = root.querySelector('#crumbCurrent');
  const allItems = Array.from(root.querySelectorAll('.u040-it'));

  let currentView = 'tables';
  let swapTimer = null;

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function getVisibleItems() {
    return allItems.filter((it) => it.offsetParent !== null);
  }

  function place(it) {
    if (!hl || !it || !it.parentNode) return;
    if (it.offsetParent === null) return;
    hl.style.setProperty('--y', `${it.parentNode.offsetTop}px`);
  }

  function setWide(wide, persist = true) {
    root.classList.toggle('is-wide', wide);
    if (tog) {
      tog.setAttribute('aria-expanded', String(wide));
      tog.setAttribute('aria-label', wide ? 'Thu gọn menu' : 'Mở rộng menu');
    }
    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEY, wide ? '1' : '0');
      } catch {}
    }
  }

  function sync() {
    const active =
      allItems.find((it) => it.dataset.view === currentView && it.offsetParent !== null) ||
      getVisibleItems()[0];
    if (active) {
      allItems.forEach((x) => {
        if (x === active) x.setAttribute('aria-current', 'page');
        else x.removeAttribute('aria-current');
      });
      place(active);
    }
  }

  function setActive(viewName, { animateTitle = false, titleText = null } = {}) {
    currentView = viewName || 'tables';
    const target = allItems.find((it) => it.dataset.view === currentView);
    allItems.forEach((x) => {
      const isCur = x === target;
      x.classList.toggle('active', isCur);
      if (isCur) x.setAttribute('aria-current', 'page');
      else x.removeAttribute('aria-current');
    });
    if (target) {
      requestAnimationFrame(() => place(target));
    }

    if (crumb && titleText != null) {
      if (animateTitle && !prefersReducedMotion() && crumb.textContent !== titleText) {
        clearTimeout(swapTimer);
        crumb.classList.add('u040-swap');
        swapTimer = setTimeout(() => {
          if (!root.isConnected) return;
          crumb.textContent = titleText;
          crumb.classList.remove('u040-swap');
        }, 180);
      } else {
        crumb.classList.remove('u040-swap');
        crumb.textContent = titleText;
      }
    }
  }

  if (tog) {
    tog.addEventListener('click', () => {
      setWide(!root.classList.contains('is-wide'), true);
    });
  }

  allItems.forEach((it) => {
    it.addEventListener('click', () => {
      if (onSelectView && it.dataset.view) {
        onSelectView(it.dataset.view);
      }
    });

    it.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (!d) return;
      const visible = getVisibleItems();
      const idx = visible.indexOf(it);
      if (idx < 0 || !visible.length) return;
      e.preventDefault();
      visible[(idx + d + visible.length) % visible.length].focus();
    });
  });

  // Restore saved rail state (defaults to collapsed icon-only rail per #040)
  let initialWide = false;
  try {
    initialWide = localStorage.getItem(STORAGE_KEY) === '1';
  } catch {}
  setWide(initialWide, false);

  window.addEventListener('resize', () => {
    requestAnimationFrame(sync);
  });

  if (nav) {
    requestAnimationFrame(sync);
  }

  return {
    setActive,
    setWide,
    sync
  };
}
