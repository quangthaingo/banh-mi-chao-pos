/**
 * ============================================================================
 * ỐP LA CHẢO 27 POS — GOOGLE APPS SCRIPT BACKEND (Google Sheets Database)
 * ============================================================================
 * Hỗ trợ:
 * - Menu chuẩn Ốp La Chảo 27 (Chảo 1, Chảo 2, Chảo 3, Chảo Đặc Biệt,
 *   Chảo Bò Sốt Tiêu Đen, Bánh mì thêm, Xíu mại thêm)
 * - Sơ đồ bàn (Bàn 1–10 + Mang về), gọi thêm món vào bàn đang có khách
 * - Ghi nhận Check-in (khách vào) & Check-out (khách thanh toán) + Thời gian phục vụ (phút)
 * - Điểm hòa vốn cộng dồn hằng ngày từ sổ Đi chợ
 * - Chấm công / Check-in & Check-out ca nhân viên (06:00 – 12:00) + xác nhận Checklist
 */

var TZ = 'Asia/Ho_Chi_Minh';
var SPREADSHEET_ID = '1bBQrmPy_HkGu28ZRc2DoF6NL-beg3JBSu0Lvr2Wq2R0';

var SHEETS = {
  MENU: 'Menu',
  BILLS: 'Bills',
  BILL_ITEMS: 'Bill_Items',
  DI_CHO: 'Di_Cho',
  STAFF_SHIFTS: 'Staff_Shifts',
  CONFIG: 'Config'
};

function getSpreadsheet_() {
  return SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(SPREADSHEET_ID);
}

function setupSheets() {
  var ss = getSpreadsheet_();

  // 1. Sheet Menu (Chuẩn Ốp La Chảo 27)
  var menuSheet = getOrCreateSheet_(ss, SHEETS.MENU);
  if (menuSheet.getLastRow() === 0) {
    menuSheet.appendRow(['id', 'name', 'category', 'price', 'description', 'badge', 'image', 'active']);
    menuSheet.appendRow(['chao_dac_biet', 'Chảo Đặc Biệt', 'main', 38000, '1 Trứng, Bò, 1 Viên Xíu Mại, Xúc Xích, Chả chiên, Pate, Salad dầu giấm, 1 Bánh mì', 'BEST SELLER', 'assets/menu/chao_dac_biet.jpg', true]);
    menuSheet.appendRow(['chao_bo_tieu_den', 'Chảo Bò Sốt Tiêu Đen', 'main', 38000, '1 Trứng, Bò, 1 Viên Xíu Mại, Chả chiên, Pate, Salad dầu giấm, 1 Bánh mì', 'BEST SELLER', 'assets/menu/chao_bo_tieu_den.jpg', true]);
    menuSheet.appendRow(['chao_1', 'Chảo 1', 'main', 33000, '1 Trứng, 1 Viên Xíu Mại, Xúc Xích, Chả chiên, Pate, Salad dầu giấm, 1 Bánh mì', '', 'assets/menu/chao_1.jpg', true]);
    menuSheet.appendRow(['chao_2', 'Chảo 2', 'main', 33000, '1 Trứng, Bò, Pate, Salad dầu giấm, 1 Bánh mì', '', 'assets/menu/chao_2.jpg', true]);
    menuSheet.appendRow(['chao_3', 'Chảo 3', 'main', 28000, '1 Trứng, 1 Xíu mại, Pate, 2 Chả chiên, Salad dầu giấm, 1 Bánh mì', '', 'assets/menu/chao_3.jpg', true]);
    menuSheet.appendRow(['banh_mi_them', 'Bánh mì thêm', 'addon', 5000, 'Ổ bánh mì nóng giòn', '', '', true]);
    menuSheet.appendRow(['xiu_mai_them', 'Xíu mại thêm', 'addon', 10000, 'Viên xíu mại sốt cà chua', '', '', true]);
    menuSheet.appendRow(['tra_xanh', 'Trà Xanh', 'drink', 15000, '', '', '', true]);
    menuSheet.appendRow(['pepsi', 'Pepsi', 'drink', 15000, '', '', '', true]);
    menuSheet.appendRow(['coca', 'Coca', 'drink', 15000, '', '', '', true]);
    menuSheet.appendRow(['sting', 'Sting', 'drink', 15000, '', '', '', true]);
    menuSheet.appendRow(['seven_up', '7 Up', 'drink', 15000, '', '', '', true]);
    styleHeader_(menuSheet, 8);
  }

  // 2. Sheet Bills (kèm table_id, check_in_at, check_out_at, service_duration_min)
  var billsSheet = getOrCreateSheet_(ss, SHEETS.BILLS);
  if (billsSheet.getLastRow() === 0) {
    billsSheet.appendRow([
      'id',
      'queue_no',
      'date',
      'created_at',
      'table_id',
      'table_name',
      'items_json',
      'note',
      'total',
      'kitchen_status',
      'payment_status',
      'payment_method',
      'created_by',
      'check_in_at',
      'check_out_at',
      'service_duration_min',
      'updated_at'
    ]);
    styleHeader_(billsSheet, 17);
  }

  // 3. Sheet Bill_Items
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
      'subtotal',
      'added_at'
    ]);
    styleHeader_(itemsSheet, 10);
  }

  // 4. Sheet Di_Cho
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

  // 5. Sheet Staff_Shifts (Check-in / Check-out ca nhân viên)
  var shiftSheet = getOrCreateSheet_(ss, SHEETS.STAFF_SHIFTS);
  if (shiftSheet.getLastRow() === 0) {
    shiftSheet.appendRow([
      'id',
      'date',
      'staff_name',
      'check_in_at',
      'checklist_ack_at',
      'check_out_at',
      'check_out_type'
    ]);
    styleHeader_(shiftSheet, 7);
  }

  // 6. Sheet Config
  var configSheet = getOrCreateSheet_(ss, SHEETS.CONFIG);
  if (configSheet.getLastRow() === 0) {
    configSheet.appendRow(['key', 'value', 'description']);
    configSheet.appendRow(['shop_name', 'Ốp La Chảo 27', 'Tên quán hiển thị trên app và hóa đơn PDF']);
    configSheet.appendRow(['shop_address', '158 Trần Hưng Đạo, Phường Tân Thành, Tp Cà Mau', 'Địa chỉ in trên bill']);
    configSheet.appendRow(['shop_phone', '0949 582 512', 'Số điện thoại quán']);
    configSheet.appendRow(['qr_image_url', '', 'Đường dẫn ảnh hoặc Data URL mã QR cố định của quán']);
    configSheet.appendRow(['qr_note', 'Nhận chuyển khoản qua mọi ứng dụng · AIO-MOMO: 3309018', 'Ghi chú dưới mã QR']);
    configSheet.appendRow(['user_pin', '1111', 'Mã PIN đăng nhập cho Nhân viên (User)']);
    configSheet.appendRow(['admin_pin', '9999', 'Mã PIN đăng nhập cho Quản lý (Admin)']);
    configSheet.appendRow(['shift_start', '06:00', 'Giờ mở ca nhân viên (HH:mm)']);
    configSheet.appendRow(['shift_end', '12:00', 'Giờ tự động checkout ca nhân viên (HH:mm)']);
    configSheet.appendRow(['enforce_shift_hours', 'true', 'Bật/tắt giới hạn giờ mở ca nhân viên (true/false)']);
    styleHeader_(configSheet, 3);
  }

  return 'Đã khởi tạo xong 6 sheet cho Ốp La Chảo 27 POS!';
}

