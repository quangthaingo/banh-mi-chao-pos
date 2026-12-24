import {
  api,
  computeBreakEven,
  formatMoney,
  formatSignedMoney,
  getTodayStr,
  TABLE_LAYOUT,
  DEFAULT_QR_IMAGE
} from './api.js?v=20261223c';
import { exportBillToPdf, printBillReceipt } from './pdf.js';
import { createBillKanban } from './u255-kanban.js?v=20261224a';
import { createAdminNotifier } from './u290-notify.js';
import { createPinCodeInput } from './u406-pin.js';
import { createExpandingSideRail } from './u040-rail.js';
import { createHeaderBreadcrumb } from './u415-breadcrumb.js';
import { formatSolarLunarVN } from './lunar.js';
import { loadCaMauWeather } from './weather.js?v=20261223e';

/* ============================================================================
 * APPLICATION STATE
 * ========================================================================== */
const state = {
  role: 'user',
  activeView: 'tables',
  today: getTodayStr(0),
  marketDate: getTodayStr(0),
  statsRange: 'today',
  billFilter: 'all',
  menu: [],
  config: {},
  bills: [],
  allBills: [],
  marketItems: [],
  breakeven: null,
  cart: [],
  selectedTableId: 'ban_1',
  selectedTableName: 'Bàn 1',
  takeawayCustomerName: '',
  orderNote: '',
  checkoutBillId: null,
  checkoutMethod: 'cash',
  cashReceived: 0,
  pinTargetRole: 'user',
  pinCodeInput: null,
  pendingQrDataUrl: null,
  activeShift: null,
  checklistMandatory: false,
  checklistScrolledToEnd: false,
  syncing: false,
  pendingWrites: 0,
  writeChain: Promise.resolve(),
  idMap: {},
  logs: [],
  logFilterRole: 'all',
  logFilterType: 'all',
  logDateMode: 'today',
  logDateValue: getTodayStr(0),
  logSearch: '',
  logSyncTimer: null,
  kanbanBoard: null,
  adminNotifier: null,
  sideRail: null,
  breadcrumb: null,
  seenBillsSnap: null,
  receivedItemCounts: {},
  receivedSyncTimer: null,
  pollTimer: null,
  shiftTimer: null,
  hasLoadedOnce: false,
  animatedViews: new Set()
};

const VIEW_LABELS = {
  tables: 'Sơ đồ bàn',
  order: 'Nhận Order',
  bills: 'Tình trạng Bill',
  market: 'Sổ Đi Chợ',
  analytics: 'Hòa vốn & Thống kê',
  logs: 'Lịch sử (Log)',
  settings: 'Cài đặt'
};

/* ============================================================================
 * CLIENT DESK 3D SCULPTED METRIC ICONS
 * ========================================================================== */
