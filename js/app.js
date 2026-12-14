import {
  api,
  computeBreakEven,
  formatMoney,
  formatSignedMoney,
  getTodayStr
} from './api.js';
import { exportBillToPdf, printBillReceipt } from './pdf.js';

/* ============================================================================
 * APPLICATION STATE
 * ========================================================================== */
const state = {
  role: 'user', // 'user' | 'admin'
  activeView: 'order',
  today: getTodayStr(0),
  marketDate: getTodayStr(0),
  statsRange: 'today', // 'today' | 'yesterday' | '7d' | 'all'
  billFilter: 'all', // 'all' | 'pending' | 'cooking' | 'done'
  menu: [],
  config: {},
  bills: [], // today's active bills
  allBills: [], // all active bills across dates
  marketItems: [], // all market items across dates
  breakeven: null,
  cart: [], // [{ key, itemId, name, category, eggStyle, unitPrice, qty }]
  orderTable: 'Bàn 1',
  orderNote: '',
  checkoutBillId: null,
  checkoutMethod: 'cash', // 'cash' | 'qr'
  cashReceived: 0,
  pinTargetRole: 'user',
  pinBuffer: '',
  pendingQrDataUrl: null,
  syncing: false,
  pollTimer: null
};

/* ============================================================================
 * UTILITIES
 * ========================================================================== */
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function timeAgoVN(isoStr) {
  if (!isoStr) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(isoStr).getTime()) / 60000));
  if (diffMin < 1) return 'Vừa xong';
  if (diffMin < 60) return `${diffMin} phút trước`;
  const hrs = Math.floor(diffMin / 60);
  const rem = diffMin % 60;
  return rem ? `${hrs}g ${rem}p trước` : `${hrs} giờ trước`;
}

