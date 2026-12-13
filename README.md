# Cờ Ta (Cota)

**English summary**

Cờ Ta (Cota) is a web version of the Cờ Ta board game, with plans to package it as a mobile app. The rules follow the author's rulebook.

- **Rules engine** (`src/engine/`): pure TypeScript with no UI dependency: board, move generation, move application, game notation and an AI opponent. The online game service uses the same engine to validate moves.
- **Game AI** (`src/engine/search.ts`): computer opponent using iterative-deepening alpha-beta (negamax) search with quiescence search, move ordering and a hand-tuned evaluation function. Four difficulty levels (easy, normal, hard, expert) set search depth, time budget and randomness. The search runs in a Web Worker so the UI stays responsive.
- **UI** (`src/ui/`): React with an SVG board.
- **Online play** (`src/online/`, `functions/`): Firebase Auth, Firestore and Cloud Functions. Players can only read game state; every change goes through Cloud Functions. Includes game clocks, hidden pieces and Glicko-2 ratings.
- **Testing and CI/CD:** unit tests for the rules, online-play tests on Firebase emulators, and a GitHub Actions pipeline that tests, builds and deploys to Firebase Hosting on every push to `main`.

---

Ứng dụng chơi Cờ Ta trên web, sau này đóng gói thành app điện thoại. Bộ luật lấy từ sách luật của tác giả.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `src/engine/` | Bộ luật thuần TypeScript, không phụ thuộc giao diện: bàn cờ, sinh nước đi, áp dụng nước đi, ký hiệu ván cờ, AI. Dùng chung cho web, AI, và sau này cho server chống gian lận khi chơi online. |
| `src/ui/` | Giao diện React: bàn cờ SVG, hậu cứ, biên bản, hộp thoại. |
| `public/pieces/` | Icon quân cờ (bộ Việt Nam và Quốc tế), tách tạm từ ảnh thiết kế. |
| `src/online/` | Giao thức ván online, dịch vụ ván cờ thuần (kiểm tra nước đi, đồng hồ, Biệt kích bí mật), rating Glicko-2. |
| `src/ui/online/` | Đăng nhập, chọn tên, sảnh chờ, ván online. |
| `functions/` | Cloud Functions: lớp Firestore mỏng bọc `src/online/server.ts`. |
| `firestore.rules` | Người chơi chỉ đọc; mọi thay đổi đi qua Cloud Functions. |
| `scripts/*.itest.ts` | Test chơi online qua Firebase emulators. |
| `docs/` | Câu hỏi về luật cần tác giả xác nhận, lộ trình. |

## Lệnh

```bash
npm install
npm run dev      # chạy thử tại máy
npm test         # chạy test bộ luật
npm run build    # build ra thư mục dist/
npm run build:functions   # build Cloud Functions
# test online qua giả lập Firebase (cần Java):
npx firebase-tools emulators:exec --project demo-cota --only auth,firestore,functions "npx vitest run -c vitest.emulator.config.ts"
# chạy app với giả lập: (cửa sổ 1) npx firebase-tools emulators:start --project demo-cota
#                       (cửa sổ 2) VITE_EMULATORS=1 npm run dev
```

## Deploy

Mỗi lần push lên `main`, GitHub Actions chạy test (kể cả test online trên giả lập), build, deploy Firestore rules + Cloud Functions, rồi mới deploy web lên Firebase Hosting (project `co-ta-65320`). Bước deploy chỉ chạy khi repo có secret `FIREBASE_SERVICE_ACCOUNT`.
