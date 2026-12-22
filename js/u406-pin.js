/* Lucian UX/UI Prompt #406 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#406 */

export function createPinCodeInput(root, { getExpectedPin, onSuccess, onWrong }) {
  const row = root.querySelector('.u406-row');
  const live = root.querySelector('.u406-live');

  const T = {
    digit: (k) => `Chữ số ${k}`,
    wrong: 'Sai mã PIN, vui lòng thử lại',
    ok: 'Xác thực thành công'
  };

  let len = 4;
  let vals = [];
  let bs = [];
  let ins = [];
  let gs = [];
  let busy = false;
  let gen = 0;

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function later(fn, ms) {
    const g = gen;
    setTimeout(() => {
      if (root.isConnected && g === gen) fn();
    }, ms);
  }

  function resolveLength() {
    const pin = String(getExpectedPin ? getExpectedPin() : '9999').replace(/\D/g, '');
    return Math.max(4, Math.min(6, pin.length || 4));
  }

  function render(popAt) {
    ins.forEach((d, j) => {
      d.value = vals[j];
      bs[j].classList.toggle('is-fill', !!vals[j]);
      if (gs[j].textContent !== vals[j]) {
        gs[j].textContent = vals[j];
        if (vals[j] && popAt && popAt.indexOf(j) >= 0) {
          gs[j].classList.remove('is-pop');
          void gs[j].offsetWidth;
          gs[j].classList.add('is-pop');
        }
      }
    });
  }

  function cur(j) {
    bs.forEach((b, n) => b.classList.toggle('is-cur', n === j));
    if (j >= 0 && ins[j]) {
      ins[j].focus({ preventScroll: true });
    }
  }

  function fill(i, text) {
    const ds = String(text).replace(/\D/g, '').split('');
    if (!ds.length) return;
    if (ds.length >= len) i = 0;
    const changed = [];
    ds.forEach((c, j) => {
      if (i + j < len) {
        vals[i + j] = c;
        changed.push(i + j);
      }
    });
    row.classList.remove('is-err');
    render(changed);
    const next = vals.indexOf('');
    if (next < 0) {
      cur(-1);
      if (ins[len - 1]) ins[len - 1].blur();
      check();
    } else {
      cur(Math.max(next, Math.min(len - 1, i + ds.length)));
    }
  }

  function check() {
    const rm = prefersReducedMotion();
    busy = true;
    row.classList.add('is-busy');
    const expected = String(getExpectedPin ? getExpectedPin() : '9999').replace(/\D/g, '') || '9999';

    later(() => {
      row.classList.remove('is-busy');
      if (vals.join('') === expected) {
        row.classList.add('is-merge');
        if (live) live.textContent = T.ok;
        later(() => {
          busy = false;
          if (onSuccess) onSuccess();
          reset(false);
        }, rm ? 350 : 1050);
        return;
      }

      row.classList.add('is-err');
      if (live) live.textContent = T.wrong;
      if (onWrong) onWrong();
      row.classList.remove('is-shake');
      void row.offsetWidth;
      row.classList.add('is-shake');
      later(() => {
        vals = Array(len).fill('');
        render();
        row.classList.remove('is-err', 'is-shake');
        busy = false;
        cur(0);
      }, rm ? 300 : 700);
    }, rm ? 180 : 520);
  }

  function build(newLen) {
    len = newLen;
    vals = Array(len).fill('');
    bs = [];
    ins = [];
    gs = [];
    row.innerHTML = '';
    row.style.setProperty('--cols', String(len));
    row.dataset.len = String(len);
    row.setAttribute('aria-label', `Mã PIN ${len} chữ số`);

    const center = (len - 1) / 2;
    const stepPx = len >= 6 ? 50 : 58;

    for (let k = 0; k < len; k++) {
      const b = document.createElement('div');
      b.className = 'u406-b';
      b.style.setProperty('--i', String(k));
      b.style.setProperty('--mx', `${(center - k) * stepPx}px`);
      b.style.setProperty('--d', String(Math.abs(center - k) * 2));
      b.innerHTML = `<input class="u406-in" inputmode="numeric" pattern="[0-9]*" autocomplete="${k ? 'off' : 'one-time-code'}" /><span class="u406-g" aria-hidden="true"></span>`;
      const input = b.querySelector('input');
      input.setAttribute('aria-label', T.digit(k + 1));
      row.appendChild(b);
      bs.push(b);
      ins.push(input);
      gs.push(b.querySelector('.u406-g'));
    }

    ins.forEach((d, i) => {
      d.addEventListener('focus', () => {
        bs.forEach((b, n) => b.classList.toggle('is-cur', n === i));
      });
      d.addEventListener('blur', () => {
        bs[i].classList.remove('is-cur');
      });
      d.addEventListener('pointerdown', () => {
        if (!busy) bs.forEach((b, n) => b.classList.toggle('is-cur', n === i));
      });
      d.addEventListener('input', () => {
        if (busy) {
          render();
          return;
        }
        const v = d.value.replace(/\D/g, '');
        const old = vals[i];
        if (!v) {
          vals[i] = '';
          render();
          return;
        }
        let add = v;
        if (old && v.length > 1) {
          add = v.indexOf(old) === 0 ? v.slice(old.length) : v.slice(0, v.length - old.length) || v;
        }
        fill(i, add);
      });
      d.addEventListener('paste', (e) => {
        const t = e.clipboardData && e.clipboardData.getData('text');
        if (!t) return;
        e.preventDefault();
        if (!busy) fill(i, t);
      });
      d.addEventListener('keydown', (e) => {
        if (busy) return;
        if (e.key === 'Backspace') {
          e.preventDefault();
          if (vals[i]) {
            vals[i] = '';
            render();
            cur(i);
          } else if (i > 0) {
            vals[i - 1] = '';
            render();
            cur(i - 1);
          }
        } else if (e.key === 'ArrowLeft' && i > 0) {
          e.preventDefault();
          cur(i - 1);
        } else if (e.key === 'ArrowRight' && i < len - 1) {
          e.preventDefault();
          cur(i + 1);
        }
      });
    });
  }

  function reset(shouldFocus = false) {
    gen++;
    busy = false;
    const targetLen = resolveLength();
    if (targetLen !== len || !ins.length) {
      build(targetLen);
    } else {
      vals = Array(len).fill('');
      render();
    }
    row.classList.remove('is-err', 'is-busy', 'is-merge', 'is-shake');
    bs.forEach((b) => b.classList.remove('is-cur', 'is-fill'));
    if (live) live.textContent = '';
    if (shouldFocus) {
      setTimeout(() => cur(0), 60);
    }
  }

  build(resolveLength());

  return {
    reset
  };
}