function getOrCreateSheet_(ss, name) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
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
 * HTTP ENTRYPOINTS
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
    lock.waitLock(15000);
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(raw);
    var action = payload.action;
    var result;

    switch (action) {
      case 'createBill':
        result = createBill_(payload.data || {});
        break;
      case 'addItemsToBill':
        result = addItemsToBill_(payload.data || {});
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
      case 'staffCheckIn':
        result = staffCheckIn_(payload.data || {});
        break;
      case 'staffCheckOut':
        result = staffCheckOut_(payload.data || {});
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
    try { lock.releaseLock(); } catch (ignore) {}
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

function ensureInitialized_(ss) {
  if (!ss.getSheetByName(SHEETS.MENU) || !ss.getSheetByName(SHEETS.BILLS)) {
    setupSheets();
  }
}

function getBootstrapData_(targetDate) {
  var ss = getSpreadsheet_();
  ensureInitialized_(ss);

  var menu = readMenu_(ss);
  var config = readConfig_(ss);
  var allBills = readBills_(ss).filter(function (b) { return b.kitchenStatus !== 'cancelled'; });
  var allMarket = readMarket_(ss);

  var todayBills = allBills
    .filter(function (b) { return b.date === targetDate; })
    .sort(function (a, b) { return a.queueNo - b.queueNo; });

  var todayMarket = allMarket.filter(function (m) { return m.date === targetDate; });
  var breakeven = computeBreakEven_(allBills, allMarket, targetDate);

  return {
    ok: true,
    date: targetDate,
    serverTime: nowIso_(),
    menu: menu,
    config: config,
    bills: todayBills,
    allBills: allBills,
    marketItems: allMarket,
    todayMarket: todayMarket,
    breakeven: breakeven
  };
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
      badge: String(r[5] || ''),
      image: String(r[6] || ''),
      active: r[7] !== false && String(r[7]).toLowerCase() !== 'false'
    });
  }
  return list;
}