function sculptIcon(type, uidSuffix = '') {
  const uid = `obj-${type}-${uidSuffix || Math.random().toString(36).slice(2, 6)}`;
  const grad = (name, a, b) =>
    `<linearGradient id="${uid}-${name}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const paint = (name) => `url(#${uid}-${name})`;
  const defs =
    '<defs>' +
    grad('blue', '#a2baff', '#5075eb') +
    grad('paper', '#ffffff', '#e9edf5') +
    grad('orange', '#ffcb9b', '#ed986e') +
    grad('green', '#b9e9d5', '#66b89a') +
    '</defs>';
  let shape = '';
  if (type === 'file') {
    shape = `<g transform="rotate(-12 40 40)"><rect x="22" y="20" width="38" height="47" rx="9" fill="#d3dcee"/><rect x="19" y="15" width="38" height="47" rx="9" fill="${paint('blue')}"/><rect x="26" y="10" width="30" height="41" rx="7" fill="#cbd5ec"/><rect x="23" y="7" width="30" height="41" rx="7" fill="${paint('paper')}"/><path d="M30 20h15M30 28h15M30 36h9" stroke="#bccbeb" stroke-width="3.5" stroke-linecap="round"/></g>`;
  } else if (type === 'bolt') {
    shape = `<g transform="rotate(8 40 40)"><path d="M45 8 23 39q-2 4 3 4h11l-3 21q0 5 4 1l22-30q3-4-2-4H45l5-19q1-6-5-4" transform="translate(2 5)" fill="#cf855e"/><path d="M43 7 21 38q-2 4 3 4h11l-3 21q0 5 4 1l22-30q3-4-2-4H43l5-19q1-6-5-4" fill="${paint('orange')}"/><path d="m42 12-17 25h13" fill="none" stroke="#ffe1b7" stroke-width="2" stroke-linecap="round"/></g>`;
  } else if (type === 'clock') {
    shape = `<g transform="rotate(-13 40 40)"><circle cx="44" cy="43" r="24" fill="#7591cb"/><circle cx="40" cy="37" r="25" fill="${paint('blue')}"/><circle cx="40" cy="37" r="19" fill="${paint('paper')}"/><circle cx="40" cy="37" r="17" fill="#f8faff"/><path d="M40 24v14l9 5" stroke="#8d9bc0" stroke-width="3.5" fill="none" stroke-linecap="round"/><circle cx="40" cy="37" r="2.7" fill="#6889d6"/></g>`;
  } else {
    shape = `<g transform="rotate(-12 40 40)"><rect x="20" y="18" width="44" height="46" rx="14" fill="#64a68e"/><rect x="16" y="12" width="44" height="46" rx="14" fill="${paint('green')}"/><path d="m28 35 7 7 14-15" fill="none" stroke="#519a80" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" transform="translate(1 2)"/><path d="m27 33 7 7 14-15" fill="none" stroke="#f7fff9" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  }
  return `<span class="sculpt-icon" aria-hidden="true"><svg viewBox="0 0 80 80">${defs}<ellipse cx="43" cy="70" rx="21" ry="5" fill="#283e77" opacity=".05"/>${shape}</svg></span>`;
}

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
  if (diffMin < 1) return 'Vừa vào';
  if (diffMin < 60) return `${diffMin} phút`;
  const hrs = Math.floor(diffMin / 60);
  const rem = diffMin % 60;
  return rem ? `${hrs}g ${rem}p` : `${hrs} giờ`;
}

function formatClock(isoStr) {
  if (!isoStr) return '';
  try {
    return new Date(isoStr).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    return '';
  }
}

function formatDateVN(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

function normalizeHHMM(raw, fallback = '06:00') {
  const s = String(raw || '').trim();
  const exact = /^(\d{1,2})[:hH](\d{2})$/.exec(s);
  if (exact) return `${exact[1].padStart(2, '0')}:${exact[2]}`;
  // Google Sheets đôi khi ép "06:00" thành Date năm 1899 lệch múi giờ ("Sat Dec 30 1899 21:06:30 GMT+0706")
  if (s.includes('1899')) return fallback;
  const embedded = /(\d{2}):(\d{2}):\d{2}/.exec(s);
  if (embedded) return `${embedded[1]}:${embedded[2]}`;
  return fallback;
}

function parseHHMM(hhmm, fallbackMin) {
  const norm = normalizeHHMM(hhmm, '');
  const m = /^(\d{1,2}):(\d{2})$/.exec(norm);
  if (!m) return fallbackMin;
  return Number(m[1]) * 60 + Number(m[2]);
}

function getNowMinutes() {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

function getSecondsUntilNextShiftStart(startStr) {
  const now = new Date();
  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const startSec = parseHHMM(startStr, 360) * 60;
  let diff = startSec - nowSec;
  if (diff <= 0) diff += 24 * 3600;
  return diff;
}

function formatCountdownVN(totalSec) {
  const sec = Math.max(1, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const parts = [];
  if (h > 0) parts.push(`${h} giờ`);
  if (m > 0 || h > 0) parts.push(`${String(m).padStart(2, '0')} phút`);
  parts.push(`${String(s).padStart(2, '0')} giây`);
  return parts.join(' ');
}

function isShiftEnforced() {
  const raw = String(state.config.enforce_shift_hours ?? 'on').trim().toLowerCase();
  return raw !== 'false' && raw !== 'off' && raw !== '0';
}

function isWithinShiftHours() {
  if (!isShiftEnforced()) return true;
  const startMin = parseHHMM(state.config.shift_start || '06:00', 360);
  const endMin = parseHHMM(state.config.shift_end || '12:00', 720);
  const nowMin = getNowMinutes();
  return nowMin >= startMin && nowMin < endMin;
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
  setTimeout(() => { if (el.parentNode) el.remove(); }, options.duration || 3800);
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
  ['syncDot', 'syncDotDesktop'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.className = 'sync-dot ' + mode;
  });
  ['syncStatusText', 'syncStatusDesktop'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = label;
  });
}

function closeMobileDrawer() {
  document.body.classList.remove('mobile-nav-open');
}

/* ============================================================================
 * TABLE OCCUPANCY HELPERS
 * ========================================================================== */
function getActiveBillForTable(tableId) {
  if (!tableId || tableId === 'mang_ve') return null;
  const matches = state.bills.filter(
    (b) => b.tableId === tableId && b.kitchenStatus !== 'cancelled' && b.paymentStatus !== 'paid'
  );
  return matches.length ? matches[matches.length - 1] : null;
}

function getOccupiedTableMap() {
  const map = {};
  TABLE_LAYOUT.forEach((t) => {
    const active = getActiveBillForTable(t.id);
    if (active) map[t.id] = active;
  });
  return map;
}

/* ============================================================================
 * STAFF SHIFT GATE (06:00 - 12:00, TỐI ĐA 6 TIẾNG, BẮT BUỘC VÀO CA MỖI NGÀY)
 * ========================================================================== */
const STAFF_MAX_SESSION_MS = 6 * 60 * 60 * 1000; // Phiên làm việc nhân viên tối đa 6 tiếng

function isShiftExpired(shift) {
  if (!shift || shift.checkedOut) return true;
  // Qua ngày mới -> bắt buộc nhấn "Vào Ca" lại
  if (shift.date !== getTodayStr(0)) return true;
  // Quá 6 tiếng kể từ lúc bấm Vào Ca -> tự động hết phiên
  const startMs = shift.checkInAt ? new Date(shift.checkInAt).getTime() : 0;
  if (startMs && Number.isFinite(startMs) && Date.now() - startMs >= STAFF_MAX_SESSION_MS) return true;
  // Ngoài khung giờ 06:00 - 12:00 (sau 12:00 tuyệt đối không thể thao tác)
  if (isShiftEnforced() && !shift.demoBypass && !isWithinShiftHours()) return true;
  return false;
}

function assertStaffShiftActive() {
  if (state.role === 'admin') return true;
  if (!state.activeShift || isShiftExpired(state.activeShift)) {
    ['checkoutModal', 'tableDetailModal', 'cartModal', 'checklistModal'].forEach(closeModal);
    if (state.activeShift) {
      performStaffCheckout('auto_12h');
    } else {
      updateShiftGateUI();
      showToast('Đã hết ca làm việc (06:00–12:00). Vui lòng đăng nhập lại vào ngày hôm sau lúc 06:00!', { duration: 5500 });
    }
    return false;
  }
  return true;
}

function loadSavedShift() {
  const saved = api.getSavedShift();
  if (saved && !isShiftExpired(saved)) {
    state.activeShift = saved;
  } else {
    state.activeShift = null;
    if (saved) api.saveShiftLocal(null);
  }
}

function updateShiftGateUI() {
  const gate = document.getElementById('shiftGateModal');
  const checkoutChip = document.getElementById('btnStaffCheckout');
  const clockEl = document.getElementById('shiftGateClock');
  const statusPill = document.getElementById('shiftGateStatusPill');
  const btnCheckIn = document.getElementById('btnShiftCheckIn');
  const bypassWrap = document.getElementById('shiftDemoBypassWrap');

  const now = new Date();
  if (clockEl) {
    clockEl.textContent = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  const startStr = normalizeHHMM(state.config.shift_start, '06:00');
  const endStr = normalizeHHMM(state.config.shift_end, '12:00');
  const briefShift = document.getElementById('briefShiftPill');
  if (briefShift) briefShift.textContent = `${startStr} – ${endStr}`;

  if (state.role === 'admin') {
    gate.classList.remove('open');
    checkoutChip.style.display = 'none';
    return;
  }

  if (state.activeShift) {
    if (isShiftExpired(state.activeShift)) {
      performStaffCheckout('auto_12h');
      return;
    }

    gate.classList.remove('open');
    checkoutChip.style.display = 'inline-flex';
    document.getElementById('shiftClockBadge').textContent = `Vào ${formatClock(state.activeShift.checkInAt)}`;
    return;
  }

  checkoutChip.style.display = 'none';
  gate.classList.add('open');

  const allowed = isWithinShiftHours();
  btnCheckIn.textContent = 'Vào Ca';
  if (allowed) {
    statusPill.innerHTML = `<span class="badge badge-done">Sẵn sàng vào ca (${startStr} – ${endStr})</span>`;
    btnCheckIn.disabled = false;
    bypassWrap.style.display = 'none';
  } else {
    const remainSec = getSecondsUntilNextShiftStart(startStr);
    const isAfterNoon = getNowMinutes() >= parseHHMM(endStr, 720);
    statusPill.innerHTML = `<span class="badge badge-danger">${
      isAfterNoon ? `Hết ca hôm nay · Mở lại ngày mai sau ${formatCountdownVN(remainSec)}` : `Đăng nhập lại sau ${formatCountdownVN(remainSec)}`
    }</span>`;
    btnCheckIn.disabled = true;
    bypassWrap.style.display = 'none';
  }
}

async function beginStaffCheckIn(demoBypass = false) {
  if (isShiftEnforced() && !isWithinShiftHours()) {
    updateShiftGateUI();
    showToast('Ngoài khung giờ ca (06:00–12:00). Vui lòng đăng nhập lại vào ngày hôm sau lúc 06:00!', { duration: 5500 });
    return;
  }
  const staffName = (document.getElementById('staffNameInput').value || '').trim() || 'Nhân viên phục vụ';
  state.activeShift = {
    shiftId: 'SH-' + Date.now(),
    date: getTodayStr(0),
    staffName,
    checkInAt: new Date().toISOString(),
    checklistAckAt: '',
    demoBypass: false,
    checkedOut: false
  };
  document.getElementById('shiftGateModal').classList.remove('open');
  openChecklistModal(true);
}

async function performStaffCheckout(type = 'manual') {
  const prev = state.activeShift;
  state.activeShift = null;
  api.saveShiftLocal(null);

  if (prev) {
    logActivity(
      'shift',
      type === 'auto_12h' ? 'Tự động Checkout kết thúc ca' : 'Ra ca (Checkout)',
      `Vào ca lúc ${formatClock(prev.checkInAt)} · Kết thúc lúc ${formatClock(new Date().toISOString())}`,
      { role: 'staff', actor: prev.staffName || 'Nhân viên phục vụ' }
    );
    try {
      await api.staffCheckOut({ shiftId: prev.shiftId, checkOutAt: new Date().toISOString(), checkOutType: type });
    } catch (e) {}
  }

  ['checkoutModal', 'tableDetailModal', 'cartModal', 'checklistModal'].forEach(closeModal);
  updateShiftGateUI();

  if (type === 'auto_12h') {
    showToast(`Đã hết ca làm việc (${normalizeHHMM(state.config.shift_start, '06:00')}–${normalizeHHMM(state.config.shift_end, '12:00')}) — Vui lòng đăng nhập lại vào ngày hôm sau!`, { duration: 6000 });
  } else {
    showToast('Đã Checkout kết thúc ca bán. Cảm ơn bạn!');
  }
}

async function performLogout() {
  closeMobileDrawer();
  if (state.role === 'admin') {
    if (!confirm('Bạn có chắc muốn đăng xuất khỏi quyền Quản lý (Admin)?')) return;
    logActivity('auth', 'Đăng xuất quyền Quản lý (Admin)', 'Thoát phiên Quản lý về màn hình đăng nhập ca', { role: 'admin', actor: 'Quản lý' });
    state.activeShift = null;
    api.saveShiftLocal(null);
    applyRole('user');
    showToast('Đã đăng xuất khỏi quyền Quản lý');
    return;
  }

  if (state.activeShift) {
    if (!confirm('Bạn có chắc muốn đăng xuất & kết thúc ca bán hiện tại?')) return;
    await performStaffCheckout('manual');
  } else {
    updateShiftGateUI();
  }
}

const DEFAULT_CHECKLIST = {
  subtitle: 'Ốp La Chảo 27 · Vị trí: Nhân viên phục vụ (06:00 – 10:40)',
  groups: [
    {
      title: '1. Trước giờ bán – Chuẩn bị',
      items: [
        'Lau sạch toàn bộ mặt bàn bằng cồn, đảm bảo vệ sinh trước khi đón khách.',
        'Kiểm tra đầy đủ bộ gia vị (tương, nước tương, tương ớt…) và nước uống trên từng bàn.',
        'Kiểm tra bàn ghế, đảm bảo sạch sẽ, ngay ngắn và đúng vị trí.'
      ],
      warning: ''
    },
    {
      title: '2. Trong giờ bán – Phục vụ khách hàng',
      items: [
        'Chủ động quan sát và chào đón khách ngay khi khách đến quán.',
        'Hướng dẫn khách vị trí đậu xe và sắp xếp chỗ ngồi phù hợp.',
        'Tiếp nhận order chính xác trên ứng dụng (chọn đúng bàn, món và độ chín trứng) để bộ phận bếp xử lý ngay.',
        'Kiểm tra bộ gia vị trên bàn trước khi phục vụ món.',
        'Chuẩn bị rau và bánh mì đúng định lượng, theo tiêu chuẩn đã được đào tạo.',
        'Kiểm tra món ăn trước khi mang ra: đúng món, đúng số lượng, hình thức trình bày và chất lượng.',
        'Phục vụ món đúng bàn, đảm bảo thái độ lịch sự và nhanh chóng.'
      ],
      warning: 'Lưu ý: Nhân viên phải luôn trong tầm quan sát khách ra vào. Nghiêm cấm lơ là việc riêng để khách vào quán mà không được đón tiếp. Vi phạm phải chịu trách nhiệm.'
    },
    {
      title: '3. Sau khi khách dùng bữa – Thanh toán',
      items: [
        'Đối chiếu món khách đã sử dụng với order trước khi tiến hành thanh toán.',
        'Kiểm tra chính xác tổng số tiền cần thu.',
        'Cảm ơn khách sau khi hoàn tất thanh toán.',
        'Nhanh chóng lau dọn bàn để tiếp tục đón khách hàng tiếp theo.'
      ],
      warning: 'Lưu ý: Đối với thanh toán chuyển khoản bắt buộc kiểm tra giao dịch thành công và xác nhận đúng số tiền trên hóa đơn. Không tự ý nhận khoản chuyển dư hoặc xử lý tiền thừa khi chưa có xác nhận.'
    },
    {
      title: '4. Kết thúc ca bán – Vệ sinh và kiểm kê',
      items: [
        '10:15 bắt đầu thu dọn từ từ các vật dụng không còn sử dụng, không ảnh hưởng đến việc phục vụ khách còn lại.',
        'Vệ sinh và sắp xếp các khu vực đã ngừng sử dụng.',
        'Kiểm đếm lại toàn bộ số lượng chảo, đối chiếu với số lượng bàn giao đầu ca (10:40 hoàn tất đóng ca).',
        'Vệ sinh toàn bộ khu vực phục vụ.',
        'Sắp xếp bàn ghế, dụng cụ và vật dụng về đúng vị trí.',
        'Kiểm tra tổng thể, đảm bảo quán sạch sẽ, gọn gàng trước khi kết thúc ca.'
      ],
      warning: ''
    }
  ]
};

function getChecklistConfig() {
  try {
    if (state.config && state.config.checklist_json) {
      const parsed = JSON.parse(state.config.checklist_json);
      if (parsed && Array.isArray(parsed.groups) && parsed.groups.length > 0) {
        return parsed;
      }
    }
  } catch (e) {}
  return JSON.parse(JSON.stringify(DEFAULT_CHECKLIST));
}

function getChecklistTicksKey() {
  return `bmc_pos_checklist_ticks_${getTodayStr(0)}`;
}

function loadChecklistTicks() {
  try {
    const raw = localStorage.getItem(getChecklistTicksKey());
    return new Set(raw ? JSON.parse(raw) : []);
  } catch (e) {
    return new Set();
  }
}

function saveChecklistTicks(tickSet) {
  localStorage.setItem(getChecklistTicksKey(), JSON.stringify(Array.from(tickSet)));
}

function renderChecklistModalBody() {
  const cfg = getChecklistConfig();
  const ticks = loadChecklistTicks();

  const subEl = document.getElementById('checklistModalSubtitle');
  if (subEl) subEl.textContent = cfg.subtitle || DEFAULT_CHECKLIST.subtitle;

  let totalItems = 0;
  let checkedItems = 0;

  const groupsHtml = (cfg.groups || [])
    .map((grp, gIdx) => {
      const itemsHtml = (grp.items || [])
        .map((txt, iIdx) => {
          const key = `${gIdx}::${iIdx}`;
          const isChecked = ticks.has(key);
          totalItems += 1;
          if (isChecked) checkedItems += 1;
          return `
            <li>
              <button type="button" class="checklist-item-btn ${isChecked ? 'checked' : ''}" data-toggle-check="${key}" aria-pressed="${isChecked}">
                <span class="checklist-checkbox">${isChecked ? '✓' : ''}</span>
                <span class="checklist-item-text">${escapeHtml(txt)}</span>
              </button>
            </li>
          `;
        })
        .join('');

      return `
        <section class="checklist-section">
          <h4 class="checklist-section-title">${escapeHtml(grp.title)}</h4>
          <ul class="checklist-ul">${itemsHtml}</ul>
          ${grp.warning ? `<div class="checklist-warning">${escapeHtml(grp.warning)}</div>` : ''}
        </section>
      `;
    })
    .join('');

  const principlesHtml = `
    <section class="checklist-section">
      <h4 class="checklist-section-title">04 Nguyên tắc luôn luôn của Ốp La Chảo 27</h4>
      <div class="principles-grid">
        <div class="principle-item"><strong>1. LUÔN LUÔN THẤU HIỂU</strong>Đặt mình vào vị trí khách hàng để suy nghĩ và hành động.</div>
        <div class="principle-item"><strong>2. LUÔN LUÔN BIẾT ƠN</strong>Luôn cảm ơn khi được khách hàng ủng hộ, luôn xin lỗi khi phục vụ chưa tốt.</div>
        <div class="principle-item"><strong>3. LUÔN LUÔN TẬN TÂM</strong>Giữ thái độ vui vẻ, nhiệt tình và chủ động trong mọi tình huống.</div>
        <div class="principle-item"><strong>4. LUÔN LUÔN CHUẨN XÁC</strong>Phục vụ <strong>nhanh chóng</strong>, thao tác chính xác, không để khách hàng phải chờ đợi vì sự chậm trễ của mình.</div>
      </div>
      <p style="margin-top:6px;font-size:0.8rem;font-style:italic;color:var(--text-secondary);">
        <strong>Yêu cầu:</strong> Nhân viên phải hoàn thành đầy đủ checklist và chịu trách nhiệm đối với các hạng mục được phân công.
      </p>
    </section>
    <div class="checklist-signoff">
      <div>Cà Mau · Người làm quy tắc · Chủ quán</div>
      <div style="font-weight:800;color:var(--text-primary);margin-top:2px;">HUỲNH TRUNG NGHĨA</div>
    </div>
  `;

  document.getElementById('checklistScrollBody').innerHTML = groupsHtml + principlesHtml;

  const countText = document.getElementById('checklistCheckedCountText');
  if (countText) {
    countText.textContent = `Đã tick hoàn thành: ${checkedItems} / ${totalItems} đầu việc`;
  }

  return { totalItems, checkedItems };
}

function openChecklistModal(mandatory = false) {
  state.checklistMandatory = mandatory;
  state.checklistScrolledToEnd = !mandatory;
  document.getElementById('btnCloseChecklistHeader').style.display = mandatory ? 'none' : 'inline-flex';
  renderChecklistModalBody();
  const scrollBody = document.getElementById('checklistScrollBody');
  scrollBody.scrollTop = 0;
  updateChecklistScrollState();
  openModal('checklistModal');
}

function updateChecklistScrollState() {
  const el = document.getElementById('checklistScrollBody');
  const btn = document.getElementById('btnAckChecklist');
  const bar = document.getElementById('checklistProgressBar');
  const pctEl = document.getElementById('checklistProgressPct');
  const labelEl = document.getElementById('checklistProgressLabel');

  const cfg = getChecklistConfig();
  const ticks = loadChecklistTicks();
  let totalItems = 0;
  let checkedItems = 0;
  (cfg.groups || []).forEach((g, gi) => {
    (g.items || []).forEach((_, ii) => {
      totalItems += 1;
      if (ticks.has(`${gi}::${ii}`)) checkedItems += 1;
    });
  });

  if (state.checklistMandatory) {
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    const pct = Math.round(Math.min(1, Math.max(0, el.scrollTop / maxScroll)) * 100);
    if (pct >= 96 || el.scrollHeight <= el.clientHeight + 8) state.checklistScrolledToEnd = true;

    const displayPct = state.checklistScrolledToEnd ? 100 : pct;
    bar.style.width = `${displayPct}%`;
    bar.classList.toggle('reached', state.checklistScrolledToEnd);
    pctEl.textContent = `${displayPct}%`;

    if (state.checklistScrolledToEnd) {
      labelEl.textContent = 'Bạn đã đọc hết quy trình (có thể tick các việc đã làm)';
      btn.disabled = false;
      btn.textContent = '✓ Đã rõ — Bắt đầu ca bán';
    } else {
      labelEl.textContent = 'Vui lòng kéo từ trên xuống đọc hết quy trình';
      btn.disabled = true;
      btn.textContent = `Kéo xuống cuối để đọc hết (${displayPct}%)`;
    }
  } else {
    const checkPct = totalItems > 0 ? Math.round((checkedItems / totalItems) * 100) : 0;
    bar.style.width = `${checkPct}%`;
    bar.classList.toggle('reached', checkPct === 100 && totalItems > 0);
    pctEl.textContent = `${checkPct}%`;
    labelEl.textContent = checkPct === 100 && totalItems > 0
      ? 'Tuyệt vời! Bạn đã hoàn thành toàn bộ checklist ca bán'
      : 'Chạm từng ô vuông để đánh dấu việc đã thực hiện';
    btn.disabled = false;
    btn.textContent = `✓ Đã rõ (${checkedItems}/${totalItems} việc)`;
  }
}

async function acknowledgeChecklist() {
  if (!state.checklistScrolledToEnd) return;
  const nowIso = new Date().toISOString();

  if (state.checklistMandatory && state.activeShift) {
    state.activeShift.checklistAckAt = nowIso;
    api.saveShiftLocal(state.activeShift);
    try {
      await api.staffCheckIn({
        id: state.activeShift.shiftId,
        date: state.activeShift.date,
        staffName: state.activeShift.staffName,
        checkInAt: state.activeShift.checkInAt,
        checklistAckAt: nowIso
      });
    } catch (e) {}
    logActivity(
      'shift',
      'Vào ca & xác nhận Checklist',
      `Bắt đầu ca lúc ${formatClock(state.activeShift.checkInAt)} · Đã đọc hết quy trình`,
      { role: 'staff', actor: state.activeShift.staffName || 'Nhân viên phục vụ' }
    );
    showToast(`Chào ${state.activeShift.staffName}! Chúc một ca bán thật tốt.`);
  }

  state.checklistMandatory = false;
  closeModal('checklistModal');
  updateShiftGateUI();
}

function startShiftClockLoop() {
  if (state.shiftTimer) clearInterval(state.shiftTimer);
  state.shiftTimer = setInterval(updateShiftGateUI, 1000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) updateShiftGateUI();
  });
  window.addEventListener('focus', () => updateShiftGateUI());
}

/* ============================================================================
 * DATA LOADING & SYNC
 * ========================================================================== */
async function loadData(silent = false) {
  if (state.syncing) return;
  state.syncing = true;
  const btnRefresh = document.getElementById('btnRefresh');
  if (!silent && btnRefresh) btnRefresh.classList.add('spinning');
  if (api.isLive() && !state.pendingWrites) setSyncIndicator('syncing', 'Đang đồng bộ Sheet...');

  try {
    state.today = getTodayStr(0);
    const data = await api.bootstrap(state.today);
    // Nếu trong lúc tải có thao tác mới đang ghi nền → bỏ kết quả cũ để không ghi đè giao diện
    if (state.pendingWrites > 0) return;
    state.menu = data.menu || [];
    state.config = data.config || {};
    if (!state.config.qr_image_url || String(state.config.qr_image_url).startsWith('assets/shop-qr.jpg')) {
      state.config.qr_image_url = DEFAULT_QR_IMAGE;
    }
    state.bills = (data.bills || []).sort((a, b) => a.queueNo - b.queueNo);
    detectAndNotifyNewOrders(state.bills);
    state.allBills = data.allBills || state.bills;
    state.marketItems = data.marketItems || data.todayMarket || [];
    state.breakeven = data.breakeven || computeBreakEven(state.allBills, state.marketItems, state.today);
    mergeLogsFromServer(state.config.activity_logs_json);
    mergeReceivedCountsFromServer(state.config.received_items_json);

    if (api.isLive()) setSyncIndicator('live', 'Google Sheets');
    else setSyncIndicator('demo', 'Chế độ Demo');

    state.hasLoadedOnce = true;
    renderAll(silent);
    updateShiftGateUI();
  } catch (err) {
    console.error(err);
    setSyncIndicator('error', 'Lỗi kết nối Sheet');
    if (!silent) showToast(`Không tải được dữ liệu: ${err.message}`);
  } finally {
    state.syncing = false;
    if (btnRefresh) btnRefresh.classList.remove('spinning');
  }
}

/* ============================================================================
 * PER-ITEM KITCHEN STATE TRACKER (PHÂN BIỆT MÓN ĐÃ LÀM / MỚI GỌI THÊM)
 * ========================================================================== */
const RECEIVED_ITEMS_KEY = 'bmc_pos_received_items_v1';

function loadLocalReceivedCounts() {
  try {
    const raw = localStorage.getItem(RECEIVED_ITEMS_KEY);
    const obj = raw ? JSON.parse(raw) : {};
    return obj && typeof obj === 'object' ? obj : {};
  } catch (e) {
    return {};
  }
}

function saveLocalReceivedCounts(mapObj) {
  try {
    localStorage.setItem(RECEIVED_ITEMS_KEY, JSON.stringify(mapObj || {}));
  } catch (e) {}
}

function mergeReceivedCountsFromServer(rawJson) {
  let serverObj = {};
  if (rawJson) {
    try {
      const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
      if (parsed && typeof parsed === 'object') serverObj = parsed;
    } catch (e) {}
  }
  const merged = { ...loadLocalReceivedCounts(), ...state.receivedItemCounts, ...serverObj };
  // Chỉ giữ các bill hôm nay để dữ liệu nhẹ
  const todayIds = new Set((state.bills || []).map((b) => b.id));
  const pruned = {};
  Object.keys(merged).forEach((k) => {
    if (!todayIds.size || todayIds.has(k)) pruned[k] = Number(merged[k]) || 0;
  });
  state.receivedItemCounts = pruned;
  saveLocalReceivedCounts(pruned);
}

function setReceivedItemCount(billId, count) {
  const id = resolveBillId(billId);
  state.receivedItemCounts[id] = Math.max(0, Number(count) || 0);
  if (id !== billId) state.receivedItemCounts[billId] = state.receivedItemCounts[id];
  saveLocalReceivedCounts(state.receivedItemCounts);

  if (state.receivedSyncTimer) clearTimeout(state.receivedSyncTimer);
  state.receivedSyncTimer = setTimeout(() => {
    state.receivedSyncTimer = null;
    const payload = JSON.stringify(state.receivedItemCounts);
    if (state.config) state.config.received_items_json = payload;
    queueWrite(() => api.updateConfig({ received_items_json: payload }), () => {});
  }, 400);
}

function getReceivedItemCount(bill) {
  const items = bill.items || [];
  if (bill.paymentStatus === 'paid' || bill.kitchenStatus !== 'pending') return items.length;
  const resolvedId = resolveBillId(bill.id);
  const stored = state.receivedItemCounts[resolvedId] ?? state.receivedItemCounts[bill.id];
  if (stored !== undefined) return Math.min(items.length, Math.max(0, Number(stored) || 0));
  // Dự phòng: nếu bill có món gọi thêm (isAddonOrder), các món trước đó được xem là đã nhận làm
  const firstAddonIdx = items.findIndex((it) => it.isAddonOrder);
  if (firstAddonIdx > 0) return firstAddonIdx;
  return 0;
}

function detectAndNotifyNewOrders(bills) {
  const nextSnap = new Map();
  (bills || []).forEach((b) => {
    nextSnap.set(b.id, (b.items || []).length);
  });

  if (!state.seenBillsSnap) {
    state.seenBillsSnap = nextSnap;
    return;
  }

  if (state.role === 'admin' && state.adminNotifier) {
    for (const b of bills || []) {
      const q = String(b.queueNo).padStart(2, '0');
      const prevCount = state.seenBillsSnap.get(b.id);
      if (prevCount === undefined) {
        const isTakeaway = b.tableId === 'mang_ve';
        const summary = (b.items || []).slice(0, 3).map((it) => `${it.qty}× ${it.name}`).join(', ');
        state.adminNotifier.notifyOrder({
          kind: isTakeaway ? 'takeaway' : 'new_order',
          title: isTakeaway ? `Đơn Mang về mới · #${q}` : `Đơn mới · ${b.tableName} (#${q})`,
          detail: `${summary} · ${formatMoney(b.total)}`
        });
        break;
      } else if ((b.items || []).length > prevCount) {
        const added = (b.items || []).slice(prevCount).map((it) => `${it.qty}× ${it.name}`).join(', ');
        state.adminNotifier.notifyOrder({
          kind: 'addon',
          title: `Gọi thêm món · ${b.tableName} (#${q})`,
          detail: `+ ${added} · Tổng ${formatMoney(b.total)}`
        });
        break;
      }
    }
  }

  state.seenBillsSnap = nextSnap;
}

/* ============================================================================
 * ACTIVITY LOG ENGINE (SYNCED VIA GOOGLE SHEETS CONFIG + LOCALSTORAGE)
 * ========================================================================== */
const LOG_STORAGE_KEY = 'bmc_pos_logs_v1';
const LOG_MAX_ITEMS = 160;
const LOG_MAX_CHARS = 42000; // Dưới giới hạn 50.000 ký tự / ô của Google Sheets

const LOG_TYPE_META = {
  order:    { label: 'Order',      icon: '✎' },
  payment:  { label: 'Thanh toán', icon: '₫' },
  kitchen:  { label: 'Bếp',        icon: '🍳' },
  shift:    { label: 'Ca làm',     icon: '⏱' },
  market:   { label: 'Đi chợ',     icon: '🛒' },
  settings: { label: 'Cài đặt',    icon: '⚙' },
  auth:     { label: 'Quyền',      icon: '🔑' }
};

