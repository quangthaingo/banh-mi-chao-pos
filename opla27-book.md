# ỐP LA CHẢO 27 POS — NHẬT KÝ HỆ THỐNG & ĐIỀU CHỈNH GIAO DIỆN (`opla27-book.md`)

> **Dự án:** Hệ thống POS & Quản lý ca sáng **Ốp La Chảo 27**  
> **Địa chỉ:** 158 Trần Hưng Đạo, Phường Tân Thành, Tp Cà Mau · **SĐT:** `0949 582 512`  
> **Web App (GitHub Pages):** https://quangthaingo.github.io/banh-mi-chao-pos/  
> **Kho mã nguồn:** https://github.com/quangthaingo/banh-mi-chao-pos  
> **Cơ sở dữ liệu:** Google Sheets (`1bBQrmPy_HkGu28ZRc2DoF6NL-beg3JBSu0Lvr2Wq2R0`) + Google Apps Script  
> **Skill tích hợp:** `opla27-mobile-tablet-pos` (quy chuẩn riêng của quán) + `web-app-development`

---

## 1. Quy chuẩn thiết kế Điện thoại & Máy tính bảng (Áp dụng bắt buộc)

Vì nhân viên và chủ quán chủ yếu thao tác trên **điện thoại (`360–430px`)** và **máy tính bảng (`768–1024px`)** trong điều kiện ánh sáng ngoài trời buổi sáng, mọi lần điều chỉnh giao diện phải giữ vững các tiêu chuẩn sau:

| Hạng mục | Tiêu chuẩn áp dụng | Ghi chú kỹ thuật |
| :--- | :--- | :--- |
| **Phông chữ** | **100% `Be Vietnam Pro`** (`tabular-nums` cho mọi con số) | Đồng bộ cả Web & Bill PDF, không trộn phông khác |
| **Số liệu KPI & Hòa vốn** | `1.38rem` (mobile) · `1.48rem` (tablet) · `1.62rem` (desktop) | Đủ to để liếc nhanh từ khoảng cách cánh tay |
| **Tổng tiền bàn & Kanban** | `.table-tile-amount: 1.22rem` · `.u255-cd-price: 1.08rem` | Chữ đậm `800`, màu nhấn Cobalt `#4263ec` |
| **Giá món & Nút `+/−`** | `.menu-card-price: 1.08rem` · `.step-btn: 36×36px` | Ngón cái bấm nhanh không trượt, `.step-val: 1.04rem` |
| **Huy hiệu số đơn chờ** | **Màu đỏ nổi bật (`--danger`)** khi có đơn `> 0` | Hiện trên sidebar, thanh điều hướng mobile & đầu cột Kanban |
| **Bảng Kanban di động** | Vuốt ngang mượt (`scroll-snap-type: x mandatory`, rộng `82vw`/cột) | Không bị bóp nhỏ chữ trên màn hình dọc |
| **Chống Zoom đúp** | `touch-action: manipulation` + `user-scalable=no` + input `16px` | Chạm nhanh vào khoảng trống không làm phóng to trang |
| **Giao diện Sáng / Tối** | Đầy đủ Light (`#f6f7fa`) & Dark (`[data-theme="dark"]`) | Ánh xạ token CSS đồng nhất kể cả thành phần `u255`, `u290` |
| **Hiệu năng thao tác** | **Optimistic UI** (cập nhật màn hình tức thì, ghi Sheet nền) | Loại bỏ độ trễ 2–3 giây khi order / thanh toán / đổi trạng thái |

---

## 2. Bản đồ kiến trúc mã nguồn giao diện