function formatClock(isoStr) {
  if (!isoStr) return '';
  try {
    return new Date(isoStr).toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (e) {
    return '';
  }
}

function formatDateVN(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

function showToast(message, options = {}) {
  const container = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${escapeHtml(message)}</span>`;

  if (options.undoLabel && typeof options.onUndo === 'function') {
    const btn = document.createElement('button');
    btn.className = 'toast-undo-btn';
    btn.textContent = options.undoLabel;
    btn.addEventListener('click', () => {
      options.onUndo();
      el.remove();
    });
    el.appendChild(btn);
  }

  container.appendChild(el);
  setTimeout(() => {
    if (el.parentNode) el.remove();
  }, options.duration || 3600);
}

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('open');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
}

function setSyncIndicator(mode, label) {
  const dot = document.getElementById('syncDot');
  const text = document.getElementById('syncStatusText');
  dot.className = 'sync-dot ' + mode;
  text.textContent = label;
}

/* ============================================================================
 * DATA LOADING & SYNC
 * ========================================================================== */
async function loadData(silent = false) {
  if (state.syncing) return;
  state.syncing = true;
  const btnRefresh = document.getElementById('btnRefresh');
  if (!silent && btnRefresh) btnRefresh.classList.add('spinning');
  if (api.isLive()) {
    setSyncIndicator('syncing', 'Đang đồng bộ Google Sheet...');
  }

  try {
    state.today = getTodayStr(0);
    const data = await api.bootstrap(state.today);
    state.menu = data.menu || [];
    state.config = data.config || {};
    state.bills = (data.bills || []).sort((a, b) => a.queueNo - b.queueNo);
    state.allBills = data.allBills || state.bills;
    state.marketItems = data.marketItems || data.todayMarket || [];
    state.breakeven = data.breakeven || computeBreakEven(state.allBills, state.marketItems, state.today);

    if (api.isLive()) {
      setSyncIndicator('live', 'Đã kết nối Google Sheet');
    } else {
      setSyncIndicator('demo', 'Chế độ Demo (Lưu trên máy)');
    }

    renderAll();
  } catch (err) {
    console.error(err);
    setSyncIndicator('error', 'Lỗi kết nối Google Sheet');
    if (!silent) {
      showToast(`Không tải được dữ liệu: ${err.message}`);
    }
  } finally {
    state.syncing = false;
    if (btnRefresh) btnRefresh.classList.remove('spinning');
  }
}

function startPolling() {
  if (state.pollTimer) clearInterval(state.pollTimer);
  state.pollTimer = setInterval(() => {
    if (!api.isLive()) return;
    if (document.hidden) return;
    const anyModalOpen = document.querySelector('.modal-backdrop.open');
    if (anyModalOpen) return;
    loadData(true);
  }, 10000);
}

/* ============================================================================
 * ROLE & NAVIGATION
 * ========================================================================== */
function applyRole(role) {
  state.role = role === 'admin' ? 'admin' : 'user';
  document.body.classList.toggle('role-admin', state.role === 'admin');
  document.body.classList.toggle('role-user', state.role !== 'admin');

  const btnRole = document.getElementById('btnRoleSwitch');
  const label = document.getElementById('roleLabel');
  btnRole.classList.toggle('is-admin', state.role === 'admin');
  label.textContent = state.role === 'admin' ? 'Quản lý' : 'Nhân viên';

  const adminHint = document.getElementById('adminQueueHint');
  if (adminHint) {
    adminHint.style.display = state.role === 'admin' ? 'block' : 'none';
  }

  localStorage.setItem('bmc_pos_session_v1', state.role);

  // Nếu đang ở tab Admin mà chuyển về User -> quay lại tab Order
  const adminViews = ['market', 'analytics', 'settings'];
  if (state.role !== 'admin' && adminViews.includes(state.activeView)) {
    switchView('order');
  } else {
    renderBills();
  }
}

function switchView(viewName) {
  const adminViews = ['market', 'analytics', 'settings'];
  if (adminViews.includes(viewName) && state.role !== 'admin') {
    openRoleModal('admin');
    return;
  }

  state.activeView = viewName;
  document.querySelectorAll('.view-section').forEach((sec) => {
    sec.classList.toggle('active', sec.id === `view-${viewName}`);
  });

  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });

  updateMobileCartBar();

  if (viewName === 'bills') renderBills();
  if (viewName === 'market') renderMarket();
  if (viewName === 'analytics') renderAnalytics();
  if (viewName === 'settings') renderSettings();

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ============================================================================
 * VIEW 1: ORDER & CART LOGIC
 * ========================================================================== */
function getCartKey(itemId, eggStyle) {
  return `${itemId}__${eggStyle || ''}`;
}

function getCartQty(itemId, eggStyle = '') {
  const found = state.cart.find((c) => c.key === getCartKey(itemId, eggStyle));
  return found ? found.qty : 0;
}

function changeCartItem(itemId, eggStyle, delta) {
  const menuItem = state.menu.find((m) => m.id === itemId);
  if (!menuItem) return;
  const key = getCartKey(itemId, eggStyle);
  const existing = state.cart.find((c) => c.key === key);

  if (existing) {
    existing.qty += delta;
    if (existing.qty <= 0) {
      state.cart = state.cart.filter((c) => c.key !== key);
    }
  } else if (delta > 0) {
    state.cart.push({
      key,
      itemId: menuItem.id,
      name: menuItem.name,
      category: menuItem.category,
      eggStyle: eggStyle || '',
      unitPrice: Number(menuItem.price) || 0,
      qty: delta
    });
  }

  renderMenu();
  renderCartPanels();
}

function clearCart() {
  state.cart = [];
  state.orderNote = '';
  const noteInput = document.getElementById('orderNoteInput');
  if (noteInput) noteInput.value = '';
  document.querySelectorAll('#quickNoteChips .chip').forEach((c) => c.classList.remove('active'));
  renderMenu();
  renderCartPanels();
}

function getCartTotals() {
  const count = state.cart.reduce((s, c) => s + c.qty, 0);
  const total = state.cart.reduce((s, c) => s + c.qty * c.unitPrice, 0);
  return { count, total };
}

function renderMenu() {
  const mainGrid = document.getElementById('mainMenuGrid');
  const addonGrid = document.getElementById('addonMenuGrid');
  const mains = state.menu.filter((m) => m.category === 'main' && m.active !== false);
  const addons = state.menu.filter((m) => m.category === 'addon' && m.active !== false);

  mainGrid.innerHTML = mains
    .map((m) => {
      const qOpla = getCartQty(m.id, 'Ốp la');
      const qChin = getCartQty(m.id, 'Chín kỹ');
      const hasAny = qOpla + qChin > 0;

      return `
        <article class="card menu-card ${hasAny ? 'has-items' : ''}">
          <div class="menu-card-head">
            <div>
              <h3 class="menu-card-title">${escapeHtml(m.name)}</h3>
              <p class="menu-card-desc">${escapeHtml(m.description || '')}</p>
            </div>
            <div class="menu-card-price">${formatMoney(m.price)}</div>
          </div>

          <div class="egg-variants">
            <div class="egg-variant-box ${qOpla > 0 ? 'active' : ''}">
              <span class="egg-label"><span class="egg-dot opla"></span>Ốp la</span>
              <div class="stepper">
                ${
                  qOpla > 0
                    ? `<button type="button" class="step-btn" data-cart-op="minus" data-item="${m.id}" data-egg="Ốp la" aria-label="Giảm ${m.name} ốp la">−</button>
                       <span class="step-val">${qOpla}</span>`
                    : ''
                }
                <button type="button" class="step-btn plus" data-cart-op="plus" data-item="${m.id}" data-egg="Ốp la" aria-label="Thêm ${m.name} ốp la">+</button>
              </div>
            </div>

            <div class="egg-variant-box ${qChin > 0 ? 'active' : ''}">
              <span class="egg-label"><span class="egg-dot chinky"></span>Chín kỹ</span>
              <div class="stepper">
                ${
                  qChin > 0
                    ? `<button type="button" class="step-btn" data-cart-op="minus" data-item="${m.id}" data-egg="Chín kỹ" aria-label="Giảm ${m.name} chín kỹ">−</button>
                       <span class="step-val">${qChin}</span>`
                    : ''
                }
                <button type="button" class="step-btn plus" data-cart-op="plus" data-item="${m.id}" data-egg="Chín kỹ" aria-label="Thêm ${m.name} chín kỹ">+</button>
              </div>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  addonGrid.innerHTML = addons
    .map((m) => {
      const qty = getCartQty(m.id, '');
      return `
        <article class="card addon-card ${qty > 0 ? 'has-items' : ''}">
          <div class="addon-top">
            <span class="addon-name">${escapeHtml(m.name)}</span>
            <span class="addon-price">${formatMoney(m.price)}</span>
          </div>
          <div class="addon-bottom">
            <div class="stepper">
              ${
                qty > 0
                  ? `<button type="button" class="step-btn" data-cart-op="minus" data-item="${m.id}" data-egg="" aria-label="Giảm ${m.name}">−</button>
                     <span class="step-val">${qty}</span>`
                  : ''
              }
              <button type="button" class="step-btn plus" data-cart-op="plus" data-item="${m.id}" data-egg="" aria-label="Thêm ${m.name}">+</button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

function buildCartMarkup() {
  const { count, total } = getCartTotals();
  if (count === 0) {
    return `
      <div class="empty-state" style="padding:26px 12px;">
        <div class="empty-state-title">Chưa chọn món nào</div>
        <div class="empty-state-desc">Chạm dấu + ở Chảo 1, 2, 3 (Ốp la / Chín kỹ) hoặc Bánh mì, Xíu mại để lên đơn.</div>
      </div>
    `;
  }

  const rows = state.cart
    .map(
      (c) => `
      <div class="cart-row">
        <div class="cart-row-info">
          <div class="cart-row-title">
            <span>${escapeHtml(c.name)}</span>
            ${c.eggStyle ? `<span class="badge badge-neutral">${escapeHtml(c.eggStyle)}</span>` : ''}
          </div>
          <div class="cart-row-sub mono">${formatMoney(c.unitPrice)} × ${c.qty} = <strong>${formatMoney(c.unitPrice * c.qty)}</strong></div>
        </div>
        <div class="stepper">
          <button type="button" class="step-btn" data-cart-op="minus" data-item="${c.itemId}" data-egg="${escapeHtml(c.eggStyle)}">−</button>
          <span class="step-val">${c.qty}</span>
          <button type="button" class="step-btn plus" data-cart-op="plus" data-item="${c.itemId}" data-egg="${escapeHtml(c.eggStyle)}">+</button>
        </div>
      </div>
    `
    )
    .join('');

  return `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
      <span class="badge badge-accent">${escapeHtml(state.orderTable || 'Khách lẻ')}</span>
      <span class="section-caption">${count} món</span>
    </div>
    <div class="cart-list">${rows}</div>
    ${
      state.orderNote
        ? `<div class="bill-note-box" style="margin-top:8px;">Ghi chú: ${escapeHtml(state.orderNote)}</div>`
        : ''
    }
    <div class="cart-summary-line">
      <span class="cart-total-label">Tạm tính</span>
      <span class="cart-total-amount">${formatMoney(total)}</span>
    </div>
    <div class="cart-actions">
      <button type="button" class="btn btn-primary btn-full" data-submit-order="kitchen">
        Gửi đơn xuống bếp
      </button>
      <button type="button" class="btn btn-secondary btn-full" data-submit-order="checkout">
        Gửi đơn &amp; Tính tiền ngay
      </button>
    </div>
  `;
}

function renderCartPanels() {
  const html = buildCartMarkup();
  document.getElementById('cartDesktopBody').innerHTML = html;
  document.getElementById('cartModalBody').innerHTML = html;
  updateMobileCartBar();
}

function updateMobileCartBar() {
  const bar = document.getElementById('mobileCartBar');
  const { count, total } = getCartTotals();
  document.getElementById('mobileCartCount').textContent = count;
  document.getElementById('mobileCartTable').textContent = state.orderTable || 'Khách lẻ';
  document.getElementById('mobileCartTotal').textContent = formatMoney(total);

  const shouldShow = count > 0 && state.activeView === 'order';
  bar.classList.toggle('visible', shouldShow);
}

async function submitOrder(mode, triggerBtn) {
  if (!state.cart.length) return;
  const origText = triggerBtn ? triggerBtn.innerHTML : '';
  if (triggerBtn) {
    triggerBtn.classList.add('is-loading');
    triggerBtn.textContent = 'Đang lưu đơn...';
  }

  try {
    const payload = {
      date: state.today,
      tableName: (state.orderTable || '').trim() || 'Khách lẻ',
      note: (state.orderNote || '').trim(),
      createdBy: state.role === 'admin' ? 'Quản lý' : 'Nhân viên',
      items: state.cart.map((c) => ({
        itemId: c.itemId,
        name: c.name,
        category: c.category,
        eggStyle: c.eggStyle,
        qty: c.qty,
        unitPrice: c.unitPrice
      }))
    };

    const res = await api.createBill(payload);
    const createdBill = res.bill;

    if (triggerBtn) {
      triggerBtn.classList.remove('is-loading');
      triggerBtn.classList.add('is-done');
      triggerBtn.textContent = '✓ Đã gửi bếp!';
    }

    await loadData(true);
    closeModal('cartModal');
    clearCart();

    showToast(`Đã tạo đơn #${String(createdBill.queueNo).padStart(2, '0')} (${createdBill.tableName})`);

    if (mode === 'checkout') {
      openCheckoutModal(createdBill.id);
    }
  } catch (err) {
    showToast(`Lỗi tạo đơn: ${err.message}`);
    if (triggerBtn) {
      triggerBtn.classList.remove('is-loading', 'is-done');
      triggerBtn.innerHTML = origText;
    }
  }
}

/* ============================================================================
 * VIEW 2: TÌNH TRẠNG BILL & CẬP NHẬT THEO THỨ TỰ (ADMIN)
 * ========================================================================== */
function statusMeta(status) {
  if (status === 'cooking') return { label: 'Đang làm', cls: 'badge-cooking' };
  if (status === 'done') return { label: 'Đã làm', cls: 'badge-done' };
  return { label: 'Chưa làm', cls: 'badge-pending' };
}

function buildBillCardHtml(bill, nextPendingId) {
  const st = statusMeta(bill.kitchenStatus);
  const isNext = bill.id === nextPendingId;
  const isPaid = bill.paymentStatus === 'paid';
  const payLabel = isPaid
    ? bill.paymentMethod === 'qr'
      ? 'Đã TT · QR'
      : 'Đã TT · Tiền mặt'
    : 'Chưa thanh toán';

  const itemsHtml = (bill.items || [])
    .map(
      (it) => `
      <div class="bill-item-line">
        <div class="bill-item-left">
          <span class="bill-item-qty">${it.qty}×</span>
          <strong>${escapeHtml(it.name)}</strong>
          ${it.eggStyle ? `<span class="bill-item-egg">${escapeHtml(it.eggStyle)}</span>` : ''}
        </div>
        <span class="mono" style="font-size:0.8rem;color:var(--text-secondary);">${formatMoney(it.qty * it.unitPrice)}</span>
      </div>
    `
    )
    .join('');

  // Nút cập nhật trạng thái dành riêng cho ADMIN theo đúng thứ tự
  let adminActionHtml = '';
  if (state.role === 'admin') {
    if (bill.kitchenStatus === 'pending') {
      adminActionHtml = `
        <button type="button" class="btn btn-primary btn-sm" data-bill-status="${bill.id}" data-next="cooking">
          Bắt đầu làm →
        </button>
      `;
    } else if (bill.kitchenStatus === 'cooking') {
      adminActionHtml = `
        <button type="button" class="btn btn-success btn-sm" data-bill-status="${bill.id}" data-next="done">
          ✓ Đã làm xong
        </button>
      `;
    } else {
      adminActionHtml = `
        <button type="button" class="btn btn-soft btn-sm" data-bill-status="${bill.id}" data-next="cooking" title="Chuyển lại Đang làm">
          ↺ Mở lại
        </button>
      `;
    }
  }

  return `
    <article class="card bill-card ${isNext ? 'is-next-queue' : ''}">
      <div class="bill-card-top">
        <div class="bill-queue-wrap">
          <span class="queue-num">#${String(bill.queueNo).padStart(2, '0')}</span>
          <div>
            <div class="bill-table">${escapeHtml(bill.tableName)}</div>
            <div class="bill-meta-line">
              <span class="mono">${escapeHtml(bill.id)}</span>
              <span>·</span>
              <span>${formatClock(bill.createdAt)} (${timeAgoVN(bill.createdAt)})</span>
            </div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
          <span class="badge ${st.cls}">${st.label}</span>
          ${isNext ? `<span class="badge badge-pending" style="font-size:0.66rem;">Làm tiếp theo</span>` : ''}
        </div>
      </div>

      <div class="bill-items-box">${itemsHtml}</div>

      ${bill.note ? `<div class="bill-note-box">Ghi chú: ${escapeHtml(bill.note)}</div>` : ''}

      <div class="bill-card-footer">
        <div class="bill-price-block">
          <span class="bill-total">${formatMoney(bill.total)}</span>
          <span class="badge ${isPaid ? 'badge-done' : 'badge-neutral'}" style="margin-top:3px;width:fit-content;">${payLabel}</span>
        </div>
        <div class="bill-actions-row">
          ${adminActionHtml}
          <button type="button" class="btn btn-secondary btn-sm" data-open-checkout="${bill.id}">
            ${isPaid ? 'Xem / PDF' : 'Tính tiền'}
          </button>
        </div>
      </div>
    </article>
  `;
}

function renderBills() {
  const ordered = [...state.bills].sort((a, b) => a.queueNo - b.queueNo);
  const pending = ordered.filter((b) => b.kitchenStatus === 'pending');
  const cooking = ordered.filter((b) => b.kitchenStatus === 'cooking');
  const done = ordered.filter((b) => b.kitchenStatus === 'done');
  const activeCount = pending.length + cooking.length;

  // Cập nhật các bộ đếm
  document.getElementById('cntAll').textContent = ordered.length;
  document.getElementById('cntPending').textContent = pending.length;
  document.getElementById('cntCooking').textContent = cooking.length;
  document.getElementById('cntDone').textContent = done.length;

  document.getElementById('kanbanCntPending').textContent = pending.length;
  document.getElementById('kanbanCntCooking').textContent = cooking.length;
  document.getElementById('kanbanCntDone').textContent = done.length;

  document.getElementById('tabletActiveBillsCount').textContent = activeCount;
  const mobileBadge = document.getElementById('mobileActiveBillsBadge');
  mobileBadge.textContent = activeCount;
  mobileBadge.style.display = activeCount > 0 ? 'inline-flex' : 'none';

  const nextPendingId = pending.length ? pending[0].id : null;

  // Mobile filtered list
  let filtered = ordered;
  if (state.billFilter === 'pending') filtered = pending;
  else if (state.billFilter === 'cooking') filtered = cooking;
  else if (state.billFilter === 'done') filtered = done;

  const mobileList = document.getElementById('billsListMobile');
  if (!filtered.length) {
    mobileList.innerHTML = `
      <div class="card empty-state">
        <div class="empty-state-title">Chưa có bill ở mục này</div>
        <div class="empty-state-desc">Các đơn mới tạo sẽ tự động xếp theo thứ tự khách đặt.</div>
      </div>
    `;
  } else {
    mobileList.innerHTML = filtered.map((b) => buildBillCardHtml(b, nextPendingId)).join('');
  }

  // Tablet 3-column Kanban
  const emptyCol = (txt) => `<div class="empty-state" style="padding:24px 8px;"><div class="empty-state-desc">${txt}</div></div>`;
  document.getElementById('kanbanPending').innerHTML = pending.length
    ? pending.map((b) => buildBillCardHtml(b, nextPendingId)).join('')
    : emptyCol('Không có đơn chờ làm');
  document.getElementById('kanbanCooking').innerHTML = cooking.length
    ? cooking.map((b) => buildBillCardHtml(b, nextPendingId)).join('')
    : emptyCol('Bếp đang trống');
  document.getElementById('kanbanDone').innerHTML = done.length
    ? done.map((b) => buildBillCardHtml(b, nextPendingId)).join('')
    : emptyCol('Chưa có đơn hoàn thành');
}

async function handleBillStatusChange(billId, nextStatus) {
  const bill = state.bills.find((b) => b.id === billId);
  if (!bill) return;
  const prevStatus = bill.kitchenStatus;

  // Optimistic update
  bill.kitchenStatus = nextStatus;
  renderBills();

  try {
    await api.updateBillStatus(billId, nextStatus);
    const label = statusMeta(nextStatus).label;
    showToast(`Đơn #${String(bill.queueNo).padStart(2, '0')} → ${label}`, {
      undoLabel: 'Hoàn tác',
      onUndo: () => handleBillStatusChange(billId, prevStatus)
    });
  } catch (err) {
    bill.kitchenStatus = prevStatus;
    renderBills();
    showToast(`Lỗi cập nhật trạng thái: ${err.message}`);
  }
}

/* ============================================================================
 * CHECKOUT & ONLINE BILL MODAL (TIỀN MẶT / QR QUÁN / XUẤT PDF)
 * ========================================================================== */
function openCheckoutModal(billId) {
  const bill = state.bills.find((b) => b.id === billId) || state.allBills.find((b) => b.id === billId);
  if (!bill) return;

  state.checkoutBillId = bill.id;
  state.checkoutMethod = bill.paymentMethod === 'qr' ? 'qr' : 'cash';
  state.cashReceived = bill.total;

  renderCheckoutModal(bill);
  openModal('checkoutModal');
}

function renderCheckoutModal(bill) {
  document.getElementById('checkoutModalTitle').textContent = `Bill #${String(bill.queueNo).padStart(2, '0')} · ${bill.tableName}`;
  document.getElementById('checkoutModalSub').textContent = `${bill.id} · ${formatClock(bill.createdAt)}`;

  const itemsHtml = (bill.items || [])
    .map(
      (it) => `
      <div class="receipt-row">
        <span><strong>${it.qty}×</strong> ${escapeHtml(it.name)} ${it.eggStyle ? `<em>(${escapeHtml(it.eggStyle)})</em>` : ''}</span>
        <span class="mono">${formatMoney(it.qty * it.unitPrice)}</span>
      </div>
    `
    )
    .join('');

  const changeAmount = Math.max(0, (Number(state.cashReceived) || 0) - bill.total);
  const shortAmount = Math.max(0, bill.total - (Number(state.cashReceived) || 0));

  const cashSection = `
    <div class="card card-padded" style="background:var(--bg-subtle);display:flex;flex-direction:column;gap:10px;">
      <div style="display:flex;justify-content:space-between;align-items:baseline;">
        <span class="field-label">Số tiền mặt cần thu</span>
        <span class="mono" style="font-size:1.35rem;font-weight:800;color:var(--accent);">${formatMoney(bill.total)}</span>
      </div>
      <div class="field">
        <label class="field-label" for="cashGivenInput">Tiền khách đưa (đ)</label>
        <input type="number" id="cashGivenInput" class="input mono" step="1000" value="${state.cashReceived}" />
      </div>
      <div class="chip-row" id="cashQuickChips">
        <button type="button" class="chip" data-cash="${bill.total}">Đủ tiền</button>
        <button type="button" class="chip" data-cash="50000">50k</button>
        <button type="button" class="chip" data-cash="100000">100k</button>
        <button type="button" class="chip" data-cash="200000">200k</button>
        <button type="button" class="chip" data-cash="500000">500k</button>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;padding-top:6px;border-top:1px dashed var(--border-strong);">
        <span class="field-label">${shortAmount > 0 ? 'Khách còn thiếu' : 'Tiền thối lại khách'}</span>
        <span class="mono" id="cashChangeDisplay" style="font-size:1.1rem;font-weight:800;color:${shortAmount > 0 ? 'var(--danger)' : 'var(--status-done)'};">
          ${formatMoney(shortAmount > 0 ? shortAmount : changeAmount)}
        </span>
      </div>
    </div>
  `;

  const qrImgHtml = state.config.qr_image_url
    ? `<img src="${escapeHtml(state.config.qr_image_url)}" alt="Mã QR quán" />`
    : `
      <div class="qr-placeholder">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3z"/><path d="M20 14v3h-1"/><path d="M14 20h7"/></svg>
        <strong>Chưa gắn ảnh QR quán</strong>
        <span>Vào Cài đặt (Admin) để tải lên ảnh QR cố định của quán.</span>
      </div>
    `;

  const qrSection = `
    <div class="qr-checkout-box">
      ${qrImgHtml}
      <div style="font-family:var(--font-mono);font-size:1.3rem;font-weight:800;color:#D9531E;">${formatMoney(bill.total)}</div>
      <div style="font-size:0.8rem;color:#52525B;">${escapeHtml(state.config.qr_note || 'Quét mã QR chuyển khoản đúng số tiền')}</div>
    </div>
  `;

  document.getElementById('checkoutModalBody').innerHTML = `
    <div class="receipt-card">
      ${itemsHtml}
      ${bill.note ? `<div style="font-size:0.78rem;color:var(--status-pending-text);padding-top:4px;">Ghi chú: ${escapeHtml(bill.note)}</div>` : ''}
      <div class="receipt-total-row">
        <span>Tổng cộng</span>
        <span class="mono" style="font-size:1.15rem;color:var(--accent);">${formatMoney(bill.total)}</span>
      </div>
    </div>

    <div class="segmented full-width" id="checkoutMethodTabs">
      <button type="button" class="segmented-btn ${state.checkoutMethod === 'cash' ? 'active' : ''}" data-pay-method="cash">Tiền mặt</button>
      <button type="button" class="segmented-btn ${state.checkoutMethod === 'qr' ? 'active' : ''}" data-pay-method="qr">Mã QR quán</button>
    </div>

    ${state.checkoutMethod === 'cash' ? cashSection : qrSection}
  `;

  const isPaid = bill.paymentStatus === 'paid';
  document.getElementById('checkoutModalFooter').innerHTML = `
    <button type="button" class="btn ${isPaid ? 'btn-success' : 'btn-primary'} btn-full" id="btnConfirmPay">
      ${isPaid ? '✓ Đã thanh toán (Cập nhật lại hình thức)' : 'Xác nhận đã thu tiền'}
    </button>
    <div class="form-grid-2">
      <button type="button" class="btn btn-secondary btn-full" id="btnExportPdf">
        Xuất Bill PDF
      </button>
      <button type="button" class="btn btn-soft btn-full" id="btnPrintBill">
        In Bill
      </button>
    </div>
  `;

  // Bind modal events
  document.querySelectorAll('#checkoutMethodTabs [data-pay-method]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.checkoutMethod = btn.dataset.payMethod;
      renderCheckoutModal(bill);
    });
  });

  const cashInput = document.getElementById('cashGivenInput');
  if (cashInput) {
    cashInput.addEventListener('input', () => {
      state.cashReceived = Number(cashInput.value) || 0;
      const diff = state.cashReceived - bill.total;
      const disp = document.getElementById('cashChangeDisplay');
      if (disp) {
        disp.textContent = formatMoney(Math.abs(diff));
        disp.style.color = diff < 0 ? 'var(--danger)' : 'var(--status-done)';
        disp.previousElementSibling.textContent = diff < 0 ? 'Khách còn thiếu' : 'Tiền thối lại khách';
      }
    });
  }

  document.querySelectorAll('#cashQuickChips [data-cash]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.cashReceived = Number(btn.dataset.cash) || 0;
      renderCheckoutModal(bill);
    });
  });

  document.getElementById('btnConfirmPay').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.classList.add('is-loading');
    btn.textContent = 'Đang xác nhận...';
    try {
      await api.payBill(bill.id, state.checkoutMethod);
      await loadData(true);
      const updated = state.bills.find((b) => b.id === bill.id) || bill;
      renderCheckoutModal(updated);
      showToast(`Đã thu ${formatMoney(bill.total)} (${state.checkoutMethod === 'qr' ? 'QR' : 'Tiền mặt'})`);
    } catch (err) {
      showToast(`Lỗi thanh toán: ${err.message}`);
      btn.classList.remove('is-loading');
    }
  });

  document.getElementById('btnExportPdf').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.classList.add('is-loading');
    btn.textContent = 'Đang tạo PDF...';
    try {
      const fileName = await exportBillToPdf(bill, state.config, state.checkoutMethod);
      showToast(`Đã tải xuống ${fileName}`);
    } catch (err) {
      showToast(`Không tạo được PDF: ${err.message}`);
    } finally {
      btn.classList.remove('is-loading');
      btn.textContent = 'Xuất Bill PDF';
    }
  });

  document.getElementById('btnPrintBill').addEventListener('click', () => {
    printBillReceipt(bill, state.config, state.checkoutMethod);
  });
}

