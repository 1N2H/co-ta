# Lộ trình phát triển

Tài liệu yêu cầu (req) rất lớn, gần bằng một nền tảng như chess.com. Đề xuất chia giai đoạn như sau. Giai đoạn nào xong cũng có bản chạy được để chơi thử.

| Giai đoạn | Nội dung | Firebase |
|---|---|---|
| **1. Bàn cờ & luật** ✅ | Bộ luật đầy đủ, chơi 2 người cùng máy, chơi với máy (AI đơn giản), xoay bàn, đi lại, biên bản ván cờ, 2 bộ icon, tiếng Việt/Anh. | Hosting |
| 1b. Hoàn thiện luật ✅ | Hiến tế, HURRAH bằng micro, hiệu ứng và âm thanh, sửa theo câu trả lời của tác giả. | Hosting |
| **2. Tài khoản & online** ✅ | Đăng ký/đăng nhập (Email, Google, Facebook, Apple), tên người dùng, ghép trận tự động, thách đấu, đồng hồ (Bullet…Deliberate, theo lượt), xếp hạng Glicko, server kiểm tra nước đi. | Auth, Firestore, Cloud Functions (gói Blaze) |
| 3. Hồ sơ & lịch sử ✅ | Hồ sơ, xem lại ván, thống kê, biểu đồ rating, khai cuộc. | Firestore, Storage |
| 4. Hướng dẫn ✅ | Tutorial có hoạt cảnh, chatbot trả lời câu hỏi đơn giản, form gửi câu hỏi. | |
| 5. Gói trả phí | Silver/Pearl/Gold, cửa hàng vật phẩm, ghi đè giao diện trong trận ("overrule"). Web dùng Stripe; app iOS/Android bắt buộc dùng thanh toán của Apple/Google. | Stripe extension |
| 6. Cộng đồng ✅ (trừ câu lạc bộ, blog, chặn người dùng: chờ gói trả phí) | Bạn bè, người theo dõi, tin nhắn, câu lạc bộ, diễn đàn, blog, tin tức, bình chọn, báo cáo vi phạm, phân quyền admin/mod/guide. | Firestore, FCM |
| 7. App điện thoại | Đóng gói iOS/Android (Capacitor), thông báo đẩy, đưa lên App Store và Google Play. | FCM |

Quy mô trong tài liệu (1000+ người dùng, 100+ người online, 10+ trận cùng lúc) nằm trong khả năng của Firebase. Ở quy mô này, chi phí hằng tháng gần như bằng 0.
