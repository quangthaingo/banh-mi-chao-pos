/**
 * ============================================================================
 * BÁNH MÌ CHẢO POS — GOOGLE APPS SCRIPT BACKEND (Google Sheets Database)
 * ============================================================================
 * Hướng dẫn nhanh:
 * 1. Tạo 1 file Google Sheet mới -> menu "Tiện ích mở rộng" -> "Apps Script".
 * 2. Dán toàn bộ code này vào file Code.gs và bấm Lưu (Ctrl + S).
 * 3. Chọn hàm `setupSheets` trên thanh công cụ -> bấm "Chạy" (Run) để tự tạo
 *    5 sheet: Menu, Bills, Bill_Items, Di_Cho, Config.
 * 4. Bấm "Triển khai" (Deploy) -> "Tùy chọn triển khai mới" (New deployment)
 *    -> Loại: "Ứng dụng web" (Web app)
 *    -> Thực thi dưới dạng: "Tôi" (Me)
 *    -> Ai có quyền truy cập: "Bất kỳ ai" (Anyone)
 *    -> Copy đường dẫn Web App URL dán vào mục Cài đặt của Website POS.
 */

var TZ = 'Asia/Ho_Chi_Minh';

var SHEETS = {
  MENU: 'Menu',
  BILLS: 'Bills',
  BILL_ITEMS: 'Bill_Items',
  DI_CHO: 'Di_Cho',
  CONFIG: 'Config'
};

/**
 * Chạy 1 lần duy nhất để khởi tạo toàn bộ cấu trúc bảng & dữ liệu mẫu ban đầu.
 */
function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1. Sheet Menu
  var menuSheet = getOrCreateSheet_(ss, SHEETS.MENU);
  if (menuSheet.getLastRow() === 0) {
    menuSheet.appendRow(['id', 'name', 'category', 'price', 'description', 'active']);
    menuSheet.appendRow(['chao_1', 'Chảo 1', 'main', 35000, 'Trứng, pate, xíu mại, bánh mì', true]);
    menuSheet.appendRow(['chao_2', 'Chảo 2', 'main', 45000, 'Trứng, pate, xíu mại, xúc xích, phô mai, bánh mì', true]);
    menuSheet.appendRow(['chao_3', 'Chảo 3', 'main', 55000, 'Chảo đặc biệt đầy đủ topping + bò bít tết, bánh mì', true]);
    menuSheet.appendRow(['banh_mi_them', 'Bánh mì thêm', 'addon', 5000, 'Ổ bánh mì nóng giòn', true]);
    menuSheet.appendRow(['xiu_mai_them', 'Xíu mại thêm', 'addon', 10000, 'Phần xíu mại sốt cà chua', true]);
    styleHeader_(menuSheet, 6);
  }

  // 2. Sheet Bills
  var billsSheet = getOrCreateSheet_(ss, SHEETS.BILLS);
  if (billsSheet.getLastRow() === 0) {
    billsSheet.appendRow([
      'id',
      'queue_no',
      'date',
      'created_at',
      'table_name',
      'items_json',
      'note',
      'total',
      'kitchen_status',
      'payment_status',
      'payment_method',
      'created_by',
      'updated_at'
    ]);
    styleHeader_(billsSheet, 13);
  }

  // 3. Sheet Bill_Items (tách từng dòng món giúp dễ thống kê trong Sheet)
  var itemsSheet = getOrCreateSheet_(ss, SHEETS.BILL_ITEMS);
  if (itemsSheet.getLastRow() === 0) {
    itemsSheet.appendRow([
      'bill_id',
      'date',
      'item_id',
      'item_name',
      'category',
      'egg_style',
      'qty',
      'unit_price',
      'subtotal'
    ]);
    styleHeader_(itemsSheet, 9);
  }

  // 4. Sheet Di_Cho (Admin nhập nguyên vật liệu hằng ngày)
  var marketSheet = getOrCreateSheet_(ss, SHEETS.DI_CHO);
  if (marketSheet.getLastRow() === 0) {
    marketSheet.appendRow([
      'id',
      'date',
      'item_name',
      'qty',
      'unit',
      'unit_price',
      'total_cost',
      'note',
      'created_at'
    ]);
    styleHeader_(marketSheet, 9);
  }

  // 5. Sheet Config
  var configSheet = getOrCreateSheet_(ss, SHEETS.CONFIG);
  if (configSheet.getLastRow() === 0) {
    configSheet.appendRow(['key', 'value', 'description']);
    configSheet.appendRow(['shop_name', 'Bánh Mì Chảo Quán', 'Tên quán hiển thị trên app và hóa đơn PDF']);
    configSheet.appendRow(['shop_address', 'Cập nhật địa chỉ quán trong Cài đặt', 'Địa chỉ in trên bill']);
    configSheet.appendRow(['shop_phone', '0900 000 000', 'Số điện thoại quán']);
    configSheet.appendRow(['qr_image_url', '', 'Đường dẫn ảnh hoặc Data URL mã QR cố định của quán']);
    configSheet.appendRow(['qr_note', 'Quét mã QR để thanh toán cho quán', 'Dòng ghi chú dưới mã QR']);
    configSheet.appendRow(['user_pin', '1111', 'Mã PIN đăng nhập nhanh cho Nhân viên (User)']);
    configSheet.appendRow(['admin_pin', '9999', 'Mã PIN đăng nhập cho Quản lý (Admin)']);
    styleHeader_(configSheet, 3);
  }

  return 'Đã khởi tạo xong 5 sheet cho Bánh Mì Chảo POS!';
}

