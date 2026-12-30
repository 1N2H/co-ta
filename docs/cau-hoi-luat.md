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

## Đợt 4 (12/2026): luật v2 (rule_2.docx) và góp ý của tác giả

- **Thả quân:** Quân nhạc vào 4 hàng phía nhà, Bồ câu 6 hàng, Gián điệp 8 hàng. → **Đã sửa.**
- **Biệt kích:** Đỏ 2, Xanh 3. → **Đã sửa** (cả chơi online).
- **Bỏ lượt:** không được bỏ 3 lượt liên tiếp (trừ khi không còn nước nào khác). → **Đã sửa.**
- **Hiến tế kiểu chọn ô:** đối phương không được chọn ô trong thành của chính mình. → **Đã sửa.**
- **Ký hiệu:** dấu xung phong đặt sau tên quân (T—b5), xung phong ×3 là ——. → **Đã sửa.**
- **Gián điệp cạnh Quân nhạc địch:** bị −1 ở cả đất nhà lẫn đất địch; Gián điệp trói Quân nhạc địch nhưng "bị trói" chỉ là không ăn được, hiệu ứng cổ vũ/làm nản vẫn còn. → **Đã sửa** (đảo lại cách làm cũ với ví dụ e8/e9).
- **Vây ở khoảng cách 2–3 rơi ra ngoài bàn:** không vây được. → Đúng như app.
- **Đồng hồ mỗi nước khi hiến tế:** bên bị kéo vào chọn dùng thời gian còn thừa của nước trước, thiếu thì "cắn" vào nước sau (ví dụ 4.5 s + 10 s, dùng 7.1 s thì nước sau còn 7.4 s). Hết giờ: những gì đã chọn được giữ, phần còn lại chuyển cho bên còn giờ; cả hai hết giờ thì app chọn ngẫu nhiên đúng luật. → **Đã làm.**
- **Xung phong ăn Diều (Tb5 × d6):** sau khi qua sông, bước còn lại "đi như bình thường" ở đất địch, nên được rẽ ngang. → **Đã sửa** (cho Lính và Biệt kích).
- **Video "Pháo tự biến mất":** không phải lỗi máy. Khi Thống chế rời d10, Pháo đỏ ở c10 (sát biên) bị vây cách 2 ô bởi Xe a10, Chúa e10 và Pháo c8 nên bị hạ (biên bản ghi M×f8{c10}). App giờ đánh dấu ✕ đỏ ở chỗ quân bị hạ/bắt trong nước vừa đi để dễ thấy.

## Đợt 5 (12/2026): tác giả trả lời

- **Vây do rời đi** (video Pháo c10): **có tính**, Chúa được tham gia vây. Hiệu ứng chết của quân bị vây phải hiện **sau khi** quân vừa đi đã đứng yên ở chỗ mới. → **Đã làm:** quân bị hạ đứng yên trong lúc quân kia trượt tới, rồi mới mờ đi kèm dấu ✕ đỏ.
- **Gián điệp ở đất địch** bị Quân nhạc địch −1. → OK, giữ như app.
- **Lính được cổ vũ mà xung phong** thành **{1-3}**. → Đúng như app.
- **Chọn ô hiến tế:** không được chọn ô trong thành của **bên không hiến tế** (bên đang chọn ô). → Đúng như app.
- **Sách luật v2, Quân nhạc:** câu "rows 1 to 7" là sót; dùng 4 hàng. → Đúng như app.
- **Pháo cũng được rẽ sau khi qua sông** (đi chéo qua sông, bước còn lại đi thẳng lên hoặc sang ngang). → **Đã sửa.**
- **HURRAH:** máy Xiaomi Note 14 Pro hô hết cỡ đạt −2.5 dBFS. → Ngưỡng đổi từ −1 xuống **−3 dBFS**.
- **Xung phong bù lại −1 của Quân nhạc địch** (Tc7 ăn được Quân nhạc c6): xung phong cộng vào bước của Lính trước, rồi mới tính Quân nhạc: 1 + 1 − 1 = 1 bước và **không còn bị trói**. → **Đã sửa** (trước đây Lính vẫn bị trói).
- **Bản cơ bản:** có Diều; mỗi bên bỏ Ngựa, Xe bên phải và Pháo bên trái (theo hướng nhìn của người chơi: Đỏ bỏ h1, i1, b3; Xanh bỏ b10, a10, h8); vẫn không có Gián điệp, Quân nhạc, Bồ câu, Biệt kích. → **Đã sửa.** Đã kiểm tra: không bên nào có nước hạ Chúa bắt buộc trong 2 nước đầu.

## Đợt 6 (12/2026): tác giả trả lời

