# Hướng dẫn cài đặt & kết nối Google Sheets — Bánh Mì Chảo POS

Dự án được thiết kế theo **Phương án 1 (Tối ưu nhất cho điện thoại & máy tính bảng)**:
- **Frontend (Giao diện Web POS):** Tải siêu nhanh, tràn viền chuẩn điện thoại/iPad, hỗ trợ giao diện Sáng/Tối, cài ra màn hình chính như app gốc, xuất hóa đơn PDF tiếng Việt trực tiếp.
- **Backend & Cơ sở dữ liệu:** Google Apps Script (`Code.gs`) kết nối trực tiếp vào file **Google Sheet** của bạn — chi phí 0đ, có khóa ghi đồng thời (`LockService`) chống mất đơn khi nhiều máy thao tác cùng lúc.

---

## Cấu trúc thư mục dự án

```text
banh-mi-chao-pos/
├── index.html                  # Giao diện chính (Mobile & Tablet Responsive)
├── manifest.json               # Cấu hình cài lên màn hình chính (PWA)
├── assets/
│   └── icon.svg                # Biểu tượng ứng dụng
├── css/
│   └── styles.css              # Hệ thống thiết kế (Lucian-inspired, Light/Dark)
├── js/
│   ├── api.js                  # Kết nối Google Apps Script & chế độ Demo
│   ├── pdf.js                  # Xuất hóa đơn PDF tiếng Việt & In Bill
│   └── app.js                  # Toàn bộ nghiệp vụ Order, Bếp, Đi chợ, Hòa vốn, Thống kê
├── google-apps-script/
│   └── Code.gs                 # Mã nguồn dán vào Google Apps Script
└── HUONG_DAN_CAI_DAT.md        # Tài liệu này
```

---

## Bước 1: Tạo Google Sheet & triển khai Google Apps Script

1. Mở [Google Sheets](https://sheets.google.com) và tạo 1 bảng tính mới (đặt tên ví dụ: `QuanLy_BanhMiChao`).
2. Trên thanh menu chọn **Tiện ích mở rộng (Extensions)** → **Apps Script**.
3. Xóa toàn bộ nội dung mặc định trong file `Code.gs`, sau đó copy toàn bộ mã trong file `google-apps-script/Code.gs` của dự án dán vào và bấm **Lưu (Ctrl + S)**.
4. Khởi tạo tự động 5 bảng dữ liệu:
   - Trên thanh công cụ Apps Script, chọn hàm **`setupSheets`** ở ô dropdown.
   - Bấm **Chạy (Run)**.
   - Lần đầu Google sẽ hỏi cấp quyền: bấm **Xem lại quyền** → chọn tài khoản Google của bạn → **Nâng cao (Advanced)** → **Đi tới ... (không an toàn)** → **Cho phép (Allow)**.
   - Quay lại Google Sheet bạn sẽ thấy 5 sheet được tạo sẵn đẹp mắt: `Menu`, `Bills`, `Bill_Items`, `Di_Cho`, `Config`.
5. Xuất bản thành API Web App:
   - Trong Apps Script, bấm nút **Triển khai (Deploy)** ở góc trên phải → **Tùy chọn triển khai mới (New deployment)**.
   - Biểu tượng bánh răng chọn **Ứng dụng web (Web app)**.
   - **Thực thi dưới dạng (Execute as):** `Tôi (Me)`.
   - **Ai có quyền truy cập (Who has access):** `Bất kỳ ai (Anyone)`.
   - Bấm **Triển khai (Deploy)** và **Copy đường dẫn Web App URL** (có dạng `https://script.google.com/macros/s/.../exec`).

---

## Bước 2: Đưa Website lên mạng (Miễn phí)

Bạn có thể đưa toàn bộ thư mục `banh-mi-chao-pos` lên 1 trong các dịch vụ host tĩnh miễn phí sau (không cần server, không cần build):
- **Cloudflare Pages** hoặc **Netlify Drop**: Kéo thả thư mục `banh-mi-chao-pos` vào là có link HTTPS chạy ngay trong 30 giây.
- **GitHub Pages**: Push thư mục lên 1 repository GitHub → Settings → Pages → chọn nhánh `main`.

> **Mẹo cài như App trên điện thoại / iPad:**
> - **iPhone / iPad (Safari):** Mở link web → bấm nút **Chia sẻ (Share)** → **Thêm vào Màn hình chính (Add to Home Screen)**.
> - **Android (Chrome):** Mở link web → bấm dấu **3 chấm (⋮)** → **Cài đặt ứng dụng / Thêm vào màn hình chính**.

---

## Bước 3: Kết nối Web với Google Sheet & gắn Mã QR quán

1. Mở Website POS trên điện thoại hoặc máy tính bảng.
2. Bấm nút **Nhân viên** ở góc trên phải → chọn **Quản lý (Admin)** → nhập mã PIN mặc định **`9999`**.
3. Vào tab **Cài đặt**:
   - **Mục 1 (Kết nối Google Apps Script):** Dán Web App URL vừa copy ở Bước 1 → bấm **Kiểm tra & Lưu kết nối**. Chấm trạng thái ở góc trên trái sẽ chuyển màu xanh lá *"Đã kết nối Google Sheet"*.
   - **Mục 2 (Mã QR quán & Thông tin in Bill):** Bấm **Tải ảnh QR từ máy** (hoặc dán link ảnh QR cố định của quán), nhập tên quán, địa chỉ, SĐT → bấm **Lưu thông tin quán & QR**.
   - **Mục 3 (Bảng giá Menu):** Điều chỉnh giá bán thực tế cho `Chảo 1`, `Chảo 2`, `Chảo 3`, `Bánh mì thêm`, `Xíu mại thêm` → bấm **Lưu bảng giá mới**.
   - **Mục 4 (Mã PIN):** Đổi mã PIN Quản lý nếu cần để bảo mật doanh thu.

---

## Cơ chế tính Điểm Hòa Vốn Hôm Nay

Hệ thống tự động tính theo đúng mô hình đi chợ hằng ngày:

1. Mỗi sáng (hoặc trong ngày), chủ quán vào tab **Đi chợ** nhập các nguyên liệu mua (`Trứng gà`, `Bánh mì`, `Thịt xíu mại`, `Pate`...) với số lượng, đơn giá hoặc thành tiền.
2. **Công thức tự động:**
   - `Âm hôm trước sang` = `max(0, Base hòa vốn hôm qua - Doanh thu hôm qua)`
   - `Base hòa vốn hôm nay` = `Âm hôm trước sang + Tổng tiền Đi chợ hôm nay`
   - *Ví dụ:* Hôm qua đi chợ 2.000.000đ, bán 1.300.000đ → âm **-700.000đ**. Hôm nay đi chợ 1.500.000đ → **Base hòa vốn hôm nay = 2.200.000đ**. Nếu hôm nay bán đạt từ 2.200.000đ trở lên, phần âm sang ngày mai sẽ về `0đ`.