function loadLocalLogs() {
  try {
    const raw = localStorage.getItem(LOG_STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function saveLocalLogs(list) {
  try {
    const persistable = (list || []).filter((x) => x && !String(x.id || '').startsWith('AUTO-'));
    localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(persistable.slice(0, LOG_MAX_ITEMS)));
  } catch (e) {}
}

function dedupeAndSortLogs(lists) {
  const byId = new Map();
  lists.forEach((arr) => {
    if (!Array.isArray(arr)) return;
    arr.forEach((item) => {
      if (item && item.id && item.ts) byId.set(item.id, item);
    });
  });
  return Array.from(byId.values())
    .sort((a, b) => String(b.ts).localeCompare(String(a.ts)))
    .slice(0, LOG_MAX_ITEMS);
}

function serializeLogsSafely(list) {
  const clean = (list || []).filter((x) => x && !String(x.id || '').startsWith('AUTO-')).slice(0, LOG_MAX_ITEMS);
  while (clean.length > 1) {
    const json = JSON.stringify(clean);
    if (json.length <= LOG_MAX_CHARS) return json;
    clean.pop();
  }
  return JSON.stringify(clean);
}

function buildBillDerivedLogs(bills, existingLogs) {
  const explicitKeys = new Set();
  (existingLogs || []).forEach((l) => {
    if (!l || String(l.id || '').startsWith('AUTO-')) return;
    const m = String(l.detail || '').match(/Bill #(\d+)/i);
    if (m && l.date) {
      explicitKeys.add(`${l.date}|${Number(m[1])}|${l.type}`);
    }
  });

  const derived = [];
  (bills || []).forEach((b) => {
    if (!b || !b.id || !b.date) return;
    const actor = b.createdBy || 'Nhân viên phục vụ';
    const isAdminActor = /quản lý|admin/i.test(actor);
    const role = isAdminActor ? 'admin' : 'staff';
    const qNo = Number(b.queueNo) || 0;
    const qPad = String(qNo).padStart(2, '0');
    const itemsSummary = (b.items || [])
      .map((it) => `${it.qty}× ${it.name}${it.eggStyle ? ` (${it.eggStyle})` : ''}`)
      .join(', ');

    const orderKey = `${b.date}|${qNo}|order`;
    if (!explicitKeys.has(orderKey) && (b.createdAt || b.checkInAt)) {
      derived.push({
        id: `AUTO-ORD-${b.id}`,
        ts: b.createdAt || b.checkInAt,
        date: b.date,
        role,
        actor,
        type: 'order',
        action: b.kitchenStatus === 'cancelled' ? 'Đơn đã hủy' : 'Tạo đơn mới',
        detail: `${b.tableName || 'Bàn'} · Bill #${qPad}${itemsSummary ? ` · ${itemsSummary}` : ''} · ${formatMoney(b.total)}`.slice(0, 180)
      });
    }

    const payKey = `${b.date}|${qNo}|payment`;
    if (b.paymentStatus === 'paid' && !explicitKeys.has(payKey) && (b.checkOutAt || b.updatedAt || b.createdAt)) {
      const methodLabel = b.paymentMethod === 'qr' ? 'Chuyển khoản QR' : 'Tiền mặt';
      derived.push({
        id: `AUTO-PAY-${b.id}`,
        ts: b.checkOutAt || b.updatedAt || b.createdAt,
        date: b.date,
        role,
        actor,
        type: 'payment',
        action: 'Thu tiền & Check-out',
        detail: `${b.tableName || 'Bàn'} · Bill #${qPad} · ${formatMoney(b.total)} · ${methodLabel}${b.serviceDurationMin ? ` · Phục vụ ${b.serviceDurationMin} phút` : ''}`.slice(0, 180)
      });
    }
  });

  return derived;
}

function mergeLogsFromServer(rawJson) {
  let serverArr = [];
  if (rawJson) {
    try {
      const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
      if (Array.isArray(parsed)) serverArr = parsed;
    } catch (e) {}
  }
  const merged = dedupeAndSortLogs([serverArr, state.logs, loadLocalLogs()]);
  state.logs = merged;
  saveLocalLogs(merged);
}

function scheduleLogSync() {
  if (state.logSyncTimer) clearTimeout(state.logSyncTimer);
  state.logSyncTimer = setTimeout(() => {
    state.logSyncTimer = null;
    const payloadJson = serializeLogsSafely(state.logs);
    if (state.config) state.config.activity_logs_json = payloadJson;
    queueWrite(
      () => api.updateConfig({ activity_logs_json: payloadJson }),
      () => {} // Lỗi mạng vẫn giữ nguyên log trong localStorage
    );
  }, 450);
}

function logActivity(type, action, detail = '', override = {}) {
  const now = new Date();
  const role = override.role || (state.role === 'admin' ? 'admin' : 'staff');
  const actor = override.actor || (role === 'admin' ? 'Quản lý' : state.activeShift?.staffName || 'Nhân viên phục vụ');
  const entry = {
    id: `LG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ts: now.toISOString(),
    date: getTodayStr(0),
    role,
    actor,
    type: LOG_TYPE_META[type] ? type : 'settings',
    action: String(action || '').slice(0, 80),
    detail: String(detail || '').slice(0, 180)
  };
  state.logs = dedupeAndSortLogs([[entry], state.logs, loadLocalLogs()]);
  saveLocalLogs(state.logs);
  if (state.activeView === 'logs') renderLogs();
  scheduleLogSync();
}

function getAllCombinedLogs() {
  const derived = buildBillDerivedLogs(state.allBills || state.bills, state.logs);
  const byId = new Map();
  [...state.logs, ...derived].forEach((item) => {
    if (item && item.id && item.ts) byId.set(item.id, item);
  });
  return Array.from(byId.values()).sort((a, b) => String(b.ts).localeCompare(String(a.ts)));
}

function getFilteredLogs() {
  const q = (state.logSearch || '').trim().toLowerCase();
  const targetDate = state.logDateMode === 'today' ? state.today : state.logDateMode === 'pick' ? state.logDateValue : '';
  return getAllCombinedLogs().filter((item) => {
    if (state.logFilterRole !== 'all' && item.role !== state.logFilterRole) return false;
    if (state.logFilterType !== 'all' && item.type !== state.logFilterType) return false;
    if (targetDate && item.date !== targetDate) return false;
    if (q) {
      const hay = `${item.action || ''} ${item.detail || ''} ${item.actor || ''} ${LOG_TYPE_META[item.type]?.label || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderLogs() {
  const kpiEl = document.getElementById('logsKpiGrid');
  const listEl = document.getElementById('logsTimelineList');
  const datePicker = document.getElementById('logDatePicker');
  if (!kpiEl || !listEl) return;

  if (datePicker && !datePicker.value) datePicker.value = state.logDateValue || state.today;

  const filtered = getFilteredLogs();
  const staffCount = filtered.filter((l) => l.role === 'staff').length;
  const adminCount = filtered.filter((l) => l.role === 'admin').length;

  kpiEl.innerHTML = `
    <div class="card log-kpi-card">
      <span class="log-kpi-label">Tổng thao tác</span>
      <span class="log-kpi-val">${filtered.length}</span>
    </div>
    <div class="card log-kpi-card">
      <span class="log-kpi-label">Nhân viên</span>
      <span class="log-kpi-val staff">${staffCount}</span>
    </div>
    <div class="card log-kpi-card">
      <span class="log-kpi-label">Quản lý (Admin)</span>
      <span class="log-kpi-val admin">${adminCount}</span>
    </div>
  `;

  if (!filtered.length) {
    listEl.innerHTML = `
      <div class="card empty-state">
        <div class="empty-state-title">Chưa có lịch sử thao tác nào khớp bộ lọc</div>
        <div class="empty-state-desc">Mọi thao tác order, thanh toán, đổi trạng thái bếp, đi chợ, ca làm và cài đặt sẽ tự động ghi lại tại đây.</div>
      </div>
    `;
    return;
  }

  // Group by date
  const groups = new Map();
  filtered.forEach((item) => {
    const d = item.date || (item.ts ? item.ts.slice(0, 10) : state.today);
    if (!groups.has(d)) groups.set(d, []);
    groups.get(d).push(item);
  });

  const yesterday = getTodayStr(-1);
  const formatDateHeading = (d) => {
    if (d === state.today) return `Hôm nay · ${formatDateVN(d)}`;
    if (d === yesterday) return `Hôm qua · ${formatDateVN(d)}`;
    return formatDateVN(d);
  };

  listEl.innerHTML = Array.from(groups.entries())
    .map(([dateStr, items]) => {
      const rowsHtml = items
        .map((it) => {
          const meta = LOG_TYPE_META[it.type] || LOG_TYPE_META.settings;
          const isAdmin = it.role === 'admin';
          const timeStr = it.ts
            ? new Date(it.ts).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
            : '';
          return `
            <div class="log-row">
              <div class="log-type-icon ${escapeHtml(it.type)}" title="${escapeHtml(meta.label)}">${meta.icon}</div>
              <div class="log-main">
                <div class="log-title-line">
                  <span class="log-action-text">${escapeHtml(it.action)}</span>
                  <span class="log-role-pill ${isAdmin ? 'admin' : 'staff'}">${isAdmin ? 'Quản lý' : 'Nhân viên'}</span>
                  <span class="log-actor-name">${escapeHtml(it.actor || '')}</span>
                </div>
                ${it.detail ? `<div class="log-detail-text">${escapeHtml(it.detail)}</div>` : ''}
              </div>
              <div class="log-time-col">${timeStr}</div>
            </div>
          `;
        })
        .join('');

      return `
        <div class="log-date-group">
          <div class="log-date-header">
            <span>${formatDateHeading(dateStr)}</span>
            <span>${items.length} thao tác</span>
          </div>
          <div class="card log-group-card">${rowsHtml}</div>
        </div>
      `;
    })
    .join('');
}

function exportLogsCsv() {
  const rows = getFilteredLogs();
  if (!rows.length) {
    showToast('Không có dòng log nào để xuất');
    return;
  }
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['Ngày', 'Giờ', 'Vai trò', 'Người thao tác', 'Nhóm', 'Hành động', 'Chi tiết'];
  const lines = [header.map(esc).join(',')];
  rows.forEach((it) => {
    const timeStr = it.ts
      ? new Date(it.ts).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      : '';
    lines.push([
      it.date || '',
      timeStr,
      it.role === 'admin' ? 'Quản lý' : 'Nhân viên',
      it.actor || '',
      LOG_TYPE_META[it.type]?.label || it.type,
      it.action || '',
      it.detail || ''
    ].map(esc).join(','));
  });
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `OpLaChao27_Log_${state.today}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`Đã xuất ${rows.length} dòng lịch sử ra file CSV`);
}

/**
 * Hàng đợi ghi nền (Optimistic UI): giao diện cập nhật ngay lập tức,
 * lệnh ghi Google Sheet chạy tuần tự phía sau để không phải chờ 2–3 giây.
 */
function resolveBillId(id) {
  return state.idMap[id] || id;
}

function queueWrite(taskFn, onError) {
  state.pendingWrites += 1;
  if (api.isLive()) setSyncIndicator('syncing', 'Đang lưu lên Sheet...');
  state.writeChain = state.writeChain
    .then(() => taskFn())
    .catch((err) => {
      console.error(err);
      if (typeof onError === 'function') onError(err);
    })
    .finally(() => {
      state.pendingWrites -= 1;
      if (state.pendingWrites === 0) {
        if (api.isLive()) setSyncIndicator('live', 'Google Sheets');
        // Đồng bộ lại 1 lần sau khi ghi xong toàn bộ
        setTimeout(() => { if (!state.pendingWrites) loadData(true); }, 300);
      }
    });
  return state.writeChain;
}

function refreshAfterLocalChange() {
  state.breakeven = computeBreakEven(state.allBills, state.marketItems, state.today);
  renderAll(true);
}

function startPolling() {
  if (state.pollTimer) clearInterval(state.pollTimer);
  state.pollTimer = setInterval(() => {
    if (!api.isLive() || document.hidden || state.pendingWrites) return;
    if (document.querySelector('.modal-backdrop.open')) return;
    loadData(true);
  }, 5000);
}

/* ============================================================================
 * ROLE & NAVIGATION
 * ========================================================================== */
function applyRole(role) {
  state.role = role === 'admin' ? 'admin' : 'user';
  document.body.classList.toggle('role-admin', state.role === 'admin');
  document.body.classList.toggle('role-user', state.role !== 'admin');

  const btnRole = document.getElementById('btnRoleSwitch');
  btnRole.classList.toggle('is-admin', state.role === 'admin');
  document.getElementById('roleLabel').textContent = state.role === 'admin' ? 'Quản lý' : 'Nhân viên';

  const avatar = document.getElementById('sidebarAvatar');
  const sideText = document.getElementById('sidebarRoleText');
  if (avatar) avatar.textContent = state.role === 'admin' ? 'QL' : 'NV';
  if (sideText) sideText.textContent = state.role === 'admin' ? 'Quản lý (Admin)' : state.activeShift?.staffName || 'Nhân viên ca sáng';

  const adminHint = document.getElementById('adminQueueHint');
  if (adminHint) adminHint.style.display = state.role === 'admin' ? 'block' : 'none';

  localStorage.setItem('bmc_pos_session_v1', state.role);

  const adminViews = ['market', 'analytics', 'logs', 'settings'];
  if (state.role !== 'admin' && adminViews.includes(state.activeView)) {
    switchView('tables');
  } else {
    renderSidebarWidgets();
    renderTables();
    renderBills();
  }

  if (state.adminNotifier) state.adminNotifier.setVisible(state.role === 'admin');
  if (state.sideRail) state.sideRail.sync();
  updateShiftGateUI();
}

function renderSolarLunarBadges() {
  const info = formatSolarLunarVN(state.today);
  ['tablesDateBadge', 'billsDateBadge'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = info.combined;
    el.classList.toggle('badge-accent', info.lunar.isSpecial);
    el.classList.toggle('badge-neutral', !info.lunar.isSpecial);
  });
}

function animateNumbersIn(viewSelector, viewKey) {
  if (!state.hasLoadedOnce || state.animatedViews.has(viewKey)) return;
  const root = document.querySelector(viewSelector);
  if (!root || !root.classList.contains('active')) return;
  state.animatedViews.add(viewKey);

  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const targets = [];
  const els = root.querySelectorAll(
    '.metric-value, #beDiffHeadline, #beRevLabel, #beTargetLabel, #beCarryVal, #beMarketVal, #beBaseVal, #bePercentBadge, .waterfall-val, .log-kpi-val'
  );
  els.forEach((el) => {
    const text = (el.textContent || '').trim();
    const m = text.match(/^([+-]?)(\d[\d.,]*)(.*)$/);
    if (!m) return;
    const sign = m[1] || '';
    const numStr = m[2].replace(/\./g, '').replace(/,/g, '');
    const endVal = Number(numStr);
    const suffix = m[3] || '';
    if (!Number.isFinite(endVal) || endVal <= 0) return;
    const useDot = m[2].includes('.') || endVal >= 1000;
    targets.push({ el, sign, endVal, suffix, useDot });
    el.textContent = `${sign}0${suffix}`;
  });

  if (!targets.length) return;
  const duration = 700;
  const start = performance.now();

  function frame(now) {
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    targets.forEach((t) => {
      if (!t.el.isConnected) return;
      const val = Math.round(t.endVal * eased);
      const formatted = t.useDot
        ? String(val).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
        : String(val);
      t.el.textContent = `${t.sign}${formatted}${t.suffix}`;
    });
    if (p < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function buildBreadcrumbTrail() {
  const shop = state.config.shop_name || 'Ốp La Chảo 27';
  const home = { label: shop, view: 'tables', ariaLabel: `Trang chủ — ${shop}` };
  const shopStep = { label: shop, view: 'tables' };
  const salesGroup = { label: 'Bán hàng', view: 'tables' };
  const adminGroup = { label: 'Quản trị', view: state.activeView === 'analytics' ? 'tables' : 'analytics' };

  switch (state.activeView) {
    case 'order':
      return [
        home,
        shopStep,
        salesGroup,
        { label: 'Nhận Order', view: 'order' },
        { label: state.selectedTableName || 'Bàn 1', view: 'order' }
      ];
    case 'bills':
      return [home, shopStep, salesGroup, { label: 'Tình trạng Bill', view: 'bills' }];
    case 'analytics':
      return [home, shopStep, adminGroup, { label: 'Hòa vốn & Thống kê', view: 'analytics' }];
    case 'logs':
      return [home, shopStep, adminGroup, { label: 'Lịch sử (Log)', view: 'logs' }];
    case 'settings':
      return [home, shopStep, adminGroup, { label: 'Cài đặt', view: 'settings' }];
    case 'tables':
    default:
      return [home, shopStep, { label: 'Sơ đồ bàn', view: 'tables' }];
  }
}

function updateHeaderBreadcrumb(instant = false) {
  if (!state.breadcrumb) return;
  state.breadcrumb.setTrail(buildBreadcrumbTrail(), { instant });
}

function switchView(viewName) {
  if (viewName === 'market') viewName = 'analytics';
  const adminViews = ['analytics', 'logs', 'settings'];
  if (adminViews.includes(viewName) && state.role !== 'admin') {
    openRoleModal('admin');
    return;
  }

  closeMobileDrawer();
  state.activeView = viewName;

  document.querySelectorAll('.view-section').forEach((sec) => {
    sec.classList.toggle('active', sec.id === `view-${viewName}`);
  });

  document.querySelectorAll('.side-nav-btn[data-view], .nav-item[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });

  const titleText = VIEW_LABELS[viewName] || 'Sơ đồ bàn';
  if (state.sideRail) {
    state.sideRail.setActive(viewName, { animateTitle: true, titleText });
  } else {
    const crumb = document.getElementById('crumbCurrent');
    if (crumb) crumb.textContent = titleText;
  }
  updateHeaderBreadcrumb(false);

  updateMobileCartBar();

  if (viewName === 'tables') {
    renderTables();
    animateNumbersIn('#view-tables', 'tables');
  }
  if (viewName === 'order') { renderOrderTableChips(); renderMenu(); renderCartPanels(); }
  if (viewName === 'bills') {
    renderBills();
    loadCaMauWeather(document.getElementById('billsWeatherCard'));
  }
  if (viewName === 'analytics') {
    renderAnalytics();
    animateNumbersIn('#view-analytics', 'analytics');
  }
  if (viewName === 'logs') {
    renderLogs();
    animateNumbersIn('#view-logs', 'logs');
  }
  if (viewName === 'settings') renderSettings();

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ============================================================================
 * SIDEBAR DYNAMIC WIDGETS (OCCUPIED TABLES & NOTE CARD)
 * ========================================================================== */
function renderSidebarWidgets() {
  const occMap = getOccupiedTableMap();
  const occupiedTables = TABLE_LAYOUT.filter((t) => occMap[t.id]);
  const listEl = document.getElementById('sideOccupiedList');

  if (listEl) {
    if (!occupiedTables.length) {
      listEl.innerHTML = `<div style="padding:8px 12px;font-size:0.74rem;color:var(--text-tertiary);">Tất cả 10 bàn đang trống</div>`;
    } else {
      listEl.innerHTML = occupiedTables
        .map((t) => {
          const b = occMap[t.id];
          const dotCls = b.kitchenStatus === 'cooking' ? 'cooking' : '';
          return `
            <button type="button" class="side-nav-btn" style="padding:8px 12px;font-size:0.78rem;" data-table-tile="${t.id}">
              <span class="side-table-dot ${dotCls}"></span>
              <span>${escapeHtml(t.name)}</span>
              <span class="nav-count">${formatMoney(b.total)}</span>
            </button>
          `;
        })
        .join('');
    }
  }

  const noteTitle = document.getElementById('sideNoteTitle');
  const noteCopy = document.getElementById('sideNoteCopy');
  if (noteTitle && noteCopy) {
    if (state.role === 'admin' && state.breakeven) {
      const be = state.breakeven;
      const pct = be.todayTarget > 0 ? Math.min(100, Math.round((be.todayRevenue / be.todayTarget) * 100)) : 0;
      noteTitle.textContent = `Hòa vốn hôm nay: ${pct}%`;
      noteCopy.textContent =
        be.diff < 0
          ? `Còn thiếu ${formatMoney(Math.abs(be.diff))} so với mốc base ${formatMoney(be.todayTarget)}.`
          : `Đã vượt mốc hòa vốn! Lãi ước tính ${formatMoney(be.diff)}.`;
    } else {
      noteTitle.textContent = '04 Nguyên tắc Chảo 27';
      noteCopy.textContent = 'Thấu hiểu · Biết ơn · Tận tâm · Chuẩn xác trong từng đơn hàng.';
    }
  }
}

/* ============================================================================
 * VIEW 0: SƠ ĐỒ BÀN + CLIENT DESK HERO + BRIEFING + 4 SCULPTED METRIC CARDS
 * ========================================================================== */
function renderTables() {
  const occMap = getOccupiedTableMap();
  const occupiedCount = Object.keys(occMap).length;
  const freeCount = TABLE_LAYOUT.length - occupiedCount;

  const ordered = [...state.bills].sort((a, b) => a.queueNo - b.queueNo);
  const pendingBills = ordered.filter((b) => b.kitchenStatus === 'pending');
  const cookingUnpaidBills = ordered.filter((b) => b.kitchenStatus !== 'pending' && b.paymentStatus !== 'paid');
  const paidBills = ordered.filter((b) => b.paymentStatus === 'paid');
  const activeKitchen = pendingBills.length + cookingUnpaidBills.length;
  const todayRev = ordered.reduce((s, b) => s + (Number(b.total) || 0), 0);

  const sideOccEl = document.getElementById('sideOccupiedCount');
  if (sideOccEl) {
    sideOccEl.textContent = occupiedCount;
    sideOccEl.classList.toggle('is-zero', occupiedCount === 0);
  }
  const mobileBadge = document.getElementById('mobileOccupiedTablesBadge');
  mobileBadge.textContent = occupiedCount;
  mobileBadge.style.display = occupiedCount > 0 ? 'inline-flex' : 'none';

  // Hero Headline
  document.getElementById('heroOverviewTitle').innerHTML =
    occupiedCount > 0
      ? `Đang phục vụ <strong>${occupiedCount} bàn</strong>,<br>còn ${freeCount} bàn trống.`
      : `Cả <strong>${freeCount} bàn</strong> đang trống,<br>sẵn sàng đón khách!`;
  document.getElementById('heroOverviewSub').textContent =
    activeKitchen > 0
      ? `Hiện có ${pendingBills.length} đơn chờ nhận · ${cookingUnpaidBills.length} đơn đang phục vụ · Tổng ${ordered.length} đơn hôm nay.`
      : `Bếp đang rảnh tay · Tổng ${ordered.length} đơn hôm nay.`;

  // Warm Peach Briefing Card
  const nowD = new Date();
  document.getElementById('briefMonthTag').textContent = `THG ${nowD.getMonth() + 1}`;
  document.getElementById('briefDayNum').textContent = String(nowD.getDate());

  const nextBill = pendingBills[0] || cookingUnpaidBills[0] || null;
  if (nextBill) {
    document.getElementById('briefNextQueue').textContent = `#${String(nextBill.queueNo).padStart(2, '0')} · ${nextBill.tableName}`;
    document.getElementById('briefHeadline').textContent =
      pendingBills.length > 0
        ? `Còn ${pendingBills.length} đơn chờ quầy nhận`
        : `Đang phục vụ ${cookingUnpaidBills.length} đơn`;
    document.getElementById('briefCopy').textContent = `Đơn ưu tiên vào lúc ${formatClock(nextBill.checkInAt || nextBill.createdAt)} (${formatMoney(nextBill.total)}).`;
  } else {
    document.getElementById('briefNextQueue').textContent = 'Bếp đã xong';
    document.getElementById('briefHeadline').textContent = 'Không có đơn chờ nhận';
    document.getElementById('briefCopy').textContent = `Đã thanh toán ${paidBills.length} đơn trong ca hôm nay.`;
  }

  // 4 Sculpted 3D Metric Cards (Client Desk signature)
  const metricTile = (label, value, foot, type, actionAttr) => `
    <button type="button" class="metric-card" ${actionAttr}>
      <div class="metric-label">${label}</div>
      ${sculptIcon(type, 'ov')}
      <div class="metric-value">${value}</div>
      <div class="metric-foot">${foot}</div>
    </button>
  `;

  const fourthCard =
    state.role === 'admin'
      ? metricTile('Doanh thu hôm nay', formatMoney(todayRev), `${ordered.length} bill · Xem phân tích`, 'check', 'data-view="analytics"')
      : metricTile('Đã thanh toán', `${paidBills.length} đơn`, `Trên tổng ${ordered.length} đơn hôm nay`, 'check', 'data-view="bills"');

  document.getElementById('overviewMetrics').innerHTML =
    metricTile('Đang có khách', `${occupiedCount} bàn`, `Trên tổng ${TABLE_LAYOUT.length} bàn quán`, 'file', 'data-scroll-floor="1"') +
    metricTile('Bàn đang trống', `${freeCount} bàn`, 'Chạm bàn để lên order', 'bolt', 'data-view="order"') +
    metricTile('Đơn đang xử lý', `${activeKitchen} đơn`, `${pendingBills.length} chờ nhận · ${cookingUnpaidBills.length} đang phục vụ`, 'clock', 'data-view="bills"') +
    fourthCard;

  // Render 10 table tiles in 2 zones
  const renderTile = (t) => {
    const bill = occMap[t.id];
    if (bill) {
      const itemCount = (bill.items || []).reduce((s, i) => s + (Number(i.qty) || 0), 0);
      const st = statusMeta(bill.kitchenStatus);
      return `
        <button type="button" class="table-tile occupied" data-table-tile="${t.id}">
          <div class="table-tile-top">
            <div>
              <div class="table-tile-name">${escapeHtml(t.name)}</div>
              <div class="table-type-tag">${escapeHtml(t.type)}</div>
            </div>
            <span class="badge badge-accent">Có khách</span>
          </div>
          <div>
            <div class="table-tile-amount">${formatMoney(bill.total)}</div>
            <div class="table-tile-meta">
              <span>Vào ${formatClock(bill.checkInAt || bill.createdAt)} (${timeAgoVN(bill.checkInAt || bill.createdAt)})</span>
            </div>
            <div class="table-tile-meta" style="margin-top:4px;">
              <span class="badge ${st.cls}" style="font-size:0.65rem;padding:2px 7px;">${st.label}</span>
              <span>· ${itemCount} món</span>
            </div>
          </div>
        </button>
      `;
    }

    return `
      <button type="button" class="table-tile free" data-table-tile="${t.id}">
        <div class="table-tile-top">
          <div>
            <div class="table-tile-name">${escapeHtml(t.name)}</div>
            <div class="table-type-tag">${escapeHtml(t.type)}</div>
          </div>
          <span class="badge badge-done">Trống</span>
        </div>
        <div class="table-tile-meta">Chạm để mở bàn &amp; Order</div>
      </button>
    `;
  };

  document.getElementById('floorZoneWall').innerHTML = TABLE_LAYOUT.filter((t) => t.zone === 'wall').map(renderTile).join('');
  document.getElementById('floorZoneStreet').innerHTML = TABLE_LAYOUT.filter((t) => t.zone === 'street').map(renderTile).join('');

  const activeTakeaways = state.bills.filter(
    (b) => b.tableId === 'mang_ve' && b.kitchenStatus !== 'cancelled' && b.paymentStatus !== 'paid'
  );
  document.getElementById('takeawayActiveSummary').textContent = activeTakeaways.length
    ? `Hiện có ${activeTakeaways.length} đơn mang về chưa thanh toán`
    : 'Đặt đơn mang về không chiếm bàn trên sơ đồ';

  renderSidebarWidgets();
}

function handleTableTileClick(tableId) {
  closeMobileDrawer();
  const tableInfo = TABLE_LAYOUT.find((t) => t.id === tableId);
  if (!tableInfo) return;

  const activeBill = getActiveBillForTable(tableId);
  if (!activeBill) {
    selectOrderTable(tableInfo.id, tableInfo.name);
    switchView('order');
    showToast(`Đã chọn ${tableInfo.name} — Bắt đầu chọn món`);
    return;
  }

  openTableDetailModal(tableInfo, activeBill);
}

function openTableDetailModal(tableInfo, bill) {
  if (!assertStaffShiftActive()) return;
  const st = statusMeta(bill.kitchenStatus);
  const items = bill.items || [];
  const receivedCnt = getReceivedItemCount(bill);
  const pendingCount = bill.kitchenStatus === 'pending' ? Math.max(0, items.length - receivedCnt) : 0;

  document.getElementById('tableDetailTitle').textContent = `${tableInfo.name} · Đang có khách`;
  document.getElementById('tableDetailSub').textContent = `Bill #${String(bill.queueNo).padStart(2, '0')} · Check-in lúc ${formatClock(bill.checkInAt || bill.createdAt)} (${timeAgoVN(bill.checkInAt || bill.createdAt)})`;

  const itemsHtml = items
    .map((it, idx) => {
      const itemDone = bill.paymentStatus === 'paid' || bill.kitchenStatus !== 'pending' || idx < receivedCnt;
      const pill = itemDone
        ? `<span class="item-state-pill is-done">✓ Đã làm</span>`
        : `<span class="item-state-pill is-pending">${it.isAddonOrder ? 'MỚI · Chưa làm' : 'Chưa làm'}</span>`;
      return `
      <div class="receipt-row ${itemDone ? 'is-item-done' : 'is-item-pending'}">
        <span style="display:flex;flex-wrap:wrap;align-items:center;gap:5px;">
          ${pill}
          <span><strong>${it.qty}×</strong> ${escapeHtml(it.name)}</span>
          ${it.eggStyle ? `<span class="badge badge-neutral no-dot" style="font-size:0.66rem;padding:1px 6px;">${escapeHtml(it.eggStyle)}</span>` : ''}
        </span>
        <span class="mono" style="font-weight:700;white-space:nowrap;">${formatMoney(it.qty * it.unitPrice)}</span>
      </div>
    `;
    })
    .join('');

  document.getElementById('tableDetailBody').innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
      <span class="badge badge-accent">Đang phục vụ</span>
      <span class="section-caption">Mã đơn: ${escapeHtml(bill.id)}</span>
    </div>
    <div class="receipt-card">
      ${itemsHtml}
      ${bill.note ? `<div style="margin-top:8px;padding:9px 12px;border-radius:10px;background:rgba(245,158,11,0.16);border-left:4px solid #d97706;font-size:0.96rem;font-weight:800;color:var(--text-primary);line-height:1.4;">📝 Ghi chú: ${escapeHtml(bill.note)}</div>` : ''}
      <div class="receipt-total-row">
        <span>Tổng tạm tính</span>
        <span class="mono" style="font-size:1.25rem;color:var(--accent);">${formatMoney(bill.total)}</span>
      </div>
    </div>
  `;

  document.getElementById('tableDetailFooter').innerHTML = `
    <div style="display:flex;flex-direction:column;gap:8px;width:100%;">
      <div class="form-grid-2">
        <button type="button" class="btn btn-primary btn-full" id="btnTableAddMore">
          + Gọi thêm
        </button>
        <button type="button" class="btn btn-success btn-full" id="btnTableCheckout">
          Tính tiền
        </button>
      </div>
      <button type="button" class="btn btn-soft btn-full" id="btnTableDeleteBill" style="color:var(--danger);font-weight:700;">
        ✕ Xóa đơn (đổi bàn / order nhầm)
      </button>
    </div>
  `;

  document.getElementById('btnTableAddMore').addEventListener('click', () => {
    closeModal('tableDetailModal');
    selectOrderTable(tableInfo.id, tableInfo.name);
    switchView('order');
    showToast(`Đang gọi thêm món cho ${tableInfo.name}`);
  });

  document.getElementById('btnTableCheckout').addEventListener('click', () => {
    closeModal('tableDetailModal');
    openCheckoutModal(bill.id);
  });

  document.getElementById('btnTableDeleteBill').addEventListener('click', () => {
    closeModal('tableDetailModal');
    deleteActiveBill(bill.id);
  });

  openModal('tableDetailModal');
}

function deleteActiveBill(billId) {
  if (!assertStaffShiftActive()) return;
  const bill = state.bills.find((b) => b.id === billId);
  if (!bill || bill.paymentStatus === 'paid') return;

  const ok = window.confirm(
    `Xác nhận xóa Bill #${String(bill.queueNo).padStart(2, '0')} (${bill.tableName} · ${formatMoney(bill.total)})?\n\nBàn sẽ được trả về trạng thái trống.`
  );
  if (!ok) return;

  const billIdx = state.bills.findIndex((b) => b.id === billId);
  const allIdx = state.allBills.findIndex((b) => b.id === billId);
  if (billIdx >= 0) state.bills.splice(billIdx, 1);
  if (allIdx >= 0 && state.allBills !== state.bills) state.allBills.splice(allIdx, 1);

  logActivity(
    'order',
    'Xóa / hủy đơn đang phục vụ',
    `${bill.tableName} · Bill #${String(bill.queueNo).padStart(2, '0')} · ${formatMoney(bill.total)}`
  );
  refreshAfterLocalChange();
  showToast(`Đã xóa Bill #${String(bill.queueNo).padStart(2, '0')} (${bill.tableName})`);

  queueWrite(
    () => api.cancelBill(resolveBillId(billId)),
    (err) => {
      if (billIdx >= 0) state.bills.splice(billIdx, 0, bill);
      if (allIdx >= 0 && state.allBills !== state.bills) state.allBills.splice(allIdx, 0, bill);
      refreshAfterLocalChange();
      showToast(`Lỗi xóa đơn trên Sheet: ${err.message}`, { duration: 6000 });
    }
  );
}

/* ============================================================================
 * VIEW 1: ORDER & CART LOGIC
 * ========================================================================== */
function selectOrderTable(tableId, tableName) {
  state.selectedTableId = tableId;
  state.selectedTableName = tableName;
  renderOrderTableChips();
  renderCartPanels();
  if (state.activeView === 'order') updateHeaderBreadcrumb(true);
}

function renderOrderTableChips() {
  const container = document.getElementById('tableQuickChips');
  const occMap = getOccupiedTableMap();

  const chips = [
    ...TABLE_LAYOUT.map((t) => {
      const occupied = Boolean(occMap[t.id]);
      const active = state.selectedTableId === t.id;
      return `
        <button type="button" class="chip accent-active ${occupied ? 'is-occupied' : ''} ${active ? 'active' : ''}" data-select-table="${t.id}" data-table-label="${escapeHtml(t.name)}">
          <span>${escapeHtml(t.name)}</span>
        </button>
      `;
    }),
    `
      <button type="button" class="chip accent-active ${state.selectedTableId === 'mang_ve' ? 'active' : ''}" data-select-table="mang_ve" data-table-label="Mang về">
        <span>Mang về</span>
      </button>
    `
  ];
  container.innerHTML = chips.join('');

  const nameInput = document.getElementById('orderTableInput');
  nameInput.style.display = state.selectedTableId === 'mang_ve' ? 'block' : 'none';
  if (state.selectedTableId === 'mang_ve' && nameInput.value !== state.takeawayCustomerName) {
    nameInput.value = state.takeawayCustomerName;
  }

  const banner = document.getElementById('activeTableBanner');
  const activeBill = getActiveBillForTable(state.selectedTableId);
  if (activeBill) {
    banner.style.display = 'flex';
    banner.className = 'add-to-table-banner';
    banner.innerHTML = `
      <div>
        <strong>${escapeHtml(state.selectedTableName)} đang có khách</strong> (Vào ${formatClock(activeBill.checkInAt || activeBill.createdAt)} · Hiện tại ${formatMoney(activeBill.total)})
        <div style="font-size:0.74rem;color:var(--text-secondary);">Món chọn bên dưới sẽ được <strong>gọi thêm</strong> vào chính bill của bàn này.</div>
      </div>
      <button type="button" class="btn btn-success btn-sm" data-open-checkout="${activeBill.id}">Tính tiền</button>
    `;
  } else {
    banner.style.display = 'none';
    banner.innerHTML = '';
  }
}

function getCartKey(itemId, eggStyle) { return `${itemId}__${eggStyle || ''}`; }
function getCartQty(itemId, eggStyle = '') {
  const found = state.cart.find((c) => c.key === getCartKey(itemId, eggStyle));
  return found ? found.qty : 0;
}

function changeCartItem(itemId, eggStyle, delta) {
  if (!assertStaffShiftActive()) return;
  const menuItem = state.menu.find((m) => m.id === itemId);
  if (!menuItem) return;
  const key = getCartKey(itemId, eggStyle);
  const existing = state.cart.find((c) => c.key === key);

  if (existing) {
    existing.qty += delta;
    if (existing.qty <= 0) state.cart = state.cart.filter((c) => c.key !== key);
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
  return {
    count: state.cart.reduce((s, c) => s + c.qty, 0),
    total: state.cart.reduce((s, c) => s + c.qty * c.unitPrice, 0)
  };
}

function renderMenu() {
  const mainGrid = document.getElementById('mainMenuGrid');
  const addonGrid = document.getElementById('addonMenuGrid');
  const mains = state.menu.filter((m) => m.category === 'main' && m.active !== false);
  const addons = state.menu.filter((m) => m.category === 'addon' && m.active !== false);

  mainGrid.innerHTML = mains
    .map((m) => {
      const qOpla = getCartQty(m.id, 'Ốp la');
      const qChin = getCartQty(m.id, 'Chín');
      const hasAny = qOpla + qChin > 0;
      const thumbHtml = m.image ? `<img src="${escapeHtml(m.image)}" alt="${escapeHtml(m.name)}" class="menu-thumb" loading="lazy" />` : '';
      const badgeHtml = m.badge ? `<span class="bestseller-pill">${escapeHtml(m.badge)}</span>` : '';

      return `
        <article class="card menu-card ${hasAny ? 'has-items' : ''}">
          <div class="menu-card-media-row">
            ${thumbHtml}
            <div class="menu-card-info">
              <div class="menu-card-head">
                <h3 class="menu-card-title">${escapeHtml(m.name)}${badgeHtml}</h3>
                <div class="menu-card-price">${formatMoney(m.price)}</div>
              </div>
              <p class="menu-card-desc">${escapeHtml(m.description || '')}</p>
            </div>
          </div>

          <div class="egg-variants">
            <div class="egg-variant-box ${qOpla > 0 ? 'active' : ''}">
              <span class="egg-label"><span class="egg-dot opla"></span>Ốp la</span>
              <div class="stepper">
                ${qOpla > 0 ? `<button type="button" class="step-btn" data-cart-op="minus" data-item="${m.id}" data-egg="Ốp la" aria-label="Giảm ${m.name} ốp la">−</button><span class="step-val">${qOpla}</span>` : ''}
                <button type="button" class="step-btn plus" data-cart-op="plus" data-item="${m.id}" data-egg="Ốp la" aria-label="Thêm ${m.name} ốp la">+</button>
              </div>
            </div>

            <div class="egg-variant-box ${qChin > 0 ? 'active' : ''}">
              <span class="egg-label"><span class="egg-dot chinky"></span>Chín</span>
              <div class="stepper">
                ${qChin > 0 ? `<button type="button" class="step-btn" data-cart-op="minus" data-item="${m.id}" data-egg="Chín" aria-label="Giảm ${m.name} chín">−</button><span class="step-val">${qChin}</span>` : ''}
                <button type="button" class="step-btn plus" data-cart-op="plus" data-item="${m.id}" data-egg="Chín" aria-label="Thêm ${m.name} chín">+</button>
              </div>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  const simpleCard = (m) => {
    const qty = getCartQty(m.id, '');
    return `
        <article class="card addon-card ${qty > 0 ? 'has-items' : ''}">
          <div>
            <div class="addon-name">${escapeHtml(m.name)}</div>
            <div class="addon-price">${formatMoney(m.price)}</div>
          </div>
          <div class="addon-bottom">
            <div class="stepper">
              ${qty > 0 ? `<button type="button" class="step-btn" data-cart-op="minus" data-item="${m.id}" data-egg="" aria-label="Giảm ${m.name}">−</button><span class="step-val">${qty}</span>` : ''}
              <button type="button" class="step-btn plus" data-cart-op="plus" data-item="${m.id}" data-egg="" aria-label="Thêm ${m.name}">+</button>
            </div>
          </div>
        </article>
      `;
  };

  addonGrid.innerHTML = addons.map(simpleCard).join('');

  const drinkGrid = document.getElementById('drinkMenuGrid');
  const drinks = state.menu.filter((m) => m.category === 'drink' && m.active !== false);
  if (drinkGrid) {
    drinkGrid.innerHTML = drinks.map(simpleCard).join('');
    const drinkSection = document.getElementById('drinkMenuSection');
    if (drinkSection) drinkSection.style.display = drinks.length ? 'contents' : 'none';
  }
}

function getEffectiveTableDisplayName() {
  if (state.selectedTableId === 'mang_ve') {
    const cust = (state.takeawayCustomerName || '').trim();
    return cust ? `Mang về — ${cust}` : 'Mang về';
  }
  return state.selectedTableName;
}

function buildCartMarkup() {
  const { count, total } = getCartTotals();
  const activeBill = getActiveBillForTable(state.selectedTableId);
  const displayName = getEffectiveTableDisplayName();

  document.getElementById('cartDesktopTitle').textContent = activeBill ? `Gọi thêm · ${displayName}` : `Đơn đang tạo · ${displayName}`;
  document.getElementById('cartModalTitle').textContent = activeBill ? `Gọi thêm món · ${displayName}` : `Xác nhận Order · ${displayName}`;

  if (count === 0) {
    return `
      <div class="empty-state" style="padding:26px 12px;">
        <div class="empty-state-title">${activeBill ? `Chọn món gọi thêm cho ${escapeHtml(displayName)}` : 'Chưa chọn món nào'}</div>
        <div class="empty-state-desc">Chạm dấu + ở các món Chảo (Ốp la / Chín) hoặc món gọi thêm để lên đơn.</div>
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
            ${c.eggStyle ? `<span class="badge badge-neutral no-dot">${escapeHtml(c.eggStyle)}</span>` : ''}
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
      <span class="badge badge-accent">${escapeHtml(displayName)}${activeBill ? ' · Gọi thêm' : ''}</span>
      <span class="section-caption">${count} món</span>
    </div>
    <div class="cart-list">${rows}</div>
    ${state.orderNote ? `<div class="bill-note-box" style="margin-top:8px;">Ghi chú: ${escapeHtml(state.orderNote)}</div>` : ''}
    <div class="cart-summary-line">
      <span class="cart-total-label">${activeBill ? 'Tiền món gọi thêm' : 'Tạm tính'}</span>
      <span class="cart-total-amount">${formatMoney(total)}</span>
    </div>
    ${
      activeBill
        ? `<div style="display:flex;justify-content:space-between;font-size:0.8rem;color:var(--text-secondary);margin-bottom:10px;">
             <span>Tổng bill bàn sau khi thêm:</span>
             <strong class="mono">${formatMoney(activeBill.total + total)}</strong>
           </div>`
        : ''
    }
    <div class="cart-actions">
      <button type="button" class="btn btn-primary btn-full" data-submit-order="kitchen">
        ${activeBill ? `Gửi món gọi thêm cho ${escapeHtml(displayName)}` : `Gửi đơn xuống bếp (Check-in ${escapeHtml(displayName)})`}
      </button>
      <button type="button" class="btn btn-secondary btn-full" data-submit-order="checkout">
        ${activeBill ? 'Thêm món & Tính tiền ngay' : 'Gửi đơn & Tính tiền ngay'}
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
  const activeBill = getActiveBillForTable(state.selectedTableId);
  document.getElementById('mobileCartCount').textContent = count;
  document.getElementById('mobileCartTable').textContent = getEffectiveTableDisplayName() + (activeBill ? ' (Gọi thêm)' : '');
  document.getElementById('mobileCartTotal').textContent = formatMoney(total);
  bar.classList.toggle('visible', count > 0 && state.activeView === 'order');
}

async function submitOrder(mode, triggerBtn) {
  if (!assertStaffShiftActive()) return;
  if (!state.cart.length) return;

  const itemsPayload = state.cart.map((c) => ({
    itemId: c.itemId, name: c.name, category: c.category,
    eggStyle: c.eggStyle, qty: c.qty, unitPrice: c.unitPrice
  }));
  const note = (state.orderNote || '').trim();
  const nowIso = new Date().toISOString();
  const sumItems = (arr) => arr.reduce((s, it) => s + (Number(it.unitPrice) || 0) * (Number(it.qty) || 0), 0);
  const existingTableBill = getActiveBillForTable(state.selectedTableId);
  let targetBillId = null;

  if (existingTableBill) {
    // ---- Gọi thêm món: cập nhật ngay trên giao diện ----
    const prevItemsLen = (existingTableBill.items || []).length;
    if (existingTableBill.kitchenStatus !== 'pending') {
      setReceivedItemCount(existingTableBill.id, prevItemsLen);
    }
    const snapshot = {
      items: [...(existingTableBill.items || [])], total: existingTableBill.total,
      note: existingTableBill.note, kitchenStatus: existingTableBill.kitchenStatus
    };
    const tagged = itemsPayload.map((it) => ({ ...it, isAddonOrder: true, addedAt: nowIso }));
    existingTableBill.items = [...(existingTableBill.items || []), ...tagged];
    existingTableBill.total = sumItems(existingTableBill.items);
    if (note) existingTableBill.note = existingTableBill.note ? `${existingTableBill.note} | Gọi thêm: ${note}` : `Gọi thêm: ${note}`;
    existingTableBill.kitchenStatus = 'cooking';
    targetBillId = existingTableBill.id;
    const addedSummary = itemsPayload.map((it) => `${it.qty}× ${it.name}${it.eggStyle ? ` (${it.eggStyle})` : ''}`).join(', ');
    logActivity(
      'order',
      'Gọi thêm món',
      `${existingTableBill.tableName} · Bill #${String(existingTableBill.queueNo).padStart(2, '0')} · ${addedSummary} · Tổng mới ${formatMoney(existingTableBill.total)}`
    );
    if (state.seenBillsSnap) state.seenBillsSnap.set(existingTableBill.id, existingTableBill.items.length);
    if (state.role === 'admin' && state.adminNotifier) {
      state.adminNotifier.notifyOrder({
        kind: 'addon',
        title: `Gọi thêm món · ${existingTableBill.tableName} (#${String(existingTableBill.queueNo).padStart(2, '0')})`,
        detail: `+ ${addedSummary} · Tổng ${formatMoney(existingTableBill.total)}`
      });
    }
    showToast(`Đã gọi thêm vào ${existingTableBill.tableName} (Bill #${String(existingTableBill.queueNo).padStart(2, '0')})`);

    queueWrite(
      () => api.addItemsToBill(resolveBillId(existingTableBill.id), itemsPayload, note),
      (err) => {
        Object.assign(existingTableBill, snapshot);
        refreshAfterLocalChange();
        showToast(`Lỗi lưu món gọi thêm lên Sheet: ${err.message}`, { duration: 6000 });
      }
    );
  } else {
    // ---- Mở bill mới: tạo bill tạm ngay lập tức ----
    const maxQ = state.bills.reduce((m, b) => Math.max(m, Number(b.queueNo) || 0), 0);
    const tempId = 'TMP-' + Date.now();
    const tableName = getEffectiveTableDisplayName();
    const tempBill = {
      id: tempId, queueNo: maxQ + 1, date: state.today, createdAt: nowIso,
      tableId: state.selectedTableId || 'mang_ve', tableName,
      items: itemsPayload, note, total: sumItems(itemsPayload),
      kitchenStatus: 'cooking', paymentStatus: 'unpaid', paymentMethod: '',
      createdBy: state.role === 'admin' ? 'Quản lý' : state.activeShift?.staffName || 'Nhân viên',
      checkInAt: nowIso, checkOutAt: '', serviceDurationMin: null, updatedAt: nowIso
    };
    state.bills.push(tempBill);
    if (state.allBills !== state.bills) state.allBills.push(tempBill);
    targetBillId = tempId;
    const orderSummary = itemsPayload.map((it) => `${it.qty}× ${it.name}${it.eggStyle ? ` (${it.eggStyle})` : ''}`).join(', ');
    logActivity(
      'order',
      'Tạo đơn mới',
      `${tableName} · Bill #${String(tempBill.queueNo).padStart(2, '0')} · ${orderSummary} · ${formatMoney(tempBill.total)}`
    );
    if (state.seenBillsSnap) state.seenBillsSnap.set(tempId, itemsPayload.length);
    if (state.role === 'admin' && state.adminNotifier) {
      const isTakeaway = tempBill.tableId === 'mang_ve';
      state.adminNotifier.notifyOrder({
        kind: isTakeaway ? 'takeaway' : 'new_order',
        title: isTakeaway
          ? `Đơn Mang về mới · #${String(tempBill.queueNo).padStart(2, '0')}`
          : `Đơn mới · ${tableName} (#${String(tempBill.queueNo).padStart(2, '0')})`,
        detail: `${orderSummary} · ${formatMoney(tempBill.total)}`
      });
    }
    showToast(`Đã mở ${tableName} · Bill #${String(tempBill.queueNo).padStart(2, '0')} (Check-in ${formatClock(nowIso)})`);

    queueWrite(
      async () => {
        const res = await api.createBill({
          date: tempBill.date, tableId: tempBill.tableId, tableName: tempBill.tableName,
          note: tempBill.note, createdBy: tempBill.createdBy, checkInAt: tempBill.checkInAt,
          items: itemsPayload
        });
        if (res && res.bill) {
          state.idMap[tempId] = res.bill.id;
          tempBill.id = res.bill.id;
          tempBill.queueNo = res.bill.queueNo;
          if (state.seenBillsSnap) state.seenBillsSnap.set(res.bill.id, itemsPayload.length);
        }
      },
      (err) => {
        state.bills = state.bills.filter((b) => b !== tempBill);
        state.allBills = state.allBills.filter((b) => b !== tempBill);
        refreshAfterLocalChange();
        showToast(`Lỗi tạo đơn trên Sheet: ${err.message} — Vui lòng order lại`, { duration: 6000 });
      }
    );
  }

  state.takeawayCustomerName = '';
  closeModal('cartModal');
  clearCart();
  refreshAfterLocalChange();

  if (mode === 'checkout' && targetBillId) openCheckoutModal(targetBillId);
}

/* ============================================================================
 * VIEW 2: TÌNH TRẠNG BILL
 * ========================================================================== */
function statusMeta(status) {
  if (status === 'pending') return { label: 'Chờ nhận đơn', cls: 'badge-pending' };
  return { label: 'Đang phục vụ', cls: 'badge-cooking' };
}

function buildBillCardHtml(bill, nextPendingId) {
  const st = statusMeta(bill.kitchenStatus);
  const isNext = bill.id === nextPendingId;
  const isPaid = bill.paymentStatus === 'paid';
  const payLabel = isPaid ? (bill.paymentMethod === 'qr' ? 'Đã TT · QR' : 'Đã TT · Tiền mặt') : 'Chưa thanh toán';
  const canAddMore = !isPaid && bill.tableId && bill.tableId !== 'mang_ve';

  const checkInStr = formatClock(bill.checkInAt || bill.createdAt);
  const checkOutStr = bill.checkOutAt
    ? ` → Ra ${formatClock(bill.checkOutAt)} (${bill.serviceDurationMin || 1}p)`
    : ` (${timeAgoVN(bill.checkInAt || bill.createdAt)})`;

  const itemsHtml = (bill.items || [])
    .map(
      (it) => `
      <div class="bill-item-line">
        <div class="bill-item-left">
          <span class="bill-item-qty">${it.qty}×</span>
          <strong>${escapeHtml(it.name)}</strong>
          ${it.eggStyle ? `<span class="bill-item-egg">${escapeHtml(it.eggStyle)}</span>` : ''}
          ${it.isAddonOrder ? `<span class="badge badge-accent no-dot" style="font-size:0.64rem;padding:1px 6px;">+Thêm</span>` : ''}
        </div>
        <span class="mono" style="font-size:0.78rem;color:var(--text-secondary);">${formatMoney(it.qty * it.unitPrice)}</span>
      </div>
    `
    )
    .join('');

  let primaryActionHtml = '';
  if (state.role === 'admin' && bill.kitchenStatus === 'pending') {
    primaryActionHtml = `<button type="button" class="btn btn-primary btn-sm" data-bill-status="${bill.id}" data-next="cooking">✓ Nhận đơn</button>`;
  } else if (canAddMore) {
    primaryActionHtml = `<button type="button" class="btn btn-soft btn-sm" data-add-more-table="${escapeHtml(bill.tableId)}">+ Gọi thêm</button>`;
  }

  return `
    <article class="card bill-card ${isNext ? 'is-next-queue' : ''}">
      <div class="bill-card-top">
        <div class="bill-queue-wrap">
          <span class="queue-num">#${String(bill.queueNo).padStart(2, '0')}</span>
          <div>
            <div class="bill-table">${escapeHtml(bill.tableName)}</div>
            <div class="bill-meta-line">Vào ${checkInStr}${checkOutStr}</div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
          <span class="badge ${isPaid ? 'badge-done' : st.cls}">${isPaid ? 'Đã thanh toán' : st.label}</span>
          ${isNext ? `<span class="badge badge-pending no-dot" style="font-size:0.64rem;">Nhận tiếp theo</span>` : ''}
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
          ${primaryActionHtml}
          <button type="button" class="btn ${isPaid ? 'btn-secondary' : 'btn-dark'} btn-sm" data-open-checkout="${bill.id}">
            ${isPaid ? 'Xem / PDF' : 'Tính tiền'}
          </button>
        </div>
      </div>
    </article>
  `;
}

function renderBills() {
  const ordered = [...state.bills].sort((a, b) => a.queueNo - b.queueNo);
  const pending = ordered.filter((b) => b.kitchenStatus === 'pending' && b.paymentStatus !== 'paid');
  const cooking = ordered.filter((b) => b.kitchenStatus !== 'pending' && b.paymentStatus !== 'paid');
  const activeCount = pending.length + cooking.length;

  const sideCountEl = document.getElementById('sideActiveBillsCount');
  if (sideCountEl) {
    sideCountEl.textContent = activeCount;
    sideCountEl.classList.toggle('has-alert', activeCount > 0);
    sideCountEl.classList.toggle('is-zero', activeCount === 0);
  }

  const mobileBadge = document.getElementById('mobileActiveBillsBadge');
  if (mobileBadge) {
    mobileBadge.textContent = activeCount;
    mobileBadge.style.display = activeCount > 0 ? 'inline-flex' : 'none';
    mobileBadge.classList.toggle('has-alert', activeCount > 0);
  }

  if (state.kanbanBoard) {
    state.kanbanBoard.render(ordered, {
      role: state.role,
      formatMoney,
      formatClock,
      timeAgoVN,
      getReceivedCount: getReceivedItemCount
    });
  }
}

async function handleBillStatusChange(billId, nextStatus) {
  const bill = state.bills.find((b) => b.id === billId);
  if (!bill) return;
  const prevStatus = bill.kitchenStatus;
  const prevReceived = getReceivedItemCount(bill);

  bill.kitchenStatus = nextStatus;
  if (nextStatus === 'cooking') {
    setReceivedItemCount(bill.id, (bill.items || []).length);
  } else if (nextStatus === 'pending') {
    setReceivedItemCount(bill.id, 0);
  }
  renderBills();
  renderTables();

  logActivity(
    'kitchen',
    'Cập nhật trạng thái bếp',
    `${bill.tableName} · Bill #${String(bill.queueNo).padStart(2, '0')} · ${statusMeta(prevStatus).label} → ${statusMeta(nextStatus).label}`
  );
  showToast(`Đơn #${String(bill.queueNo).padStart(2, '0')} → ${statusMeta(nextStatus).label}`, {
    undoLabel: 'Hoàn tác',
    onUndo: () => {
      setReceivedItemCount(bill.id, prevReceived);
      handleBillStatusChange(billId, prevStatus);
    }
  });

  queueWrite(
    () => api.updateBillStatus(resolveBillId(billId), nextStatus),
    (err) => {
      bill.kitchenStatus = prevStatus;
      renderBills();
      renderTables();
      showToast(`Lỗi cập nhật trạng thái: ${err.message}`);
    }
  );
}

/* ============================================================================
 * CHECKOUT & ONLINE BILL MODAL
 * ========================================================================== */
function openCheckoutModal(billId) {
  if (!assertStaffShiftActive()) return;
  const bill = state.bills.find((b) => b.id === billId) || state.allBills.find((b) => b.id === billId);
  if (!bill) return;

  state.checkoutBillId = bill.id;
  state.checkoutMethod = bill.paymentMethod === 'qr' ? 'qr' : 'cash';
  state.cashReceived = bill.total;
  renderCheckoutModal(bill);
  openModal('checkoutModal');
}

function renderCheckoutModal(bill) {
  const inTime = formatClock(bill.checkInAt || bill.createdAt);
  const outInfo = bill.checkOutAt
    ? ` · Out ${formatClock(bill.checkOutAt)} (${bill.serviceDurationMin || 1} phút)`
    : ` · Đang ngồi ${timeAgoVN(bill.checkInAt || bill.createdAt)}`;

  document.getElementById('checkoutModalTitle').textContent = `Bill #${String(bill.queueNo).padStart(2, '0')} · ${bill.tableName}`;
  document.getElementById('checkoutModalSub').textContent = `Vào ${inTime}${outInfo}`;

  const itemsHtml = (bill.items || [])
    .map(
      (it) => `
      <div class="receipt-row">
        <span><strong>${it.qty}×</strong> ${escapeHtml(it.name)} ${it.eggStyle ? `<em>(${escapeHtml(it.eggStyle)})</em>` : ''} ${it.isAddonOrder ? '<span class="badge badge-accent no-dot" style="font-size:0.64rem;padding:1px 5px;">+Thêm</span>' : ''}</span>
        <span class="mono" style="font-weight:700;">${formatMoney(it.qty * it.unitPrice)}</span>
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
    : `<div class="qr-placeholder"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3z"/><path d="M20 14v3h-1"/><path d="M14 20h7"/></svg><strong>Chưa gắn ảnh QR quán</strong><span>Vào Cài đặt (Admin) để tải ảnh QR cố định.</span></div>`;

  const qrSection = `
    <div class="qr-checkout-box">
      ${qrImgHtml}
      <div style="font-size:1.3rem;font-weight:800;color:#4263ec;">${formatMoney(bill.total)}</div>
      <div style="font-size:0.8rem;color:#687085;">${escapeHtml(state.config.qr_note || 'Quét mã QR chuyển khoản đúng số tiền')}</div>
      <div style="font-size:0.74rem;color:#a67638;background:#fff4e7;padding:6px 10px;border-radius:8px;">
        Bắt buộc kiểm tra giao dịch thành công &amp; đúng số tiền trước khi xác nhận.
      </div>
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
      ${isPaid ? '✓ Đã thanh toán & Check-out (Cập nhật hình thức)' : 'Xác nhận thu tiền & Check-out bàn'}
    </button>
    <div class="form-grid-2">
      <button type="button" class="btn btn-secondary btn-full" id="btnExportPdf">Xuất Bill PDF</button>
      <button type="button" class="btn btn-soft btn-full" id="btnPrintBill">In Bill</button>
    </div>
  `;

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

  document.getElementById('btnConfirmPay').addEventListener('click', () => {
    const method = state.checkoutMethod;
    const snapshot = {
      paymentStatus: bill.paymentStatus, paymentMethod: bill.paymentMethod,
      checkOutAt: bill.checkOutAt, serviceDurationMin: bill.serviceDurationMin
    };

    // 1) Cập nhật giao diện ngay lập tức
    const nowIso = new Date().toISOString();
    const checkOut = bill.checkOutAt || nowIso;
    const durMin = Math.max(1, Math.round((new Date(checkOut) - new Date(bill.checkInAt || bill.createdAt || nowIso)) / 60000));
    const applyLocal = (target, vals) => {
      [state.bills, state.allBills].forEach((list) => {
        const b = list.find((x) => x.id === target.id);
        if (b) Object.assign(b, vals);
      });
      Object.assign(target, vals);
    };
    applyLocal(bill, { paymentStatus: 'paid', paymentMethod: method, checkOutAt: checkOut, serviceDurationMin: durMin });

    closeModal('checkoutModal');
    closeModal('tableDetailModal');
    refreshAfterLocalChange();
    const methodLabel = method === 'qr' ? 'Mã QR' : 'Tiền mặt';
    logActivity(
      'payment',
      'Thu tiền & Check-out bàn',
      `${bill.tableName} · Bill #${String(bill.queueNo).padStart(2, '0')} · ${formatMoney(bill.total)} · ${methodLabel} · Phục vụ ${durMin} phút`
    );
    showToast(`Đã thu ${formatMoney(bill.total)} & trả bàn trống · Phục vụ ${durMin} phút`);

    // 2) Ghi Google Sheet ở nền
    queueWrite(
      () => api.payBill(resolveBillId(bill.id), method),
      (err) => {
        applyLocal(bill, snapshot);
        refreshAfterLocalChange();
        showToast(`Lỗi lưu thanh toán lên Sheet: ${err.message} — Vui lòng thử lại`, { duration: 6000 });
      }
    );
  });

  document.getElementById('btnExportPdf').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.classList.add('is-loading');
    btn.textContent = 'Đang tạo PDF...';
    try {
      const fileName = await exportBillToPdf(bill, state.config, state.checkoutMethod);
      logActivity('payment', 'Xuất Bill PDF', `${bill.tableName} · Bill #${String(bill.queueNo).padStart(2, '0')} · ${formatMoney(bill.total)}`);
      showToast(`Đã tải xuống ${fileName}`);
    } catch (err) {
      showToast(`Không tạo được PDF: ${err.message}`);
    } finally {
      btn.classList.remove('is-loading');
      btn.textContent = 'Xuất Bill PDF';
    }
  });

  document.getElementById('btnPrintBill').addEventListener('click', () => {
    logActivity('payment', 'In Bill', `${bill.tableName} · Bill #${String(bill.queueNo).padStart(2, '0')} · ${formatMoney(bill.total)}`);
    printBillReceipt(bill, state.config, state.checkoutMethod);
  });
}

/* ============================================================================
 * VIEW 3: SỔ ĐI CHỢ (ADMIN)
 * ========================================================================== */
function renderMarket() {
  const dateInput = document.getElementById('marketDateInput');
  if (dateInput && dateInput.value !== state.marketDate) dateInput.value = state.marketDate;

  const dayItems = state.marketItems
    .filter((m) => m.date === state.marketDate)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const listEl = document.getElementById('marketItemList');
  if (!listEl) return;

  if (!dayItems.length) {
    listEl.innerHTML = `<div style="padding:10px 4px;font-size:0.78rem;color:var(--text-tertiary);">Chưa nhập chi phí / mốc hòa vốn ngày ${formatDateVN(state.marketDate)}.</div>`;
    return;
  }

  listEl.innerHTML = dayItems
    .map(
      (m) => `
      <div class="card market-item-row" style="padding:9px 12px;">
        <div>
          <div class="market-item-name" style="font-size:0.84rem;">${escapeHtml(m.itemName)}</div>
          ${m.note ? `<div class="market-item-meta">${escapeHtml(m.note)}</div>` : ''}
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
 * VIEW 4: HÒA VỐN & THỐNG KÊ + DONUT RING + AI PANS + TIMELINE (ADMIN)
 * ========================================================================== */
function renderAnalytics() {
  renderMarket();
  const be = computeBreakEven(state.allBills, state.marketItems, state.today);
  state.breakeven = be;

  const pct =
    be.todayTarget > 0
      ? Math.min(100, Math.round((be.todayRevenue / be.todayTarget) * 100))
      : be.todayRevenue > 0
      ? 100
      : 0;
  const reached = be.diff >= 0 && (be.todayTarget > 0 || be.todayRevenue > 0);

  const headline = document.getElementById('beDiffHeadline');
  headline.textContent = formatSignedMoney(be.diff);
  headline.className = `breakeven-headline ${be.diff < 0 ? 'negative' : 'positive'}`;

  const sentence = document.getElementById('beStatusSentence');
  if (be.todayTarget === 0) sentence.textContent = 'Chưa có khoản Đi chợ hôm nay và không có phần âm hôm trước.';
  else if (be.diff < 0) sentence.textContent = `Còn thiếu ${formatMoney(Math.abs(be.diff))} để đạt hòa vốn (nếu kết ngày sẽ cộng dồn sang ngày mai).`;
  else sentence.textContent = `Đã vượt điểm hòa vốn hôm nay! Lãi ước tính ${formatMoney(be.diff)}.`;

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

  // Client Desk Donut Ring (Circumference = 2 * pi * 47 = 295.31)
  const ring = document.getElementById('beDonutRing');
  if (ring) {
    ring.style.strokeDasharray = `${((pct / 100) * 295.31).toFixed(2)} 295.31`;
    ring.classList.toggle('reached', reached);
  }
  document.getElementById('beDonutPct').textContent = `${pct}%`;
  document.getElementById('legendRev').textContent = formatMoney(be.todayRevenue);
  document.getElementById('legendMarket').textContent = formatMoney(be.todayMarketCost);
  document.getElementById('legendCarry').textContent = formatMoney(be.carryOverDeficit);

  // AI Break-Even Pan Estimator + April 2026 Day-of-Week Benchmark
  const APRIL_DOW_BENCHMARK = {
    0: { name: 'Chủ nhật', avgRev: 2964000, avgChi: 1994000, tip: 'Ngày bán mạnh nhất tuần (+32% lãi TB) — chuẩn bị đủ Chảo Đặc Biệt & Bò Tiêu Đen.' },
    1: { name: 'Thứ 2', avgRev: 2073000, avgChi: 1726000, tip: 'Đầu tuần sức mua vừa phải — kiểm soát tiền đi chợ quanh ~1,7 triệu để giữ biên lãi.' },
    2: { name: 'Thứ 3', avgRev: 1772500, avgChi: 1597500, tip: 'Ngày thấp điểm nhất tuần (Tháng 4 từng lỗ vào Thứ 3) — nên nhập hàng tiết kiệm hơn 15–20%.' },
    3: { name: 'Thứ 4', avgRev: 2122500, avgChi: 1815000, tip: 'Giữa tuần ổn định — nên giữ tổng chi dưới 1,8 triệu.' },
    4: { name: 'Thứ 5', avgRev: 2326250, avgChi: 1836250, tip: 'Sức mua tăng tốt (biên lãi TB 21%) — mốc an toàn quanh ~55 chảo.' },
    5: { name: 'Thứ 6', avgRev: 2435000, avgChi: 2063400, tip: 'Khách bắt đầu đông cuối tuần — kiểm soát chi nhập nguyên liệu không vượt 2,05 triệu.' },
    6: { name: 'Thứ 7', avgRev: 2699000, avgChi: 2142600, tip: 'Cuối tuần doanh thu cao (+31% so với ngày thường) — ưu tiên gợi ý Chảo 38k để về đích nhanh.' }
  };

  const todayBills = state.allBills.filter((b) => b.kitchenStatus !== 'cancelled' && b.date === state.today);
  let todayMainPans = 0;
  todayBills.forEach((b) => {
    (b.items || []).forEach((it) => { if (it.category === 'main') todayMainPans += Number(it.qty) || 0; });
  });

  let avgPricePerPan = 34000;
  if (todayMainPans >= 3 && be.todayRevenue > 0) {
    avgPricePerPan = Math.round(be.todayRevenue / todayMainPans);
  } else {
    let histPans = 0, histRev = 0;
    state.allBills.forEach((b) => {
      if (b.kitchenStatus === 'cancelled') return;
      let bp = 0;
      (b.items || []).forEach((it) => { if (it.category === 'main') bp += Number(it.qty) || 0; });
      if (bp > 0) { histPans += bp; histRev += Number(b.total) || 0; }
    });
    if (histPans > 0) avgPricePerPan = Math.round(histRev / histPans);
  }

  const remainingMoney = Math.max(0, be.todayTarget - be.todayRevenue);
  const totalPansAvg = be.todayTarget > 0 ? Math.ceil(be.todayTarget / avgPricePerPan) : 0;
  const remPansAvg = remainingMoney > 0 ? Math.ceil(remainingMoney / avgPricePerPan) : 0;
  const remPansBestSeller = remainingMoney > 0 ? Math.ceil(remainingMoney / 38000) : 0;
  const remPansStandard = remainingMoney > 0 ? Math.ceil(remainingMoney / 33000) : 0;

  const dowInfo = APRIL_DOW_BENCHMARK[new Date().getDay()];
  const costWarning =
    be.todayMarketCost > dowInfo.avgChi * 1.12
      ? ` ⚠️ Chi đi chợ hôm nay (${formatMoney(be.todayMarketCost)}) đang cao hơn TB ${dowInfo.name} (${formatMoney(dowInfo.avgChi)}).`
      : '';

  document.getElementById('aiBreakEvenPansBox').innerHTML = `
    <div class="ai-pan-header">
      <span class="ai-pan-title">⚡ AI ước tính số chảo hòa vốn hôm nay</span>
      <span class="badge badge-neutral no-dot">Đơn giá TB: ${formatMoney(avgPricePerPan)}/chảo</span>
    </div>
    <div style="font-size:0.79rem;color:var(--text-secondary);">
      Đã bán hôm nay: <strong style="color:var(--text-primary);">${todayMainPans} chảo</strong> ·
      Tổng mục tiêu: <strong style="color:var(--accent);">${totalPansAvg} chảo</strong>
      ${remainingMoney > 0 ? `· Còn cần thêm <strong style="color:var(--danger);">${remPansAvg} chảo</strong>` : `· <strong style="color:var(--status-done);">Đã vượt điểm hòa vốn!</strong>`}
    </div>
    <div class="ai-pan-scenarios">
      <div class="ai-scenario-tile">
        <span class="ai-scenario-label">Chảo 38k<br/>(Đặc biệt / Bò tiêu)</span>
        <span class="ai-scenario-num">${remainingMoney > 0 ? remPansBestSeller : 0} chảo</span>
        <span class="ai-scenario-sub">${remainingMoney > 0 ? 'nhanh nhất' : 'đã hòa vốn'}</span>
      </div>
      <div class="ai-scenario-tile highlight">
        <span class="ai-scenario-label">Cơ cấu TB quán<br/>(${formatMoney(avgPricePerPan)}/chảo)</span>
        <span class="ai-scenario-num">${remainingMoney > 0 ? remPansAvg : 0} chảo</span>
        <span class="ai-scenario-sub">${remainingMoney > 0 ? 'sát thực tế' : 'đã hòa vốn'}</span>
      </div>
      <div class="ai-scenario-tile">
        <span class="ai-scenario-label">Chảo 33k<br/>(Chảo 1 / Chảo 2)</span>
        <span class="ai-scenario-num">${remainingMoney > 0 ? remPansStandard : 0} chảo</span>
        <span class="ai-scenario-sub">${remainingMoney > 0 ? 'còn lại' : 'đã hòa vốn'}</span>
      </div>
    </div>
    <div class="ai-insight-tip">
      <strong>Gợi ý ${dowInfo.name} (từ 32 ngày Tháng 4):</strong> DT TB ${formatMoney(dowInfo.avgRev)} · Chi TB ${formatMoney(dowInfo.avgChi)}. ${dowInfo.tip}${costWarning}
    </div>
  `;

  // Period Statistics
  const today = state.today;
  const yesterday = getTodayStr(-1);
  const weekAgo = getTodayStr(-6);
  const inRange = (d) =>
    state.statsRange === 'today' ? d === today :
    state.statsRange === 'yesterday' ? d === yesterday :
    state.statsRange === '7d' ? d >= weekAgo && d <= today : true;

  const rangeBills = state.allBills.filter((b) => b.kitchenStatus !== 'cancelled' && inRange(b.date));
  const rangeMarket = state.marketItems.filter((m) => inRange(m.date));

  let totalRev = 0, cashRev = 0, cashCnt = 0, qrRev = 0, qrCnt = 0, unpaidRev = 0;
  const durations = [];
  const itemStats = {};
  state.menu.forEach((m) => { itemStats[m.id] = { name: m.name, category: m.category, qty: 0, rev: 0 }; });

  let eggOpla = 0, eggChin = 0;

  rangeBills.forEach((b) => {
    const t = Number(b.total) || 0;
    totalRev += t;
    if (b.paymentStatus === 'paid') {
      if (b.paymentMethod === 'qr') { qrRev += t; qrCnt += 1; }
      else { cashRev += t; cashCnt += 1; }
      if (b.serviceDurationMin && Number(b.serviceDurationMin) > 0) durations.push(Number(b.serviceDurationMin));
    } else {
      unpaidRev += t;
    }

    (b.items || []).forEach((it) => {
      const qty = Number(it.qty) || 0;
      const rev = qty * (Number(it.unitPrice) || 0);
      if (!itemStats[it.itemId]) itemStats[it.itemId] = { name: it.name, category: it.category || 'main', qty: 0, rev: 0 };
      itemStats[it.itemId].qty += qty;
      itemStats[it.itemId].rev += rev;
      if (it.eggStyle === 'Ốp la') eggOpla += qty;
      else if (it.eggStyle === 'Chín' || it.eggStyle === 'Chín kỹ') eggChin += qty;
    });
  });

  const marketCost = rangeMarket.reduce((s, m) => s + (Number(m.totalCost) || 0), 0);
  const avgDurText = durations.length ? `${Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)} phút` : '—';
  const durSub = durations.length ? `${durations.length} lượt checkout (${Math.min(...durations)}p – ${Math.max(...durations)}p)` : 'Chưa có lượt checkout';

  // 4 Sculpted Metric Tiles for Analytics
  document.getElementById('analyticsMetrics').innerHTML = `
    <div class="metric-card">
      <div class="metric-label">Tổng doanh thu</div>
      ${sculptIcon('file', 'an1')}
      <div class="metric-value" style="color:var(--accent);">${formatMoney(totalRev)}</div>
      <div class="metric-foot">${rangeBills.length} đơn · Chưa TT ${formatMoney(unpaidRev)}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Tiền mặt</div>
      ${sculptIcon('bolt', 'an2')}
      <div class="metric-value">${formatMoney(cashRev)}</div>
      <div class="metric-foot">${cashCnt} đơn đã thu tiền mặt</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Chuyển khoản QR</div>
      ${sculptIcon('check', 'an3')}
      <div class="metric-value">${formatMoney(qrRev)}</div>
      <div class="metric-foot">${qrCnt} đơn chuyển khoản</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">TG phục vụ TB</div>
      ${sculptIcon('clock', 'an4')}
      <div class="metric-value">${avgDurText}</div>
      <div class="metric-foot">${durSub}</div>
    </div>
  `;

  const sortByQtyDesc = (a, b) => (b.qty - a.qty) || (b.rev - a.rev) || a.name.localeCompare(b.name, 'vi');
  const allStats = Object.values(itemStats);
  const mainList = allStats.filter((i) => i.category === 'main').sort(sortByQtyDesc);
  const addonList = allStats.filter((i) => i.category !== 'main').sort(sortByQtyDesc);

  const renderStatRows = (arr, isAddonTable) => {
    const maxQ = Math.max(1, ...arr.map((i) => i.qty));
    return arr
      .map((it, idx) => {
        const w = Math.round((it.qty / maxQ) * 100);
        const rank = `<span style="display:inline-block;min-width:22px;font-size:0.74rem;font-weight:800;color:var(--text-tertiary);">#${idx + 1}</span>`;
        return `
          <div class="stat-item-row">
            <div class="stat-item-head">
              <span class="stat-item-name">${rank}${escapeHtml(it.name)}</span>
              <div class="stat-item-nums">
                <span class="stat-item-qty" style="font-size:0.92rem;font-weight:800;">${it.qty} phần</span>
                <span class="stat-item-rev">${formatMoney(it.rev)}</span>
              </div>
            </div>
            <div class="stat-bar-track"><div class="stat-bar-fill ${isAddonTable ? 'addon' : ''}" style="width:${w}%"></div></div>
          </div>
        `;
      })
      .join('');
  };

  const mainQtyTotal = mainList.reduce((s, i) => s + i.qty, 0);
  const mainRevTotal = mainList.reduce((s, i) => s + i.rev, 0);
  const mainSubEl = document.getElementById('statMainSummary');
  if (mainSubEl) mainSubEl.textContent = `${mainQtyTotal} phần · ${formatMoney(mainRevTotal)} · Nhiều → ít`;
  document.getElementById('statItemsBreakdown').innerHTML = renderStatRows(mainList, false);

  const addonQtyTotal = addonList.reduce((s, i) => s + i.qty, 0);
  const addonRevTotal = addonList.reduce((s, i) => s + i.rev, 0);
  const addonSubEl = document.getElementById('statAddonsSummary');
  if (addonSubEl) addonSubEl.textContent = `${addonQtyTotal} phần · ${formatMoney(addonRevTotal)} · Nhiều → ít`;
  const addonEl = document.getElementById('statAddonsBreakdown');
  if (addonEl) addonEl.innerHTML = renderStatRows(addonList, true);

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
        <div class="stat-bar-track"><div class="stat-bar-fill" style="width:${oplaPct}%;background:#ef986d;"></div></div>
      </div>
      <div class="stat-item-row">
        <div class="stat-item-head">
          <span class="stat-item-name" style="display:flex;align-items:center;gap:6px;"><span class="egg-dot chinky"></span>Trứng Chín</span>
          <span class="mono" style="font-weight:700;">${eggChin} chảo (${chinPct}%)</span>
        </div>
        <div class="stat-bar-track"><div class="stat-bar-fill" style="width:${chinPct}%;background:#4263ec;"></div></div>
      </div>
      <div class="form-grid-2" style="margin-top:4px;">
        <div class="waterfall-box"><span class="waterfall-label">Tổng chảo chính bán</span><span class="waterfall-val" style="font-size:1.05rem;">${totalEggs} chảo</span></div>
        <div class="waterfall-box"><span class="waterfall-label">Chi đi chợ trong kỳ</span><span class="waterfall-val" style="font-size:1.05rem;">${formatMoney(marketCost)}</span></div>
      </div>
    </div>
  `;

  // Client Desk Right-Column Activity Timeline
  document.getElementById('timelineTodayTag').textContent = formatDateVN(state.today);
  const recentBills = [...todayBills].sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')).slice(0, 6);
  const tlEl = document.getElementById('activityTimeline');
  if (!recentBills.length) {
    tlEl.innerHTML = `<div style="font-size:0.78rem;color:var(--text-tertiary);">Chưa có hoạt động đơn hàng hôm nay.</div>`;
  } else {
    tlEl.innerHTML = recentBills
      .map((b) => {
        const isPaid = b.paymentStatus === 'paid';
        const title = isPaid
          ? `${b.tableName} đã Check-out (${b.serviceDurationMin || 1}p)`
          : `${b.tableName} · ${statusMeta(b.kitchenStatus).label}`;
        const meta = `${formatClock(b.updatedAt || b.createdAt)} · Bill #${String(b.queueNo).padStart(2, '0')} · ${formatMoney(b.total)}`;
        return `
          <div class="tl-event">
            <div class="tl-track"></div>
            <div>
              <div class="tl-title">${escapeHtml(title)}</div>
              <div class="tl-meta">${escapeHtml(meta)}</div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  renderSidebarWidgets();
}

/* ============================================================================
 * VIEW 5: CÀI ĐẶT (ADMIN)
 * ========================================================================== */
function renderSettings() {
  document.getElementById('cfgGasUrl').value = api.getGasUrl();
  document.getElementById('cfgShopName').value = state.config.shop_name || 'Ốp La Chảo 27';
  document.getElementById('cfgShopAddress').value = state.config.shop_address || '';
  document.getElementById('cfgShopPhone').value = state.config.shop_phone || '';
  document.getElementById('cfgQrNote').value = state.config.qr_note || '';
  document.getElementById('cfgUserPin').value = state.config.user_pin || '1111';
  document.getElementById('cfgAdminPin').value = state.config.admin_pin || '9999';
  document.getElementById('cfgShiftStart').value = normalizeHHMM(state.config.shift_start, '06:00');
  document.getElementById('cfgShiftEnd').value = normalizeHHMM(state.config.shift_end, '12:00');
  document.getElementById('cfgEnforceShift').checked = isShiftEnforced();

  const qrVal = state.pendingQrDataUrl !== null ? state.pendingQrDataUrl : state.config.qr_image_url || '';
  document.getElementById('cfgQrUrl').value = qrVal.startsWith('data:') ? '' : qrVal;
  renderQrPreviewBox(qrVal);

  const formatPriceDots = (val) => {
    const digits = String(val ?? '').replace(/\D/g, '');
    return digits ? String(Number(digits)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '';
  };

  const menuPriceListEl = document.getElementById('cfgMenuPriceList');
  menuPriceListEl.innerHTML = state.menu
    .map(
      (m) => `
      <div class="menu-price-row">
        <div>
          <div style="font-weight:700;font-size:0.86rem;">${escapeHtml(m.name)}</div>
          <div style="font-size:0.72rem;color:var(--text-tertiary);">${m.category === 'main' ? 'Món chính' : m.category === 'drink' ? 'Nước uống' : 'Gọi thêm'}</div>
        </div>
        <input type="text" inputmode="numeric" class="input mono" style="text-align:right;font-weight:700;" data-menu-price-id="${m.id}" value="${formatPriceDots(m.price)}" />
      </div>
    `
    )
    .join('');

  if (!menuPriceListEl.dataset.dotBound) {
    menuPriceListEl.dataset.dotBound = '1';
    menuPriceListEl.addEventListener('input', (e) => {
      const inp = e.target.closest('[data-menu-price-id]');
      if (!inp) return;
      const fromRight = inp.value.length - (inp.selectionStart ?? inp.value.length);
      const formatted = formatPriceDots(inp.value);
      if (inp.value !== formatted) {
        inp.value = formatted;
        const pos = Math.max(0, formatted.length - fromRight);
        try { inp.setSelectionRange(pos, pos); } catch {}
      }
    });
  }

  renderChecklistEditor();
}

function renderChecklistEditor(overrideCfg = null) {
  const cfg = overrideCfg || getChecklistConfig();
  const subInput = document.getElementById('cfgChecklistSubtitle');
  const listEl = document.getElementById('cfgChecklistEditorList');
  if (!subInput || !listEl) return;

  subInput.value = cfg.subtitle || DEFAULT_CHECKLIST.subtitle;
  listEl.innerHTML = (cfg.groups || [])
    .map(
      (g, idx) => `
      <div class="checklist-editor-group" data-cl-group="${idx}">
        <div class="checklist-editor-head">
          <input type="text" class="input" data-cl-title value="${escapeHtml(g.title)}" placeholder="Tên nhóm công việc (VD: 1. Trước giờ bán)" />
          <button type="button" class="btn btn-danger-soft btn-sm" data-del-cl-group="${idx}" title="Xóa nhóm này">Xóa</button>
        </div>
        <div class="field">
          <label class="field-label">Các đầu việc (mỗi dòng là 1 ô checkbox cho nhân viên tick)</label>
          <textarea class="input" rows="4" data-cl-items style="min-height:92px;line-height:1.5;">${escapeHtml((g.items || []).join('\n'))}</textarea>
        </div>
        <div class="field">
          <label class="field-label">Ghi chú / Lưu ý nổi bật (để trống nếu không cần)</label>
          <input type="text" class="input" data-cl-warning value="${escapeHtml(g.warning || '')}" placeholder="Lưu ý quan trọng cho nhóm này..." />
        </div>
      </div>
    `
    )
    .join('');
}

function readChecklistEditorData() {
  const subtitle = (document.getElementById('cfgChecklistSubtitle')?.value || '').trim() || DEFAULT_CHECKLIST.subtitle;
  const groupEls = Array.from(document.querySelectorAll('#cfgChecklistEditorList [data-cl-group]'));
  const groups = groupEls
    .map((el, idx) => {
      const title = (el.querySelector('[data-cl-title]')?.value || '').trim() || `Nhóm ${idx + 1}`;
      const rawItems = el.querySelector('[data-cl-items]')?.value || '';
      const items = rawItems
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const warning = (el.querySelector('[data-cl-warning]')?.value || '').trim();
      return { title, items, warning };
    })
    .filter((g) => g.items.length > 0 || g.title);
  return { subtitle, groups };
}

function renderQrPreviewBox(src) {
  const box = document.getElementById('cfgQrPreview');
  box.innerHTML = src
    ? `<img src="${escapeHtml(src)}" alt="QR Quán" />`
    : `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3z"/><path d="M14 20h7"/></svg><span>Chưa có ảnh QR quán</span>`;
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
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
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
  closeMobileDrawer();
  state.pinTargetRole = defaultTarget || (state.role === 'admin' ? 'user' : 'admin');
  openModal('roleModal');
  updateRoleModalUI();
}

function updateRoleModalUI() {
  document.querySelectorAll('#roleSelectSegmented [data-target-role]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.targetRole === state.pinTargetRole);
  });
  const isTargetAdmin = state.pinTargetRole === 'admin';
  document.getElementById('pinEntryWrap').style.display = isTargetAdmin ? 'block' : 'none';
  document.getElementById('btnConfirmUserRole').style.display = isTargetAdmin ? 'none' : 'inline-flex';
  document.getElementById('pinHintText').textContent = isTargetAdmin
    ? 'Nhập mã PIN Quản trị viên'
    : 'Chế độ Nhân viên: Check-in ca (06:00–12:00), Checklist, Sơ đồ bàn, Order & Tính tiền';
  document.getElementById('pinErrorMsg').textContent = '';

  if (state.pinCodeInput) {
    state.pinCodeInput.reset(isTargetAdmin);
  }
}

/* ============================================================================
 * MASTER RENDER & EVENT BINDING
 * ========================================================================== */
function renderAll(isSilentPoll = false) {
  const name = state.config.shop_name || 'Ốp La Chảo 27';
  document.getElementById('headerShopName').textContent = name;
  document.getElementById('sidebarShopName').textContent = name;
  const crumbShop = document.getElementById('crumbShop');
  if (crumbShop) crumbShop.textContent = name;
  renderSolarLunarBadges();
  if (!isSilentPoll) updateHeaderBreadcrumb(true);

  renderTables();
  renderOrderTableChips();
  renderMenu();
  renderCartPanels();
  renderBills();

  if (state.activeView === 'bills' && !isSilentPoll) {
    loadCaMauWeather(document.getElementById('billsWeatherCard'));
  }
  if (state.activeView === 'analytics') renderAnalytics();
  if (state.activeView === 'logs') renderLogs();
  if (state.activeView === 'settings' && !isSilentPoll) renderSettings();

  if (!isSilentPoll && ['tables', 'analytics', 'logs'].includes(state.activeView)) {
    animateNumbersIn(`#view-${state.activeView}`, state.activeView);
  }
}

function initTheme() {
  setTheme(localStorage.getItem('bmc_pos_theme_v1') || 'light');
}

function setTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('bmc_pos_theme_v1', theme);
  document.getElementById('themeIconSun').style.display = theme === 'dark' ? 'none' : 'block';
  document.getElementById('themeIconMoon').style.display = theme === 'dark' ? 'block' : 'none';
}

function bindEvents() {
  // Expanding Side Rail (Lucian #040)
  const appShell = document.getElementById('appShell');
  if (appShell) {
    state.sideRail = createExpandingSideRail(appShell);
  }

  // Header Breadcrumb (Lucian #415)
  const headerBc = document.getElementById('headerBreadcrumb');
  if (headerBc) {
    state.breadcrumb = createHeaderBreadcrumb(headerBc, {
      onNavigate: (step) => {
        if (step.view && step.view !== state.activeView) {
          switchView(step.view);
        }
      }
    });
    updateHeaderBreadcrumb(true);
  }

  // Mobile Sidebar Drawer
  document.getElementById('mobileMenuBtn').addEventListener('click', () => {
    document.body.classList.toggle('mobile-nav-open');
    if (document.body.classList.contains('mobile-nav-open')) {
      requestAnimationFrame(() => state.sideRail?.sync());
    }
  });
  document.getElementById('navShade').addEventListener('click', closeMobileDrawer);

  // Theme & Refresh
  document.getElementById('btnThemeToggle').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    setTheme(cur === 'dark' ? 'light' : 'dark');
  });
  document.getElementById('btnRefresh').addEventListener('click', () => loadData(false));

  // Shift Gate & Checklist
  document.getElementById('btnShiftCheckIn').addEventListener('click', () => beginStaffCheckIn(false));
  document.getElementById('btnShiftDemoBypass').addEventListener('click', () => beginStaffCheckIn(true));
  document.getElementById('btnShiftGateAdmin').addEventListener('click', () => openRoleModal('admin'));
  document.getElementById('btnOpenChecklist').addEventListener('click', () => openChecklistModal(false));
  document.getElementById('btnStaffCheckout').addEventListener('click', () => {
    performLogout();
  });
  document.getElementById('btnLogout')?.addEventListener('click', performLogout);
  document.getElementById('btnSidebarLogout')?.addEventListener('click', performLogout);
  document.getElementById('checklistScrollBody').addEventListener('scroll', updateChecklistScrollState);
  document.getElementById('btnAckChecklist').addEventListener('click', acknowledgeChecklist);

  // Takeaway quick buttons
  ['btnQuickTakeaway', 'btnQuickTakeawayBottom'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('click', () => {
        selectOrderTable('mang_ve', 'Mang về');
        switchView('order');
      });
    }
  });

  // Role switchers
  document.getElementById('btnRoleSwitch').addEventListener('click', () => openRoleModal());
  document.getElementById('btnSidebarRole').addEventListener('click', () => openRoleModal());
  document.querySelectorAll('#roleSelectSegmented [data-target-role]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.pinTargetRole = btn.dataset.targetRole;
      updateRoleModalUI();
    });
  });
  const adminPinRoot = document.getElementById('adminPinCode');
  if (adminPinRoot) {
    state.pinCodeInput = createPinCodeInput(adminPinRoot, {
      getExpectedPin: () => String(state.config.admin_pin || '9999'),
      onSuccess: () => {
        document.getElementById('pinErrorMsg').textContent = '';
        applyRole('admin');
        closeModal('roleModal');
        logActivity('auth', 'Đăng nhập quyền Quản lý (Admin)', 'Xác thực PIN quản trị thành công', { role: 'admin', actor: 'Quản lý' });
        showToast('Đã mở quyền Quản lý (Admin)');
      },
      onWrong: () => {
        document.getElementById('pinErrorMsg').textContent = 'Sai mã PIN, vui lòng thử lại!';
      }
    });
  }
  document.getElementById('btnConfirmUserRole').addEventListener('click', () => {
    if (state.role === 'admin') {
      logActivity('auth', 'Chuyển sang chế độ Nhân viên', 'Thoát quyền Quản lý về giao diện Nhân viên', { role: 'admin', actor: 'Quản lý' });
    }
    applyRole('user');
    closeModal('roleModal');
  });

  // Modal close handlers
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.closeModal;
      if (id === 'checklistModal' && state.checklistMandatory) return;
      closeModal(id);
    });
  });
  document.querySelectorAll('.modal-backdrop').forEach((bd) => {
    bd.addEventListener('click', (e) => {
      if (e.target !== bd) return;
      if (bd.id === 'checklistModal' && state.checklistMandatory) return;
      bd.classList.remove('open');
    });
  });

  // Order meta inputs
  document.getElementById('orderTableInput').addEventListener('input', (e) => {
    state.takeawayCustomerName = e.target.value;
    renderCartPanels();
  });

  const noteInput = document.getElementById('orderNoteInput');
  document.querySelectorAll('#quickNoteChips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const txt = chip.dataset.note;
      const parts = (noteInput.value || '').split(',').map((s) => s.trim()).filter(Boolean);
      const idx = parts.indexOf(txt);
      if (idx >= 0) { parts.splice(idx, 1); chip.classList.remove('active'); }
      else { parts.push(txt); chip.classList.add('active'); }
      noteInput.value = parts.join(', ');
      state.orderNote = noteInput.value;
      renderCartPanels();
    });
  });
  noteInput.addEventListener('input', () => { state.orderNote = noteInput.value; renderCartPanels(); });
  document.getElementById('btnClearNote').addEventListener('click', () => {
    noteInput.value = ''; state.orderNote = '';
    document.querySelectorAll('#quickNoteChips .chip').forEach((c) => c.classList.remove('active'));
    renderCartPanels();
  });

  document.getElementById('btnClearCartDesktop').addEventListener('click', clearCart);
  document.getElementById('mobileCartBar').addEventListener('click', () => openModal('cartModal'));

  // Delegated click handler (covers dynamically rendered buttons & [data-view] metric cards too!)
  document.body.addEventListener('click', async (e) => {
    const viewBtn = e.target.closest('[data-view]');
    if (viewBtn) {
      switchView(viewBtn.dataset.view);
      return;
    }

    const scrollFloor = e.target.closest('[data-scroll-floor]');
    if (scrollFloor) {
      document.querySelector('.floor-plan-wrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    const tileBtn = e.target.closest('[data-table-tile]');
    if (tileBtn) {
      handleTableTileClick(tileBtn.dataset.tableTile);
      return;
    }

    const tblChip = e.target.closest('[data-select-table]');
    if (tblChip) {
      selectOrderTable(tblChip.dataset.selectTable, tblChip.dataset.tableLabel);
      return;
    }

    const stepBtn = e.target.closest('[data-cart-op]');
    if (stepBtn) {
      changeCartItem(stepBtn.dataset.item, stepBtn.dataset.egg || '', stepBtn.dataset.cartOp === 'plus' ? 1 : -1);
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

    const addMoreBtn = e.target.closest('[data-add-more-table]');
    if (addMoreBtn) {
      const tbl = TABLE_LAYOUT.find((t) => t.id === addMoreBtn.dataset.addMoreTable);
      if (tbl) {
        selectOrderTable(tbl.id, tbl.name);
        switchView('order');
        showToast(`Đang gọi thêm món cho ${tbl.name}`);
      }
      return;
    }

    const delBillBtn = e.target.closest('[data-delete-bill]');
    if (delBillBtn) {
      deleteActiveBill(delBillBtn.dataset.deleteBill);
      return;
    }

    const delMktBtn = e.target.closest('[data-del-market]');
    if (delMktBtn) {
      try {
        const delId = delMktBtn.dataset.delMarket;
        const target = state.marketItems.find((m) => m.id === delId);
        await api.deleteMarketItem(delId);
        logActivity(
          'market',
          'Xóa mốc chi phí hòa vốn',
          target ? `${target.itemName} · ${formatMoney(target.totalCost)} (${formatDateVN(target.date)})` : `ID ${delId}`
        );
        await loadData(true);
        renderAnalytics();
        showToast('Đã xóa khoản chi phí');
      } catch (err) {
        showToast(`Lỗi xóa: ${err.message}`);
      }
    }
  });

  // Manual daily Break-even cost form (inside Analytics)
  const mktDateEl = document.getElementById('marketDateInput');
  if (mktDateEl) {
    mktDateEl.addEventListener('change', (e) => {
      state.marketDate = e.target.value || state.today;
      renderMarket();
    });
  }

  const beCostInput = document.getElementById('beManualCostInput');
  if (beCostInput) {
    beCostInput.addEventListener('input', () => {
      const digits = String(beCostInput.value || '').replace(/\D/g, '');
      beCostInput.value = digits ? String(Number(digits)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '';
    });
  }

  const manualBeForm = document.getElementById('manualBreakevenForm');
  if (manualBeForm) {
    manualBeForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnAddManualBreakeven');
      const rawDigits = String(beCostInput?.value || '').replace(/\D/g, '');
      const totalCost = rawDigits ? Number(rawDigits) : 0;
      if (totalCost <= 0) {
        showToast('Vui lòng nhập số tiền lớn hơn 0');
        return;
      }
      const note = document.getElementById('beManualNoteInput')?.value.trim() || '';
      const itemName = note || `Chi phí ngày ${formatDateVN(state.marketDate)}`;

      btn?.classList.add('is-loading');
      try {
        await api.addMarketItem({
          date: state.marketDate,
          itemName,
          qty: 1,
          unit: 'ngày',
          unitPrice: totalCost,
          totalCost,
          note
        });
        logActivity('market', 'Nhập mốc hòa vốn ngày', `${itemName} · ${formatMoney(totalCost)} (${formatDateVN(state.marketDate)})`);
        manualBeForm.reset();
        await loadData(true);
        renderAnalytics();
        showToast(`Đã lưu chi phí ngày: ${formatMoney(totalCost)}`);
      } catch (err) {
        showToast(`Lỗi lưu mốc hòa vốn: ${err.message}`);
      } finally {
        btn?.classList.remove('is-loading');
      }
    });
  }

  // Analytics range tabs
  document.querySelectorAll('#statsRangeTabs [data-range]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.statsRange = btn.dataset.range;
      document.querySelectorAll('#statsRangeTabs [data-range]').forEach((b) => b.classList.toggle('active', b === btn));
      renderAnalytics();
    });
  });

  // Settings
  document.getElementById('btnConnectGas').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const url = document.getElementById('cfgGasUrl').value.trim();
    if (!url) { showToast('Vui lòng dán đường dẫn Web App URL của Google Apps Script'); return; }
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
      if (state.pendingQrDataUrl !== null) finalQr = state.pendingQrDataUrl;
      if (urlField) finalQr = urlField;

      await api.updateConfig({
        shop_name: document.getElementById('cfgShopName').value.trim() || 'Ốp La Chảo 27',
        shop_address: document.getElementById('cfgShopAddress').value.trim(),
        shop_phone: document.getElementById('cfgShopPhone').value.trim(),
        qr_note: document.getElementById('cfgQrNote').value.trim(),
        qr_image_url: finalQr
      });

      state.pendingQrDataUrl = null;
      logActivity('settings', 'Cập nhật thông tin quán & mã QR', `${document.getElementById('cfgShopName').value.trim() || 'Ốp La Chảo 27'} · ${document.getElementById('cfgShopPhone').value.trim()}`);
      await loadData(true);
      renderSettings();
      showToast('Đã lưu thông tin quán & mã QR');
    } catch (err) {
      showToast(`Lỗi lưu cấu hình: ${err.message}`);
    } finally {
      btn.classList.remove('is-loading');
    }
  });

  document.getElementById('btnSaveMenuPrices').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.classList.add('is-loading');
    try {
      const changed = [];
      const updatedMenu = state.menu.map((m) => {
        const input = document.querySelector(`[data-menu-price-id="${m.id}"]`);
        const rawDigits = input ? String(input.value || '').replace(/\D/g, '') : '';
        const nextPrice = input ? (rawDigits ? Number(rawDigits) : 0) : m.price;
        if (nextPrice !== m.price) changed.push(`${m.name}: ${formatMoney(m.price)} → ${formatMoney(nextPrice)}`);
        return { ...m, price: nextPrice };
      });
      await api.updateMenu(updatedMenu);
      logActivity('settings', 'Cập nhật bảng giá Menu', changed.length ? changed.join(' · ') : 'Lưu bảng giá Menu');
      await loadData(true);
      showToast('Đã cập nhật bảng giá Menu');
    } catch (err) {
      showToast(`Lỗi cập nhật giá: ${err.message}`);
    } finally {
      btn.classList.remove('is-loading');
    }
  });

  document.getElementById('btnSavePins').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const uPin = document.getElementById('cfgUserPin').value.trim();
    const aPin = document.getElementById('cfgAdminPin').value.trim();
    const shiftStart = document.getElementById('cfgShiftStart').value || '06:00';
    const shiftEnd = document.getElementById('cfgShiftEnd').value || '12:00';
    const enforceShift = document.getElementById('cfgEnforceShift').checked ? 'on' : 'off';
    if (aPin.length < 4) { showToast('Mã PIN Quản lý cần ít nhất 4 chữ số'); return; }

    btn.classList.add('is-loading');
    try {
      await api.updateConfig({
        user_pin: uPin || '1111', admin_pin: aPin,
        shift_start: shiftStart.replace(':', 'h'),
        shift_end: shiftEnd.replace(':', 'h'),
        enforce_shift_hours: enforceShift
      });
      logActivity(
        'settings',
        'Cập nhật giờ ca & Mã PIN',
        `Khung giờ ${shiftStart} – ${shiftEnd} · Giới hạn giờ: ${enforceShift === 'on' ? 'Bật' : 'Tắt'}`
      );
      await loadData(false);
      showToast(
        enforceShift === 'off'
          ? 'Đã tắt giới hạn giờ ca — Nhân viên có thể đăng nhập test ngay!'
          : `Đã lưu giờ ca (${shiftStart} – ${shiftEnd}) & Mã PIN`
      );
    } catch (err) {
      showToast(`Lỗi lưu cài đặt: ${err.message}`);
    } finally {
      btn.classList.remove('is-loading');
    }
  });

  // Staff checklist interactive ticking & clear ticks
  document.getElementById('checklistScrollBody').addEventListener('click', (e) => {
    const itemBtn = e.target.closest('[data-toggle-check]');
    if (!itemBtn) return;
    const key = itemBtn.dataset.toggleCheck;
    const ticks = loadChecklistTicks();
    if (ticks.has(key)) ticks.delete(key);
    else ticks.add(key);
    saveChecklistTicks(ticks);

    // Giữ nguyên vị trí cuộn khi cập nhật ô đã tick
    const scrollBox = document.getElementById('checklistScrollBody');
    const savedScrollTop = scrollBox.scrollTop;
    renderChecklistModalBody();
    scrollBox.scrollTop = savedScrollTop;
    updateChecklistScrollState();
  });

  document.getElementById('btnClearChecklistTicks').addEventListener('click', () => {
    saveChecklistTicks(new Set());
    const scrollBox = document.getElementById('checklistScrollBody');
    const savedScrollTop = scrollBox.scrollTop;
    renderChecklistModalBody();
    scrollBox.scrollTop = savedScrollTop;
    updateChecklistScrollState();
    showToast('Đã bỏ tick toàn bộ đầu việc hôm nay');
  });

  // Admin Checklist Editor actions
  document.getElementById('btnAddChecklistGroup').addEventListener('click', () => {
    const cur = readChecklistEditorData();
    cur.groups.push({
      title: `${cur.groups.length + 1}. Nhóm công việc mới`,
      items: ['Nhập đầu việc mới tại đây...'],
      warning: ''
    });
    renderChecklistEditor(cur);
  });

  document.getElementById('cfgChecklistEditorList').addEventListener('click', (e) => {
    const delBtn = e.target.closest('[data-del-cl-group]');
    if (!delBtn) return;
    const idx = Number(delBtn.dataset.delClGroup);
    const cur = readChecklistEditorData();
    if (cur.groups.length <= 1) {
      showToast('Cần giữ lại ít nhất 1 nhóm công việc');
      return;
    }
    cur.groups.splice(idx, 1);
    renderChecklistEditor(cur);
  });

  document.getElementById('btnResetChecklistDefault').addEventListener('click', () => {
    renderChecklistEditor(JSON.parse(JSON.stringify(DEFAULT_CHECKLIST)));
    showToast('Đã nạp lại mẫu gốc — bấm "Lưu nội dung Checklist" để áp dụng');
  });

  document.getElementById('btnSaveChecklistConfig').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const data = readChecklistEditorData();
    if (!data.groups.length || !data.groups.some((g) => g.items.length > 0)) {
      showToast('Vui lòng nhập ít nhất 1 đầu việc cho Checklist');
      return;
    }
    btn.classList.add('is-loading');
    try {
      await api.updateConfig({ checklist_json: JSON.stringify(data) });
      const totalTasks = data.groups.reduce((s, g) => s + g.items.length, 0);
      logActivity('settings', 'Cập nhật nội dung Checklist', `${data.groups.length} nhóm · ${totalTasks} đầu việc`);
      await loadData(true);
      renderSettings();
      showToast('Đã lưu nội dung Checklist mới!');
    } catch (err) {
      showToast(`Lỗi lưu Checklist: ${err.message}`);
    } finally {
      btn.classList.remove('is-loading');
    }
  });

  document.getElementById('btnPreviewChecklist').addEventListener('click', () => {
    openChecklistModal(false);
  });

  // Activity Logs (Admin) filters & export
  document.querySelectorAll('#logRoleFilter [data-log-role]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.logFilterRole = btn.dataset.logRole;
      document.querySelectorAll('#logRoleFilter [data-log-role]').forEach((b) => b.classList.toggle('active', b === btn));
      renderLogs();
    });
  });

  document.querySelectorAll('#logDateModeFilter [data-log-date-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.logDateMode = btn.dataset.logDateMode;
      document.querySelectorAll('#logDateModeFilter [data-log-date-mode]').forEach((b) => b.classList.toggle('active', b === btn));
      renderLogs();
    });
  });

  const logDatePicker = document.getElementById('logDatePicker');
  if (logDatePicker) {
    logDatePicker.addEventListener('change', (e) => {
      if (e.target.value) {
        state.logDateMode = 'pick';
        state.logDateValue = e.target.value;
        document.querySelectorAll('#logDateModeFilter [data-log-date-mode]').forEach((b) => b.classList.remove('active'));
        renderLogs();
      }
    });
  }

  document.querySelectorAll('#logTypeFilter [data-log-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.logFilterType = btn.dataset.logType;
      document.querySelectorAll('#logTypeFilter [data-log-type]').forEach((b) => b.classList.toggle('active', b === btn));
      renderLogs();
    });
  });

  const logSearchInput = document.getElementById('logSearchInput');
  if (logSearchInput) {
    logSearchInput.addEventListener('input', (e) => {
      state.logSearch = e.target.value || '';
      renderLogs();
    });
  }

  document.getElementById('btnResetLogFilters')?.addEventListener('click', () => {
    state.logFilterRole = 'all';
    state.logFilterType = 'all';
    state.logDateMode = 'today';
    state.logDateValue = state.today;
    state.logSearch = '';
    if (logSearchInput) logSearchInput.value = '';
    if (logDatePicker) logDatePicker.value = state.today;
    document.querySelectorAll('#logRoleFilter [data-log-role]').forEach((b) => b.classList.toggle('active', b.dataset.logRole === 'all'));
    document.querySelectorAll('#logDateModeFilter [data-log-date-mode]').forEach((b) => b.classList.toggle('active', b.dataset.logDateMode === 'today'));
    document.querySelectorAll('#logTypeFilter [data-log-type]').forEach((b) => b.classList.toggle('active', b.dataset.logType === 'all'));
    renderLogs();
  });

  document.getElementById('btnRefreshLogs')?.addEventListener('click', () => loadData(false));
  document.getElementById('btnExportLogsCsv')?.addEventListener('click', exportLogsCsv);
}

