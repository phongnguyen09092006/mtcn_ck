# Ôn thi Môi trường & Con người (HCMUT)

Ngân hàng gồm **200 câu trắc nghiệm**, với 80 câu gốc và 120 câu mở rộng. Bạn có thể lọc theo chương, tìm bằng từ khóa không dấu hoặc mã như `#38`, thi thử có tính giờ và ôn lại các câu sai.

## Học offline trên máy tính

Giữ nguyên thư mục `web-on-thi` và mở `web-on-thi/index.html` bằng trình duyệt. Trang chạy trực tiếp, không cần máy chủ hay kết nối mạng.

Tiến độ được lưu trong trình duyệt trên từng thiết bị. Bản offline và bản GitHub Pages có dữ liệu riêng. Xóa dữ liệu trang web sẽ xóa tiến độ đã lưu ở đó.

## Mở trên điện thoại qua GitHub Pages

1. Đẩy nhánh `main` lên kho GitHub của bạn. Nội dung câu hỏi và đáp án sẽ hiển thị công khai khi trang được phát hành.
2. Vào **Settings → Pages**. Trong **Build and deployment**, chọn **GitHub Actions** ở mục **Source**. Kho đã có sẵn workflow.
3. Vào **Actions → Deploy GitHub Pages**. Nếu lần chạy đầu chưa thành công, chọn **Run workflow** và chọn nhánh `main`.
4. Khi bước `deploy` hoàn tất, mở đường dẫn trong **Settings → Pages** trên điện thoại. Bạn có thể lưu trang vào dấu trang để ôn tiếp.

Mỗi lần đẩy thay đổi lên `main`, workflow sẽ chạy hai bộ kiểm thử trước khi cập nhật trang.

## Kiểm thử trên máy

Cần Python 3 và Node.js có hỗ trợ `node --test`. Chạy hai lệnh sau từ thư mục gốc của kho.

```sh
python web-on-thi/tests/test_expansion.py
node --test web-on-thi/tests/test_logic.mjs
```

Nếu máy dùng lệnh `python3`, thay `python` bằng `python3` ở lệnh đầu.
