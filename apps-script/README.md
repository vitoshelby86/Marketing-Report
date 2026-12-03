# Bật ghi file export vào Google Sheet quản lý tổng

Dashboard đọc Sheet qua link công khai nên không có quyền ghi. Để upload ở `/poscake` tự ghi vào đúng tab, cài một Google Apps Script gắn vào chính Sheet đó. Làm một lần.

## Cài đặt (khoảng 5 phút)

1. Mở Sheet quản lý tổng (ID `1e1XXqxK4Oq4moQXGJTjGaGgUjytASfuRxVjQqpPurcE`) bằng tài khoản chủ Sheet.
2. Menu **Tiện ích mở rộng → Apps Script**.
3. Xoá nội dung mặc định, dán toàn bộ file `SheetWriter.gs` vào, bấm lưu.
4. **Cài đặt dự án (biểu tượng bánh răng) → Thuộc tính tập lệnh → Thêm thuộc tính**: tên `WRITE_TOKEN`, giá trị là một chuỗi ngẫu nhiên dài (ví dụ 32 ký tự). Giữ bí mật chuỗi này.
5. **Triển khai → Tạo bản triển khai mới → Loại: Ứng dụng web**:
   - Thực thi dưới tên: **Tôi**
   - Người có quyền truy cập: **Bất kỳ ai**
   - Cấp quyền khi Google hỏi. Sao chép URL kết thúc bằng `/exec`.
6. Trong thư mục dự án tạo file `.env.local`:

```
SHEET_WRITER_URL=<URL /exec ở bước 5>
SHEET_WRITER_TOKEN=<chuỗi WRITE_TOKEN ở bước 4>
```

7. Chạy lại `npm run dev` (hoặc đặt 2 biến này trong phần Environment Variables của nơi deploy).

Khi cấu hình đúng, trang `/poscake` hiện dòng xanh "File upload được ghi thẳng vào Google Sheet ...".

## Cách ghi

- **Cập nhật (mặc định):** các dòng cũ có cùng ngày (Facebook, YouTube) hoặc cùng mã đơn (Organic) với file mới sẽ được thay bằng dòng của file mới. Các dòng còn lại giữ nguyên. Số liệu không bị sửa hay tính lại, dòng của file được ghi nguyên văn.
- **Thay toàn bộ tab:** dùng khi nền tảng đổi mẫu xuất (khác cột). Có hộp xác nhận.
- Chế độ cập nhật từ chối ghi nếu cột của file khác cột tab hiện có, để không làm lệch dữ liệu.
- Trước mỗi lần ghi, tab cũ được sao chép sang tab ẩn `_bak_<tên tab>` (chỉ giữ bản gần nhất). Bỏ ẩn tab này để khôi phục.

## Bảo mật

- Web App mở cho "Bất kỳ ai" nhưng mọi yêu cầu phải kèm `WRITE_TOKEN`, sai token bị từ chối.
- Chỉ 3 tab (`Facebook_Ads`, `YouTube_Ads`, `Organic_Orders`) trong danh sách `ALLOWED_TABS` được phép đọc / ghi. TikTok có nguồn riêng, không ghi vào Sheet tổng.
- Token chỉ nằm ở server (`.env.local`), không đưa xuống trình duyệt.
- Muốn thu hồi quyền ghi: xoá `WRITE_TOKEN` hoặc huỷ triển khai trong Apps Script.