/* ============================================================================
 * VIEW 3: ĐI CHỢ (ADMIN)
 * ========================================================================== */
function renderMarket() {
  const dateInput = document.getElementById('marketDateInput');
  if (dateInput.value !== state.marketDate) {
    dateInput.value = state.marketDate;
  }

  const dayItems = state.marketItems
    .filter((m) => m.date === state.marketDate)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const dayTotal = dayItems.reduce((s, m) => s + (Number(m.totalCost) || 0), 0);
  const be = computeBreakEven(state.allBills, state.marketItems, state.today);

  document.getElementById('marketTodayTotal').textContent = formatMoney(dayTotal);
  document.getElementById('marketBreakEvenTarget').textContent = formatMoney(be.todayTarget);
  document.getElementById('marketItemCount').textContent = `${dayItems.length} khoản`;

  const listEl = document.getElementById('marketItemList');
  if (!dayItems.length) {
    listEl.innerHTML = `
      <div class="empty-state" style="padding:28px 12px;">
        <div class="empty-state-title">Chưa nhập khoản đi chợ ngày ${formatDateVN(state.marketDate)}</div>
        <div class="empty-state-desc">Nhập nguyên liệu đã mua để hệ thống tự tính Điểm hòa vốn ngày.</div>
      </div>
    `;
    return;
  }

  listEl.innerHTML = dayItems
    .map(
      (m) => `
      <div class="card market-item-row">
        <div>
          <div class="market-item-name">${escapeHtml(m.itemName)}</div>
          <div class="market-item-meta">
            <span class="mono">${m.qty} ${escapeHtml(m.unit)}</span>
            ${m.unitPrice ? ` · <span class="mono">${formatMoney(m.unitPrice)}/${escapeHtml(m.unit)}</span>` : ''}
            ${m.note ? ` · ${escapeHtml(m.note)}` : ''}
          </div>
        </div>
        <div class="market-item-right">
          <span class="market-item-cost">${formatMoney(m.totalCost)}</span>
          <button type="button" class="icon-btn" data-del-market="${m.id}" title="Xóa khoản này" aria-label="Xóa">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      </div>
    `
    )
    .join('');
}