- `index.html` — Khung ứng dụng responsive (Sidebar trái + Drawer mobile + Bottom Nav + 7 màn hình + các modal).
- `css/styles.css` — Hệ thống thiết kế **Soft 3D Client Desk** (Light/Dark), tối ưu số liệu lớn cho Mobile/Tablet.
- `css/u255-kanban.css` & `js/u255-kanban.js` — Bảng **Kanban kéo-thả (#255)** cho *Tình trạng Bill* (3 cột: `Chờ nhận đơn` · `Đang làm` · `Đã thanh toán`, hỗ trợ phím `←`/`→` và `prefers-reduced-motion`).
- `css/u290-notify.css` & `js/u290-notify.js` — Tiện ích **Thông báo đơn mới góc phải trên (#290)** dành cho Quản trị viên (hỏi xin quyền trước, báo ngay khi có đơn mới / mang về / gọi thêm, kèm chuông Web Audio).
- `js/app.js` — Luồng nghiệp vụ POS, hàng đợi ghi nền `queueWrite`, nhật ký thao tác `logActivity`, AI ước tính hòa vốn, quản lý ca & Checklist.
- `js/api.js` — Giao tiếp Google Apps Script & chế độ Demo (`localStorage`).
- `js/pdf.js` — Xuất hóa đơn PDF tiếng Việt sắc nét (logo **Ốp La Chảo 27** + QR MoMo) & in trực tiếp.
- `google-apps-script/Code.gs` — API lưu trữ 6 sheet trên Google Sheets có khóa đồng thời `LockService`.

---

## 3. Nhật ký điều chỉnh giao diện & tính năng (Changelog)

### 2026-12-26 — Sắp xếp thẻ "Đang phục vụ" theo thứ tự mới nhất → cũ nhất (`js/u255-kanban.js`, `index.html`)
- Đổi thứ tự hiển thị cột **`Đang phục vụ`** sang **mới nhất → cũ nhất** (đơn vừa lên có số bill cao nhất luôn hiển thị ngay trên cùng, đồng bộ với cột **`Đã thanh toán`**).

### 2026-12-26 (`1cc6437`) — Sửa lỗi Dashboard / Biểu đồ tự reload hiệu ứng động mỗi 5 giây (`js/app.js`, `css/charts.css`)
- Bổ sung cơ chế so sánh dấu vân tay dữ liệu (`lastSyncFingerprint`) trong `loadData(true)`: khi đồng bộ nền mỗi 5 giây không có dữ liệu mới thay đổi từ Google Sheets, hệ thống **bỏ qua không vẽ lại DOM (`renderAll`)**, giúp Dashboard và 4 biểu đồ đứng yên mượt mà, không giật hay mất cột đang chọn.
- Khi có dữ liệu mới về trong lúc đồng bộ nền, tự gắn `.no-chart-anim` lên `#view-analytics` để cập nhật số liệu êm ái không chạy lại hiệu ứng mọc cột từ `0`.

### 2026-12-26 (`8f2e570`) — Nâng cấp trọn bộ 4 biểu đồ thống kê tương tác (`js/charts.js`, `css/charts.css`, `index.html`, `js/app.js`)
- **1. Biểu đồ Khung giờ cao điểm / Doanh thu & Chi phí theo ngày (`#statTrendChart`):** Tự động hiện **khung giờ cao điểm (`06h–12h`)** khi chọn *Hôm nay / Hôm qua* và **cột ghép Doanh thu vs Chi phí theo ngày** khi chọn *7 ngày / Tất cả*; chạm cột nào hiện thẻ chi tiết ngay phía trên.
- **2. Biểu đồ Cột đứng Món chính (`#statItemsBreakdown`):** Cột xếp từ cao xuống thấp kèm nút gạt **`Số phần` ↔ `Doanh thu`** và thẻ chi tiết tỷ trọng % khi chạm từng món.
- **3. Biểu đồ Cột ngang Gọi thêm & Nước uống (`#statAddonsBreakdown`):** Phân màu **Cam** (Gọi thêm) & **Xanh dương** (Nước uống), tự gom toàn bộ món `0 phần` vào 1 dòng gọn ở đáy (`.hbar-zero-group`).
- **4. Biểu đồ Vòng tròn Donut Độ chín trứng (`#statEggBreakdown`):** Cung tròn 2 màu **Cam `Ốp la`** vs **Xanh `Chín`** kèm tổng số chảo chính đậm ở tâm vòng tròn.

### 2026-12-24 (`8737bf4`) — Siết chặt phiên làm việc Nhân viên (tối đa 6 tiếng · 06:00–12:00 · Bắt buộc "Vào Ca" mỗi ngày)
- Giới hạn phiên làm việc tài khoản Nhân viên **tối đa 6 tiếng** (`STAFF_MAX_SESSION_MS`) trong đúng khung giờ **`06:00 – 12:00`** (`js/app.js`).
- **Sau 12:00 tuyệt đối không thể thao tác:** Tự động đóng các hộp thoại đang mở, tự động Checkout và khóa màn hình yêu cầu đăng nhập lại vào ngày hôm sau lúc `06:00`; bổ sung chốt chặn `assertStaffShiftActive()` trên mọi thao tác (chọn món, gửi đơn, mở bàn, xóa đơn, thanh toán) và kiểm tra ngay khi mở lại màn hình điện thoại (`visibilitychange` / `focus`).
- **Bắt buộc nhấn nút "Vào Ca" mỗi ngày mới:** Khi sang ngày mới (`shift.date !== today`), hệ thống tự hủy phiên hôm trước và yêu cầu nhân viên bấm **`Vào Ca`** lại.

### 2026-12-24 (`9242db2`) — Sửa lỗi mất Log Nhân viên (giới hạn 50k ký tự ô Google Sheet & tự đồng bộ từ danh sách Bill)
- Khắc phục nguyên nhân mất log nhân viên khi chạy nhiều đơn trong ngày: giới hạn kích thước `activity_logs_json` an toàn dưới **`42.000` ký tự** (`LOG_MAX_CHARS`, `LOG_MAX_ITEMS = 160`) để không vượt trần 50.000 ký tự/ô của Google Sheets (`js/app.js`).
- Bổ sung cơ chế tự tổng hợp log **Tạo đơn mới** & **Thu tiền / Check-out** từ bảng `Bills` (`buildBillDerivedLogs`) khi thiết bị nhân viên chưa kịp ghi hoặc bị ghi đè cấu hình — đảm bảo **100% thao tác đơn hàng của Nhân viên & Quản lý (kể cả toàn bộ 50 bill hôm nay 24/12)** luôn hiển thị đầy đủ trong mục **Lịch sử (Log)**.

### 2026-12-24 (`331d17b`) — Sắp xếp đơn "Đã thanh toán" mới → cũ (`js/u255-kanban.js`)
- Giữ nguyên cột **`Đang phục vụ`** sắp cố định từ cũ → mới (`#01 → #02 → #03 → #04`).
- Đổi cột **`Đã thanh toán`** sang sắp xếp từ **mới → cũ** (đơn vừa thanh toán / `checkOutAt` mới nhất luôn nằm trên cùng để dễ tra cứu lại hoặc in/xuất PDF).

### 2026-12-23 (`1a457a5`) — Cố định chiều cao cột Tình trạng Bill & Cuộn nội bộ (`js/u255-kanban.js`, `css/u255-kanban.css`)
- Cố định chiều cao khung mỗi cột **`Đang phục vụ`** & **`Đã thanh toán`** theo chiều cao màn hình (`clamp(380px, calc(100dvh - 300px), 680px)` trên máy tính bảng/desktop và `clamp(340px, calc(100dvh - 280px), 620px)` trên điện thoại).
- Ghim cố định tiêu đề cột + số lượng đơn phía trên; khi có nhiều đơn chỉ cuộn mượt bên trong danh sách `.u255-list` (`overscroll-behavior-y: contain`) và **tự giữ nguyên vị trí đang cuộn (`scrollTop`)** mỗi lần đồng bộ nền 5 giây.

### 2026-12-23 (`ea6ea65`) — Animation số liệu chạy từ `0` & Chọn 7 ngày xem thời tiết theo giờ (`js/app.js`, `js/weather.js`, `css/weather.css`)
- **Hiệu ứng số liệu chạy từ `0` lên lần đầu truy cập (`js/app.js`):** Bổ sung [`animateNumbersIn`](file:///home/antigravity/banh-mi-chao-pos/js/app.js) chạy mượt (`700ms`, ease-out cubic) cho các thẻ KPI doanh thu, số bàn/đơn, điểm hòa vốn và lịch sử khi lần đầu mở từng trang (chỉ chạy 1 lần, không gây nhấp nháy khi đồng bộ nền 5 giây; tôn trọng `prefers-reduced-motion: reduce`).
- **Thẻ thời tiết Cà Mau chọn ngày xem theo giờ (`js/weather.js`, `css/weather.css`):** Nâng cấp lên dự báo **7 ngày** (`Hôm nay`, `Ngày mai`, `T6` → `T3`); chạm vào bất kỳ ngày nào sẽ cập nhật ngay tóm tắt thời tiết và dải dự báo theo giờ (`06h → 17h`) của ngày đó, kèm hiệu ứng nhiệt độ chạy từ `0°` lên lần đầu mở.

### 2026-12-23 (`2f9622a`) — Đồng hồ đếm thời gian chờ `mm:ss` kế bên nút Xóa (`js/u255-kanban.js`, `css/u255-kanban.css`)
- Thêm ô đồng hồ đếm thời gian thực `mm:ss` (cập nhật mỗi giây, dùng `tabular-nums`) ngay bên cạnh nút **`✕ Xóa`** trên từng thẻ đơn **`Đang phục vụ`**, bắt đầu đếm từ lúc nhân viên lên đơn (`checkInAt` / `createdAt`).
- Tự động đổi màu theo 4 mốc thời gian chờ của khách (hỗ trợ cả giao diện Sáng & Tối):
  - **Dưới 5 phút (`< 05:00`):** Xanh lá (`.is-green`)
  - **Từ 5 phút đến 12 phút (`05:00 – 12:00`):** Cam (`.is-orange`)
  - **Trên 12 phút đến 30 phút (`> 12:00 – 30:00`):** Đỏ (`.is-red`)
  - **Trên 30 phút (`> 30:00`):** Đỏ đậm nền đỏ chữ trắng (`.is-crimson`)

### 2026-12-23 (`a81befd`) — Nâng cấp toàn diện 7 hạng mục vận hành Ốp La Chảo 27
1. **Quản lý đơn hàng (`js/u255-kanban.js`, `css/u255-kanban.css`, `js/app.js`, `js/api.js`):**
   - Bỏ hoàn toàn cột **Chờ nhận đơn** và nút tick **Nhận đơn**; giữ đúng 2 cột **`Đang phục vụ`** & **`Đã thanh toán`** (2 nút tab cố định trên di động). Đơn mới đi thẳng vào `Đang phục vụ`, xếp cố định theo thứ tự `#01 → #02 → #03 → #04`, không cho di chuyển.
   - Bổ sung nút **`✕ Xóa`** (có xác nhận, dùng cho cả Nhân viên & Quản lý) trên thẻ đơn đang phục vụ và cửa sổ chi tiết bàn, đồng bộ `cancelBill` về Google Sheets và trả bàn trống.
2. **Bỏ Sổ Đi Chợ, giữ nhập Điểm hòa vốn thủ công (`index.html`, `js/app.js`):**
   - Gỡ menu **Sổ Đi Chợ** khỏi Sidebar và thanh điều hướng di động; tích hợp form **Nhập chi phí / Điểm hòa vốn ngày** (tự chèn dấu `.` hàng nghìn) trực tiếp trong thẻ Hòa vốn của trang *Hòa vốn & Thống kê*.
3. **Lịch âm cạnh Lịch dương (`js/lunar.js`, `index.html`, `js/app.js`):**
   - Tích hợp thuật toán Lịch âm Việt Nam UTC+7, hiển thị ngày Dương + Âm (tự nổi bật ngày Mùng 1 & Rằm) trên màn hình *Sơ đồ bàn* và *Tình trạng Bill*.
4. **Bổ sung 7 món ăn mới (`js/api.js` + đồng bộ trực tiếp Google Sheet `Menu`):**
   - 3 món chính: **Chảo 2 trứng không** (`25.000đ`), **Chảo trứng xúc xích** (`25.000đ`), **Chảo trứng xíu mại** (`33.000đ`).
   - 4 món gọi thêm: **Trứng thêm**, **Xúc xích thêm**, **Chả lụa thêm**, **Pate thêm** (đồng giá `5.000đ`).
5. **Độ chín trứng (`index.html`, `js/app.js`):** Chỉ giữ 2 lựa chọn **`Ốp la`** và **`Chín`** (bỏ `Chín kỹ`).
6. **Ghi chú chữ lớn nổi bật (`css/u255-kanban.css`, `index.html`, `js/app.js`):** Phóng to ô nhập ghi chú (`1.02rem`, cao `48px`) và khung ghi chú `📝 Ghi chú` chữ đậm `0.96rem` nền vàng cam viền trái nổi bật trên thẻ đơn & chi tiết bàn.
7. **Dự báo thời tiết P. Tân Thành, Cà Mau (`js/weather.js`, `css/weather.css`, `index.html`):** Hiển thị thẻ dự báo theo từng giờ kiểu iOS Weather (Open-Meteo, tọa độ `9.1768, 105.1524`, cache 15 phút) ngay phía trên 2 cột `Đang phục vụ` & `Đã thanh toán`.

### 2026-12-23 (`dda2ba2`) — Thêm dấu chấm (`.`) phân tách hàng nghìn cho Bảng giá Menu
- Ở mục **3. Bảng giá Menu** trong **Cài đặt** (`js/app.js`), chuyển ô nhập giá sang định dạng có dấu chấm phân tách hàng nghìn (VD: `38.000`, `33.000`, `28.000`, `8.000`, `15.000`), canh phải đậm dễ nhìn, tự động chèn dấu `.` khi gõ trên bàn phím số điện thoại (`inputmode="numeric"`) và tự tách số nguyên khi lưu về Google Sheets.

### 2026-12-23 (`5eabefd`) — Cập nhật mã QR MoMo mới (`assets/shop-qr-momo.jpg`)
- Thay mới hình mã QR MoMo chính thức của **Ốp La Chảo 27** (`COM-QRC ID: 3309018`) vào `assets/shop-qr.jpg`.
- Gắn tham số chống cache `?v=20261223` cho `DEFAULT_QR_IMAGE` (`js/api.js`, `js/app.js`) để điện thoại và máy tính bảng tự động tải mã QR mới ngay lập tức (áp dụng cho cả màn hình Thanh toán, Cài đặt và phiếu in/PDF).

### 2026-12-22 (`e002dfb`) — Thanh điều hướng Header Breadcrumb (`#415`) & Ẩn nhãn đồng bộ Google Sheets
- Thay thế dòng breadcrumb tĩnh trên header (`.breadcrumb`) bằng **Lucian `#415` (Breadcrumb)** (`css/u415-breadcrumb.css`, `js/u415-breadcrumb.js`):
  - Tự động dựng đường dẫn điều hướng thật theo từng màn hình (VD: `Trang chủ › Ốp La Chảo 27 › Bán hàng › Nhận Order › Bàn 1`), tự gập các bước giữa sau nút **`…`** và bung ngang mượt mà khi bấm **`…`** (`grid-template-columns .55s`).
  - Bấm vào bất kỳ bước nào trước đó sẽ điều hướng thẳng về màn hình tương ứng và thu gọn phần sau lại; hỗ trợ Light/Dark theme, điều hướng bàn phím và `prefers-reduced-motion: reduce`.
- Ẩn hoàn toàn dòng trạng thái **`Đang đồng bộ Google Sheets` / `Google Sheet`** (`.sync-inline`) trên thanh header cả bản máy tính bảng/desktop lẫn điện thoại để header thoáng gọn hơn.

### 2026-12-22 (`0a8a2d8`) — Thanh Sidebar mở rộng kiểu Expanding Side Rail (`#040`)
- Nâng cấp thanh điều hướng bên trái (`<aside class="sidebar">`) theo **Lucian `#040` (Expanding side rail)** (`css/u040-rail.css`, `js/u040-rail.js`):
  - Mặc định thu gọn dạng thanh icon tinh gọn (`76px`) trên máy tính bảng/desktop để tối ưu không gian làm việc; bấm nút mũi tên góc trên phải (`.u040-tog`) sẽ bung rộng mượt (`234px`, `cubic-bezier(.34,1.45,.64,1)`) đẩy phần nội dung bên phải sang và hiện tên từng menu nối đuôi nhau (`stagger 35ms`).
  - Thanh chọn nổi (`.u040-hl`) có vạch gradient trái trượt lên/xuống mượt khi chọn mục, đồng thời tiêu đề trang trên thanh topbar (`#crumbCurrent`) có hiệu ứng đổi mượt.
  - Giữ đầy đủ huy hiệu số bàn đang có khách (`#sideOccupiedCount`), số bill đang xử lý (`#sideActiveBillsCount` màu đỏ khi > 0), danh sách bàn đang phục vụ & thẻ ghi chú khi mở rộng, nút đổi vai trò & nút Đăng xuất; hỗ trợ `ArrowUp` / `ArrowDown`, Light/Dark theme, `prefers-reduced-motion: reduce`, và ngăn kéo di động (`< 768px`).

### 2026-12-22 (`2bb91bb`) — Nâng cấp ô nhập PIN Quản trị viên (`#406`) & Ẩn gợi ý mã PIN mặc định
- Bỏ dòng gợi ý **`(mặc định: 9999)`** ở màn hình đăng nhập Quản trị viên (`#roleModal`), chỉ hiển thị **`Nhập mã PIN Quản trị viên`**.
- Thay bàn phím PIN cũ (`#pinDots` + `#pinPad`) bằng bộ ô nhập mã xác thực **Lucian `#406`** (`css/u406-pin.css`, `js/u406-pin.js`):
  - Tự động co giãn 4–6 ô theo độ dài mã PIN cấu hình thực tế của quán (`state.config.admin_pin`), kích thước chữ `22px` không gây auto-zoom trên iOS.
  - Hỗ trợ hiệu ứng nảy chữ số (`u406-pop`), dán mã hàng loạt (`paste`), điều hướng bàn phím (`Backspace`, `ArrowLeft`, `ArrowRight`), lắc đỏ & tự xóa khi sai mã, và hiệu ứng gộp các ô thành dấu tick xanh khi đăng nhập đúng.
  - Ánh xạ đủ token giao diện Sáng / Tối (`[data-theme="dark"]`) và hỗ trợ `prefers-reduced-motion: reduce`.

### 2026-12-22 (`fc06215`) — Đổi "Đang làm" → "Đang phục vụ" & Tô nền xanh bàn đang có khách
- Đổi toàn bộ nhãn trạng thái **`Đang làm`** thành **`Đang phục vụ`** trên bảng Tình trạng Bill, 3 nút tab cố định di động và màn hình Tổng quan (`js/u255-kanban.js`, `js/app.js`, `index.html`).
- Ở mục **Chọn bàn / Khách đặt** trong *Nhận Order*, thay chấm xanh nhỏ bằng **nền màu xanh nổi bật** (`.chip.is-occupied`, hỗ trợ cả Sáng & Tối) và cập nhật chú thích thành **`Nền xanh = Đang có khách`**.

### 2026-12-22 (`7f18ce9`) — Tắt thao tác kéo-thả trên bảng Kanban (`js/u255-kanban.js`, `css/u255-kanban.css`)
- Bỏ hoàn toàn thao tác kéo-thả thẻ đơn (tránh chạm nhầm khi cuộn màn hình điện thoại/máy tính bảng); chuyển đổi trạng thái chỉ qua nút bấm rõ ràng (`✓ Nhận đơn` / `✓ Nhận món thêm`, `+ Gọi thêm`, `Tính tiền` xanh lá) và 3 nút tab cố định phía trên (`Chờ nhận` · `Đang làm` · `Đã TT`).
- Đặt `touch-action: manipulation` và `cursor: default` trên thẻ đơn để cuộn trang mượt tuyệt đối.

### 2026-12-20 (`a001068`) — Tắt thông báo khi nhân viên chạm/kéo thẻ Kanban (`js/app.js`)
- Vẫn giữ nguyên cơ chế không cho Nhân viên kéo đổi trạng thái đơn trên Kanban, nhưng bỏ thông báo popup *"Chỉ Quản trị viên (Admin) mới được kéo đổi trạng thái đơn"* để tránh che màn hình khi nhân viên cuộn trang trên điện thoại.

### 2026-12-20 (`38a7611`) — 3 nút cố định chuyển trạng thái Kanban & Tách bảng thống kê Gọi thêm (xếp nhiều → ít)
- **3 nút bấm cố định phía trên Kanban trên điện thoại/máy tính bảng (`css/u255-kanban.css`, `js/u255-kanban.js`):**
  - Thêm thanh 3 nút dính cố định (`position: sticky`) phía trên danh sách đơn: **`Chờ nhận`** · **`Đang làm`** · **`Đã TT`** (kèm số đếm màu đỏ khi có đơn chờ/đang làm).
  - Bỏ thao tác phải trượt ngón tay ngang trên điện thoại; bấm nút nào là mở gọn đúng danh sách trạng thái đó 100% chiều rộng màn hình.
- **Tối ưu Thống kê số lượng bán (`index.html`, `js/app.js`):**
  - Bảng **Số lượng từng món đã bán** chỉ hiển thị **món chính (các loại chảo)**, tự động xếp thứ tự **từ nhiều đến ít** (`#1`, `#2`, `#3`...).
  - Tách riêng bảng **Thống kê Gọi thêm & Nước uống** ngay bên dưới, cũng xếp **từ nhiều đến ít** kèm tổng phần & tổng tiền riêng.

### 2026-12-20 (`87df942`) — Bổ sung rung điện thoại & chuông khi có đơn mới (`js/u290-notify.js`)
- Tích hợp `navigator.vibrate()` theo nhịp riêng cho từng loại đơn khi Quản trị viên nhận thông báo mới: **Đơn mới** (`180-90-180ms`), **Mang về** (`140-70-140-70-200ms`), **Gọi thêm món** (`220-100-260ms`).
- Tự động mở khóa `AudioContext` khi chạm lần đầu giúp chuông báo phát ổn định khi đồng bộ nền 5 giây trên điện thoại/máy tính bảng (hỗ trợ cả iPhone/iPad không hỗ trợ Web Vibration API).

### 2026-12-20 (`aa372ff`) — Phân biệt món Đã làm / Mới gọi thêm & Cân đối nút Gọi thêm / Tính tiền xanh lá
- **Phân biệt rõ từng món khi khách gọi thêm trên đơn đang phục vụ (`js/app.js`, `js/u255-kanban.js`):**
  - Theo dõi mốc số lượng món đã nhận (`received_items_json` đồng bộ nền qua Google Sheets + `localStorage`).
  - Khi bàn đang phục vụ (`Đang làm`) gọi thêm món mới, đơn quay về cột **Chờ nhận đơn** với nhãn đỏ `+ Gọi thêm (X món mới)`: các món đợt trước hiển thị mờ nhẹ kèm nhãn **`✓ Đã làm`**, còn các món mới gọi thêm được tô nền nổi bật kèm nhãn đỏ **`MỚI · Chưa làm`** — hiển thị đồng bộ trên cả **Kanban** và **Cửa sổ chi tiết bàn**.
  - Nút quầy tự đổi thành **`✓ Nhận món thêm`** để nhận nhanh các món mới.
- **Cân chỉnh 2 nút `+ Gọi thêm` & `Tính tiền` (`css/styles.css`, `css/u255-kanban.css`):**
  - Chia đều tỷ lệ **50% / 50%** (`grid-template-columns: repeat(2, 1fr)`), canh giữa & canh đều cả trên thẻ Kanban lẫn cửa sổ chi tiết bàn (`min-height: 40–46px`).
  - Đổi nút **`Tính tiền`** sang **màu xanh lá cây nổi bật (`#16a34a`)** chữ trắng đậm dễ nhận diện ngoài trời.

### 2026-12-20 (`a480bc5`) — Tối ưu số liệu lớn cho Mobile/Tablet, tạo Skill & Nhật ký `opla27-book.md`
- **Tối ưu hiển thị số liệu lớn (`css/styles.css`, `css/u255-kanban.css`):**
  - Nâng cỡ chữ số liệu KPI (`.metric-value` lên `1.48rem`/`1.62rem`, `.log-kpi-val` lên `1.5rem`), tổng tiền bàn (`.table-tile-amount` lên `1.22rem`), giá món (`.menu-card-price` lên `1.08rem`, `.addon-price` lên `0.94rem`), tổng giỏ hàng mobile (`.mobile-cart-total` lên `1.16rem`).
  - Nâng kích thước nút tăng/giảm số lượng `.step-btn` từ `30px` lên `36×36px` và chữ số lượng `.step-val` lên `1.04rem` cho thao tác ngón tay cái.
  - Tối ưu Kanban di động (`u255-kanban.css`): mỗi cột rộng `82vw` có `scroll-snap-type: x mandatory`, tiêu đề thẻ `0.98rem`, tổng tiền `1.08rem`, số đếm đầu cột `26×24px`, nút hành động tối thiểu `36px`.
- **Tích hợp Skill & Nhật ký:**
  - Tạo skill chuyên biệt `opla27-mobile-tablet-pos` để giữ chuẩn Mobile/Tablet xuyên suốt các lần nâng cấp sau.
  - Khởi tạo nhật ký hệ thống `opla27-book.md`.

### 2026-12-20 (`9c98b73`) — Kanban kéo-thả (#255) & Thông báo đơn mới góc phải trên (#290)
- Thay bảng tĩnh *Tình trạng Bill* bằng **Kanban kéo-thả Lucian #255** (3 cột `Chờ nhận đơn` · `Đang làm` · `Đã thanh toán`), nghiêng nâng thẻ khi kéo, mở khe thả, nảy số đếm, đánh dấu tick xanh + gạch ngang tiêu đề khi đã thanh toán.
- Tích hợp **Thông báo góc phải trên Lucian #290** cho Quản trị viên: hỏi xin quyền trước, gấp gọn thành nút chuông nổi, tự động trượt báo khi có **Đơn mới**, **Đơn Mang về**, hoặc **Gọi thêm món**.

### 2026-12-20 (`51edb54`) — Rút gọn quy trình bếp 2 bước & 2 nút chọn bàn
- Rút gọn quy trình nhận đơn còn **2 bước thực tế**: Nhân viên lên đơn (`Chờ nhận đơn`) → Quầy bấm **`✓ Nhận đơn`** (`Đang làm`).
- Khi chạm bàn đang có khách trên *Sơ đồ bàn*, hiển thị gọn **2 nút song song**: **`+ Gọi thêm`** và **`Tính tiền`**.

### 2026-12-20 (`35bccc3`) — Nổi bật số lượng bill bằng màu đỏ
- Chuyển huy hiệu số đơn ở thanh menu trái, thanh điều hướng mobile và đầu cột Kanban sang **màu đỏ** khi có đơn đang chờ xử lý (`> 0`).

### 2026-12-19 (`a4b27fc`) — Gọn giao diện Nhân viên
- Ẩn 2 khung *Tổng quan ca bán* và *Ưu tiên bếp* (`.hero-grid`) trong chế độ **Nhân viên** để vào thẳng **Sơ đồ bàn** nhanh hơn trên điện thoại; giữ nguyên cho **Quản trị viên**.

### 2026-12-19 (`cbb06fe`) — Bổ sung nút Đăng xuất
- Thêm nút **Đăng xuất** ở góc trên phải thanh tiêu đề (thu gọn thành icon trên điện thoại) và cuối thanh menu trái cho cả Quản lý & Nhân viên.

### 2026-12-15 (`9f80e34`) — Nhật ký thao tác (Log) cho Quản trị viên
- Thêm mục **Lịch sử (Log)** ghi nhận toàn bộ thao tác Nhân viên & Quản lý (Order, Thanh toán, Bếp, Ca làm, Đi chợ, Cài đặt, Quyền), kèm bộ lọc đa chiều, tìm kiếm, đồng bộ Google Sheets và **Xuất CSV**.

### 2026-12-14 → 2026-12-15 (`c0216f1`, `507df65`) — Menu chính thức & Mã QR MoMo cố định
- Gắn mã **QR MoMo (`AIO-MOMO: 3309018`)** cố định cho thanh toán & in bill PDF.
- Cập nhật địa chỉ (`158 Trần Hưng Đạo, Phường Tân Thành, Tp Cà Mau`), SĐT (`0949 582 512`), thêm mục **Nước uống (15.000đ)** và điều chỉnh giá **Bánh mì thêm (4.000đ)**, **Xíu mại thêm (7.000đ)**.

### 2026-12-14 (`a85f2c8`, `e6c0977`, `7fb0e08`) — Optimistic UI & Tối ưu đăng nhập ca
- Chuyển lưu đơn / gọi thêm / thanh toán / đổi trạng thái sang cơ chế **Optimistic UI** (giao diện phản hồi tức thì, đóng cửa sổ thanh toán ngay, ghi Google Sheet chạy nền).
- Gọn màn hình đăng nhập ca chỉ giữ đếm ngược thời gian mở ca và nút **`Vào Ca`**; sửa lỗi ép kiểu ngày năm `1899` và boolean từ Google Sheets.

### 2026-12-14 (`cfc270a` → `e38af40`) — Tái thiết kế Soft 3D Client Desk & Bộ nhận diện chính thức
- Tái thiết kế toàn diện theo phong cách **Soft 3D Client Desk**, thay toàn bộ logo, favicon, icon PWA và hóa đơn PDF bằng logo tròn chính thức **Ốp La Chảo 27**.
- Cho phép nhân viên tích chọn (`✓`) từng mục trong **Checklist ca bán** và Quản trị viên chỉnh sửa trực tiếp nội dung Checklist trong *Cài đặt*.

### 2026-12-14 (`7e0b5a2` → `513372d`) — Nền tảng ban đầu & AI Hòa vốn
- Xây dựng hệ thống POS trên nền tảng Web + Google Sheets với phông chữ **Be Vietnam Pro**, sơ đồ 10 bàn, Check-in/Check-out, Sổ Đi Chợ, AI ước tính số chảo hòa vốn theo dữ liệu thực tế tháng 4/2026, và chống double-tap zoom trên điện thoại.
