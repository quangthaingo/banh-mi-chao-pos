// Lucian UX/UI Prompt #255 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#255

const COL_META = [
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

function formatElapsedMMSS(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function getTimerLevelClass(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  if (s > 1800) return 'is-crimson'; // > 30 phút: đỏ đậm
  if (s > 720) return 'is-red';      // > 12 phút: đỏ
  if (s >= 300) return 'is-orange';  // 5 -> 12 phút: cam
  return 'is-green';                 // < 5 phút: xanh
}

function parseStartMs(iso) {
  if (!iso) return Date.now();
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : Date.now();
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
    c.innerHTML = `<div class="u255-ch"><i style="background:${meta.color}"></i><span>${escapeHtml(meta.label)}</span><b>0</b></div><div class="u255-list"></div>`;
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

  function tickTimers() {
    const now = Date.now();
    rootEl.querySelectorAll('.u255-timer[data-wait-start]').forEach((el) => {
      const startMs = Number(el.dataset.waitStart);
      if (!Number.isFinite(startMs)) return;
      const elapsedSec = Math.max(0, Math.floor((now - startMs) / 1000));
      const b = el.querySelector('b');
      if (b) b.textContent = formatElapsedMMSS(elapsedSec);
      const cls = getTimerLevelClass(elapsedSec);
      el.classList.remove('is-green', 'is-orange', 'is-red', 'is-crimson');
      el.classList.add(cls);
    });
  }

  if (rootEl._u255TimerId) clearInterval(rootEl._u255TimerId);
  rootEl._u255TimerId = setInterval(tickTimers, 1000);

  function updateEmptyStates() {
    cols.forEach((c, i) => {
      const list = c.querySelector('.u255-list') || c;
      const hasCard = list.querySelector('.u255-cd');
      const existingEmpty = list.querySelector('.u255-empty');
      if (!hasCard && !existingEmpty) {
        const em = document.createElement('div');
        em.className = 'u255-empty';
        em.textContent = COL_META[i].empty;
        list.appendChild(em);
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
      const isAlert = i === 0 && n > 0;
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
    const savedScrolls = cols.map((c) => {
      const list = c.querySelector('.u255-list');
      return list ? list.scrollTop : 0;
    });

    cols.forEach((c) => {
      const list = c.querySelector('.u255-list') || c;
      list.querySelectorAll('.u255-cd, .u255-empty').forEach((el) => el.remove());
    });

    const formatMoney = opts.formatMoney || ((n) => `${Number(n || 0).toLocaleString('vi-VN')}đ`);
    const formatClock = opts.formatClock || (() => '');
    const timeAgoVN = opts.timeAgoVN || (() => '');
    const nowMs = Date.now();

    const list = bills || [];
    // Đang phục vụ: sắp cố định cũ -> mới theo số thứ tự (1, 2, 3, 4...)
    const unpaidSorted = list
      .filter((b) => b.paymentStatus !== 'paid')
      .sort((a, b) => {
        const qa = Number(a.queueNo) || 0;
        const qb = Number(b.queueNo) || 0;
        if (qa !== qb) return qa - qb;
        return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
      });

    // Đã thanh toán: sắp mới -> cũ (đơn vừa thanh toán lên trên cùng)
    const paidSorted = list
      .filter((b) => b.paymentStatus === 'paid')
      .sort((a, b) => {
        const ta = parseStartMs(a.checkOutAt || a.updatedAt || a.createdAt);
        const tb = parseStartMs(b.checkOutAt || b.updatedAt || b.createdAt);
        if (tb !== ta) return tb - ta;
        return (Number(b.queueNo) || 0) - (Number(a.queueNo) || 0);
      });

    const sorted = [...unpaidSorted, ...paidSorted];

    sorted.forEach((bill) => {
      const isPaid = bill.paymentStatus === 'paid';
      const colIdx = isPaid ? 1 : 0;
      const isTakeaway = bill.tableId === 'mang_ve';
      const canAddMore = !isPaid && !isTakeaway && bill.tableId;
      const items = bill.items || [];

      const tagText = isTakeaway ? 'Mang về' : 'Tại quán';
      const tagColor = isTakeaway ? '#F59E0B' : '#0EA5E9';

      const checkInStr = formatClock(bill.checkInAt || bill.createdAt);
      const timeMeta = bill.checkOutAt
        ? `Vào ${checkInStr} → Ra ${formatClock(bill.checkOutAt)} (${bill.serviceDurationMin || 1}p)`
        : `Vào ${checkInStr} · ${timeAgoVN(bill.checkInAt || bill.createdAt)}`;

      const itemsHtml = items
        .map((it) => {
          const addonTag = !isPaid && it.isAddonOrder ? `<span class="u255-item-st is-pending">+Thêm</span>` : '';
          return `<div class="u255-cd-item${!isPaid && it.isAddonOrder ? ' is-pending' : ''}"><div class="u255-cd-item-left">${addonTag}<span><strong>${it.qty}×</strong> ${escapeHtml(it.name)}${
            it.eggStyle ? ` <em>(${escapeHtml(it.eggStyle)})</em>` : ''
          }</span></div><span style="white-space:nowrap;">${formatMoney(it.qty * it.unitPrice)}</span></div>`;
        })
        .join('');

      const primaryBtn = canAddMore
        ? `<button type="button" class="btn btn-soft btn-sm" data-add-more-table="${escapeHtml(bill.tableId)}">+ Gọi thêm</button>`
        : '';
      const checkoutBtn = `<button type="button" class="btn ${isPaid ? 'btn-secondary' : 'btn-success'} btn-sm" data-open-checkout="${bill.id}">${isPaid ? 'Xem / PDF' : 'Tính tiền'}</button>`;

      let topRightHtml = '';
      if (!isPaid) {
        const startMs = parseStartMs(bill.checkInAt || bill.createdAt);
        const elapsedSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
        const lvlCls = getTimerLevelClass(elapsedSec);
        topRightHtml = `
          <div class="u255-cd-top-right">
            <span class="u255-timer ${lvlCls}" data-wait-start="${startMs}" title="Thời gian khách đã chờ (mm:ss)" aria-label="Thời gian chờ ${formatElapsedMMSS(elapsedSec)}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
              <b>${formatElapsedMMSS(elapsedSec)}</b>
            </span>
            <button type="button" class="u255-del-btn" data-delete-bill="${escapeHtml(bill.id)}" title="Xóa đơn (đổi bàn / order nhầm)" aria-label="Xóa đơn #${String(bill.queueNo).padStart(2, '0')}">✕ Xóa</button>
          </div>
        `;
      }

      const payLabel = isPaid ? (bill.paymentMethod === 'qr' ? 'Đã TT · QR' : 'Đã TT · Tiền mặt') : 'Đang phục vụ';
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
          <div style="min-width:0;">
            <b class="u255-cd-title">#${String(bill.queueNo).padStart(2, '0')} · ${escapeHtml(bill.tableName)}</b>
            <div class="u255-cd-time">${escapeHtml(timeMeta)}</div>
            <span class="u255-tag" style="background:${tagColor}">${tagText}</span>
          </div>
          ${topRightHtml}
        </div>
        <em class="u255-chk" aria-hidden="true"></em>
        <div class="u255-cd-items">${itemsHtml}</div>
        ${bill.note ? `<div class="u255-cd-note">📝 Ghi chú: ${escapeHtml(bill.note)}</div>` : ''}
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

      const targetList = cols[colIdx].querySelector('.u255-list') || cols[colIdx];
      targetList.appendChild(card);
    });

    updateCounts();

    cols.forEach((c, i) => {
      const list = c.querySelector('.u255-list');
      if (list && savedScrolls[i] > 0) {
        list.scrollTop = savedScrolls[i];
      }
    });
  }

  return { render };
}
