# Lộ trình phát triển

Tài liệu yêu cầu (req) rất lớn, gần bằng một nền tảng như chess.com. Đề xuất chia giai đoạn như sau. Giai đoạn nào xong cũng có bản chạy được để chơi thử.

| Giai đoạn | Nội dung | Firebase |
|---|---|---|
| **1. Bàn cờ & luật** ✅ | Bộ luật đầy đủ, chơi 2 người cùng máy, chơi với máy (AI đơn giản), xoay bàn, đi lại, biên bản ván cờ, 2 bộ icon, tiếng Việt/Anh. | Hosting |
| 1b. Hoàn thiện luật ✅ | Hiến tế, HURRAH bằng micro, hiệu ứng và âm thanh, sửa theo câu trả lời của tác giả. | Hosting |
| **2. Tài khoản & online** ✅ | Đăng ký/đăng nhập (Email, Google; Facebook và Apple chưa có), tên người dùng, ghép trận tự động, thách đấu, đồng hồ (Bullet…Deliberate, theo lượt), xếp hạng Glicko, server kiểm tra nước đi. | Auth, Firestore, Cloud Functions (gói Blaze) |
| 3. Hồ sơ & lịch sử ✅ | Hồ sơ, xem lại ván, thống kê, biểu đồ rating, khai cuộc. | Firestore, Storage |
| 4. Hướng dẫn ✅ | Tutorial có hoạt cảnh, chatbot trả lời câu hỏi đơn giản, form gửi câu hỏi. | |
| 5. Gói trả phí | Silver/Pearl/Gold, cửa hàng vật phẩm, ghi đè giao diện trong trận ("overrule"). Web dùng Stripe; app iOS/Android bắt buộc dùng thanh toán của Apple/Google. | Stripe extension |
| 6. Cộng đồng ✅ (trừ câu lạc bộ, blog, chặn người dùng: chờ gói trả phí) | Bạn bè, người theo dõi, tin nhắn, câu lạc bộ, diễn đàn, blog, tin tức, bình chọn, báo cáo vi phạm, phân quyền admin/mod/guide. | Firestore, FCM |
| 7. App điện thoại | Đóng gói iOS/Android (Capacitor), thông báo đẩy, đưa lên App Store và Google Play. | FCM |

Quy mô trong tài liệu (1000+ người dùng, 100+ người online, 10+ trận cùng lúc) nằm trong khả năng của Firebase. Ở quy mô này, chi phí hằng tháng gần như bằng 0.

## Bố cục màn chơi (tác giả, 22/12/2026)

- Màn hình ngang: hai hậu cứ ở cột trái, **lượt xung phong của mỗi bên nằm trong khung hậu cứ của bên đó**.
- Cột phải từ trên xuống: Đi lại, Gợi ý, **HURRAH!** → Hiến tế, Bỏ lượt, Đầu hàng (nút nhỏ) → chú giải → Biên bản → dòng hướng dẫn.
- Nút HURRAH!: viền cam các Lính xung phong được; chọn một Lính thì chỉ hiện ô xung phong.
- Bảng kết quả và lời xin hoà không được che bàn cờ.

## Đối chiếu bản yêu cầu v0.1 với app (27/12/2026)

Phần dành cho người chơi thường (Regular), không tính các gói trả phí.

**Đã có thêm trong đợt này:** đi quân bằng kéo thả hoặc bấm (cả thả quân từ hậu cứ); bàn cờ xoay 180° sau mỗi nước khi hai người chơi chung máy; hai cách Bồ câu chuyển quân (đưa Bồ câu trước, hoặc đưa thẳng quân được chuyển); Hiến tế bằng cách đưa Diều hoặc Bồ câu vào nghĩa địa.

**Giao diện:** tranh khắc gỗ, cả màn hình là bản đồ Trịnh – Nguyễn với con sông chạy ngang. Hình vẽ tạo bằng `scripts/art/make.cjs`; biểu tượng app và ảnh chia sẻ link tạo bằng `scripts/art/share.cjs`.

**Học theo chess.com và lichess (27/12/2026):**

- Máy chấm ván: `src/engine/review.ts` so nước đã đi với nước tốt nhất máy tìm được ở cùng độ sâu, đổi ra cơ hội thắng. Mất 10 điểm phần trăm là "?", 20 là "??". Hệ số đổi điểm ra cơ hội thắng (0,1) khớp từ các ván máy tự đấu. Ván online chỉ chấm được khi đã kết thúc.
- Đánh tiếp với máy từ một thế trong ván cũ; những ván này không tính vào bộ đếm (mã ván bắt đầu bằng `from-`).
- Đánh với máy trong lúc chờ tìm trận; tiếng báo khi có đối thủ và khi sắp hết giờ; báo mất mạng.
- Hết ván với máy: gợi ý đổi mức (thắng thì lên, thua 2 ván liền thì xuống). Người mới học xong hướng dẫn vào thẳng ván đầu với mức Dễ.

**Thông báo trên thiết bị (27/12/2026):** người chơi tự bật ở Chơi online → "Ván của bạn". Máy chủ (`functions/src/push.ts`, nội dung ở `src/online/push.ts`) gửi qua Firebase Cloud Messaging (miễn phí), service worker hiện lên. Chỉ báo khi có người chờ: tới lượt / có đối thủ / kết thúc / xin đấu lại trong ván đánh chậm, còn dưới 6 giờ (nhắc một lần mỗi nước), có người vào phòng, thách đấu và nhận lời thách đấu. Trên iPhone/iPad phải cài app vào Màn hình chính (iOS 16.4 trở lên).

**Chưa có:**

- Đăng nhập bằng Facebook và Apple.
- Bộ biểu tượng thứ ba (kiểu Mỹ): cần hình từ tác giả.
- Chơi từ thế cờ tự xếp; đồng hồ khi chơi với máy.
- Nghe tiếng HURRAH của đối thủ; nhạc nền.
- Câu lạc bộ, blog, biến thể do người chơi góp.
- Gói Silver/Pearl/Gold, cửa hàng, quyền ghi đè giao diện.

**Khác bản yêu cầu, cần tác giả chọn:** bản yêu cầu ghi quân của người chơi thường nằm **phía trên** bàn; app đang để ở phía dưới như cờ vua.
