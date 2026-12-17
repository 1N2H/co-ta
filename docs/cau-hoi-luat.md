# Câu hỏi về luật Cờ Ta, cần tác giả xác nhận

Bản thử nghiệm hiện tại đã cài toàn bộ luật trong sách luật, kể cả Hiến tế và HURRAH bằng micro. Ở những chỗ sách luật chưa nói rõ, app đang chạy theo **cách hiểu tạm** ghi bên dưới. Tác giả chỉ cần trả lời "đúng" hoặc sửa lại; mỗi điểm sửa trong code chỉ mất vài phút.

## Đã xác nhận với tác giả, đợt 1–2 (11/12/2026)

- **Vây:** tính cả kiểu **4 góc chéo** (trên-trái, trên-phải, dưới-phải, dưới-trái) lẫn kiểu trên–dưới–trái–phải. Ở biên chỉ tính kiểu trên–dưới–trái–phải, cần 3 quân (ở góc 2). → **Đã sửa.**
- **Quân nhạc:** bay tới cả 16 ô cách 2. → Đúng như app.
- **Bồ câu chuyển quân:** quân được chuyển là quân ta đứng kề ô Bồ câu đáp. → Đúng như app.
- **Chúa–Quân sư đổi chỗ:** chỉ cấm khi **cả hai** cùng bị choáng; một quân bị choáng vẫn đổi được. → Đúng như app (đã khôi phục).
- **Mảnh đạn Pháo:** hình quạt 3 ô phía trước. → Đúng như app.
- **Màu ô:** a1 là ô **đen**. → **Đã sửa.**
- **Pháo bắn ngay đầu ván** (ăn Ngựa cột b): đúng ý đồ. → Giữ nguyên.
- **Bồ câu chuyển quân:** Ngựa được chuyển thì đi thẳng. **Voi vẫn xuyên phá** được tối đa 2 quân, quân chết cuối cùng phải là quân địch. → **Đã sửa.**
- **Biệt kích đã lộ diện** đi chéo tiến được ở cả đất nhà. → Đúng như app.
- **Hiến tế:** quân hồi sinh đặt ở bất kỳ ô trống nào. **Quân sư** chỉ được đặt ngoài thành nếu đã đủ điều kiện ra khỏi thành (tính cả việc các quân vừa hồi sinh không còn chết). Gián điệp, Quân nhạc, Bồ câu hồi sinh lên thẳng bàn. → **Đã sửa** phần Quân sư.
- **Hiến tế:** tổng mạng hồi sinh là mức cao nhất đạt được, không vượt quá số mạng hiến trừ 1. → Đúng như app.

- **Gián điệp cạnh Quân nhạc địch** (tác giả báo lỗi): Gián điệp Đỏ ở e8 cạnh Quân nhạc Xanh e9 vẫn đi đủ {2-3}. → **Đã sửa:** Gián điệp đang tàng hình (ở đất địch) không bị Quân nhạc địch làm yếu; Quân nhạc phe mình vẫn tăng nó lên {2-4}. *(Cần xác nhận: Gián điệp ở đất nhà, cạnh Quân nhạc địch, có bị −1 không?)*

## Đã xác nhận với tác giả, đợt 3 (12/2026)

- **Diều** bay đúng *d* ô theo 7 hướng còn lại, không bị cản. → Đúng như app.
- **Lính sang đất địch đi ngang** tính theo vị trí đầu nước; HURRAH đi thẳng một hướng. → Đúng như app.
- **Biệt kích đã lộ diện** đi chéo tiến ở cả đất nhà lẫn đất địch; chéo lùi khi là cựu binh. → Đúng như app.
- **Choáng** đủ 1 lượt; **Gián điệp phá hoại** chỉ tác động Lính và Biệt kích; **hoà do bỏ lượt** 4 nước liền. → Đúng như app.
- **Quân nhạc** không tác động Diều và Bồ câu. **Pháo được cổ vũ:** đi {1-4} và bắn được theo đường chéo, **tầm bắn vẫn {2-9}**. → **Đã sửa** (trước đây app tăng tầm lên 10).
- **Biệt kích bị bắt sống khi vây:** ngoài đời thì lộ, nhưng **trong app vẫn ẩn**; bên mất quân mất luôn thông tin về nó, bên bắt biết đó là Biệt kích. → **Đã sửa.**
- **Quân sư hoá thân:** khi chọn hoá thân thì không được chọn lại Quân sư; nhưng người chơi được quyền **từ chối hoá thân**. → **Đã sửa.**
- **Hiến tế, số mạng:** mức cao nhất không vượt quá (mạng hiến − 1). → Đúng như app.
- **Hiến tế, chọn ô:** hai bên **luân phiên**: đối phương chọn 1 ô, người hiến chọn 1 quân hồi sinh đặt vào đó; nếu còn mạng thì lặp lại. → **Đã sửa** (trước đây đối phương chọn hết ô một lần).
- **Điều kiện hiến tế:** đếm **tất cả quân còn sống**, dưới 10 thì được hiến; không được hiến Chúa. → **Đã sửa** (trước đây là "dưới 8 quân khác, không tính Diều và Bồ câu").
- **HURRAH:** hô 3 lần trong **7 giây**. Máy không có micro (hoặc không cho phép micro) thì tiếng hô tính là **−99 dBFS**, tức là thất bại và mất lượt xung phong; app cảnh báo trước khi bấm "Bắt đầu hô" để người chơi còn huỷ được. Lần đầu dùng máy, thời gian chỉ bắt đầu tính **sau khi bấm "Cho phép"** micro. → **Đã sửa.**

## Còn chờ xác nhận

1. **Gián điệp ở đất nhà, cạnh Quân nhạc địch**, có bị −1 bước không? (App hiện: Gián điệp tàng hình ở đất địch thì không bị; ở đất nhà thì bị.)
2. **Vây ở khoảng cách 2–3** khi quân bị vây **không** nằm sát biên, mà vị trí cần đứng lại rơi ra ngoài bàn → app coi là **không vây được**. Đúng chưa?
3. **Đồng hồ khi hiến tế (chơi online):** mỗi bước chọn (đối phương chọn ô hoặc quân, người hiến đặt quân) tính vào đồng hồ của bên đang chọn. Chơi giờ tổng: hết giờ thì thua như thường. Chơi giờ mỗi nước: hết giờ thì app tự chọn phương án rẻ nhất cho bên đó. Đúng chưa?