function getOrCreateSheet_(ss, name) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  return sheet;
}

function styleHeader_(sheet, numCols) {
  var range = sheet.getRange(1, 1, 1, numCols);
  range.setFontWeight('bold');
  range.setBackground('#18181B');
  range.setFontColor('#FFFFFF');
  sheet.setFrozenRows(1);
}

/* ============================================================================
 * HTTP ENTRYPOINTS (doGet / doPost)
 * ========================================================================== */

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'bootstrap';
    var result;

    if (action === 'ping') {
      result = { ok: true, message: 'Kết nối Google Sheets thành công', serverTime: nowIso_() };
    } else if (action === 'bootstrap') {
      var targetDate = (e.parameter && e.parameter.date) ? e.parameter.date : todayStr_();
      result = getBootstrapData_(targetDate);
    } else if (action === 'stats') {
      var fromDate = (e.parameter && e.parameter.from) ? e.parameter.from : todayStr_();
      var toDate = (e.parameter && e.parameter.to) ? e.parameter.to : todayStr_();
      result = getStatsData_(fromDate, toDate);
    } else {
      result = { ok: false, error: 'Action không hợp lệ: ' + action };
    }

    return jsonOutput_(result);
  } catch (err) {
    return jsonOutput_({ ok: false, error: err.message || String(err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    // Khóa ghi tối đa 15 giây để tránh 2 nhân viên ghi đè cùng lúc
    lock.waitLock(15000);

    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(raw);
    var action = payload.action;
    var result;

    switch (action) {
      case 'createBill':
        result = createBill_(payload.data || {});
        break;
      case 'updateBillStatus':
        result = updateBillStatus_(payload.data || {});
        break;
      case 'payBill':
        result = payBill_(payload.data || {});
        break;
      case 'cancelBill':
        result = cancelBill_(payload.data || {});
        break;
      case 'addMarketItem':
        result = addMarketItem_(payload.data || {});
        break;
      case 'deleteMarketItem':
        result = deleteMarketItem_(payload.data || {});
        break;
      case 'updateMenu':
        result = updateMenu_(payload.data || {});
        break;
      case 'updateConfig':
        result = updateConfig_(payload.data || {});
        break;
      default:
        result = { ok: false, error: 'Action POST không hợp lệ: ' + action };
    }

    return jsonOutput_(result);
  } catch (err) {
    return jsonOutput_({ ok: false, error: err.message || String(err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (ignore) {}
  }
}

function jsonOutput_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ============================================================================
 * READ OPERATIONS
 * ========================================================================== */

function getBootstrapData_(targetDate) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);

  var menu = readMenu_(ss);
  var config = readConfig_(ss);
  var allBills = readBills_(ss);
  var allMarket = readMarket_(ss);

  var todayBills = allBills.filter(function (b) {
    return b.date === targetDate && b.kitchenStatus !== 'cancelled';
  });

  // Đảm bảo sắp xếp đúng thứ tự đặt của khách (queue_no tăng dần)
  todayBills.sort(function (a, b) {
    return a.queueNo - b.queueNo;
  });

  var todayMarket = allMarket.filter(function (m) {
    return m.date === targetDate;
  });

  var breakeven = computeBreakEven_(allBills, allMarket, targetDate);

  return {
    ok: true,
    date: targetDate,
    serverTime: nowIso_(),
    menu: menu,
    config: config,
    bills: todayBills,
    allBills: allBills.filter(function (b) { return b.kitchenStatus !== 'cancelled'; }),
    marketItems: allMarket,
    todayMarket: todayMarket,
    breakeven: breakeven
  };
}

function getStatsData_(fromDate, toDate) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);

  var allBills = readBills_(ss).filter(function (b) {
    return b.kitchenStatus !== 'cancelled' && b.date >= fromDate && b.date <= toDate;
  });

  var allMarket = readMarket_(ss).filter(function (m) {
    return m.date >= fromDate && m.date <= toDate;
  });

  return {
    ok: true,
    from: fromDate,
    to: toDate,
    bills: allBills,
    marketItems: allMarket
  };
}

function ensureInitialized_(ss) {
  if (!ss.getSheetByName(SHEETS.MENU) || !ss.getSheetByName(SHEETS.BILLS)) {
    setupSheets();
  }
}

function readMenu_(ss) {
  var sheet = ss.getSheetByName(SHEETS.MENU);
  var rows = sheet.getDataRange().getValues();
  var list = [];
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (!r[0]) continue;
    list.push({
      id: String(r[0]),
      name: String(r[1]),
      category: String(r[2] || 'main'),
      price: Number(r[3]) || 0,
      description: String(r[4] || ''),
      active: r[5] !== false && String(r[5]).toLowerCase() !== 'false'
    });
  }
  return list;
}