function readConfig_(ss) {
  var sheet = ss.getSheetByName(SHEETS.CONFIG);
  var rows = sheet.getDataRange().getValues();
  var cfg = {};
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][0]) cfg[String(rows[i][0])] = String(rows[i][1] || '');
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
    try { items = JSON.parse(String(r[6] || '[]')); } catch (e) { items = []; }
    list.push({
      id: String(r[0]),
      queueNo: Number(r[1]) || i,
      date: formatDateCell_(r[2]),
      createdAt: formatIsoCell_(r[3]),
      tableId: String(r[4] || 'mang_ve'),
      tableName: String(r[5] || 'Khách lẻ'),
      items: items,
      note: String(r[7] || ''),
      total: Number(r[8]) || 0,
      kitchenStatus: String(r[9] || 'pending'),
      paymentStatus: String(r[10] || 'unpaid'),
      paymentMethod: String(r[11] || ''),
      createdBy: String(r[12] || 'Nhân viên'),
      checkInAt: formatIsoCell_(r[13]) || formatIsoCell_(r[3]),
      checkOutAt: formatIsoCell_(r[14]) || '',
      serviceDurationMin: r[15] !== '' && r[15] !== null ? Number(r[15]) : null,
      updatedAt: formatIsoCell_(r[16])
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

function computeBreakEven_(allBills, allMarket, targetDate) {
  var revByDate = {};
  var costByDate = {};
  var dateSet = {};

  allBills.forEach(function (b) {
    if (b.kitchenStatus === 'cancelled' || b.date > targetDate) return;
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

  for (var i = 0; i < dates.length; i++) {
    var d = dates[i];
    if (d === targetDate) break;
    var dayTarget = carryIn + (costByDate[d] || 0);
    var dayRev = revByDate[d] || 0;
    carryIn = Math.max(0, dayTarget - dayRev);
  }

  var todayCost = costByDate[targetDate] || 0;
  var todayRev = revByDate[targetDate] || 0;
  var todayTarget = carryIn + todayCost;

  return {
    date: targetDate,
    carryOverDeficit: carryIn,
    todayMarketCost: todayCost,
    todayTarget: todayTarget,
    todayRevenue: todayRev,
    diff: todayRev - todayTarget,
    nextDayCarryEstimate: Math.max(0, todayTarget - todayRev)
  };
}

/* ============================================================================
 * WRITE OPERATIONS
 * ========================================================================== */

function createBill_(data) {
  var ss = getSpreadsheet_();
  ensureInitialized_(ss);

  var billsSheet = ss.getSheetByName(SHEETS.BILLS);
  var itemsSheet = ss.getSheetByName(SHEETS.BILL_ITEMS);

  var dateStr = data.date || todayStr_();
  var nowStr = nowIso_();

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

  var checkInAt = data.checkInAt || nowStr;

  var bill = {
    id: billId,
    queueNo: queueNo,
    date: dateStr,
    createdAt: nowStr,
    tableId: String(data.tableId || 'mang_ve'),
    tableName: String(data.tableName || ('Khách #' + pad2_(queueNo))),
    items: items,
    note: String(data.note || ''),
    total: total,
    kitchenStatus: 'pending',
    paymentStatus: data.paymentStatus || 'unpaid',
    paymentMethod: data.paymentMethod || '',
    createdBy: String(data.createdBy || 'Nhân viên'),
    checkInAt: checkInAt,
    checkOutAt: '',
    serviceDurationMin: null,
    updatedAt: nowStr
  };

  billsSheet.appendRow([
    bill.id,
    bill.queueNo,
    bill.date,
    bill.createdAt,
    bill.tableId,
    bill.tableName,
    JSON.stringify(bill.items),
    bill.note,
    bill.total,
    bill.kitchenStatus,
    bill.paymentStatus,
    bill.paymentMethod,
    bill.createdBy,
    bill.checkInAt,
    bill.checkOutAt,
    '',
    bill.updatedAt
  ]);

  items.forEach(function (it) {
    var qty = Number(it.qty) || 0;
    var price = Number(it.unitPrice) || 0;
    itemsSheet.appendRow([
      bill.id, bill.date, it.itemId || '', it.name || '',
      it.category || 'main', it.eggStyle || '', qty, price, qty * price, nowStr
    ]);
  });

  return { ok: true, bill: bill };
}

/**
 * Khách tại bàn gọi thêm món: cộng dồn vào bill đang phục vụ, giữ nguyên giờ checkInAt
 */
function addItemsToBill_(data) {
  var ss = getSpreadsheet_();
  var billsSheet = ss.getSheetByName(SHEETS.BILLS);
  var itemsSheet = ss.getSheetByName(SHEETS.BILL_ITEMS);
  var rows = billsSheet.getDataRange().getValues();
  var billId = String(data.id || '');
  var newItems = Array.isArray(data.items) ? data.items : [];
  var extraNote = String(data.note || '').trim();

  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === billId) {
      var nowStr = nowIso_();
      var dateStr = formatDateCell_(rows[i][2]) || todayStr_();
      var existingItems = [];
      try { existingItems = JSON.parse(String(rows[i][6] || '[]')); } catch (e) {}

      var taggedNew = newItems.map(function (it) {
        return {
          itemId: it.itemId || '',
          name: it.name || '',
          category: it.category || 'main',
          eggStyle: it.eggStyle || '',
          qty: Number(it.qty) || 0,
          unitPrice: Number(it.unitPrice) || 0,
          isAddonOrder: true,
          addedAt: nowStr
        };
      });

      var merged = existingItems.concat(taggedNew);
      var newTotal = merged.reduce(function (s, it) {
        return s + (Number(it.unitPrice) || 0) * (Number(it.qty) || 0);
      }, 0);

      var prevNote = String(rows[i][7] || '').trim();
      var mergedNote = prevNote && extraNote ? (prevNote + ' | Gọi thêm: ' + extraNote) : (extraNote ? ('Gọi thêm: ' + extraNote) : prevNote);

      // Cập nhật items_json, note, total, chuyển kitchen_status lại pending để bếp biết có món mới
      billsSheet.getRange(i + 1, 7).setValue(JSON.stringify(merged));
      billsSheet.getRange(i + 1, 8).setValue(mergedNote);
      billsSheet.getRange(i + 1, 9).setValue(newTotal);
      billsSheet.getRange(i + 1, 10).setValue('pending');
      billsSheet.getRange(i + 1, 17).setValue(nowStr);

      taggedNew.forEach(function (it) {
        itemsSheet.appendRow([
          billId, dateStr, it.itemId, it.name, it.category,
          it.eggStyle, it.qty, it.unitPrice, it.qty * it.unitPrice, nowStr
        ]);
      });

      return { ok: true, id: billId, total: newTotal, items: merged, updatedAt: nowStr };
    }
  }
  return { ok: false, error: 'Không tìm thấy bill đang phục vụ: ' + billId };
}

function updateBillStatus_(data) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEETS.BILLS);
  var rows = sheet.getDataRange().getValues();
  var billId = String(data.id || '');
  var newStatus = String(data.kitchenStatus || 'pending');

  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === billId) {
      var nowStr = nowIso_();
      sheet.getRange(i + 1, 10).setValue(newStatus);
      sheet.getRange(i + 1, 17).setValue(nowStr);
      return { ok: true, id: billId, kitchenStatus: newStatus, updatedAt: nowStr };
    }
  }
  return { ok: false, error: 'Không tìm thấy bill: ' + billId };
}

