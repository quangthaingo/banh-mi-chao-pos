// Lucian UX/UI Prompt #255 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#255

const COL_META = [
  { key: 'pending', label: 'Chờ nhận đơn', shortLabel: 'Chờ nhận', color: '#E05263', empty: 'Không có đơn chờ nhận' },
  { key: 'cooking', label: 'Đang phục vụ', shortLabel: 'Đang phục vụ', color: '#4263EC', empty: 'Chưa có đơn đang phục vụ' },
  { key: 'paid', label: 'Đã thanh toán', shortLabel: 'Đã TT', color: '#10B981', empty: 'Chưa có đơn thanh toán' }
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createBillKanban(rootEl) {
  if (!rootEl) return null;

  rootEl.classList.add('ux', 'u255');
  rootEl.innerHTML = `<div class="u255-tabs" role="tablist" aria-label="Chuyển nhanh trạng thái đơn"></div><div class="u255-bd"></div>`;
  const tabsEl = rootEl.querySelector('.u255-tabs');
  const bd = rootEl.querySelector('.u255-bd');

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

  let currentRole = 'user';

  function updateEmptyStates() {
    cols.forEach((c, i) => {
      const hasCard = c.querySelector('.u255-cd');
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

  function updateCounts() {
    cols.forEach((c, i) => {
      const b = c.querySelector('.u255-ch b');
      const n = c.querySelectorAll('.u255-cd').length;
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

  function render(bills, opts = {}) {
    currentRole = opts.role || 'user';

    cols.forEach((c) => {
      c.querySelectorAll('.u255-cd, .u255-empty').forEach((el) => el.remove());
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
      card.className = 'u255-cd';
      card.dataset.billId = bill.id;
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
    });

    updateCounts();
  }

  return { render };
}