/* ============================================================================
 * VIEW 4: ĐIỂM HÒA VỐN HÔM NAY & THỐNG KÊ CHI TIẾT (ADMIN)
 * ========================================================================== */
function renderAnalytics() {
  const be = computeBreakEven(state.allBills, state.marketItems, state.today);
  state.breakeven = be;

  const pct = be.todayTarget > 0 ? Math.min(100, Math.round((be.todayRevenue / be.todayTarget) * 100)) : be.todayRevenue > 0 ? 100 : 0;
  const reached = be.diff >= 0 && (be.todayTarget > 0 || be.todayRevenue > 0);

  const headline = document.getElementById('beDiffHeadline');
  headline.textContent = formatSignedMoney(be.diff);
  headline.className = `breakeven-headline ${be.diff < 0 ? 'negative' : 'positive'}`;

  const sentence = document.getElementById('beStatusSentence');
  if (be.todayTarget === 0) {
    sentence.textContent = 'Chưa có khoản Đi chợ hôm nay và không có phần âm hôm trước.';
  } else if (be.diff < 0) {
    sentence.textContent = `Còn thiếu ${formatMoney(Math.abs(be.diff))} để đạt hòa vốn (nếu kết ngày sẽ cộng dồn sang ngày mai).`;
  } else {
    sentence.textContent = `Đã vượt điểm hòa vốn hôm nay! Lãi ước tính ${formatMoney(be.diff)}.`;
  }

  const badge = document.getElementById('bePercentBadge');
  badge.textContent = `${pct}% mục tiêu`;
  badge.className = `badge ${reached ? 'badge-done' : 'badge-pending'}`;

  const bar = document.getElementById('beProgressBar');
  bar.style.width = `${pct}%`;
  bar.classList.toggle('reached', reached);

  document.getElementById('beRevLabel').textContent = formatMoney(be.todayRevenue);
  document.getElementById('beTargetLabel').textContent = formatMoney(be.todayTarget);
  document.getElementById('beCarryVal').textContent = formatMoney(be.carryOverDeficit);
  document.getElementById('beMarketVal').textContent = formatMoney(be.todayMarketCost);
  document.getElementById('beBaseVal').textContent = formatMoney(be.todayTarget);

  // Thống kê theo khoảng thời gian
  const today = state.today;
  const yesterday = getTodayStr(-1);
  const weekAgo = getTodayStr(-6);

  const inRange = (dateStr) => {
    if (state.statsRange === 'today') return dateStr === today;
    if (state.statsRange === 'yesterday') return dateStr === yesterday;
    if (state.statsRange === '7d') return dateStr >= weekAgo && dateStr <= today;
    return true;
  };

  const rangeBills = state.allBills.filter((b) => b.kitchenStatus !== 'cancelled' && inRange(b.date));
  const rangeMarket = state.marketItems.filter((m) => inRange(m.date));

  let totalRev = 0;
  let cashRev = 0;
  let cashCnt = 0;
  let qrRev = 0;
  let qrCnt = 0;
  let unpaidRev = 0;

  // Khởi tạo đủ 5 hạng mục chính theo yêu cầu
  const itemStats = {
    chao_1: { name: 'Chảo 1', category: 'main', qty: 0, rev: 0 },
    chao_2: { name: 'Chảo 2', category: 'main', qty: 0, rev: 0 },
    chao_3: { name: 'Chảo 3', category: 'main', qty: 0, rev: 0 },
    banh_mi_them: { name: 'Bánh mì thêm', category: 'addon', qty: 0, rev: 0 },
    xiu_mai_them: { name: 'Xíu mại thêm', category: 'addon', qty: 0, rev: 0 }
  };

  let eggOpla = 0;
  let eggChin = 0;

  rangeBills.forEach((b) => {
    const t = Number(b.total) || 0;
    totalRev += t;
    if (b.paymentStatus === 'paid') {
      if (b.paymentMethod === 'qr') {
        qrRev += t;
        qrCnt += 1;
      } else {
        cashRev += t;
        cashCnt += 1;
      }
    } else {
      unpaidRev += t;
    }

    (b.items || []).forEach((it) => {
      const qty = Number(it.qty) || 0;
      const rev = qty * (Number(it.unitPrice) || 0);
      if (!itemStats[it.itemId]) {
        itemStats[it.itemId] = { name: it.name, category: it.category || 'main', qty: 0, rev: 0 };
      }
      itemStats[it.itemId].qty += qty;
      itemStats[it.itemId].rev += rev;

      if (it.eggStyle === 'Ốp la') eggOpla += qty;
      else if (it.eggStyle === 'Chín kỹ') eggChin += qty;
    });
  });

  const marketCost = rangeMarket.reduce((s, m) => s + (Number(m.totalCost) || 0), 0);

  document.getElementById('statTotalRev').textContent = formatMoney(totalRev);
  document.getElementById('statBillCount').textContent = `${rangeBills.length} đơn hàng`;
  document.getElementById('statCashRev').textContent = formatMoney(cashRev);
  document.getElementById('statCashCount').textContent = `${cashCnt} đơn đã thu`;
  document.getElementById('statQrRev').textContent = formatMoney(qrRev);
  document.getElementById('statQrCount').textContent = `${qrCnt} đơn đã thu`;
  document.getElementById('statMarketCost').textContent = formatMoney(marketCost);
  document.getElementById('statUnpaidNote').textContent = `Chưa TT: ${formatMoney(unpaidRev)}`;

  const list = Object.values(itemStats);
  const maxQty = Math.max(1, ...list.map((i) => i.qty));

  document.getElementById('statItemsBreakdown').innerHTML = list
    .map((it) => {
      const w = Math.round((it.qty / maxQty) * 100);
      return `
        <div class="stat-item-row">
          <div class="stat-item-head">
            <span class="stat-item-name">${escapeHtml(it.name)}</span>
            <div class="stat-item-nums">
              <span class="stat-item-qty">${it.qty} phần</span>
              <span class="stat-item-rev">${formatMoney(it.rev)}</span>
            </div>
          </div>
          <div class="stat-bar-track">
            <div class="stat-bar-fill ${it.category === 'addon' ? 'addon' : ''}" style="width:${w}%"></div>
          </div>
        </div>
      `;
    })
    .join('');

  const totalEggs = eggOpla + eggChin;
  const oplaPct = totalEggs ? Math.round((eggOpla / totalEggs) * 100) : 0;
  const chinPct = totalEggs ? 100 - oplaPct : 0;

  document.getElementById('statEggBreakdown').innerHTML = `
    <div style="display:flex;flex-direction:column;gap:14px;">
      <div class="stat-item-row">
        <div class="stat-item-head">
          <span class="stat-item-name" style="display:flex;align-items:center;gap:6px;"><span class="egg-dot opla"></span>Trứng Ốp la</span>
          <span class="mono" style="font-weight:700;">${eggOpla} chảo (${oplaPct}%)</span>
        </div>
        <div class="stat-bar-track">
          <div class="stat-bar-fill" style="width:${oplaPct}%;background:#F59E0B;"></div>
        </div>
      </div>

      <div class="stat-item-row">
        <div class="stat-item-head">
          <span class="stat-item-name" style="display:flex;align-items:center;gap:6px;"><span class="egg-dot chinky"></span>Trứng Chín kỹ</span>
          <span class="mono" style="font-weight:700;">${eggChin} chảo (${chinPct}%)</span>
        </div>
        <div class="stat-bar-track">
          <div class="stat-bar-fill" style="width:${chinPct}%;background:#92400E;"></div>
        </div>
      </div>

      <div class="waterfall-box" style="margin-top:4px;">
        <span class="waterfall-label">Tổng số chảo chính đã bán trong kỳ</span>
        <span class="waterfall-val" style="font-size:1.15rem;">${totalEggs} chảo</span>
      </div>
    </div>
  `;
}

