/* Lucian UX/UI Prompt #415 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#415 */

const SEP = '<span class="u415-sep" aria-hidden="true"><svg viewBox="0 0 10 10"><path d="M3.8 2 6.8 5l-3 3"/></svg></span>';
const HOME = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 7 8 2.5 13.5 7v6.5H9.8V10H6.2v3.5H2.5z"/></svg>';

export function createHeaderBreadcrumb(root, { onNavigate } = {}) {
  const ol = root.querySelector('.u415-ol');
  let steps = [];
  let lis = [];
  let moreLi = null;
  let moreBtn = null;
  let cur = 0;
  let open = false;

  function shut(li, v) {
    if (!li) return;
    li.classList.toggle('is-shut', v);
    li.inert = v;
  }

  function hasFoldableMiddle() {
    return cur >= 3;
  }

  function draw() {
    const foldMiddle = !open && hasFoldableMiddle();
    const hiddenCount = Math.max(0, cur - 1);

    lis.forEach((li, i) => {
      const isMiddle = i >= 1 && i <= cur - 1;
      const hide = i > cur || (foldMiddle && isMiddle);
      shut(li, hide);
      if (i > 0) {
        const a = li.querySelector('a');
        const c = li.querySelector('.u415-cur');
        if (a) a.hidden = i === cur;
        if (c) c.hidden = i !== cur;
      }
    });

    if (moreLi && moreBtn) {
      shut(moreLi, open || !hasFoldableMiddle());
      moreBtn.setAttribute('aria-expanded', String(open));
      moreBtn.setAttribute('aria-label', `Hiện ${hiddenCount} bước ẩn`);
    }
  }

  function go(i) {
    if (i === cur) return;
    const step = steps[i];
    cur = i;
    draw();
    const c = i ? lis[i]?.querySelector('.u415-cur') : null;
    if (!c && lis[0]) {
      lis[0].querySelector('a')?.focus({ preventScroll: true });
    }
    if (onNavigate && step) {
      onNavigate(step, i);
    }
  }

  function build(newSteps, { instant = false } = {}) {
    steps = Array.isArray(newSteps) && newSteps.length ? newSteps : [{ label: 'Sơ đồ bàn', view: 'tables' }];
    cur = steps.length - 1;
    open = false;

    ol.innerHTML = '';
    lis = steps.map((step, i) => {
      const li = document.createElement('li');
      li.className = 'u415-li';
      li.innerHTML = `<span><span class="u415-in">${i ? SEP : ''}</span></span>`;
      const inn = li.querySelector('.u415-in');

      if (i === 0) {
        inn.insertAdjacentHTML(
          'beforeend',
          `<a class="u415-a hm" href="#" aria-label="${step.ariaLabel || 'Trang chủ — Sơ đồ bàn'}">${HOME}</a>`
        );
      } else {
        const a = document.createElement('a');
        a.className = 'u415-a';
        a.href = '#';
        a.textContent = step.label;
        inn.appendChild(a);

        const c = document.createElement('span');
        c.className = 'u415-cur';
        c.setAttribute('aria-current', 'page');
        c.textContent = step.label;
        c.hidden = true;
        inn.appendChild(c);
      }

      const link = inn.querySelector('a');
      link.addEventListener('click', (e) => {
        e.preventDefault();
        go(i);
      });

      ol.appendChild(li);
      return li;
    });

    moreLi = document.createElement('li');
    moreLi.className = 'u415-li';
    moreLi.innerHTML = `<span><span class="u415-in">${SEP}<button class="u415-more" type="button" aria-label="Hiện các bước ẩn" aria-expanded="false">…</button></span></span>`;
    if (lis[1]) {
      ol.insertBefore(moreLi, lis[1]);
    } else {
      ol.appendChild(moreLi);
    }
    moreBtn = moreLi.querySelector('button');
    moreBtn.addEventListener('click', () => {
      open = true;
      draw();
      const firstHiddenLink = lis[1]?.querySelector('a');
      if (firstHiddenLink) firstHiddenLink.focus({ preventScroll: true });
    });

    if (instant) {
      lis.forEach((li) => { li.style.transition = 'none'; });
      moreLi.style.transition = 'none';
      draw();
      void ol.offsetWidth;
      lis.forEach((li) => { li.style.transition = ''; });
      moreLi.style.transition = '';
    } else {
      draw();
    }
  }

  return {
    setTrail: build
  };
}
