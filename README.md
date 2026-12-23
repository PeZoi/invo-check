# InvoCheck — Quản lý Hoá đơn PDF & Đối chiếu Kế toán Cuối tháng

Ứng dụng web xây dựng bằng **Next.js (App Router)**, **TypeScript** và **Tailwind CSS v4**, chạy hoàn toàn trên trình duyệt và lưu trữ bằng `localStorage`.

## Tính năng chính

1. **Quản lý Hoá đơn PDF (`/invoices`)**:
   - Tải lên 1 hoặc nhiều file PDF cùng lúc bằng `pdfjs-dist` chạy client-side.
   - Tự động tách nhiều hoá đơn trong cùng 1 file và **gom đúng hoá đơn tràn nhiều trang** (ví dụ file 3 trang nhưng chỉ có 2 hoá đơn do 1 hoá đơn tràn sang `Tiep theo trang truoc - trang 2/2`, kể cả khi trang 2 để trống ô `Số:`).
   - Trích xuất Số hoá đơn, Ký hiệu, Tên người mua/Đơn vị, Mã số thuế, Giá trị trước VAT, Tiền thuế GTGT và Tổng tiền thanh toán.
   - Xem trực tiếp trang PDF gốc ngay trong màn hình xác nhận trước khi lưu.
   - Sử dụng **ngày giờ thêm hoá đơn** làm cột mốc xếp tháng và hỗ trợ chỉnh sửa linh hoạt (từng hoá đơn hoặc chuyển tháng hàng loạt).

2. **Dashboard Thống kê Đa tháng (`/`)**:
   - 4 thẻ KPI: Tổng thanh toán sau VAT (kèm biến động so với tháng trước), Doanh thu trước VAT & thuế GTGT, Số lượng hoá đơn & giá trị bình quân, Trạng thái đối chiếu kế toán.
   - Biểu đồ xu hướng 12 tháng gần nhất (chuyển đổi giữa Giá trị VNĐ và Số hoá đơn), Top khách hàng nổi bật, và Bảng tổng hợp các tháng.

3. **Đối chiếu Cuối tháng với Excel Kế toán (`/reconcile`)**:
   - Đọc file Excel nhiều sheet (`.xlsx`, `.xls`, `.xlsm`, `.csv`), yêu cầu chọn sheet cần đối chiếu (tự động gợi ý sheet khớp tháng như `102026`).
   - Tự động dò tìm dòng tiêu đề (kể cả khi bảng bắt đầu ở dòng 8 trở xuống) và ánh xạ cột, kèm chế độ tùy chỉnh thủ công cho mọi mẫu Excel.
   - Chọn tên của bạn trong cột nhân viên kinh doanh/phụ trách để phát hiện đủ 6 trạng thái: **Đã khớp**, **Nhầm sang người khác**, **Thiếu trên Excel**, **Lệch số tiền**, **Trùng lặp trên Excel**, và **Dư trên Excel (chưa tải PDF)**.
   - Hỗ trợ chuyển đổi giữa **Báo cáo đối chiếu** và **Bảng Sheet Excel gốc có tô màu trạng thái**, sao chép tóm tắt gửi kế toán trong 1 bấm và xuất báo cáo `.xlsx`.

4. **Cài đặt & Sao lưu (`/settings`)**:
   - Lưu cấu hình mặc định (tên chủ sở hữu, cột ưu tiên, sai số làm tròn).
   - Xuất/Khôi phục toàn bộ dữ liệu `localStorage` qua file `.json` và nạp nhanh dữ liệu mẫu.

## Hướng dẫn cài đặt & chạy

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

### Chạy kiểm thử tự động & Build production

```bash
npm test
npm run build
```