/**
 * Thanh toán bill = Khách Check-out, tự động tính số phút phục vụ và giải phóng bàn
 */
function payBill_(data) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEETS.BILLS);
  var rows = sheet.getDataRange().getValues();
  var billId = String(data.id || '');
  var method = String(data.paymentMethod || 'cash');

  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === billId) {
      var nowStr = nowIso_();
      var checkInStr = formatIsoCell_(rows[i][13]) || formatIsoCell_(rows[i][3]);
      var checkOutStr = rows[i][14] ? formatIsoCell_(rows[i][14]) : nowStr;
      var durationMin = 1;
      try {
        durationMin = Math.max(1, Math.round((new Date(checkOutStr).getTime() - new Date(checkInStr).getTime()) / 60000));
      } catch (e) {}

      sheet.getRange(i + 1, 11).setValue('paid');
      sheet.getRange(i + 1, 12).setValue(method);
      sheet.getRange(i + 1, 15).setValue(checkOutStr);
      sheet.getRange(i + 1, 16).setValue(durationMin);
      sheet.getRange(i + 1, 17).setValue(nowStr);
      return {
        ok: true,
        id: billId,
        paymentStatus: 'paid',
        paymentMethod: method,
        checkOutAt: checkOutStr,
        serviceDurationMin: durationMin,
        updatedAt: nowStr
      };
    }
  }
  return { ok: false, error: 'Không tìm thấy bill: ' + billId };
}

