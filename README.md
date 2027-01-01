# Dieu's Owe

Web theo dõi tiến độ trả nợ, dùng Bootstrap 5.3, JavaScript thuần và Firebase (đăng nhập Google, Firestore).

- `js/core`: tính lãi, kỳ hạn, chia tiền trả, thống kê (không phụ thuộc giao diện)
- `js/data`: kết nối Firebase, và kho dữ liệu thử cho localhost
- `js/forms`: các form mượn, trả, nguồn tiền
- `js/ui`: Dashboard, Sources, Analytics, xuất file, chia sẻ quyền

Chạy test: `node --test tests/core.test.mjs`

Chạy thử không cần Firebase: mở bằng một máy chủ tĩnh tại `http://localhost:<cổng>/?demo`.

Quy tắc bảo mật: chép `firestore.rules.template` thành `firestore.rules`, thay `OWNER_EMAIL`, rồi chạy `firebase deploy --only firestore`.
