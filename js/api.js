/**
 * API & Local Data Store Layer — Ốp La Chảo 27 POS
 * - Hỗ trợ Live Google Apps Script Web App -> Google Sheets
 * - Demo Mode (LocalStorage v2) có sẵn menu thực tế Ốp La Chảo 27, sơ đồ 10 bàn,
 *   thời gian check-in/check-out khách và dữ liệu mẫu điểm hòa vốn.
 */

const DEFAULT_GAS_URL = 'https://script.google.com/macros/s/AKfycbxlruCV7pSkZte8dQ_MoYAZyCbBH2vhk2wv__Ky9A7BUSIVyMVG3Sca45laiWBRMO_c/exec';
export const DEFAULT_QR_IMAGE = 'assets/shop-qr-momo.jpg';

const STORAGE_KEYS = {
  GAS_URL: 'bmc_pos_gas_url_v2',
  DEMO_DB: 'bmc_pos_demo_db_v4',
  THEME: 'bmc_pos_theme_v1',
  SESSION: 'bmc_pos_session_v1',
  SHIFT: 'bmc_pos_staff_shift_v1'
};

/**
 * Sơ đồ 10 bàn thực tế Ốp La Chảo 27 (2 dãy: sát tường Bàn Inox 1–5 & ngoài trời Bàn 6–10)
 */
export const TABLE_LAYOUT = [
  { id: 'ban_1', name: 'Bàn 1', zone: 'wall', type: 'Bàn Inox' },
  { id: 'ban_2', name: 'Bàn 2', zone: 'wall', type: 'Bàn Inox' },
  { id: 'ban_3', name: 'Bàn 3', zone: 'wall', type: 'Bàn Inox' },
  { id: 'ban_4', name: 'Bàn 4', zone: 'wall', type: 'Bàn Inox' },
  { id: 'ban_5', name: 'Bàn 5', zone: 'wall', type: 'Bàn Inox' },
  { id: 'ban_6', name: 'Bàn 6', zone: 'street', type: 'Bàn Nhựa Đỏ' },
  { id: 'ban_7', name: 'Bàn 7', zone: 'street', type: 'Bàn Nhựa Đỏ' },
  { id: 'ban_8', name: 'Bàn 8', zone: 'street', type: 'Bàn Nhựa Đỏ' },
  { id: 'ban_9', name: 'Bàn 9', zone: 'street', type: 'Bàn Inox Ngoài' },
  { id: 'ban_10', name: 'Bàn 10', zone: 'street', type: 'Bàn Inox Ngoài' }
];