function cancelBill_(data) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEETS.BILLS);
  var rows = sheet.getDataRange().getValues();
  var billId = String(data.id || '');
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === billId) {
      var nowStr = nowIso_();
      sheet.getRange(i + 1, 10).setValue('cancelled');
      sheet.getRange(i + 1, 17).setValue(nowStr);
      return { ok: true, id: billId };
    }
  }
  return { ok: false, error: 'Không tìm thấy bill: ' + billId };
}

function addMarketItem_(data) {
  var ss = getSpreadsheet_();
  ensureInitialized_(ss);
  var sheet = ss.getSheetByName(SHEETS.DI_CHO);
  var dateStr = data.date || todayStr_();
  var nowStr = nowIso_();
  var id = data.id || ('MC-' + Date.now());
  var qty = Number(data.qty) || 1;
  var unitPrice = Number(data.unitPrice) || 0;
  var totalCost = Number(data.totalCost) || (qty * unitPrice);

  var item = {
    id: id, date: dateStr, itemName: String(data.itemName || 'Nguyên liệu'),
    qty: qty, unit: String(data.unit || 'phần'), unitPrice: unitPrice,
    totalCost: totalCost, note: String(data.note || ''), createdAt: nowStr
  };

  sheet.appendRow([item.id, item.date, item.itemName, item.qty, item.unit, item.unitPrice, item.totalCost, item.note, item.createdAt]);
  return { ok: true, item: item };
}

function deleteMarketItem_(data) {
  var ss = getSpreadsheet_();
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

function staffCheckIn_(data) {
  var ss = getSpreadsheet_();
  var sheet = getOrCreateSheet_(ss, SHEETS.STAFF_SHIFTS);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(['id', 'date', 'staff_name', 'check_in_at', 'checklist_ack_at', 'check_out_at', 'check_out_type']);
    styleHeader_(sheet, 7);
  }
  var nowStr = nowIso_();
  var id = data.id || ('SH-' + Date.now());
  var dateStr = data.date || todayStr_();
  sheet.appendRow([
    id,
    dateStr,
    String(data.staffName || 'Nhân viên phục vụ'),
    data.checkInAt || nowStr,
    data.checklistAckAt || nowStr,
    '',
    ''
  ]);
  return { ok: true, shiftId: id, checkInAt: data.checkInAt || nowStr };
}

function staffCheckOut_(data) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEETS.STAFF_SHIFTS);
  if (!sheet) return { ok: true };
  var rows = sheet.getDataRange().getValues();
  var shiftId = String(data.shiftId || '');
  var nowStr = nowIso_();
  for (var i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][0]) === shiftId) {
      sheet.getRange(i + 1, 6).setValue(data.checkOutAt || nowStr);
      sheet.getRange(i + 1, 7).setValue(String(data.checkOutType || 'manual'));
      return { ok: true, shiftId: shiftId, checkOutAt: nowStr };
    }
  }
  return { ok: true };
}

function updateMenu_(data) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEETS.MENU);
  var items = Array.isArray(data.menu) ? data.menu : [];
  if (!items.length) return { ok: false, error: 'Danh sách menu trống' };
  var rows = sheet.getDataRange().getValues();
  var rowMap = {};
  for (var i = 1; i < rows.length; i++) rowMap[String(rows[i][0])] = i + 1;

  items.forEach(function (m) {
    var rowIndex = rowMap[m.id];
    if (rowIndex) {
      sheet.getRange(rowIndex, 2).setValue(m.name);
      sheet.getRange(rowIndex, 4).setValue(Number(m.price) || 0);
      sheet.getRange(rowIndex, 5).setValue(m.description || '');
    } else {
      sheet.appendRow([m.id, m.name, m.category || 'main', Number(m.price) || 0, m.description || '', m.badge || '', m.image || '', true]);
    }
  });
  return { ok: true, menu: readMenu_(ss) };
}

function updateConfig_(data) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEETS.CONFIG);
  var rows = sheet.getDataRange().getValues();
  var rowMap = {};
  for (var i = 1; i < rows.length; i++) rowMap[String(rows[i][0])] = i + 1;

  Object.keys(data).forEach(function (key) {
    var val = data[key];
    if (val === undefined || val === null) return;
    if (rowMap[key]) sheet.getRange(rowMap[key], 2).setValue(String(val));
    else sheet.appendRow([key, String(val), '']);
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
  if (val instanceof Date) return Utilities.formatDate(val, TZ, 'yyyy-MM-dd');
  return String(val || '').slice(0, 10);
}

function formatIsoCell_(val) {
  if (val instanceof Date) return Utilities.formatDate(val, TZ, "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
  return String(val || '');
}