/* ============================================================================
 * VIEW 5: CÀI ĐẶT (ADMIN)
 * ========================================================================== */
function renderSettings() {
  document.getElementById('cfgGasUrl').value = api.getGasUrl();
  document.getElementById('cfgShopName').value = state.config.shop_name || '';
  document.getElementById('cfgShopAddress').value = state.config.shop_address || '';
  document.getElementById('cfgShopPhone').value = state.config.shop_phone || '';
  document.getElementById('cfgQrNote').value = state.config.qr_note || '';
  document.getElementById('cfgUserPin').value = state.config.user_pin || '1111';
  document.getElementById('cfgAdminPin').value = state.config.admin_pin || '9999';

  const qrVal = state.pendingQrDataUrl !== null ? state.pendingQrDataUrl : state.config.qr_image_url || '';
  document.getElementById('cfgQrUrl').value = qrVal.startsWith('data:') ? '' : qrVal;
  renderQrPreviewBox(qrVal);

  document.getElementById('cfgMenuPriceList').innerHTML = state.menu
    .map(
      (m) => `
      <div class="menu-price-row">
        <div>
          <div style="font-weight:700;font-size:0.88rem;">${escapeHtml(m.name)}</div>
          <div style="font-size:0.74rem;color:var(--text-tertiary);">${m.category === 'main' ? 'Món chính' : 'Gọi thêm'}</div>
        </div>
        <input type="number" class="input mono" step="1000" min="0" data-menu-price-id="${m.id}" value="${m.price}" />
      </div>
    `
    )
    .join('');
}