/* ============================================================================
 * ANTI DOUBLE-TAP ZOOM GUARD ON MOBILE
 * ========================================================================== */
function initTouchZoomGuard() {
  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e) => {
      const now = Date.now();
      const interactive = e.target && e.target.closest('button, a, input, select, textarea, label, [role="button"], .u255-cd');
      if (!interactive && now - lastTouchEnd <= 320) e.preventDefault();
      lastTouchEnd = now;
    },
    { passive: false }
  );
  document.addEventListener('gesturestart', (e) => e.preventDefault());
}

/* ============================================================================
 * BOOTSTRAP
 * ========================================================================== */
initTouchZoomGuard();
initTheme();
loadSavedShift();

state.kanbanBoard = createBillKanban(document.getElementById('billsKanbanBoard'), {
  onMove: (billId, fromCol, toCol) => {
    if (toCol === 2) {
      // Kéo vào cột "Đã thanh toán" -> mở cửa sổ Thanh toán để chọn Tiền mặt / QR
      renderBills();
      openCheckoutModal(billId);
      return;
    }
    const nextStatus = toCol === 0 ? 'pending' : 'cooking';
    handleBillStatusChange(billId, nextStatus);
  }
});

state.adminNotifier = createAdminNotifier(document.getElementById('adminNotifyWidget'), {
  onOpenBills: () => switchView('bills')
});

bindEvents();

const savedRole = localStorage.getItem('bmc_pos_session_v1');
applyRole(savedRole === 'admin' ? 'admin' : 'user');

loadData(false);
startPolling();
startShiftClockLoop();
