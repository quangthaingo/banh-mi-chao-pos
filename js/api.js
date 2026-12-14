/**
 * API & Local Data Store Layer
 * - Tự động làm việc ở chế độ Live (Google Apps Script Web App -> Google Sheets)
 *   khi đã cấu hình GAS URL.
 * - Nếu chưa gắn GAS URL, chạy ở chế độ Demo LocalStorage với đầy đủ nghiệp vụ
 *   (bao gồm dữ liệu mẫu hôm qua âm 700k để thấy rõ cơ chế cộng dồn Điểm hòa vốn).
 */

const STORAGE_KEYS = {
  GAS_URL: 'bmc_pos_gas_url_v1',
  DEMO_DB: 'bmc_pos_demo_db_v1',
  THEME: 'bmc_pos_theme_v1',
  SESSION: 'bmc_pos_session_v1'
};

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

  const menu = [
    {
      id: 'chao_1',
      name: 'Chảo 1',
      category: 'main',
      price: 35000,
      description: 'Trứng, pate gan, xíu mại, bánh mì nóng',
      active: true
    },
    {
      id: 'chao_2',
      name: 'Chảo 2',
      category: 'main',
      price: 45000,
      description: 'Trứng, pate, xíu mại, xúc xích, phô mai, bánh mì',
      active: true
    },
    {
      id: 'chao_3',
      name: 'Chảo 3',
      category: 'main',
      price: 55000,
      description: 'Đặc biệt: Bò bít tết, trứng, pate, xíu mại, phô mai',
      active: true
    },
    {
      id: 'banh_mi_them',
      name: 'Bánh mì thêm',
      category: 'addon',
      price: 5000,
      description: 'Ổ bánh mì giòn nóng',
      active: true
    },
    {
      id: 'xiu_mai_them',
      name: 'Xíu mại thêm',
      category: 'addon',
      price: 10000,
      description: 'Phần xíu mại sốt cà',
      active: true
    }
  ];

  const config = {
    shop_name: 'Bánh Mì Chảo Quán',
    shop_address: '123 Đường Ẩm Thực, TP. Hồ Chí Minh',
    shop_phone: '0909 123 456',
    qr_image_url: '',
    qr_note: 'Quét mã QR chuyển khoản đúng số tiền bill',
    user_pin: '1111',
    admin_pin: '9999'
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
      note: 'Chợ đầu mối',
      createdAt: `${yesterday}T05:45:00+07:00`
    },
    {
      id: 'MC-Y3',
      date: yesterday,
      itemName: 'Bánh mì, pate, xúc xích & rau gia vị',
      qty: 1,
      unit: 'lô',
      unitPrice: 500000,
      totalCost: 500000,
      note: 'Nguyên liệu phụ',
      createdAt: `${yesterday}T06:00:00+07:00`
    },
    // Hôm nay đi chợ: 1.500.000đ -> Base hòa vốn hôm nay = 700k + 1tr5 = 2.200.000đ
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
      itemName: 'Thịt heo làm xíu mại & bò',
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
      itemName: 'Pate, bơ, hành ngò, tương ớt',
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
      createdAt: `${yesterday}T08:15:00+07:00`,
      tableName: 'Tổng ca sáng hôm qua',
      items: [
        { itemId: 'chao_1', name: 'Chảo 1', category: 'main', eggStyle: 'Ốp la', qty: 14, unitPrice: 35000 },
        { itemId: 'chao_2', name: 'Chảo 2', category: 'main', eggStyle: 'Chín kỹ', qty: 10, unitPrice: 45000 },
        { itemId: 'chao_3', name: 'Chảo 3', category: 'main', eggStyle: 'Ốp la', qty: 5, unitPrice: 55000 },
        { itemId: 'banh_mi_them', name: 'Bánh mì thêm', category: 'addon', eggStyle: '', qty: 7, unitPrice: 5000 },
        { itemId: 'xiu_mai_them', name: 'Xíu mại thêm', category: 'addon', eggStyle: '', qty: 5, unitPrice: 10000 }
      ],
      note: '',
      total: 1300000,
      kitchenStatus: 'done',
      paymentStatus: 'paid',
      paymentMethod: 'cash',
      createdBy: 'Nhân viên',
      updatedAt: `${yesterday}T11:30:00+07:00`
    }
  ];

  // Bill hôm nay đang hoạt động (4 đơn mẫu theo đúng thứ tự hàng đợi)
  const codePrefix = today.replace(/-/g, '').slice(2);
  const todayBills = [
    {
      id: `B${codePrefix}-01`,
      queueNo: 1,
      date: today,
      createdAt: isoAgo(38),
      tableName: 'Bàn 2',
      items: [
        { itemId: 'chao_2', name: 'Chảo 2', category: 'main', eggStyle: 'Ốp la', qty: 2, unitPrice: 45000 },
        { itemId: 'banh_mi_them', name: 'Bánh mì thêm', category: 'addon', eggStyle: '', qty: 1, unitPrice: 5000 }
      ],
      note: 'Ít hành, thêm tương ớt',
      total: 95000,
      kitchenStatus: 'done',
      paymentStatus: 'paid',
      paymentMethod: 'qr',
      createdBy: 'Nhân viên',
      updatedAt: isoAgo(25)
    },
    {
      id: `B${codePrefix}-02`,
      queueNo: 2,
      date: today,
      createdAt: isoAgo(22),
      tableName: 'Bàn 4',
      items: [
        { itemId: 'chao_3', name: 'Chảo 3', category: 'main', eggStyle: 'Chín kỹ', qty: 2, unitPrice: 55000 },
        { itemId: 'chao_1', name: 'Chảo 1', category: 'main', eggStyle: 'Ốp la', qty: 1, unitPrice: 35000 },
        { itemId: 'xiu_mai_them', name: 'Xíu mại thêm', category: 'addon', eggStyle: '', qty: 2, unitPrice: 10000 }
      ],
      note: 'Bò làm chín vừa',
      total: 165000,
      kitchenStatus: 'cooking',
      paymentStatus: 'unpaid',
      paymentMethod: '',
      createdBy: 'Nhân viên',
      updatedAt: isoAgo(12)
    },
    {
      id: `B${codePrefix}-03`,
      queueNo: 3,
      date: today,
      createdAt: isoAgo(9),
      tableName: 'Mang về — Anh Minh',
      items: [
        { itemId: 'chao_1', name: 'Chảo 1', category: 'main', eggStyle: 'Chín kỹ', qty: 2, unitPrice: 35000 },
        { itemId: 'banh_mi_them', name: 'Bánh mì thêm', category: 'addon', eggStyle: '', qty: 2, unitPrice: 5000 }
      ],
      note: 'Để bánh mì riêng',
      total: 80000,
      kitchenStatus: 'pending',
      paymentStatus: 'unpaid',
      paymentMethod: '',
      createdBy: 'Nhân viên',
      updatedAt: isoAgo(9)
    },
    {
      id: `B${codePrefix}-04`,
      queueNo: 4,
      date: today,
      createdAt: isoAgo(3),
      tableName: 'Bàn 1',
      items: [
        { itemId: 'chao_2', name: 'Chảo 2', category: 'main', eggStyle: 'Ốp la', qty: 1, unitPrice: 45000 },
        { itemId: 'chao_3', name: 'Chảo 3', category: 'main', eggStyle: 'Ốp la', qty: 1, unitPrice: 55000 },
        { itemId: 'xiu_mai_them', name: 'Xíu mại thêm', category: 'addon', eggStyle: '', qty: 1, unitPrice: 10000 }
      ],
      note: '',
      total: 110000,
      kitchenStatus: 'pending',
      paymentStatus: 'unpaid',
      paymentMethod: '',
      createdBy: 'Nhân viên',
      updatedAt: isoAgo(3)
    }
  ];

  return {
    menu,
    config,
    bills: [...yesterdayBills, ...todayBills],
    marketItems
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
    return (localStorage.getItem(STORAGE_KEYS.GAS_URL) || '').trim();
  },

  setGasUrl(url) {
    const clean = (url || '').trim();
    if (clean) {
      localStorage.setItem(STORAGE_KEYS.GAS_URL, clean);
    } else {
      localStorage.removeItem(STORAGE_KEYS.GAS_URL);
    }
  },

  isLive() {
    return Boolean(this.getGasUrl());
  },

  resetDemoData(empty = false) {
    if (empty) {
      const base = createInitialDemoDB();
      base.bills = [];
      base.marketItems = [];
      saveDemoDB(base);
      return;
    }
    saveDemoDB(createInitialDemoDB());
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
    if (this.isLive()) {
      return this._postLive('createBill', payload);
    }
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
      tableName: payload.tableName || `Khách #${pad2(queueNo)}`,
      items: payload.items || [],
      note: payload.note || '',
      total,
      kitchenStatus: 'pending',
      paymentStatus: payload.paymentStatus || 'unpaid',
      paymentMethod: payload.paymentMethod || '',
      createdBy: payload.createdBy || 'Nhân viên',
      updatedAt: nowIso
    };

    db.bills.push(bill);
    saveDemoDB(db);
    return { ok: true, bill };
  },

  async updateBillStatus(id, kitchenStatus) {
    if (this.isLive()) {
      return this._postLive('updateBillStatus', { id, kitchenStatus });
    }
    const db = loadDemoDB();
    const bill = db.bills.find((b) => b.id === id);
    if (!bill) throw new Error('Không tìm thấy bill');
    bill.kitchenStatus = kitchenStatus;
    bill.updatedAt = new Date().toISOString();
    saveDemoDB(db);
    return { ok: true, id, kitchenStatus };
  },

  async payBill(id, paymentMethod) {
    if (this.isLive()) {
      return this._postLive('payBill', { id, paymentMethod });
    }
    const db = loadDemoDB();
    const bill = db.bills.find((b) => b.id === id);
    if (!bill) throw new Error('Không tìm thấy bill');
    bill.paymentStatus = 'paid';
    bill.paymentMethod = paymentMethod;
    bill.updatedAt = new Date().toISOString();
    saveDemoDB(db);
    return { ok: true, id, paymentStatus: 'paid', paymentMethod };
  },

  async cancelBill(id) {
    if (this.isLive()) {
      return this._postLive('cancelBill', { id });
    }
    const db = loadDemoDB();
    const bill = db.bills.find((b) => b.id === id);
    if (bill) {
      bill.kitchenStatus = 'cancelled';
      bill.updatedAt = new Date().toISOString();
      saveDemoDB(db);
    }
    return { ok: true, id };
  },

  async addMarketItem(payload) {
    if (this.isLive()) {
      return this._postLive('addMarketItem', payload);
    }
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
    if (this.isLive()) {
      return this._postLive('deleteMarketItem', { id });
    }
    const db = loadDemoDB();
    db.marketItems = db.marketItems.filter((m) => m.id !== id);
    saveDemoDB(db);
    return { ok: true, id };
  },

  async updateMenu(menu) {
    if (this.isLive()) {
      return this._postLive('updateMenu', { menu });
    }
    const db = loadDemoDB();
    db.menu = menu;
    saveDemoDB(db);
    return { ok: true, menu };
  },

  async updateConfig(patch) {
    if (this.isLive()) {
      return this._postLive('updateConfig', patch);
    }
    const db = loadDemoDB();
    db.config = { ...db.config, ...patch };
    saveDemoDB(db);
    return { ok: true, config: db.config };
  }
};