function readConfig_(ss) {
  var sheet = ss.getSheetByName(SHEETS.CONFIG);
  var rows = sheet.getDataRange().getValues();
  var cfg = {};
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][0]) {
      cfg[String(rows[i][0])] = String(rows[i][1] || '');
    }
  }
  return cfg;
}

function readBills_(ss) {
  var sheet = ss.getSheetByName(SHEETS.BILLS);
  var rows = sheet.getDataRange().getValues();
  var list = [];
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (!r[0]) continue;
    var items = [];
    try {
      items = JSON.parse(String(r[5] || '[]'));
    } catch (e) {
      items = [];
    }
    list.push({
      id: String(r[0]),
      queueNo: Number(r[1]) || i,
      date: formatDateCell_(r[2]),
      createdAt: formatIsoCell_(r[3]),
      tableName: String(r[4] || 'Khách lẻ'),
      items: items,
      note: String(r[6] || ''),
      total: Number(r[7]) || 0,
      kitchenStatus: String(r[8] || 'pending'),
      paymentStatus: String(r[9] || 'unpaid'),
      paymentMethod: String(r[10] || ''),
      createdBy: String(r[11] || 'Nhân viên'),
      updatedAt: formatIsoCell_(r[12])
    });
  }
  return list;
}

function readMarket_(ss) {
  var sheet = ss.getSheetByName(SHEETS.DI_CHO);
  var rows = sheet.getDataRange().getValues();
  var list = [];
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (!r[0]) continue;
    list.push({
      id: String(r[0]),
      date: formatDateCell_(r[1]),
      itemName: String(r[2] || ''),
      qty: Number(r[3]) || 1,
      unit: String(r[4] || 'phần'),
      unitPrice: Number(r[5]) || 0,
      totalCost: Number(r[6]) || 0,
      note: String(r[7] || ''),
      createdAt: formatIsoCell_(r[8])
    });
  }
  return list;
}

/**
 * Tính Điểm hòa vốn Hôm nay theo quy tắc cộng dồn phần âm ngày trước:
 * - Nếu ngày trước đi chợ 2tr, bán 1tr3 => âm 700k => ngày sau cộng dồn 700k.
 * - Mục tiêu ngày hôm nay = Âm hôm trước mang sang + Tiền đi chợ hôm nay.
 * - Nếu ngày trước đã đạt hòa vốn hoặc có lãi => phần âm mang sang = 0.
 */
