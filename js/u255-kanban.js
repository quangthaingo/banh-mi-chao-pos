// Lucian UX/UI Prompt #255 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#255

const COL_META = [
  { key: 'pending', label: 'Chờ nhận đơn', shortLabel: 'Chờ nhận', color: '#E05263', empty: 'Không có đơn chờ nhận' },
  { key: 'cooking', label: 'Đang làm', shortLabel: 'Đang làm', color: '#4263EC', empty: 'Chưa có đơn đang làm' },
  { key: 'paid', label: 'Đã thanh toán', shortLabel: 'Đã TT', color: '#10B981', empty: 'Chưa có đơn thanh toán' }
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createBillKanban(rootEl, handlers = {}) {
  if (!rootEl) return null;

  rootEl.classList.add('ux', 'u255');
  rootEl.innerHTML = `<div class="u255-tabs" role="tablist" aria-label="Chuyển nhanh trạng thái đơn"></div><div class="u255-bd"></div><div class="u255-hint"><span>Kéo thả thẻ đơn giữa các cột (hoặc chọn thẻ rồi nhấn phím ← / →) để chuyển trạng thái.</span></div>`;
  const tabsEl = rootEl.querySelector('.u255-tabs');
  const bd = rootEl.querySelector('.u255-bd');
  const hintEl = rootEl.querySelector('.u255-hint');

  let activeTab = 0;

  const tabBtns = COL_META.map((meta, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `u255-tab${idx === activeTab ? ' is-active' : ''}`;
    btn.dataset.tabIdx = String(idx);
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(idx === activeTab));
    btn.innerHTML = `<span>${escapeHtml(meta.shortLabel)}</span><b>0</b>`;
    btn.addEventListener('click', () => setActiveTab(idx));
    tabsEl.appendChild(btn);
    return btn;
  });

  const cols = COL_META.map((meta, idx) => {
    const c = document.createElement('div');
    c.className = `u255-col${idx === activeTab ? ' is-tab-active' : ''}`;
    c.dataset.c = String(idx);
    c.setAttribute('role', 'list');
    c.setAttribute('aria-label', meta.label);
    c.innerHTML = `<div class="u255-ch"><i style="background:${meta.color}"></i><span>${escapeHtml(meta.label)}</span><b>0</b></div>`;
    bd.appendChild(c);
    return c;
  });

  function setActiveTab(idx) {
    activeTab = Math.max(0, Math.min(COL_META.length - 1, Number(idx) || 0));
    tabBtns.forEach((b, i) => {
      const on = i === activeTab;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
    });
    cols.forEach((c, i) => {
      c.classList.toggle('is-tab-active', i === activeTab);
    });
  }

  let drag = null;
  let currentRole = 'user';

  function k() {
    return rootEl.offsetWidth / (rootEl.getBoundingClientRect().width || 1);
  }

  function local(x, y) {
    const r = rootEl.getBoundingClientRect();
    const s = k();
    return { x: (x - r.left) * s, y: (y - r.top) * s };
  }

  function updateEmptyStates() {
    cols.forEach((c, i) => {
      const hasCard = c.querySelector('.u255-cd, .u255-ph');
      const existingEmpty = c.querySelector('.u255-empty');
      if (!hasCard && !existingEmpty) {
        const em = document.createElement('div');
        em.className = 'u255-empty';
        em.textContent = COL_META[i].empty;
        c.appendChild(em);
      } else if (hasCard && existingEmpty) {
        existingEmpty.remove();
      }
    });
  }

  function updateCounts(popCols) {
    cols.forEach((c, i) => {
      const b = c.querySelector('.u255-ch b');
      const n =
        c.querySelectorAll('.u255-cd:not(.is-lift):not(.is-land)').length +
        (c.querySelector('.u255-ph') ? 1 : 0);
      if (b.textContent !== String(n) && popCols && popCols.indexOf(i) >= 0) {
        b.classList.remove('is-pop');
        void b.offsetWidth;
        b.classList.add('is-pop');
      }
      b.textContent = String(n);
      const isAlert = i < 2 && n > 0;
      b.classList.toggle('has-alert', isAlert);

      const tabBadge = tabBtns[i]?.querySelector('b');
      if (tabBadge) {
        tabBadge.textContent = String(n);
        tabBadge.classList.toggle('has-alert', isAlert);
      }
    });
    updateEmptyStates();
  }

  function triggerColumnTransition(billId, fromCol, toCol) {
    if (fromCol === toCol) return;
    if (typeof handlers.onMove === 'function') {
      handlers.onMove(billId, fromCol, toCol);
    }
  }

  function bindCardDrag(card) {
    const billId = card.dataset.billId;

    card.addEventListener('pointerdown', (ev) => {
      if (drag) return;
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;
      if (ev.target.closest('button, a, input, select')) return;

      if (currentRole !== 'admin') {
        if (typeof handlers.onStaffDragBlocked === 'function') handlers.onStaffDragBlocked();
        return;
      }

      const fromCol = Number(card.parentNode.dataset.c);
      if (fromCol === 2) return; // Đơn đã thanh toán giữ ở cột Đã thanh toán

      const s = k();
      const r = card.getBoundingClientRect();
      const p = local(ev.clientX, ev.clientY);
      const at = local(r.left, r.top);
      const ph = document.createElement('div');
      ph.className = 'u255-ph';
      ph.style.height = r.height * s + 'px';
      card.parentNode.insertBefore(ph, card);

      drag = {
        e: card,
        ph,
        dx: p.x - at.x,
        dy: p.y - at.y,
        from: fromCol,
        w: r.width * s
      };

      card.style.width = drag.w + 'px';
      card.style.left = at.x + 'px';
      card.style.top = at.y + 'px';
      card.classList.add('is-lift');
      rootEl.appendChild(card);
      try {
        card.setPointerCapture(ev.pointerId);
      } catch (er) {}
      ev.preventDefault();
    });

    card.addEventListener('pointermove', (ev) => {
      if (!drag || drag.e !== card) return;
      const p = local(ev.clientX, ev.clientY);
      card.style.left = p.x - drag.dx + 'px';
      card.style.top = p.y - drag.dy + 'px';

      let col = null;
      cols.forEach((c) => {
        const r = c.getBoundingClientRect();
        if (ev.clientX >= r.left && ev.clientX <= r.right) col = c;
      });
      cols.forEach((c) => {
        c.classList.toggle('is-over', c === col && Number(c.dataset.c) !== drag.from);
      });
      if (!col) return;

      const list = Array.prototype.filter.call(col.querySelectorAll('.u255-cd'), (c) => c !== card);
      let before = null;
      for (let i = 0; i < list.length; i++) {
        const r = list[i].getBoundingClientRect();
        if (ev.clientY < r.top + r.height / 2) {
          before = list[i];
          break;
        }
      }
      if (before) {
        if (drag.ph.nextSibling !== before) col.insertBefore(drag.ph, before);
      } else if (drag.ph.parentNode !== col || drag.ph.nextSibling) {
        col.appendChild(drag.ph);
      }
      updateCounts();
    });

    function finishDrop() {
      if (!drag || drag.e !== card) return;
      const d = drag;
      drag = null;
      const targetCol = Number(d.ph.parentNode.dataset.c);
      const r = d.ph.getBoundingClientRect();
      const at = local(r.left, r.top);
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      card.classList.remove('is-lift');
      card.classList.add('is-land');
      card.style.left = at.x + 'px';
      card.style.top = at.y + 'px';
      cols.forEach((c) => c.classList.remove('is-over'));

      const settle = () => {
        if (d.ph.parentNode) {
          d.ph.parentNode.insertBefore(card, d.ph);
          d.ph.remove();
        }
        card.classList.remove('is-land');
        card.style.cssText = '';
        updateCounts([d.from, targetCol]);
        triggerColumnTransition(billId, d.from, targetCol);
      };

      if (reducedMotion) settle();
      else setTimeout(settle, 290);
    }

    card.addEventListener('pointerup', finishDrop);
    card.addEventListener('pointercancel', finishDrop);

    card.addEventListener('keydown', (ev) => {
      if (ev.target.closest('button')) return;
      const dir = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
      if (!dir) return;
      if (currentRole !== 'admin') {
        if (typeof handlers.onStaffDragBlocked === 'function') handlers.onStaffDragBlocked();
        return;
      }
      const c = Number(card.parentNode.dataset.c);
      if (c === 2) return;
      const to = c + dir;
      if (to < 0 || to > 2) return;
      ev.preventDefault();
      const head = cols[to].querySelector('.u255-ch');
      cols[to].insertBefore(card, head.nextSibling);
      card.focus();
      updateCounts([c, to]);
      triggerColumnTransition(billId, c, to);
    });
  }

  function render(bills, opts = {}) {
    if (drag) return; // Không ghi đè DOM khi người dùng đang kéo thẻ
    currentRole = opts.role || 'user';
    if (hintEl) {
      hintEl.style.display = currentRole === 'admin' ? 'flex' : 'none';
    }

    cols.forEach((c) => {
      c.querySelectorAll('.u255-cd, .u255-empty, .u255-ph').forEach((el) => el.remove());
    });

    const formatMoney = opts.formatMoney || ((n) => `${Number(n || 0).toLocaleString('vi-VN')}đ`);
    const formatClock = opts.formatClock || (() => '');
    const timeAgoVN = opts.timeAgoVN || (() => '');
    const getReceivedCount =
      opts.getReceivedCount ||
      ((b) => (b.paymentStatus === 'paid' || b.kitchenStatus !== 'pending' ? (b.items || []).length : 0));

    (bills || []).forEach((bill) => {
      const isPaid = bill.paymentStatus === 'paid';
      const colIdx = isPaid ? 2 : bill.kitchenStatus === 'pending' ? 0 : 1;
      const isTakeaway = bill.tableId === 'mang_ve';
      const canAddMore = !isPaid && !isTakeaway && bill.tableId;
      const items = bill.items || [];
      const receivedCnt = getReceivedCount(bill);
      const pendingNewCount = colIdx === 0 ? Math.max(0, items.length - receivedCnt) : 0;
      const isAddonWaiting = colIdx === 0 && receivedCnt > 0 && pendingNewCount > 0;

      const tagText = isAddonWaiting
        ? `+ Gọi thêm (${pendingNewCount} món mới)`
        : isTakeaway
          ? 'Mang về'
          : 'Tại quán';
      const tagColor = isAddonWaiting ? '#E05263' : isTakeaway ? '#F59E0B' : '#0EA5E9';

      const checkInStr = formatClock(bill.checkInAt || bill.createdAt);
      const timeMeta = bill.checkOutAt
        ? `Vào ${checkInStr} → Ra ${formatClock(bill.checkOutAt)} (${bill.serviceDurationMin || 1}p)`
        : `Vào ${checkInStr} · ${timeAgoVN(bill.checkInAt || bill.createdAt)}`;

      const itemsHtml = items
        .map((it, idx) => {
          const itemDone = isPaid || colIdx !== 0 || idx < receivedCnt;
          const rowCls = itemDone ? 'is-done' : 'is-pending';
          const stateBadge = itemDone
            ? `<span class="u255-item-st is-done">✓ Đã làm</span>`
            : `<span class="u255-item-st is-pending">${it.isAddonOrder ? 'MỚI · Chưa làm' : 'Chưa làm'}</span>`;
          return `<div class="u255-cd-item ${rowCls}"><div class="u255-cd-item-left">${stateBadge}<span><strong>${it.qty}×</strong> ${escapeHtml(it.name)}${
            it.eggStyle ? ` <em>(${escapeHtml(it.eggStyle)})</em>` : ''
          }</span></div><span style="white-space:nowrap;">${formatMoney(it.qty * it.unitPrice)}</span></div>`;
        })
        .join('');

      let primaryBtn = '';
      if (currentRole === 'admin' && colIdx === 0) {
        primaryBtn = `<button type="button" class="btn btn-primary btn-sm" data-bill-status="${bill.id}" data-next="cooking">${isAddonWaiting ? '✓ Nhận món thêm' : '✓ Nhận đơn'}</button>`;
      } else if (canAddMore) {
        primaryBtn = `<button type="button" class="btn btn-soft btn-sm" data-add-more-table="${escapeHtml(bill.tableId)}">+ Gọi thêm</button>`;
      }

      const checkoutBtn = `<button type="button" class="btn ${isPaid ? 'btn-secondary' : 'btn-success'} btn-sm" data-open-checkout="${bill.id}">${isPaid ? 'Xem / PDF' : 'Tính tiền'}</button>`;
      const payLabel = isPaid ? (bill.paymentMethod === 'qr' ? 'Đã TT · QR' : 'Đã TT · Tiền mặt') : 'Chưa thanh toán';
      const actionsCls = primaryBtn ? 'u255-cd-actions' : 'u255-cd-actions single-action';

      const card = document.createElement('div');
      card.className = `u255-cd${currentRole !== 'admin' || isPaid ? ' is-readonly' : ''}`;
      card.dataset.billId = bill.id;
      card.tabIndex = 0;
      card.setAttribute('role', 'listitem');
      card.setAttribute(
        'aria-label',
        `Bill #${String(bill.queueNo).padStart(2, '0')} ${bill.tableName} ${formatMoney(bill.total)}`
      );

      card.innerHTML = `
        <div class="u255-cd-top">
          <div>
            <b class="u255-cd-title">#${String(bill.queueNo).padStart(2, '0')} · ${escapeHtml(bill.tableName)}</b>
            <div class="u255-cd-time">${escapeHtml(timeMeta)}</div>
            <span class="u255-tag" style="background:${tagColor}">${tagText}</span>
          </div>
        </div>
        <em class="u255-chk" aria-hidden="true"></em>
        <div class="u255-cd-items">${itemsHtml}</div>
        ${bill.note ? `<div class="u255-cd-note">Ghi chú: ${escapeHtml(bill.note)}</div>` : ''}
        <div class="u255-cd-foot">
          <div class="u255-cd-price-row">
            <span class="u255-cd-price">${formatMoney(bill.total)}</span>
            <span class="badge ${isPaid ? 'badge-done' : 'badge-neutral'}">${payLabel}</span>
          </div>
          <div class="${actionsCls}">
            ${primaryBtn}
            ${checkoutBtn}
          </div>
        </div>
      `;

      cols[colIdx].appendChild(card);
      bindCardDrag(card);
    });

    updateCounts();
  }

  return { render };
}
