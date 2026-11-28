# Changelog

## 1.0.1
- Đánh số lại phiên bản: bản 3.0.4 trở thành **1.0.1** (bản phát hành đầu tiên).
- Sửa không ghim được lên taskbar: bản portable bung vào thư mục tạm nên ghim bị hỏng. Giờ đặt AppUserModelId `com.sonix.terminal`, Windows mở lại đúng file portable thật, icon chép ra `SonixTerminal-data\icon.ico`, tạo lối tắt Start Menu "Sonix Terminal".

## 3.0.3
- Build lại sạch (Claude tự build 28/11). File portable đặt tên theo version đầy đủ `SonixTerminal-<version>-Portable.exe` trong `dist-3.0` — không đè bản đang chạy, dùng chung `SonixTerminal-data`.

## 3.0.2

### Mới
- **📜 Hội thoại**: nút trên toolbar mở khung xem toàn bộ hội thoại — TUI (Ink) chỉ vẽ phần vừa màn hình nên không cuộn được trong terminal; giờ đọc transcript thật của CLI (Devin `%APPDATA%\devin\cli\transcripts\<id>.json` · Claude `~/.claude/projects/<slug>/<id>.jsonl`). Phiên Devin chưa bind → đoán transcript mới nhất.
- **⟳ Vẽ lại**: resize nudge buộc ConPTY/TUI repaint khi màn hình như "đứng".

### Sửa lỗi
- **Nút Xóa phiên cũ (Devin) không tác dụng**: `devin rm <sid>` không có `--force` → prompt xác nhận treo → timeout báo success giả; spawn sai cwd (`state.root` thay vì `s.cwd` — devin session là per-directory). Giờ `devin rm --force <sid>` đúng cwd, báo lỗi thật ("no session found…") thay vì success giả.
- **`devin list`/`devinSessions` sai thư mục**: giờ dùng `s.cwd` của phiên.
- **Phiên "đứng" khi cửa sổ bị che**: `backgroundThrottling:false` — Electron mặc định throttle renderer khi occluded/minimized → xterm ngừng vẽ trông như đứng.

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
