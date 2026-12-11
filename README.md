# Cờ Ta (Cota)

Ứng dụng chơi Cờ Ta trên web, sau này đóng gói thành app điện thoại. Bộ luật lấy từ sách luật của tác giả.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `src/engine/` | Bộ luật thuần TypeScript, không phụ thuộc giao diện: bàn cờ, sinh nước đi, áp dụng nước đi, ký hiệu ván cờ, AI. Dùng chung cho web, AI, và sau này cho server chống gian lận khi chơi online. |
| `src/ui/` | Giao diện React: bàn cờ SVG, hậu cứ, biên bản, hộp thoại. |
| `public/pieces/` | Icon quân cờ (bộ Việt Nam và Quốc tế), tách tạm từ ảnh thiết kế. |
| `docs/` | Câu hỏi về luật cần tác giả xác nhận, lộ trình. |

## Lệnh

```bash
npm install
npm run dev      # chạy thử tại máy
npm test         # chạy test bộ luật
npm run build    # build ra thư mục dist/
```

## Deploy

Mỗi lần push lên `main`, GitHub Actions sẽ chạy test, build, rồi deploy lên Firebase Hosting (project `co-ta-65320`). Bước deploy chỉ chạy khi repo có secret `FIREBASE_SERVICE_ACCOUNT`.