function renderQrPreviewBox(src) {
  const box = document.getElementById('cfgQrPreview');
  if (src) {
    box.innerHTML = `<img src="${escapeHtml(src)}" alt="QR Quán" />`;
  } else {
    box.innerHTML = `
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3z"/><path d="M14 20h7"/></svg>
      <span>Chưa có ảnh QR quán</span>
    `;
  }
}

function compressImageToDataUrl(file, maxSize = 420) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được file ảnh'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File không phải ảnh hợp lệ'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ============================================================================
 * ROLE SWITCH & PIN MODAL
 * ========================================================================== */
function openRoleModal(defaultTarget = null) {
  state.pinTargetRole = defaultTarget || (state.role === 'admin' ? 'user' : 'admin');
  state.pinBuffer = '';
  updateRoleModalUI();
  openModal('roleModal');
}

function updateRoleModalUI() {
  document.querySelectorAll('#roleSelectSegmented [data-target-role]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.targetRole === state.pinTargetRole);
  });

  const isTargetAdmin = state.pinTargetRole === 'admin';
  document.getElementById('pinEntryWrap').style.display = isTargetAdmin ? 'block' : 'none';
  document.getElementById('btnConfirmUserRole').style.display = isTargetAdmin ? 'none' : 'inline-flex';
  document.getElementById('pinHintText').textContent = isTargetAdmin
    ? 'Nhập mã PIN Quản lý (mặc định: 9999)'
    : 'Chế độ Nhân viên: Nhận Order, theo dõi Bill, Tính tiền & Xuất PDF';
  document.getElementById('pinErrorMsg').textContent = '';

  const dots = document.querySelectorAll('#pinDots .pin-dot');
  dots.forEach((d, idx) => d.classList.toggle('filled', idx < state.pinBuffer.length));
}

