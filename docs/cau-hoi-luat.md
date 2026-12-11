# Câu hỏi về luật Cờ Ta, cần tác giả xác nhận

Bản thử nghiệm hiện tại đã cài toàn bộ luật trong sách luật, kể cả Hiến tế và HURRAH bằng micro. Ở những chỗ sách luật chưa nói rõ, app đang chạy theo **cách hiểu tạm** ghi bên dưới. Tác giả chỉ cần trả lời "đúng" hoặc sửa lại; mỗi điểm sửa trong code chỉ mất vài phút.

## A. Ảnh hưởng nhiều đến lối chơi

1. **Vây (surround): 4 quân địch đứng theo hướng ngang/dọc hay theo đường chéo?**
   Sách viết "hình vuông, quân bị vây ở giao điểm 2 đường chéo", và "ở biên chỉ cần 3 quân, ở góc chỉ cần 2". Nếu 4 quân đứng ở 4 góc chéo thì quân ở biên sẽ mất 2 vị trí chứ không phải 1. Vì vậy app hiểu là **4 quân đứng ngang/dọc** (trên, dưới, trái, phải), cách quân bị vây 1, 2 hoặc 3 ô, đường giữa phải trống.
   - Phụ: vây ở khoảng cách 2–3 khi quân bị vây **không** nằm sát biên mà vị trí cần đứng lại rơi ra ngoài bàn → app coi là **không vây được**.

2. **Chúa – Quân sư đổi chỗ "không được khi cả hai bị choáng"**: nghĩa là chỉ cấm khi *cả hai* cùng choáng, hay cấm khi *một trong hai* bị choáng? App đang làm theo đúng câu chữ: chỉ cấm khi cả hai cùng choáng. Ngoài ra app không cho đổi chỗ nếu Chúa sẽ phải ra ngoài thành.

3. **Quân nhạc bay "tới ô cách 2"**: app hiểu là bất kỳ ô trống nào cách đúng 2 ô theo kiểu vua đi (16 ô xung quanh), kể cả ô không thẳng hàng như b→d lệch 1 hàng. Hay chỉ 8 ô thẳng hàng (ngang/dọc/chéo)?

4. **Pháo – vùng mảnh đạn**: app lấy 3 ô là ô ngay phía trước điểm rơi và 2 ô chéo phía trước (hình quạt 90°). Đúng chưa?

5. **Diều – bay**: app hiểu ô đến phải cách Diều đúng *d* ô (d = khoảng cách tới quân điều khiển), theo 7 hướng còn lại, bay không bị cản. Nếu có nhiều quân điều khiển ở các khoảng cách khác nhau thì được chọn bất kỳ.

6. **Bồ câu – chuyển phát nhanh (express)**:
   - Quân được chuyển là bất kỳ quân ta nào **đứng kề** ô Bồ câu đáp xuống (8 ô xung quanh).
   - Quân đi bộ bị cản bởi bất kỳ quân nào nằm giữa đường. Riêng Ngựa: app coi đường đi là đường thẳng.
   - Voi khi được chuyển phát nhanh **không** xuyên phá được, chỉ ăn quân ở ô đích.

7. **Lính sang đất địch được đi ngang**: tính theo vị trí *đầu* nước đi. Khi "HURRAH" thêm bước, Lính đi thẳng một hướng, không rẽ, trừ bước chéo bắt buộc khi qua sông.

8. **Biệt kích đã lộ diện**: đi chéo **tiến** được ở cả đất nhà lẫn đất địch; đi chéo lùi khi đã thành cựu binh. Đúng chưa?

## B. Chi tiết nhỏ

9. **Choáng 1 lượt đầy đủ**: quân bị choáng không đi được trong nước kế tiếp của đối phương và nước kế tiếp của phe mình, sau đó hết choáng.
10. **Gián điệp phá hoại**: "troops bị choáng" → app áp dụng cho Lính và Biệt kích của địch đứng kề. Quân chỉ huy (Chúa, Quân sư, Thống chế) không bị ảnh hưởng.
11. **Quân nhạc cổ vũ**: không tác động lên Diều và Bồ câu (đúng sách). Pháo được Quân nhạc cổ vũ thì tầm bắn cũng tăng +1 (2–10).
12. **Hoà do bỏ lượt**: 4 nước bỏ liên tiếp (mỗi bên 2 lần) thì hoà.
13. **Quân bị bắt sống khi vây** đổi sang phe bắt. Nếu đó là Lính có phù hiệu Biệt kích ẩn thì phù hiệu bị lộ.
14. **Quân sư hoá thân**: chọn quân ngay ở nước bước vào thành địch, và có thể giữ nguyên là Quân sư.

## C. Hiến tế và HURRAH (đã làm, theo cách hiểu tạm)

15. **Số mạng hồi sinh**: tổng mạng quân trở lại phải là **mức cao nhất đạt được mà không vượt quá** (mạng hiến − 1). Như vậy bên được chọn trước không thể "chọn ít cho thiệt". Ví dụ hiến Diều + Gián điệp (4 mạng) thì được về đúng 3 mạng: Thống chế, hoặc Xe + Lính, ...
16. **Khi đối phương chọn ô**: đối phương chọn từ 1 ô trở lên (tối đa bằng số mạng). Người hiến chọn số quân **không nhiều hơn số ô**, tổng mạng cao nhất có thể, và tự xếp quân nào vào ô nào.
17. **Quân hồi sinh đặt ở đâu**: bất kỳ ô trống nào; khi đối phương chọn ô thì đặt vào đúng các ô đó. Gián điệp/Quân nhạc/Bồ câu hồi sinh cũng đặt thẳng lên bàn, không về hậu cứ. Quân sư hồi sinh có thể đứng ngoài thành. **Cần xác nhận.**
18. **Không được hiến Chúa.** "Dưới 8 quân khác" được đếm là các quân còn sống (trên bàn và ở hậu cứ), không tính Diều và Bồ câu.
19. **HURRAH**: hô 1 lần cho xung phong ×1, hô 3 lần trong 6 giây cho ×3. Ngưỡng âm lượng hiện là −1 dBFS (gần mức tối đa 0 dBFS ghi trong tài liệu yêu cầu, vì micro gần như không bao giờ ghi đúng 0). Hô không đủ to thì mất lượt xung phong, Lính không được thêm bước, và người chơi vẫn phải đi nước khác. Đã bấm "Bắt đầu hô" thì không huỷ được. Máy không có micro thì có nút bấm thay thế.

Chưa làm: **đồng hồ trong lúc hiến tế** (đối phương có thời gian bằng 1 nước để chọn, ...). Sẽ làm cùng đồng hồ thi đấu ở giai đoạn chơi online.

## D. Màu ô

Ảnh render bàn cờ có a2 đen, a3 trắng (tức a1 trắng). Ảnh sơ đồ bàn trơn thì ngược lại (a1 đen). App làm theo ảnh render, vì ảnh này có toạ độ. Cần tác giả xác nhận.
