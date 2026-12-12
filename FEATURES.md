# Mô tả tất cả chức năng của SpendWise (Quản lý Chi tiêu Web)

Ứng dụng web quản lý thu/chi cá nhân xây dựng bằng **Next.js (App Router)**, **React**, **Tailwind CSS**, **Recharts** và **Supabase** (PostgreSQL + Auth + Realtime), hỗ trợ đồng bộ dữ liệu 2 chiều theo múi giờ chuẩn Việt Nam (`Asia/Ho_Chi_Minh`, `UTC+7`).

---

## 1. Xác thực & Tài khoản (`src/app/login/page.tsx`, `src/app/page.tsx`, `src/lib/supabase/middleware.ts`)
- **Đăng nhập / Đăng ký bằng Tên đăng nhập & Mật khẩu:**
  - Người dùng chỉ cần nhập **Tên đăng nhập** và **Mật khẩu** (không bắt buộc nhập email; vẫn hỗ trợ đăng nhập bằng email nếu là tài khoản cũ).
  - Tự động kiểm tra tính hợp lệ (tên đăng nhập 3–30 ký tự, không khoảng trắng, mật khẩu tối thiểu 6 ký tự khi đăng ký).
- **Bảo vệ đường dẫn bằng Middleware:**
  - Người dùng chưa đăng nhập sẽ tự động chuyển hướng sang `/login`.
  - Khi đăng nhập thành công, thanh tiêu đề hiển thị lời chào **`Chào <tên đăng nhập>!`** kèm nút **Đăng xuất**.
- **Hướng dẫn cài đặt tự động (`SetupGuide.tsx`):**
  - Nếu chưa cấu hình `.env.local` (`NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_ANON_KEY`), web tự động hiển thị hướng dẫn 3 bước kết nối Supabase.

---

## 2. Nhập & Quản lý Giao dịch (`src/components/TransactionForm.tsx`)
- **Phân loại Thu / Chi:** Chuyển đổi nhanh giữa **Chi tiêu** (`expense`) và **Thu nhập** (`income`).
- **Chọn Ngày & Buổi nhanh (Giờ VN):**
  - Chọn ngày bằng bộ chọn ngày (`<input type="date">`) và 3 nút chọn buổi 1 chạm: **Sáng** (`08:00`), **Chiều** (`14:00`), **Tối** (`20:00`) — mặc định tự nhận diện theo ngày và buổi hiện tại.
- **Nhập nhanh số tiền thông minh (`parseQuickAmount`):**
  - Hỗ trợ nhập viết tắt như `50k` → `50.000 đ`, `1.5m` / `1,5tr` → `1.500.000 đ`, hoặc số nguyên thuần (`50000`, `50.000`). Hiển thị số tiền quy đổi ngay lập tức.
- **Quản lý Danh mục:**
  - Tự động khởi tạo bộ danh mục mặc định khi tài khoản mới chưa có (Chi tiêu: *Ăn uống, Di chuyển, Hóa đơn, Giải trí, Khác*; Thu nhập: *Lương, Thưởng, Đầu tư, Khác*).
  - Cho phép **Thêm danh mục mới** trực tiếp ngay trong form.
- **Nhập nhanh 1 chạm (Quick Presets):**
  - Lưu các mẫu giao dịch thường dùng (ví dụ: *Đổ xăng 40k*, *Cơm trưa 35k*, *Cà phê 25k*, *Gửi xe 5k*).
  - Bấm 1 lần để lưu giao dịch ngay; có chế độ **Thêm mẫu mới** và **Quản lý / Xóa mẫu**.
- **Chỉnh sửa giao dịch:** Hỗ trợ tải lại thông tin giao dịch cũ vào form để sửa và lưu cập nhật (hoặc bấm *Hủy sửa*).

---

## 3. Lịch sử Giao dịch, Tìm kiếm, Nhập JSON & Xuất CSV (`src/components/TransactionHistory.tsx`, `src/lib/importExport.ts`)
- **Hiển thị đầy đủ thông tin:** Bảng giao dịch gồm *Thời gian (DD/MM/YYYY HH:mm:ss)*, *Số tiền*, *Danh mục*, *Ghi chú* (tự xuống dòng, không cắt chữ) và *Thao tác* (Sửa / Xóa có xác nhận 2 bước).
- **Tìm kiếm & Lọc:**
  - Tìm kiếm theo từ khóa trong **ghi chú** hoặc **tên danh mục**.
  - Lọc theo **danh mục** cụ thể hoặc *Tất cả danh mục*.