function computeBreakEven_(allBills, allMarket, targetDate) {
  var revByDate = {};
  var costByDate = {};
  var dateSet = {};

  allBills.forEach(function (b) {
    if (b.kitchenStatus === 'cancelled') return;
    if (b.date > targetDate) return;
    revByDate[b.date] = (revByDate[b.date] || 0) + (Number(b.total) || 0);
    dateSet[b.date] = true;
  });

  allMarket.forEach(function (m) {
    if (m.date > targetDate) return;
    costByDate[m.date] = (costByDate[m.date] || 0) + (Number(m.totalCost) || 0);
    dateSet[m.date] = true;
  });

  dateSet[targetDate] = true;
  var dates = Object.keys(dateSet).sort();

  var carryIn = 0;
  var todayCost = costByDate[targetDate] || 0;
  var todayRev = revByDate[targetDate] || 0;

  for (var i = 0; i < dates.length; i++) {
    var d = dates[i];
    if (d === targetDate) break;
    var dayTarget = carryIn + (costByDate[d] || 0);
    var dayRev = revByDate[d] || 0;
    carryIn = Math.max(0, dayTarget - dayRev);
  }

  var todayTarget = carryIn + todayCost;
  var diff = todayRev - todayTarget;

  return {
    date: targetDate,
    carryOverDeficit: carryIn,
    todayMarketCost: todayCost,
    todayTarget: todayTarget,
    todayRevenue: todayRev,
    diff: diff,
    nextDayCarryEstimate: Math.max(0, todayTarget - todayRev)
  };
}

/* ============================================================================
 * WRITE OPERATIONS (Locked)
 * ========================================================================== */

function createBill_(data) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);

  var billsSheet = ss.getSheetByName(SHEETS.BILLS);
  var itemsSheet = ss.getSheetByName(SHEETS.BILL_ITEMS);

  var dateStr = data.date || todayStr_();
  var nowStr = nowIso_();

  // Tính STT hàng đợi (queue_no) theo ngày
  var existingRows = billsSheet.getDataRange().getValues();
  var maxQueue = 0;
  for (var i = 1; i < existingRows.length; i++) {
    if (formatDateCell_(existingRows[i][2]) === dateStr) {
      var q = Number(existingRows[i][1]) || 0;
      if (q > maxQueue) maxQueue = q;
    }
  }
  var queueNo = maxQueue + 1;
  var billId = data.id || ('B' + dateStr.replace(/-/g, '').slice(2) + '-' + pad2_(queueNo));

  var items = Array.isArray(data.items) ? data.items : [];
  var total = items.reduce(function (sum, it) {
    return sum + (Number(it.unitPrice) || 0) * (Number(it.qty) || 0);
  }, 0);

  var bill = {
    id: billId,
    queueNo: queueNo,
    date: dateStr,
    createdAt: nowStr,
    tableName: String(data.tableName || ('Khách #' + pad2_(queueNo))),
    items: items,
    note: String(data.note || ''),
    total: total,
    kitchenStatus: 'pending', // pending | cooking | done
    paymentStatus: data.paymentStatus || 'unpaid',
    paymentMethod: data.paymentMethod || '',
    createdBy: String(data.createdBy || 'Nhân viên'),
    updatedAt: nowStr
  };

  billsSheet.appendRow([
    bill.id,
    bill.queueNo,
    bill.date,
    bill.createdAt,
    bill.tableName,
    JSON.stringify(bill.items),
    bill.note,
    bill.total,
    bill.kitchenStatus,
    bill.paymentStatus,
    bill.paymentMethod,
    bill.createdBy,
    bill.updatedAt
  ]);

  // Ghi chi tiết từng món vào Bill_Items để dễ lọc/Pivot trên Sheet
  items.forEach(function (it) {
    var qty = Number(it.qty) || 0;
    var price = Number(it.unitPrice) || 0;
    itemsSheet.appendRow([
      bill.id,
      bill.date,
      it.itemId || '',
      it.name || '',
      it.category || 'main',
      it.eggStyle || '',
      qty,
      price,
      qty * price
    ]);
  });

  return { ok: true, bill: bill };
}

function updateBillStatus_(data) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.BILLS);
  var rows = sheet.getDataRange().getValues();
  var billId = String(data.id || '');
  var newStatus = String(data.kitchenStatus || 'pending');

  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === billId) {
      var nowStr = nowIso_();
      sheet.getRange(i + 1, 9).setValue(newStatus);
      sheet.getRange(i + 1, 13).setValue(nowStr);
      return { ok: true, id: billId, kitchenStatus: newStatus, updatedAt: nowStr };
    }
  }
  return { ok: false, error: 'Không tìm thấy bill: ' + billId };
}