function handlePinKey(key) {
  const adminPin = String(state.config.admin_pin || '9999');
  if (key === 'clear') {
    state.pinBuffer = '';
  } else if (key === 'back') {
    state.pinBuffer = state.pinBuffer.slice(0, -1);
  } else if (state.pinBuffer.length < adminPin.length) {
    state.pinBuffer += key;
  }

  updateRoleModalUI();

  if (state.pinBuffer.length === adminPin.length) {
    if (state.pinBuffer === adminPin) {
      applyRole('admin');
      closeModal('roleModal');
      showToast('Đã mở quyền Quản lý (Admin)');
    } else {
      document.getElementById('pinErrorMsg').textContent = 'Sai mã PIN, vui lòng thử lại!';
      state.pinBuffer = '';
      setTimeout(() => updateRoleModalUI(), 550);
    }
  }
}

/* ============================================================================
 * MASTER RENDER & EVENT BINDING
 * ========================================================================== */
function renderAll() {
  document.getElementById('headerShopName').textContent = state.config.shop_name || 'Bánh Mì Chảo Quán';
  document.getElementById('orderDateLabel').textContent = `Hôm nay · ${formatDateVN(state.today)}`;

  renderMenu();
  renderCartPanels();
  renderBills();

  if (state.activeView === 'market') renderMarket();
  if (state.activeView === 'analytics') renderAnalytics();
  if (state.activeView === 'settings') renderSettings();
}

function initTheme() {
  const saved = localStorage.getItem('bmc_pos_theme_v1') || 'light';
  setTheme(saved);
}

function setTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('bmc_pos_theme_v1', theme);
  document.getElementById('themeIconSun').style.display = theme === 'dark' ? 'none' : 'block';
  document.getElementById('themeIconMoon').style.display = theme === 'dark' ? 'block' : 'none';
}