- **Bản cơ bản không có hiến tế** (dù có Diều). → **Đã sửa.**
- **Ký hiệu thả quân:** ghi như nước thường, ví dụ `Sd8`. Chỉ khi hai quân cùng loại cùng tới được một ô mới ghi thêm, giống cờ vua: quân trên bàn thêm cột (hoặc hàng nếu cột không phân biệt được; khi quân kia ở hậu cứ thì thêm hàng, ví dụ `P8d5`), quân thả từ hậu cứ thêm `@` (`P@d5`). → **Đã sửa** (áp dụng cho mọi quân, ví dụ hai Lính cùng tới f6: `Tef6`).

## Đợt 7 (12/2026): góp ý của tác giả

- **Gián điệp ở đất nhà** không có cả phá hoại lẫn tàng hình; chỉ có thể ăn Gián điệp địch hoặc làm nó lộ diện. → **Đã sửa.** Theo sách luật ("both their effects are negated"), hai Gián điệp đối địch đứng cạnh nhau thì mất **cả** phá hoại **lẫn** tàng hình; trước đây app quên phần tàng hình. Gián điệp đang bị choáng thì không làm lộ được ai.
- **Huy hiệu hiệu ứng:** còng tay vẽ lại (hai vòng nối bằng dây xích), choáng là hình xoáy thay cho dấu giống "+", tất cả dồn về **mép trái bên dưới**, nhiều hiệu ứng thì xếp chồng lên trên. → **Đã sửa.**

## Đợt 8 (22/12/2026): video "pháo bắn qua 2 quân"

- **Pháo không bắn qua 2 quân.** Đỏ đưa Biệt kích d7→e7 để thêm quân cản, nhưng e7 cách đều 2 ô bốn quân Xanh (c7, g7, e5, e9) nên Biệt kích bị vây và chết ngay khi bước vào, đúng sách luật ("moves their piece right into the opponent's existing surround formation"). Pháo e9 chỉ còn 1 quân cản (Lính e5) và hạ Chúa e1.
- **App hiển thị sai, đã sửa:** quân chết do tự đi vào chỗ vây hiện mờ ở ô cũ (d7); giờ nó trượt tới ô mới rồi mới chết. Biên bản ghi nhầm `R×e7{d7}`; giờ là `Re7{e7}`. Dấu × chỉ còn dùng cho quân bị ăn, không dùng cho quân bị vây (theo ví dụ trong sách: `Mc6[d4]`, `Cg4{f5}`).
- **Cảnh báo vây** (có trong bản yêu cầu đầu tiên): khi chọn quân, ô nào đi vào sẽ bị vây có dấu **!** đỏ.

- **Quân đang bị choáng vẫn được tính là quân vây.** → Đúng như app.
- **Bảng kết quả cuối ván** không được che bàn cờ và phải chờ một chút. → **Đã sửa:** hiện sau nước cuối 1,5 giây, nằm ở cột phải (điện thoại cầm dọc: dải ở đáy màn hình), không làm tối bàn cờ.

- **Nhìn thấy Biệt kích Đỏ dù nó mới đi thường (i4→i5):** lỗi của app. Máy lật Biệt kích ngay cả khi Lính thường cũng đi được nước đó. → **Đã sửa:** nước nào Lính thường đi được thì không bao giờ lật Biệt kích; máy chỉ lật khi nước đi cần đến.

## Đợt 9 (23/12/2026)

- **Biệt kích i7 xung phong ×3 sang g4** (i7→i6→h5→g4): lỗi của app. Lính không được đổi hướng khi đã đi. → **Đã sửa:** quân đã đi thẳng tới bờ sông thì sau bước chéo qua sông phải đi thẳng tiếp (tới h4). Chỉ khi nước đi **bắt đầu** bằng bước qua sông thì bước còn lại mới được rẽ (Tb5×d6 vẫn đúng). Áp dụng cho cả Pháo đang được cổ vũ.
- **Xem lại ván:** nghĩa địa xếp theo thứ tự quân chết (cả khi đang chơi); biên bản ghi mỗi lượt một dòng, Đỏ và Xanh hai cột; ván cũ hiện bằng ký hiệu mới nhất. → **Đã sửa**, chờ tác giả xem đã đúng ý chưa.
- **Phần Hướng dẫn cần làm lại.** → **Đã làm lại**, xem đợt 10.

- **Đổi hướng, nguyên tắc chung (tác giả, 25/12/2026):** chỉ quân nào ghi rõ là phải đổi hướng (Ngựa, Gián điệp) mới được đổi. Quân không ghi thì không được. Bước chéo bắt buộc khi qua sông không tính là đổi hướng. Pháo được cổ vũ đi e4→e5→d6 còn 1 bước thì chỉ được đi thẳng tiếp. → **Đúng như app.**

## Đợt 10 (26/12/2026): làm lại Hướng dẫn