export function getTodayStr(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatMoney(amount) {
  const n = Math.round(Number(amount) || 0);
  return n.toLocaleString('vi-VN') + 'đ';
}

export function formatSignedMoney(amount) {
  const n = Math.round(Number(amount) || 0);
  if (n > 0) return '+' + n.toLocaleString('vi-VN') + 'đ';
  if (n < 0) return '-' + Math.abs(n).toLocaleString('vi-VN') + 'đ';
  return '0đ';
}

export function computeBreakEven(allBills, allMarket, targetDate) {
  const revByDate = {};
  const costByDate = {};
  const dateSet = new Set([targetDate]);

  (allBills || []).forEach((b) => {
    if (b.kitchenStatus === 'cancelled') return;
    if (b.date > targetDate) return;
    revByDate[b.date] = (revByDate[b.date] || 0) + (Number(b.total) || 0);
    dateSet.add(b.date);
  });

  (allMarket || []).forEach((m) => {
    if (m.date > targetDate) return;
    costByDate[m.date] = (costByDate[m.date] || 0) + (Number(m.totalCost) || 0);
    dateSet.add(m.date);
  });

  const sortedDates = Array.from(dateSet).sort();
  let carryIn = 0;

  for (const d of sortedDates) {
    if (d === targetDate) break;
    const dayTarget = carryIn + (costByDate[d] || 0);
    const dayRev = revByDate[d] || 0;
    carryIn = Math.max(0, dayTarget - dayRev);
  }

  const todayMarketCost = costByDate[targetDate] || 0;
  const todayTarget = carryIn + todayMarketCost;
  const todayRevenue = revByDate[targetDate] || 0;
  const diff = todayRevenue - todayTarget;

  return {
    date: targetDate,
    carryOverDeficit: carryIn,
    todayMarketCost,
    todayTarget,
    todayRevenue,
    diff,
    nextDayCarryEstimate: Math.max(0, todayTarget - todayRevenue)
  };
}

function createInitialDemoDB() {
  const today = getTodayStr(0);
  const yesterday = getTodayStr(-1);
  const now = Date.now();
  const isoAgo = (mins) => new Date(now - mins * 60000).toISOString();

  // Menu chính thức của Ốp La Chảo 27
  const menu = [
    {
      id: 'chao_dac_biet',
      name: 'Chảo Đặc Biệt',
      category: 'main',
      price: 38000,
      description: '1 Trứng, Bò, 1 Viên Xíu Mại, Xúc Xích, Chả chiên, Pate, Salad dầu giấm, 1 Bánh mì',
      badge: 'BEST SELLER',
      image: 'assets/menu/chao_dac_biet.jpg',
      active: true
    },
    {
      id: 'chao_bo_tieu_den',
      name: 'Chảo Bò Sốt Tiêu Đen',
      category: 'main',
      price: 38000,
      description: '1 Trứng, Bò, 1 Viên Xíu Mại, Chả chiên, Pate, Salad dầu giấm, 1 Bánh mì',
      badge: 'BEST SELLER',
      image: 'assets/menu/chao_bo_tieu_den.jpg',
      active: true
    },
    {
      id: 'chao_1',
      name: 'Chảo 1',
      category: 'main',
      price: 33000,
      description: '1 Trứng, 1 Viên Xíu Mại, Xúc Xích, Chả chiên, Pate, Salad dầu giấm, 1 Bánh mì',
      badge: '',
      image: 'assets/menu/chao_1.jpg',
      active: true
    },
    {
      id: 'chao_2',
      name: 'Chảo 2',
      category: 'main',
      price: 33000,
      description: '1 Trứng, Bò, Pate, Salad dầu giấm, 1 Bánh mì',
      badge: '',
      image: 'assets/menu/chao_2.jpg',
      active: true
    },
    {
      id: 'chao_3',
      name: 'Chảo 3',
      category: 'main',
      price: 28000,
      description: '1 Trứng, 1 Xíu mại, Pate, 2 Chả chiên, Salad dầu giấm, 1 Bánh mì',
      badge: '',
      image: 'assets/menu/chao_3.jpg',
      active: true
    },
    {
      id: 'chao_2_trung',
      name: 'Chảo 2 trứng không',
      category: 'main',
      price: 25000,
      description: '2 Trứng, Salad dầu giấm, 1 Bánh mì',
      badge: '',
      image: '',
      active: true
    },
    {
      id: 'chao_trung_xuc_xich',
      name: 'Chảo trứng xúc xích',
      category: 'main',
      price: 25000,
      description: 'Trứng, Xúc xích, Salad dầu giấm, 1 Bánh mì',
      badge: '',
      image: '',
      active: true
    },
    {
      id: 'chao_trung_xiu_mai',
      name: 'Chảo trứng xíu mại',
      category: 'main',
      price: 33000,
      description: 'Trứng, Xíu mại, Salad dầu giấm, 1 Bánh mì',
      badge: '',
      image: '',
      active: true
    },
    {
      id: 'banh_mi_them',
      name: 'Bánh mì thêm',
      category: 'addon',
      price: 4000,
      description: 'Ổ bánh mì nóng giòn',
      badge: '',
      image: '',
      active: true
    },
    {
      id: 'xiu_mai_them',
      name: 'Xíu mại thêm',
      category: 'addon',
      price: 7000,
      description: 'Viên xíu mại sốt cà chua',
      badge: '',
      image: '',
      active: true
    },
    {
      id: 'trung_them',
      name: 'Trứng thêm',
      category: 'addon',
      price: 5000,
      description: 'Thêm 1 trứng',
      badge: '',
      image: '',
      active: true
    },
    {
      id: 'xuc_xich_them',
      name: 'Xúc xích thêm',
      category: 'addon',
      price: 5000,
      description: 'Thêm xúc xích',
      badge: '',
      image: '',
      active: true
    },
    {
      id: 'cha_lua_them',
      name: 'Chả lụa thêm',
      category: 'addon',
      price: 5000,
      description: 'Thêm chả lụa',
      badge: '',
      image: '',
      active: true
    },
    {
      id: 'pate_them',
      name: 'Pate thêm',
      category: 'addon',
      price: 5000,
      description: 'Thêm pate béo mịn',
      badge: '',
      image: '',
      active: true
    },
    ...[
      ['tra_xanh', 'Trà Xanh'],
      ['pepsi', 'Pepsi'],
      ['coca', 'Coca'],
      ['sting', 'Sting'],
      ['seven_up', '7 Up']
    ].map(([id, name]) => ({
      id, name, category: 'drink', price: 15000, description: '', badge: '', image: '', active: true
    }))
  ];

  const config = {
    shop_name: 'Ốp La Chảo 27',
    shop_address: '158 Trần Hưng Đạo, Phường Tân Thành, Tp Cà Mau',
    shop_phone: '0949 582 512',
    qr_image_url: DEFAULT_QR_IMAGE,
    qr_note: 'Nhận chuyển khoản qua mọi ứng dụng · AIO-MOMO: 3309018',
    user_pin: '1111',
    admin_pin: '9999',
    shift_start: '06:00',
    shift_end: '12:00',
    enforce_shift_hours: 'true',
    activity_logs_json: JSON.stringify([
      {
        id: 'LG-DEMO-5',
        ts: `${today}T06:42:15+07:00`,
        date: today,
        role: 'staff',
        actor: 'Nhân viên phục vụ',
        type: 'order',
        action: 'Tạo đơn mới',
        detail: 'Bàn 1 · Bill #01 · 2× Chảo Đặc Biệt, 1× Bánh mì thêm · 80.000đ'
      },
      {
        id: 'LG-DEMO-4',
        ts: `${today}T06:35:08+07:00`,
        date: today,
        role: 'admin',
        actor: 'Quản lý',
        type: 'kitchen',
        action: 'Cập nhật trạng thái bếp',
        detail: 'Bàn 1 · Bill #01 · Chưa làm → Đang làm'
      },
      {
        id: 'LG-DEMO-3',
        ts: `${today}T06:18:40+07:00`,
        date: today,
        role: 'admin',
        actor: 'Quản lý',
        type: 'market',
        action: 'Thêm khoản đi chợ',
        detail: 'Thành Trinh · 1 lô · 480.000đ'
      },
      {
        id: 'LG-DEMO-2',
        ts: `${today}T06:05:12+07:00`,
        date: today,
        role: 'staff',
        actor: 'Nhân viên phục vụ',
        type: 'shift',
        action: 'Vào ca & xác nhận Checklist',
        detail: 'Bắt đầu ca sáng · Đã đọc hết quy trình vận hành'
      },
      {
        id: 'LG-DEMO-1',
        ts: `${yesterday}T10:55:00+07:00`,
        date: yesterday,
        role: 'admin',
        actor: 'Quản lý',
        type: 'payment',
        action: 'Thu tiền & Check-out bàn',
        detail: 'Tổng ca sáng hôm qua · 1.300.000đ · Tiền mặt'
      }
    ])
  };

  // Dữ liệu hôm qua: đi chợ 2.000.000đ, bán được 1.300.000đ => Âm 700.000đ chuyển sang hôm nay
  const marketItems = [
    {
      id: 'MC-Y1',
      date: yesterday,
      itemName: 'Trứng gà tươi',
      qty: 12,
      unit: 'vỉ',
      unitPrice: 35000,
      totalCost: 420000,
      note: 'Trứng mới',
      createdAt: `${yesterday}T05:30:00+07:00`
    },
    {
      id: 'MC-Y2',
      date: yesterday,
      itemName: 'Thịt bò & thịt xay xíu mại',
      qty: 6,
      unit: 'kg',
      unitPrice: 180000,
      totalCost: 1080000,
      note: 'Chợ sáng',
      createdAt: `${yesterday}T05:45:00+07:00`
    },
    {
      id: 'MC-Y3',
      date: yesterday,
      itemName: 'Bánh mì, pate, chả chiên, xúc xích & salad',
      qty: 1,
      unit: 'lô',
      unitPrice: 500000,
      totalCost: 500000,
      note: 'Nguyên liệu phụ',
      createdAt: `${yesterday}T05:55:00+07:00`
    },
    // Hôm nay đi chợ 1.500.000đ -> Base hòa vốn hôm nay = 700k + 1tr5 = 2.200.000đ
    {
      id: 'MC-T1',
      date: today,
      itemName: 'Trứng gà tươi',
      qty: 10,
      unit: 'vỉ',
      unitPrice: 35000,
      totalCost: 350000,
      note: 'Giao sáng',
      createdAt: isoAgo(180)
    },
    {
      id: 'MC-T2',
      date: today,
      itemName: 'Thịt bò & thịt xíu mại',
      qty: 4.5,
      unit: 'kg',
      unitPrice: 170000,
      totalCost: 765000,
      note: '',
      createdAt: isoAgo(170)
    },
    {
      id: 'MC-T3',
      date: today,
      itemName: 'Bánh mì ổ nóng',
      qty: 70,
      unit: 'ổ',
      unitPrice: 3500,
      totalCost: 245000,
      note: 'Lò bánh mì giao',
      createdAt: isoAgo(150)
    },
    {
      id: 'MC-T4',
      date: today,
      itemName: 'Salad, dưa leo, pate, chả chiên, gia vị',
      qty: 1,
      unit: 'phần',
      unitPrice: 140000,
      totalCost: 140000,
      note: '',
      createdAt: isoAgo(140)
    }
  ];

  // Bill hôm qua tổng 1.300.000đ
  const yesterdayBills = [
    {
      id: 'B-Y01',
      queueNo: 1,
      date: yesterday,
      createdAt: `${yesterday}T07:10:00+07:00`,
      tableId: 'ban_1',
      tableName: 'Tổng ca sáng hôm qua',
      items: [
        { itemId: 'chao_dac_biet', name: 'Chảo Đặc Biệt', category: 'main', eggStyle: 'Ốp la', qty: 10, unitPrice: 38000 },
        { itemId: 'chao_bo_tieu_den', name: 'Chảo Bò Sốt Tiêu Đen', category: 'main', eggStyle: 'Ốp la', qty: 8, unitPrice: 38000 },
        { itemId: 'chao_1', name: 'Chảo 1', category: 'main', eggStyle: 'Chín kỹ', qty: 8, unitPrice: 33000 },
        { itemId: 'chao_2', name: 'Chảo 2', category: 'main', eggStyle: 'Ốp la', qty: 6, unitPrice: 33000 },
        { itemId: 'chao_3', name: 'Chảo 3', category: 'main', eggStyle: 'Chín kỹ', qty: 4, unitPrice: 28000 },
        { itemId: 'banh_mi_them', name: 'Bánh mì thêm', category: 'addon', eggStyle: '', qty: 4, unitPrice: 4000 },
        { itemId: 'xiu_mai_them', name: 'Xíu mại thêm', category: 'addon', eggStyle: '', qty: 2, unitPrice: 7000 }
      ],
      note: '',
      total: 1300000,
      kitchenStatus: 'done',
      paymentStatus: 'paid',
      paymentMethod: 'cash',
      createdBy: 'Nhân viên',
      checkInAt: `${yesterday}T07:10:00+07:00`,
      checkOutAt: `${yesterday}T07:38:00+07:00`,
      serviceDurationMin: 28,
      updatedAt: `${yesterday}T07:38:00+07:00`
    }
  ];

  // Bill hôm nay (mô phỏng 1 bàn đã thanh toán xong, 2 bàn đang ngồi ăn, 1 đơn mang về)
  const codePrefix = today.replace(/-/g, '').slice(2);
  const todayBills = [
    {
      id: `B${codePrefix}-01`,
      queueNo: 1,
      date: today,
      createdAt: isoAgo(52),
      tableId: 'ban_2',
      tableName: 'Bàn 2',
      items: [
        { itemId: 'chao_dac_biet', name: 'Chảo Đặc Biệt', category: 'main', eggStyle: 'Ốp la', qty: 2, unitPrice: 38000 },
        { itemId: 'banh_mi_them', name: 'Bánh mì thêm', category: 'addon', eggStyle: '', qty: 1, unitPrice: 4000 }
      ],
      note: 'Ít hành, thêm tương ớt',
      total: 80000,
      kitchenStatus: 'done',
      paymentStatus: 'paid',
      paymentMethod: 'qr',
      createdBy: 'Nhân viên',
      checkInAt: isoAgo(52),
      checkOutAt: isoAgo(24),
      serviceDurationMin: 28,
      updatedAt: isoAgo(24)
    },
    {
      id: `B${codePrefix}-02`,
      queueNo: 2,
      date: today,
      createdAt: isoAgo(22),
      tableId: 'ban_1',
      tableName: 'Bàn 1',
      items: [
        { itemId: 'chao_bo_tieu_den', name: 'Chảo Bò Sốt Tiêu Đen', category: 'main', eggStyle: 'Ốp la', qty: 2, unitPrice: 38000 },
        { itemId: 'chao_1', name: 'Chảo 1', category: 'main', eggStyle: 'Chín kỹ', qty: 1, unitPrice: 33000 },
        { itemId: 'xiu_mai_them', name: 'Xíu mại thêm', category: 'addon', eggStyle: '', qty: 1, unitPrice: 7000 }
      ],
      note: 'Bò làm chín vừa',
      total: 116000,
      kitchenStatus: 'cooking',
      paymentStatus: 'unpaid',
      paymentMethod: '',
      createdBy: 'Nhân viên',
      checkInAt: isoAgo(22),
      checkOutAt: '',
      serviceDurationMin: null,
      updatedAt: isoAgo(12)
    },
    {
      id: `B${codePrefix}-03`,
      queueNo: 3,
      date: today,
      createdAt: isoAgo(11),
      tableId: 'ban_6',
      tableName: 'Bàn 6',
      items: [
        { itemId: 'chao_2', name: 'Chảo 2', category: 'main', eggStyle: 'Ốp la', qty: 1, unitPrice: 33000 },
        { itemId: 'chao_3', name: 'Chảo 3', category: 'main', eggStyle: 'Chín kỹ', qty: 1, unitPrice: 28000 },
        { itemId: 'banh_mi_them', name: 'Bánh mì thêm', category: 'addon', eggStyle: '', qty: 2, unitPrice: 4000 }
      ],
      note: '',
      total: 69000,
      kitchenStatus: 'pending',
      paymentStatus: 'unpaid',
      paymentMethod: '',
      createdBy: 'Nhân viên',
      checkInAt: isoAgo(11),
      checkOutAt: '',
      serviceDurationMin: null,
      updatedAt: isoAgo(11)
    },
    {
      id: `B${codePrefix}-04`,
      queueNo: 4,
      date: today,
      createdAt: isoAgo(4),
      tableId: 'mang_ve',
      tableName: 'Mang về — Anh Minh',
      items: [
        { itemId: 'chao_dac_biet', name: 'Chảo Đặc Biệt', category: 'main', eggStyle: 'Chín kỹ', qty: 1, unitPrice: 38000 }
      ],
      note: 'Để bánh mì riêng',
      total: 38000,
      kitchenStatus: 'pending',
      paymentStatus: 'unpaid',
      paymentMethod: '',
      createdBy: 'Nhân viên',
      checkInAt: isoAgo(4),
      checkOutAt: '',
      serviceDurationMin: null,
      updatedAt: isoAgo(4)
    }
  ];

  return {
    menu,
    config,
    bills: [...yesterdayBills, ...todayBills],
    marketItems,
    shifts: []
  };
}

function loadDemoDB() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DEMO_DB);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.menu) && Array.isArray(parsed.bills)) {
        return parsed;
      }
    }
  } catch (e) {}
  const initial = createInitialDemoDB();
  saveDemoDB(initial);
  return initial;
}

