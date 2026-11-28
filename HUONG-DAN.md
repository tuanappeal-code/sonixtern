# Hướng dẫn sử dụng Sonix Terminal 1.0.1

## 1. Khởi động

- Chạy `SonixTerminal-1.0.1-Portable.exe`. Lần đầu Windows có thể hỏi SmartScreen → **More info → Run anyway** (EXE chưa ký code-sign).
- Dữ liệu lưu trong `SonixTerminal-data\` cạnh EXE — xóa EXE không mất phiên; copy cả thư mục là chuyển được sang máy khác.

## 2. Workspace

- Mặc định `H:\CODE`. Bấm **Thư mục gốc** (cột trái) để đổi. Mọi phiên chỉ được tạo bên trong workspace này.

## 3. Tạo và mở phiên

1. **+ Phiên mới** → chọn Claude Code / Devin / PowerShell, thư mục con, mode quyền.
2. Bấm **▶ Mở** trên header → CLI gốc boot ngay trong terminal (xterm + node-pty, không phải bản clone).
3. Gõ trực tiếp trong terminal như console thường — mọi phím tắt/↑↓/Tab của CLI đều dùng được.

### Mode quyền (Allow mode)
| Mode | Claude Code | Devin CLI |
|---|---|---|
| Manual | mặc định CLI (hỏi từng lệnh) | mặc định CLI |
| Edit | `--permission-mode acceptEdits` | `--permission-mode accept-edits` |
| Auto | `--permission-mode auto` | `--permission-mode auto` |
| Full | `bypassPermissions` (có confirm) | `dangerous` (có confirm) |

## 4. Khung chat (composer)

- Ô dưới cùng kiểu ChatGPT: **Enter** gửi 1 lần, **Shift+Enter** xuống dòng.
- Text dán vào bằng **Ctrl+V** hoặc nút paste. Nhiều dòng chỉ gửi khi CLI bật bracketed-paste (Claude/Devin có; nếu không app sẽ báo).
- **Dán ảnh**: Ctrl+V ảnh → app lưu `%TEMP%\sonix-clips\img-*.png` và chèn đường dẫn vào composer → gửi kèm yêu cầu (Claude đọc ảnh từ path).
- Prompt được gửi sau khi terminal lắng xuống — không cần Enter lần 2.

## 5. Quick commands

Hàng nút `/help /usage /context /model /compact /mode /resume` (Devin: `/usage /status /session-stats /list-sessions`…) — bấm là gõ thẳng vào CLI.

## 6. Phiên cũ (CLI) — cột phải

- **Claude**: đọc `~/.claude/projects/<slug>/*.jsonl` → **Resume** mở `claude --resume <uuid>` trong phiên hiện tại; 🗑 xóa file hội thoại.
- **Devin**: đọc `devin list` → Resume = picker của Devin (`devin --resume`); 🗑 = `devin rm <id>`.

## 7. Usage band (5h / Week / Context)

- Bấm **Đọc từ CLI** ở dải dưới composer — app mở `/usage` + `/context` của CLI trong PTY ẩn rồi scrape số liệu thật. Không có số % tự chế.
- Cột phải "TOKEN LOCAL (JSONL)" thống kê token từ file hội thoại Claude trên máy — đây là dữ liệu local, không phải hạn mức tài khoản.

## 8. Thu gọn cột

Nút **◀** trái và **▶** phải ở góc thanh tiêu đề.

## 9. Termius / điện thoại

Bấm **⇄ Remote** → lấy mã/link → Termius (SSH/Tailscale) điều khiển phiên từ điện thoại. Token so sánh timing-safe, chỉ listen loopback — cổng forward qua Tailscale/SSH. **Ctrl+]** trong remote client để detach.

## 10. Auto update

`AUTO-UPDATE.cmd`: lấy bản mới → backup `SonixTerminal-data` → thay EXE → lỗi thì khôi phục backup.

## 11. Build lại từ source

```cmd
git clone <repo> SonixTerminal-3.0
cd SonixTerminal-3.0
BUILD-PORTABLE.cmd
```
Kết quả: `dist-3.0\SonixTerminal-1.0.1-Portable.exe` + tự chạy PTY smoke test. Chỉ cần Node.js — không Python, không Visual Studio.

## 12. Sự cố thường gặp

- **App mở rồi thoát ngay**: lockfile cũ — xóa `%APPDATA%\sonix-terminal\lockfile` (bản installed) hoặc `SonixTerminal-data\lockfile` (portable) rồi mở lại.
- **Gõ `claude` trong tab PowerShell bị lỗi đỏ**: Windows chặn `claude.ps1` — đây là execution policy của máy, không phải lỗi app; dùng phiên Claude của Sonix.
- **Devin list trống**: session Devin nằm trong daemon — nếu `devin list` trong terminal cũng trống thì đúng là chưa có phiên cũ.
