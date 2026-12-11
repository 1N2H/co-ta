# Câu hỏi về luật Cờ Ta, cần tác giả xác nhận

Bản thử nghiệm hiện tại đã cài toàn bộ luật trong sách luật, kể cả Hiến tế và HURRAH bằng micro. Ở những chỗ sách luật chưa nói rõ, app đang chạy theo **cách hiểu tạm** ghi bên dưới. Tác giả chỉ cần trả lời "đúng" hoặc sửa lại; mỗi điểm sửa trong code chỉ mất vài phút.

## Đã xác nhận với tác giả (11/12/2026)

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

## A. Còn chờ xác nhận

7. **Lính sang đất địch được đi ngang**: tính theo vị trí *đầu* nước đi. Khi "HURRAH" thêm bước, Lính đi thẳng một hướng, không rẽ, trừ bước chéo bắt buộc khi qua sông.

- **Vây ở khoảng cách 2–3** khi quân bị vây **không** nằm sát biên, mà vị trí cần đứng lại rơi ra ngoài bàn → app coi là **không vây được**.
- **Diều**: ô đến cách Diều đúng *d* ô (d = khoảng cách tới quân điều khiển), theo 7 hướng còn lại, bay không bị cản.

## B. Chi tiết nhỏ

9. **Choáng 1 lượt đầy đủ**: quân bị choáng không đi được trong nước kế tiếp của đối phương và nước kế tiếp của phe mình, sau đó hết choáng.
10. **Gián điệp phá hoại**: "troops bị choáng" → app áp dụng cho Lính và Biệt kích của địch đứng kề. Quân chỉ huy (Chúa, Quân sư, Thống chế) không bị ảnh hưởng.
11. **Quân nhạc cổ vũ**: không tác động lên Diều và Bồ câu (đúng sách). Pháo được Quân nhạc cổ vũ thì tầm bắn cũng tăng +1 (2–10).
12. **Hoà do bỏ lượt**: 4 nước bỏ liên tiếp (mỗi bên 2 lần) thì hoà.
13. **Quân bị bắt sống khi vây** đổi sang phe bắt. Nếu đó là Lính có phù hiệu Biệt kích ẩn thì phù hiệu bị lộ.
14. **Quân sư hoá thân**: chọn quân ngay ở nước bước vào thành địch, và có thể giữ nguyên là Quân sư.

## C. HURRAH (đã làm, theo cách hiểu tạm)

19. **HURRAH**: hô 1 lần cho xung phong ×1, hô 3 lần trong 6 giây cho ×3. Ngưỡng âm lượng hiện là −1 dBFS (gần mức tối đa 0 dBFS ghi trong tài liệu yêu cầu, vì micro gần như không bao giờ ghi đúng 0). Hô không đủ to thì mất lượt xung phong, Lính không được thêm bước, và người chơi vẫn phải đi nước khác. Đã bấm "Bắt đầu hô" thì không huỷ được. Máy không có micro thì có nút bấm thay thế.

Chưa làm: **đồng hồ trong lúc hiến tế** (đối phương có thời gian bằng 1 nước để chọn, ...). Sẽ làm cùng đồng hồ thi đấu ở giai đoạn chơi online.