- **Nhập dữ liệu từ file JSON (`Nhập JSON`):**
  - Hỗ trợ mảng JSON `[...]` hoặc object `{ "transactions": [...] }` / `{ "data": [...] }`.
  - Hỗ trợ cả tên trường tiếng Anh (`amount`, `type`, `category`, `note`, `transaction_date`) và tiếng Việt từ ứng dụng desktop (`so_tien_int`/`so_tien`, `loai`, `danh_muc`, `ghi_chu`, `thoi_gian` định dạng `DD/MM/YYYY HH:mm:ss`).
  - Tự động thêm các danh mục mới xuất hiện trong file JSON nếu tài khoản chưa có; chèn theo từng lô 200 dòng lên Supabase; tự chuyển sang tháng mới nhất trong file nếu tháng đang xem chưa có dữ liệu.
- **Xuất dữ liệu ra file CSV (`Xuất CSV`):**
  - Xuất danh sách giao dịch đang lọc ra file `chi-tieu-YYYY-MM-DD.csv` với các cột *Thời gian, Loại, Danh mục, Số tiền (VND), Ghi chú*.
  - Đính kèm UTF-8 BOM (`\uFEFF`) để Microsoft Excel hiển thị đúng tiếng Việt có dấu.

---

## 4. Tổng quan Tài chính & Biểu đồ (`src/components/FinancialDashboard.tsx`, `src/components/BudgetCard.tsx`, `src/components/MonthDetailModal.tsx`)
- **Bộ lọc thời gian linh hoạt:**
  - Chuyển đổi giữa **Ngày**, **Tuần** (Thứ 2 – Chủ nhật), **Tháng**, **Năm**.
  - Ở chế độ **Tháng**: có thanh chọn tháng bất kỳ (`<`, `<input type="month">`, `>`) để xem dữ liệu các tháng trước/sau.
  - Ở chế độ **Năm**: có nút `< Năm YYYY >` để chuyển năm.
- **3 Thẻ tổng hợp:** Hiển thị **Tổng Thu trong kỳ**, **Tổng Chi trong kỳ**, và **Số dư còn lại** (Thu − Chi).
- **Ngân sách tháng (`BudgetCard`):**
  - Cho phép đặt / chỉnh sửa hạn mức chi tiêu cho tháng đang xem (hỗ trợ nhập nhanh như `5m`, `5tr`).
  - Thanh tiến độ đổi màu tự động theo mức sử dụng: xanh (`< 80%`), vàng cảnh báo (`≥ 80%`), đỏ (`> 100%` vượt hạn mức), kèm số tiền còn lại hoặc vượt mức.
- **4 Tab phân tích chi tiết:**
  1. **Biến động chi tiêu (Biểu đồ cột):**
     - Theo **Năm**: 12 cột (`T1`–`T12`).
     - Theo **Tháng**: 5 cột (`Tuần 1`–`Tuần 5`).
     - Theo **Tuần**: 7 cột (`T2`–`CN`).
     - Theo **Ngày**: 3 cột (`Sáng`, `Chiều`, `Tối`).
     - Có **đường gạch ngang nét đứt màu vàng cam** thể hiện **mức chi tiêu trung bình** trong kỳ ở cả 4 chế độ.
     - **Bấm vào bất kỳ vị trí nào trong ô cột** (kể cả cột `0 đ` hoặc khoảng trống phía trên cột) để mở cửa sổ **Chi tiết (`MonthDetailModal`)** gồm biểu đồ tròn phân bổ danh mục, biểu đồ tuần (khi xem theo tháng) và danh sách giao dịch chi tiết của ô đó.
  2. **Phân bổ danh mục (Biểu đồ Donut):** Tỷ trọng phần trăm và tổng tiền từng danh mục kèm bảng thống kê số lần chi và trung bình/lần.
  3. **Báo cáo chi tiết:** Bảng tổng hợp theo từng danh mục và danh sách **Top 5 khoản chi lớn nhất trong kỳ**.
  4. **Chỉ số quan trọng:** Trung bình chi/ngày, ngày chi nhiều nhất, so sánh chi tiêu với tháng trước (%), và tỷ lệ tiết kiệm trong kỳ (%).

---

## 5. Đồng bộ Realtime & Giao diện (`src/components/ExpenseTrackerApp.tsx`, `src/components/ThemeToggle.tsx`)
- **Đồng bộ 2 chiều Realtime:** Lắng nghe thay đổi từ Supabase (`postgres_changes` trên bảng `transactions` và `budgets`) để tự động cập nhật giao diện khi có dữ liệu mới từ thiết bị khác hoặc ứng dụng desktop, kèm nút **Đồng bộ** thủ công.
- **Chế độ Sáng / Tối (Dark Mode):** Nút chuyển đổi giao diện Sáng / Tối ở góc trên bên phải.
- **Bảo mật dữ liệu (RLS):** Mỗi người dùng chỉ xem, thêm, sửa, xóa được dữ liệu thuộc `user_id` của mình thông qua chính sách Row Level Security trên Supabase.