- **Hướng dẫn mới** đi theo đúng thứ tự sách luật (bỏ phần đồ trong hộp, ký hiệu ghi nước và điểm giải đấu). 21 ý chính là hình tròn to, mỗi ý chính có vài ý phụ là hình tròn nhỏ; mỗi bước một câu ngắn kèm hình động. Các trường hợp hiếm nằm ở Luật chơi tóm tắt.
- **Bỏ** nút Đọc to và nút Xem lại. Hình động lặp như một đoạn video: hết thì cắt thẳng về đầu, quân không trượt lùi.
- **Ô đi được và ô ăn được** hiện giống nhau: đỏ nhạt cho quân Đỏ, xanh nhạt cho quân Xanh, không còn vòng đỏ. Vẫn giữ màu cam (cần hô HURRAH) và màu vàng (phải lộ Biệt kích).
- **Ngôn ngữ mặc định** là tiếng Anh; đổi sang tiếng Việt được ngay trên màn Hướng dẫn. Người đã chơi trước đây vẫn thấy ngôn ngữ cũ.
- **HURRAH:** ngưỡng đổi từ −3 xuống **−10 dBFS**. Phải là **tiếng hét thật**: có giọng người, to, kéo dài ít nhất 1/4 giây. Thì thầm, gõ hay thổi vào micro không được tính.

## Đợt 11 (27/12/2026): Hướng dẫn theo đúng từng dòng sách luật

- **Mỗi dòng của sách luật v2 là một trang**, đúng thứ tự, tiếng Anh giữ nguyên từng chữ (cả từ khoá màu xanh và chữ đậm); tiếng Việt dịch sát. Đoạn dài thì tách theo câu. Tổng cộng 128 trang của sách, cộng trang cuối "You are ready!". → **Đã làm.** Nguyên văn nằm ở `docs/rule-book.txt`, máy tự so từng chữ mỗi lần sửa.
- **Đã đưa lại vào** phần ghi biên bản và điểm giải đấu. **Vẫn bỏ:** danh sách đồ trong hộp và dòng về giải thưởng chiếu năm.
- **Bỏ** ba bài tập cũ vì sách không có.
- **Sửa một chỗ sót** tác giả đã xác nhận: Quân nhạc thả ở hàng 1–4 (Đỏ), 7–10 (Xanh), không phải 1–7 và 4–10.

## Đợt 12 (30/12/2026): feedback 1 (Hướng dẫn chủ đề 1–6)

- **"Moral effect" là "Morale"**, và ví dụ hoá thân là `36…Ad2>H+`. → **Đã sửa** cả sách trong app.
- **Quân điều khiển Diều không được đang bị choáng.** → **Đã sửa.** Quân bị choáng vẫn chắn tầm nhìn của Diều.
- **Vây bằng hình vuông nghiêng:** feedback cho ví dụ Tc6-f7-g4-Hd3 (2 ô) và d8-h6-Lf2-b4 (3 ô) quanh e5. Trước đây app chỉ tính kiểu trên–dưới–trái–phải và 4 góc chéo. → **Đã thêm vào luật trong app**: khoảng cách là cạnh dài hơn của độ lệch, ở biên vẫn chỉ tính kiểu trên–dưới–trái–phải. **Tác giả đã xác nhận** (ở biên cần đúng 3 quân nên chỉ kiểu đó có tác dụng). Bù lại, vây nghiêng **không thể bị che chắn** (tác giả nói rõ thêm; app đã đúng từ đầu).
- Ván bắt đầu trước ngày này vẫn chơi tiếp và xem lại theo luật cũ (`rules` trong `GameState`).
- **Bàn cờ:** đất hai bên màu nâu; bớt đất thừa cạnh sông nên đường chéo qua sông thẳng đúng 45°; quân đổi hướng (Ngựa, Gián điệp, qua sông) trượt theo đúng đường đi; choáng nét mảnh hơn; trói là hình nút thắt số 8 nằm ngang; phù hiệu Biệt kích nằm ở cái đầu (bộ Á) hoặc miếng chữ nhật cạnh thanh kiếm (bộ Âu).
- **Hướng dẫn:** gộp trang nên còn 124 trang của sách, cộng trang cuối. Chủ đề 3 còn 16 trang, chủ đề 4 còn 6, chủ đề 6 còn 4; từ chủ đề 7 trở đi số trang giữ nguyên.
- **Pháo vừa là quân bộ vừa là quân bay**, tuỳ tình huống. → **Đã thêm** Pháo vào danh sách hình ở trang Quân bộ.
- Câu thêm về quân điều khiển Diều: tác giả đồng ý, sẽ gửi bản luật mới khi có nhiều chỗ sửa hơn.
- Lỗi F11 mất chữ trên Firefox: máy tác giả hiện không còn bị.

## Còn chờ xác nhận

- Phần feedback từ chủ đề 7 trở đi (tác giả viết theo số trang mới), màn Xem lại ván.