function bindEvents() {
  // Navigation
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  // Theme toggle
  document.getElementById('btnThemeToggle').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    setTheme(cur === 'dark' ? 'light' : 'dark');
  });

  // Refresh
  document.getElementById('btnRefresh').addEventListener('click', () => loadData(false));

  // Role modal
  document.getElementById('btnRoleSwitch').addEventListener('click', () => openRoleModal());
  document.querySelectorAll('#roleSelectSegmented [data-target-role]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.pinTargetRole = btn.dataset.targetRole;
      state.pinBuffer = '';
      updateRoleModalUI();
    });
  });
  document.querySelectorAll('#pinPad [data-key]').forEach((btn) => {
    btn.addEventListener('click', () => handlePinKey(btn.dataset.key));
  });
  document.getElementById('btnConfirmUserRole').addEventListener('click', () => {
    applyRole('user');
    closeModal('roleModal');
    showToast('Đang ở chế độ Nhân viên (User)');
  });

  // Modal close buttons & backdrop click
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll('.modal-backdrop').forEach((bd) => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd) bd.classList.remove('open');
    });
  });

  // Table quick select & custom input
  const tableInput = document.getElementById('orderTableInput');
  document.querySelectorAll('#tableQuickChips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('#tableQuickChips .chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.orderTable = chip.dataset.table;
      tableInput.value = state.orderTable;
      renderCartPanels();
    });
  });
  tableInput.addEventListener('input', () => {
    state.orderTable = tableInput.value;
    document.querySelectorAll('#tableQuickChips .chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.table === state.orderTable);
    });
    renderCartPanels();
  });

  // Quick note chips
  const noteInput = document.getElementById('orderNoteInput');
  document.querySelectorAll('#quickNoteChips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const txt = chip.dataset.note;
      const parts = (noteInput.value || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const idx = parts.indexOf(txt);
      if (idx >= 0) {
        parts.splice(idx, 1);
        chip.classList.remove('active');
      } else {
        parts.push(txt);
        chip.classList.add('active');
      }
      noteInput.value = parts.join(', ');
      state.orderNote = noteInput.value;
      renderCartPanels();
    });
  });
  noteInput.addEventListener('input', () => {
    state.orderNote = noteInput.value;
    renderCartPanels();
  });
  document.getElementById('btnClearNote').addEventListener('click', () => {
    noteInput.value = '';
    state.orderNote = '';
    document.querySelectorAll('#quickNoteChips .chip').forEach((c) => c.classList.remove('active'));
    renderCartPanels();
  });

  // Clear cart & Mobile cart sheet open
  document.getElementById('btnClearCartDesktop').addEventListener('click', clearCart);
  document.getElementById('mobileCartBar').addEventListener('click', () => openModal('cartModal'));

  // Delegated click handler for steppers, submit order, bill status & checkout
  document.body.addEventListener('click', async (e) => {
    const stepBtn = e.target.closest('[data-cart-op]');
    if (stepBtn) {
      const delta = stepBtn.dataset.cartOp === 'plus' ? 1 : -1;
      changeCartItem(stepBtn.dataset.item, stepBtn.dataset.egg || '', delta);
      return;
    }

    const submitBtn = e.target.closest('[data-submit-order]');
    if (submitBtn) {
      submitOrder(submitBtn.dataset.submitOrder, submitBtn);
      return;
    }

    const statusBtn = e.target.closest('[data-bill-status]');
    if (statusBtn) {
      handleBillStatusChange(statusBtn.dataset.billStatus, statusBtn.dataset.next);
      return;
    }

    const checkoutBtn = e.target.closest('[data-open-checkout]');
    if (checkoutBtn) {
      openCheckoutModal(checkoutBtn.dataset.openCheckout);
      return;
    }

    const delMktBtn = e.target.closest('[data-del-market]');
    if (delMktBtn) {
      const id = delMktBtn.dataset.delMarket;
      try {
        await api.deleteMarketItem(id);
        await loadData(true);
        renderMarket();
        showToast('Đã xóa khoản đi chợ');
      } catch (err) {
        showToast(`Lỗi xóa: ${err.message}`);
      }
    }
  });

  // Mobile bill status filter
  document.querySelectorAll('#billStatusFilter [data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.billFilter = btn.dataset.filter;
      document.querySelectorAll('#billStatusFilter [data-filter]').forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      renderBills();
    });
  });

  // Market view bindings
  document.getElementById('marketDateInput').addEventListener('change', (e) => {
    state.marketDate = e.target.value || state.today;
    renderMarket();
  });

  document.querySelectorAll('#marketQuickChips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.getElementById('mktName').value = chip.dataset.name;
      document.getElementById('mktUnit').value = chip.dataset.unit;
      document.getElementById('mktQty').focus();
    });
  });

  const mktQty = document.getElementById('mktQty');
  const mktUnitPrice = document.getElementById('mktUnitPrice');
  const mktTotalCost = document.getElementById('mktTotalCost');
  const recalcMarketCost = () => {
    const q = Number(mktQty.value) || 0;
    const up = Number(mktUnitPrice.value) || 0;
    if (q > 0 && up > 0) {
      mktTotalCost.value = Math.round(q * up);
    }
  };
  mktQty.addEventListener('input', recalcMarketCost);
  mktUnitPrice.addEventListener('input', recalcMarketCost);

  document.getElementById('marketForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btnAddMarket');
    btn.classList.add('is-loading');
    try {
      const qty = Number(mktQty.value) || 1;
      const unitPrice = Number(mktUnitPrice.value) || 0;
      const totalCost = Number(mktTotalCost.value) || Math.round(qty * unitPrice);
      if (totalCost <= 0) {
        showToast('Vui lòng nhập thành tiền lớn hơn 0');
        return;
      }

      await api.addMarketItem({
        date: state.marketDate,
        itemName: document.getElementById('mktName').value.trim(),
        qty,
        unit: document.getElementById('mktUnit').value.trim() || 'phần',
        unitPrice,
        totalCost,
        note: document.getElementById('mktNote').value.trim()
      });

      e.target.reset();
      mktQty.value = '1';
      document.getElementById('mktUnit').value = 'kg';
      await loadData(true);
      renderMarket();
      showToast(`Đã lưu đi chợ: ${formatMoney(totalCost)}`);
    } catch (err) {
      showToast(`Lỗi lưu đi chợ: ${err.message}`);
    } finally {
      btn.classList.remove('is-loading');
    }
  });

  // Analytics range tabs
  document.querySelectorAll('#statsRangeTabs [data-range]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.statsRange = btn.dataset.range;
      document.querySelectorAll('#statsRangeTabs [data-range]').forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      renderAnalytics();
    });
  });

  // Settings: GAS connection
  document.getElementById('btnConnectGas').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const url = document.getElementById('cfgGasUrl').value.trim();
    if (!url) {
      showToast('Vui lòng dán đường dẫn Web App URL của Google Apps Script');
      return;
    }
    btn.classList.add('is-loading');
    btn.textContent = 'Đang kiểm tra...';
    try {
      await api.ping(url);
      api.setGasUrl(url);
      await loadData(false);
      showToast('Kết nối Google Sheets thành công!');
    } catch (err) {
      showToast(`Không kết nối được: ${err.message}`);
    } finally {
      btn.classList.remove('is-loading');
      btn.textContent = 'Kiểm tra & Lưu kết nối';
    }
  });

  document.getElementById('btnDisconnectGas').addEventListener('click', async () => {
    api.setGasUrl('');
    document.getElementById('cfgGasUrl').value = '';
    await loadData(false);
    showToast('Đã chuyển sang chế độ Demo (lưu trên thiết bị)');
  });

  document.getElementById('btnResetDemoSample').addEventListener('click', async () => {
    api.resetDemoData(false);
    await loadData(false);
    showToast('Đã nạp lại dữ liệu mẫu Demo');
  });

  document.getElementById('btnClearDemoAll').addEventListener('click', async () => {
    api.resetDemoData(true);
    await loadData(false);
    showToast('Đã xóa sạch đơn hàng & sổ đi chợ Demo');
  });

  // Settings: QR file upload
  document.getElementById('cfgQrFileInput').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 420);
      state.pendingQrDataUrl = dataUrl;
      document.getElementById('cfgQrUrl').value = '';
      renderQrPreviewBox(dataUrl);
      showToast('Đã tải ảnh QR — bấm "Lưu thông tin quán & QR" để áp dụng');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('btnRemoveQr').addEventListener('click', () => {
    state.pendingQrDataUrl = '';
    document.getElementById('cfgQrUrl').value = '';
    renderQrPreviewBox('');
  });

  document.getElementById('btnSaveShopConfig').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.classList.add('is-loading');
    try {
      const urlField = document.getElementById('cfgQrUrl').value.trim();
      let finalQr = state.config.qr_image_url || '';
      if (state.pendingQrDataUrl !== null) {
        finalQr = state.pendingQrDataUrl;
      }
      if (urlField) {
        finalQr = urlField;
      }

      await api.updateConfig({
        shop_name: document.getElementById('cfgShopName').value.trim() || 'Bánh Mì Chảo Quán',
        shop_address: document.getElementById('cfgShopAddress').value.trim(),
        shop_phone: document.getElementById('cfgShopPhone').value.trim(),
        qr_note: document.getElementById('cfgQrNote').value.trim(),
        qr_image_url: finalQr
      });

      state.pendingQrDataUrl = null;
      await loadData(true);
      renderSettings();
      showToast('Đã lưu thông tin quán & mã QR');
    } catch (err) {
      showToast(`Lỗi lưu cấu hình: ${err.message}`);
    } finally {
      btn.classList.remove('is-loading');
    }
  });

  // Settings: Save Menu Prices
  document.getElementById('btnSaveMenuPrices').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.classList.add('is-loading');
    try {
      const updatedMenu = state.menu.map((m) => {
        const input = document.querySelector(`[data-menu-price-id="${m.id}"]`);
        return { ...m, price: input ? Number(input.value) || 0 : m.price };
      });
      await api.updateMenu(updatedMenu);
      await loadData(true);
      showToast('Đã cập nhật bảng giá Menu');
    } catch (err) {
      showToast(`Lỗi cập nhật giá: ${err.message}`);
    } finally {
      btn.classList.remove('is-loading');
    }
  });

  // Settings: Save PINs
  document.getElementById('btnSavePins').addEventListener('click', async () => {
    const uPin = document.getElementById('cfgUserPin').value.trim();
    const aPin = document.getElementById('cfgAdminPin').value.trim();
    if (aPin.length < 4) {
      showToast('Mã PIN Quản lý cần ít nhất 4 chữ số');
      return;
    }
    try {
      await api.updateConfig({ user_pin: uPin || '1111', admin_pin: aPin });
      await loadData(true);
      showToast('Đã cập nhật mã PIN');
    } catch (err) {
      showToast(`Lỗi lưu mã PIN: ${err.message}`);
    }
  });
}

/* ============================================================================
 * BOOTSTRAP
 * ========================================================================== */
initTheme();
bindEvents();

const savedRole = localStorage.getItem('bmc_pos_session_v1');
applyRole(savedRole === 'admin' ? 'admin' : 'user');

loadData(false);
startPolling();
