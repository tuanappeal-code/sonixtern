# Changelog

## 3.0.1

### Sửa lỗi
- **Enter 2 lần khi CLI đang bận**: `\r` bị nuốt khi agent đang Thinking/xử lý (text nằm im trong composer của CLI). Thêm `confirmSubmitted` — xác minh bằng con trỏ TUI trên buffer xterm: nếu đuôi prompt vẫn nằm tại dòng con trỏ (composer) → chờ màn hình tĩnh ~3s → tự bấm Enter hộ qua kênh `input` hiện có, lặp tới 90s → prompt tự chạy khi CLI rảnh (= queue). Báo trạng thái thật; nếu quá 90s vẫn bận → hướng dẫn bấm Enter trong Terminal.
- Giảm chờ trước `\r` khi CLI bận (waitForQuiet max 6s → 2.5s) — hết độ trễ cảm giác.
- E2E verify trên Devin thật: text vào composer → detect pending → auto `\r` → queued/submitted.

# Changelog 3.0 (từ 2.8)

## Sửa lỗi
- **Double-Enter**: nguyên nhân — V2.8 ghi text, chờ cố định 750/1500ms rồi ghi `\r`; khi TUI còn đang nhận input thì Enter bị nuốt. V3.0 chờ output lắng xuống thích ứng (quiet 220ms, min 300ms, max 6s), gửi `\r` một lần sạch, bracketed paste `\x1b[200~...\x1b[201~` khi CLI bật. Đã E2E pass trên PowerShell + Claude Code thật.
- **Spawn claude.cmd/devin**: lỗi quoting `cmd /c` — sửa bằng resolve qua PATH (`cmd /d /s /c claude ...`).
- **Crash `Cannot resize a pty that has already exited`**: guard try/catch ở input/resize.
- **Save state**: ghi atomic (tmp + rename) — trước đây ghi trực tiếp có thể corrupt.

## Mới
- UI Termius-style: CSS vars, dark theme, composer ChatGPT (box giữa + toolbar), nút mũi tên `◀`/`▶` thu gọn 2 cột.
- Ctrl+V dán ảnh → lưu PNG vào `%TEMP%\sonix-clips` → chèn path vào composer.
- Cột phải: PHIÊN CŨ (CLI) — list/resume/xóa hội thoại thật (Claude jsonl, Devin `devin list`/`devin rm`).
- Usage Band đọc `/usage` + `/context` thật từ CLI khi bấm "Đọc từ CLI"; không số giả.
- `cli.js` detect claude.cmd / devin.exe / powershell trên máy.
- Icon mới (S + dash, theo mẫu người dùng cung cấp) — `assets/icon.svg/png/ico`.
- remote.js: timing-safe token compare, loopback only, detach.
- `devin list` TUI scraper (`parseDevinList`).

## Bảo mật
- Preload whitelist IPC calls; renderer không có nodeIntegration.
- validate cwd nằm trong workspace khi tạo phiên; validate session id khi resume/xóa.
- Confirm dialog khi bật mode `full`.
- Remote token: timing-safe, chỉ 127.0.0.1.
