# Quản trị Cờ Ta

## Cấp quyền admin lần đầu

Chỉ quản trị (admin), điều hành (mod) và hướng dẫn viên (guide) mới đăng được bài ở mục **Cộng đồng → Tin tức**. Admin đầu tiên phải được cấp bằng tay:

1. Đăng ký tài khoản trong app (**Chơi online**) và chọn tên người chơi.
2. Mở **https://console.firebase.google.com/project/co-ta-65320/firestore/databases/-default-/data/~2Fusernames**.
3. Tìm tài liệu có tên là tên người chơi của bạn, viết thường. Chép giá trị `uid` trong đó.
4. Mở collection **users** → tài liệu có mã bằng `uid` đó → **Add field**:
   - Field: `role`
   - Type: `string`
   - Value: `admin`
5. Bấm **Add**, rồi tải lại app. Trong mục **Tin tức** sẽ có nút **✎ Viết bài**.

Sau đó, admin cấp quyền cho người khác bằng hàm `setRole` (vai trò: `mod`, `guide` hoặc `admin`). Giao diện cho việc này sẽ có trong trang quản trị sau. Trong lúc chờ, bạn vẫn có thể thêm trường `role` bằng tay như trên.

## Câu hỏi của người chơi (trang Hướng dẫn → Gửi câu hỏi)

Firestore → collection **inquiries**. Mỗi câu hỏi có `text`, `email` (nếu người chơi điền), `lang`, `createdAt`, `status: "open"`. Trả lời xong thì đổi `status` thành `done`.

## Báo cáo vi phạm

Firestore → collection **reports**:
- `reporter`, `target`, `targetName`: người báo cáo và người bị báo cáo.
- `reason`: cheating (gian lận), abuse (lăng mạ), spam, inappropriate-profile (hồ sơ không phù hợp), stalling (cố tình kéo dài ván), other (khác).
- `when`: thời điểm xảy ra, dạng mili-giây.
- `note`: mô tả thêm.

Người chơi không đọc được hai collection này; chỉ bạn xem được trong console.

## Giới hạn mỗi ngày (tài khoản Thường)

Do server kiểm tra, tính theo ngày giờ Việt Nam: 1 lượt bạn bè, 2 lượt theo dõi, nhắn tin với 5 người mới, 4 bình luận, phiếu bình chọn có trọng số 1. Các gói Silver, Pearl, Gold đã có sẵn giá trị trong `src/online/community.ts` và sẽ được dùng khi làm phần trả phí.
