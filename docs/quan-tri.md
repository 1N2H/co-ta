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

Do server kiểm tra, tính theo ngày giờ Việt Nam: 20 lượt bạn bè, 30 lượt theo dõi, nhắn tin với 30 người mới, 20 bình luận, phiếu bình chọn có trọng số 1. Các con số này đã được nới so với tài liệu yêu cầu (1 / 2 / 5 / 4) để không cản việc mời bạn bè. Đổi trong `src/online/community.ts` (bảng `LIMITS`). Mọi người chơi đều chặn được người khác: App Store và Google Play yêu cầu điều này với app có chat và bình luận.

## Chơi online không cần tài khoản

- Cần bật một lần: Firebase → Authentication → Sign-in method → **Anonymous** → Enable. Tắt đi thì nút "Chơi ngay" chỉ báo tạm đóng.
- Khách có tên tự đặt (`Khach_12345`), chỉ chơi ván không xếp hạng, không dùng được phần cộng đồng. Phòng có tính điểm mà khách vào thì thành ván không tính điểm.
- Khách đăng ký thì giữ nguyên các ván đã chơi. Khách xoá dữ liệu trình duyệt thì mất tên khách đó.

## Lỗi app tự báo

- App gửi nội dung lỗi (dòng code, trình duyệt, phiên bản), không có tên hay email. Server gộp lỗi giống nhau và đếm số lần.
- Admin xem ở cuối **Sảnh chờ** của Chơi online: "🛠 Lỗi app gặp phải". Bấm **Chép tất cả** rồi gửi cho người sửa; sửa xong bấm **Đã xử lý**. Dữ liệu gốc: Firestore, `errors`.
- Tìm dòng code thật: build lại đúng commit có tên file `index-….js` đó với `VITE_ONLINE=1 npx vite build --sourcemap hidden`.

## Ảnh xem trước khi gửi link

Ảnh `public/share.jpg` (1200×630) và các thẻ `og:` trong `index.html`. Zalo và Facebook nhớ bản cũ một thời gian sau khi đổi.

## Ván đánh chậm

Hết hạn (1 hoặc 3 ngày cho mỗi nước) thì thua. Mỗi giờ server tự quét và kết thúc các ván quá hạn (hàm `sweepTimeouts`). Admin có thể chạy ngay bằng hàm `sweepNow`.

## Bài đố mỗi ngày

Kho bài đố nằm trong `src/ui/puzzle/puzzles.json` (150 bài, đủ khoảng 5 tháng). Sinh thêm bằng `npm run gen:puzzles` (đặt `MATE=300` để sinh nhiều hơn). Mọi bài đều được test tự động kiểm chứng: có đúng một lời giải.

## Máy tự học

- Mỗi đêm lúc 3:20, hàm `learnNightly` đếm số ván có người chơi đã ghi, học từ các ván đó rồi cho bản mới đấu với bản đang dùng.
- **Điều kiện của tác giả:** tổng số ván máy tự đấu không bao giờ vượt tổng số ván người chơi đã ghi. "Cứ có người trong đó là có tính" (22/12/2026): ván online, ván đấu với máy, ván hai người chung máy. Số ván được "giữ chỗ" trước khi đấu, nên máy chủ có sập giữa chừng cũng không vượt.
- Ván trên máy chỉ được ghi khi máy chủ đi lại đủ các nước và thấy đúng luật.
- Mỗi đêm tối đa 60 ván tự đấu và 13 phút chạy.
- Dưới 100 ván người chơi dùng được (dài từ 16 nước, không kết thúc vì hết giờ) thì máy chỉ thử thay đổi nhỏ ngẫu nhiên; từ 100 ván mới học theo ván người chơi.
- Bản mới chỉ thay bản cũ khi thắng rõ sau ít nhất 40 ván đấu với nhau.
- Số liệu và lịch sử phiên bản (lên bản mới ở ván thứ mấy, được bao nhiêu phần trăm số điểm trước bản cũ, bản đang thử, số bản đã loại) xem ở app: Hướng dẫn → "Máy học chơi cờ". Dữ liệu gốc: Firestore, `ai/state`.

## Bộ đếm ván ở trang chủ

- Số ván = ván online đã kết thúc + ván đấu với máy và ván hai người chung máy đã chơi đến hết (từ 10 nước trở lên).
- Khi một ván trên máy kết thúc, app gửi mã ván ngẫu nhiên, vị trí Biệt kích, các nước đi và kết quả lên hàm `countGames`; **không có tên**. App có báo điều này ở trang chủ, trong "Ván đã chơi" và "Máy học chơi cờ". Mỗi mã chỉ tính một lần. Ván chơi lúc mất mạng được gửi sau.
- Ván cũ còn lưu trong "Ván đã chơi" trên từng máy được cộng vào khi máy đó mở bản mới.
- Dữ liệu: Firestore `stats/played` (tổng ván trên máy), `playedGames` (các mã đã tính), `localGames` (ván hợp lệ, để máy học).
- Ván máy tự đấu **không bao giờ** cộng vào bộ đếm.
- Bộ đếm có thể cao hơn "Ván người chơi đã ghi" một chút: ván không kiểm tra lại được vẫn được đếm nhưng không dùng để học.