function saveDemoDB(db) {
  localStorage.setItem(STORAGE_KEYS.DEMO_DB, JSON.stringify(db));
}

export const api = {
  getGasUrl() {
    const saved = localStorage.getItem(STORAGE_KEYS.GAS_URL);
    if (saved === '__DEMO__') return '';
    return (saved || DEFAULT_GAS_URL || '').trim();
  },

  setGasUrl(url) {
    const clean = (url || '').trim();
    if (clean) localStorage.setItem(STORAGE_KEYS.GAS_URL, clean);
    else localStorage.setItem(STORAGE_KEYS.GAS_URL, '__DEMO__');
  },

  isLive() {
    return Boolean(this.getGasUrl());
  },

  getSavedShift() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SHIFT);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  },

  saveShiftLocal(shiftObj) {
    if (shiftObj) localStorage.setItem(STORAGE_KEYS.SHIFT, JSON.stringify(shiftObj));
    else localStorage.removeItem(STORAGE_KEYS.SHIFT);
  },

  resetDemoData(empty = false) {
    const base = createInitialDemoDB();
    if (empty) {
      base.bills = [];
      base.marketItems = [];
      base.shifts = [];
    }
    saveDemoDB(base);
  },

  async ping(urlOverride) {
    const url = (urlOverride || this.getGasUrl()).trim();
    if (!url) throw new Error('Chưa nhập URL Google Apps Script');
    const sep = url.includes('?') ? '&' : '?';
    const res = await fetch(`${url}${sep}action=ping`, { method: 'GET', redirect: 'follow' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'Phản hồi lỗi từ Apps Script');
    return data;
  },

  async bootstrap(targetDate = getTodayStr(0)) {
    if (this.isLive()) {
      const url = this.getGasUrl();
      const sep = url.includes('?') ? '&' : '?';
      const res = await fetch(`${url}${sep}action=bootstrap&date=${encodeURIComponent(targetDate)}`, {
        method: 'GET',
        redirect: 'follow'
      });
      if (!res.ok) throw new Error(`Không thể tải dữ liệu (HTTP ${res.status})`);
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Lỗi đọc Google Sheet');
      return data;
    }

    const db = loadDemoDB();
    const activeBills = db.bills.filter((b) => b.kitchenStatus !== 'cancelled');
    const todayBills = activeBills
      .filter((b) => b.date === targetDate)
      .sort((a, b) => a.queueNo - b.queueNo);
    const todayMarket = db.marketItems.filter((m) => m.date === targetDate);
    const breakeven = computeBreakEven(activeBills, db.marketItems, targetDate);

    return {
      ok: true,
      date: targetDate,
      serverTime: new Date().toISOString(),
      menu: db.menu,
      config: db.config,
      bills: todayBills,
      allBills: activeBills,
      marketItems: db.marketItems,
      todayMarket,
      breakeven
    };
  },

  async _postLive(action, data) {
    const url = this.getGasUrl();
    const res = await fetch(url, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, data })
    });
    if (!res.ok) throw new Error(`Lỗi gửi dữ liệu (HTTP ${res.status})`);
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || 'Google Apps Script trả về lỗi');
    return json;
  },

  async createBill(payload) {
    if (this.isLive()) return this._postLive('createBill', payload);

    const db = loadDemoDB();
    const dateStr = payload.date || getTodayStr(0);
    const sameDay = db.bills.filter((b) => b.date === dateStr);
    const maxQ = sameDay.reduce((m, b) => Math.max(m, Number(b.queueNo) || 0), 0);
    const queueNo = maxQ + 1;
    const pad2 = (n) => (n < 10 ? '0' + n : String(n));
    const billId = `B${dateStr.replace(/-/g, '').slice(2)}-${pad2(queueNo)}`;
    const nowIso = new Date().toISOString();

    const total = (payload.items || []).reduce(
      (s, it) => s + (Number(it.unitPrice) || 0) * (Number(it.qty) || 0),
      0
    );

    const bill = {
      id: billId,
      queueNo,
      date: dateStr,
      createdAt: nowIso,
      tableId: payload.tableId || 'mang_ve',
      tableName: payload.tableName || `Khách #${pad2(queueNo)}`,
      items: payload.items || [],
      note: payload.note || '',
      total,
      kitchenStatus: 'pending',
      paymentStatus: payload.paymentStatus || 'unpaid',
      paymentMethod: payload.paymentMethod || '',
      createdBy: payload.createdBy || 'Nhân viên',
      checkInAt: payload.checkInAt || nowIso,
      checkOutAt: '',
      serviceDurationMin: null,
      updatedAt: nowIso
    };

    db.bills.push(bill);
    saveDemoDB(db);
    return { ok: true, bill };
  },

  async addItemsToBill(billId, newItems, extraNote = '') {
    if (this.isLive()) {
      return this._postLive('addItemsToBill', { id: billId, items: newItems, note: extraNote });
    }

    const db = loadDemoDB();
    const bill = db.bills.find((b) => b.id === billId);
    if (!bill) throw new Error('Không tìm thấy bill đang phục vụ');

    const nowIso = new Date().toISOString();
    const tagged = (newItems || []).map((it) => ({
      ...it,
      isAddonOrder: true,
      addedAt: nowIso
    }));

    bill.items = [...(bill.items || []), ...tagged];
    bill.total = bill.items.reduce((s, it) => s + (Number(it.unitPrice) || 0) * (Number(it.qty) || 0), 0);
    if (extraNote) {
      bill.note = bill.note ? `${bill.note} | Gọi thêm: ${extraNote}` : `Gọi thêm: ${extraNote}`;
    }
    // Bật lại trạng thái pending để bếp nhận biết có món gọi thêm
    bill.kitchenStatus = 'cooking';
    bill.updatedAt = nowIso;
    saveDemoDB(db);
    return { ok: true, bill };
  },

  async updateBillStatus(id, kitchenStatus) {
    if (this.isLive()) return this._postLive('updateBillStatus', { id, kitchenStatus });
    const db = loadDemoDB();
    const bill = db.bills.find((b) => b.id === id);
    if (!bill) throw new Error('Không tìm thấy bill');
    bill.kitchenStatus = kitchenStatus;
    bill.updatedAt = new Date().toISOString();
    saveDemoDB(db);
    return { ok: true, id, kitchenStatus };
  },

  async cancelBill(id) {
    if (this.isLive()) return this._postLive('cancelBill', { id });
    const db = loadDemoDB();
    const bill = db.bills.find((b) => b.id === id);
    if (!bill) throw new Error('Không tìm thấy bill');
    bill.kitchenStatus = 'cancelled';
    bill.updatedAt = new Date().toISOString();
    saveDemoDB(db);
    return { ok: true, id, kitchenStatus: 'cancelled' };
  },

  async payBill(id, paymentMethod) {
    if (this.isLive()) return this._postLive('payBill', { id, paymentMethod });
    const db = loadDemoDB();
    const bill = db.bills.find((b) => b.id === id);
    if (!bill) throw new Error('Không tìm thấy bill');
    const nowIso = new Date().toISOString();
    const checkIn = bill.checkInAt || bill.createdAt || nowIso;
    const checkOut = bill.checkOutAt || nowIso;
    const durationMin = Math.max(1, Math.round((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 60000));

    bill.paymentStatus = 'paid';
    bill.paymentMethod = paymentMethod;
    bill.checkOutAt = checkOut;
    bill.serviceDurationMin = durationMin;
    bill.updatedAt = nowIso;
    saveDemoDB(db);
    return { ok: true, id, paymentStatus: 'paid', paymentMethod, checkOutAt: checkOut, serviceDurationMin: durationMin };
  },

  async staffCheckIn(payload) {
    if (this.isLive()) return this._postLive('staffCheckIn', payload);
    const db = loadDemoDB();
    const id = payload.id || 'SH-' + Date.now();
    db.shifts = db.shifts || [];
    db.shifts.push({ ...payload, id, checkOutAt: '', checkOutType: '' });
    saveDemoDB(db);
    return { ok: true, shiftId: id, checkInAt: payload.checkInAt };
  },

  async staffCheckOut(payload) {
    if (this.isLive()) return this._postLive('staffCheckOut', payload);
    const db = loadDemoDB();
    db.shifts = db.shifts || [];
    const found = db.shifts.find((s) => s.id === payload.shiftId);
    if (found) {
      found.checkOutAt = payload.checkOutAt || new Date().toISOString();
      found.checkOutType = payload.checkOutType || 'manual';
      saveDemoDB(db);
    }
    return { ok: true };
  },

  async addMarketItem(payload) {
    if (this.isLive()) return this._postLive('addMarketItem', payload);
    const db = loadDemoDB();
    const item = {
      id: 'MC-' + Date.now(),
      date: payload.date || getTodayStr(0),
      itemName: payload.itemName,
      qty: Number(payload.qty) || 1,
      unit: payload.unit || 'phần',
      unitPrice: Number(payload.unitPrice) || 0,
      totalCost: Number(payload.totalCost) || 0,
      note: payload.note || '',
      createdAt: new Date().toISOString()
    };
    db.marketItems.push(item);
    saveDemoDB(db);
    return { ok: true, item };
  },

  async deleteMarketItem(id) {
    if (this.isLive()) return this._postLive('deleteMarketItem', { id });
    const db = loadDemoDB();
    db.marketItems = db.marketItems.filter((m) => m.id !== id);
    saveDemoDB(db);
    return { ok: true, id };
  },

  async updateMenu(menu) {
    if (this.isLive()) return this._postLive('updateMenu', { menu });
    const db = loadDemoDB();
    db.menu = menu;
    saveDemoDB(db);
    return { ok: true, menu };
  },

  async updateConfig(patch) {
    if (this.isLive()) return this._postLive('updateConfig', patch);
    const db = loadDemoDB();
    db.config = { ...db.config, ...patch };
    saveDemoDB(db);
    return { ok: true, config: db.config };
  }
};