function payBill_(data) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.BILLS);
  var rows = sheet.getDataRange().getValues();
  var billId = String(data.id || '');
  var method = String(data.paymentMethod || 'cash'); // cash | qr

  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === billId) {
      var nowStr = nowIso_();
      sheet.getRange(i + 1, 10).setValue('paid');
      sheet.getRange(i + 1, 11).setValue(method);
      sheet.getRange(i + 1, 13).setValue(nowStr);
      return { ok: true, id: billId, paymentStatus: 'paid', paymentMethod: method, updatedAt: nowStr };
    }
  }
  return { ok: false, error: 'Không tìm thấy bill: ' + billId };
}

function cancelBill_(data) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.BILLS);
  var rows = sheet.getDataRange().getValues();
  var billId = String(data.id || '');

  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === billId) {
      var nowStr = nowIso_();
      sheet.getRange(i + 1, 9).setValue('cancelled');
      sheet.getRange(i + 1, 13).setValue(nowStr);
      return { ok: true, id: billId };
    }
  }
  return { ok: false, error: 'Không tìm thấy bill: ' + billId };
}

function addMarketItem_(data) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);

  var sheet = ss.getSheetByName(SHEETS.DI_CHO);
  var dateStr = data.date || todayStr_();
  var nowStr = nowIso_();
  var id = data.id || ('MC-' + Date.now());

  var qty = Number(data.qty) || 1;
  var unitPrice = Number(data.unitPrice) || 0;
  var totalCost = Number(data.totalCost) || (qty * unitPrice);

  var item = {
    id: id,
    date: dateStr,
    itemName: String(data.itemName || 'Nguyên liệu'),
    qty: qty,
    unit: String(data.unit || 'phần'),
    unitPrice: unitPrice,
    totalCost: totalCost,
    note: String(data.note || ''),
    createdAt: nowStr
  };

  sheet.appendRow([
    item.id,
    item.date,
    item.itemName,
    item.qty,
    item.unit,
    item.unitPrice,
    item.totalCost,
    item.note,
    item.createdAt
  ]);

  return { ok: true, item: item };
}

function deleteMarketItem_(data) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.DI_CHO);
  var rows = sheet.getDataRange().getValues();
  var id = String(data.id || '');

  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === id) {
      sheet.deleteRow(i + 1);
      return { ok: true, id: id };
    }
  }
  return { ok: false, error: 'Không tìm thấy mục đi chợ: ' + id };
}

function updateMenu_(data) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.MENU);
  var items = Array.isArray(data.menu) ? data.menu : [];
  if (!items.length) return { ok: false, error: 'Danh sách menu trống' };

  var rows = sheet.getDataRange().getValues();
  var rowMap = {};
  for (var i = 1; i < rows.length; i++) {
    rowMap[String(rows[i][0])] = i + 1;
  }

  items.forEach(function (m) {
    var rowIndex = rowMap[m.id];
    if (rowIndex) {
      sheet.getRange(rowIndex, 2).setValue(m.name);
      sheet.getRange(rowIndex, 4).setValue(Number(m.price) || 0);
      sheet.getRange(rowIndex, 5).setValue(m.description || '');
    } else {
      sheet.appendRow([m.id, m.name, m.category || 'main', Number(m.price) || 0, m.description || '', true]);
    }
  });

  return { ok: true, menu: readMenu_(ss) };
}

function updateConfig_(data) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEETS.CONFIG);
  var rows = sheet.getDataRange().getValues();
  var rowMap = {};
  for (var i = 1; i < rows.length; i++) {
    rowMap[String(rows[i][0])] = i + 1;
  }

  Object.keys(data).forEach(function (key) {
    var val = data[key];
    if (val === undefined || val === null) return;
    if (rowMap[key]) {
      sheet.getRange(rowMap[key], 2).setValue(String(val));
    } else {
      sheet.appendRow([key, String(val), '']);
    }
  });

  return { ok: true, config: readConfig_(ss) };
}

/* ============================================================================
 * HELPERS
 * ========================================================================== */

function todayStr_() {
  return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
}

function nowIso_() {
  return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
}

function pad2_(n) {
  return n < 10 ? '0' + n : String(n);
}

function formatDateCell_(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, TZ, 'yyyy-MM-dd');
  }
  return String(val || '').slice(0, 10);
}

function formatIsoCell_(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, TZ, "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
  }
  return String(val || '');
}
