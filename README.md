# Sonix Terminal 1.0.1

Môi trường quản lý và làm việc với các CLI nguyên bản (Claude Code, Devin CLI, PowerShell) qua PTY thật. Không phải chatbot, không API trung gian, không đụng vào credential của CLI.

## Chạy

- Portable: `dist-3.0\SonixTerminal-1.0.1-Portable.exe` — không cần cài đặt, không cần Python/Visual Studio.
- Dev: `START.cmd` (hoặc `node_modules\electron\dist\electron.exe .` sau `npm install`).
- Dữ liệu portable nằm cạnh EXE: `SonixTerminal-data\workspace.json`.

## Tính năng chính

- **Gửi yêu cầu 1 Enter**: `submit-prompt` chờ PTY output lắng xuống (`waitForQuiet`) rồi mới gửi `\r`; bracketed-paste khi CLI hỗ trợ; chặn gửi trùng.
- **Composer kiểu ChatGPT**: box bo góc giữa màn hình, Enter gửi / Shift+Enter xuống dòng, Ctrl+V dán text và ảnh (ảnh lưu `%TEMP%\sonix-clips\*.png` → chèn đường dẫn cho CLI đọc).
- **Usage Band trung thực**: nút "Đọc từ CLI" chạy `/usage` + `/context` của chính CLI trong PTY ẩn và scrape kết quả — không có số % giả. Cột phải hiển thị token local đọc từ JSONL của Claude.
- **Phiên cũ (CLI)**: Claude — liệt kê `~/.claude/projects/<slug>/*.jsonl`, Resume = `claude --resume <uuid>`, xóa = xóa file jsonl. Devin — scrape `devin list` TUI, Resume = `devin --resume`, xóa = `devin rm <id>`.
- **Termius/SSH/Tailscale**: `remote.js` giữ nguyên cơ chế V2.8, thêm timing-safe token compare, chỉ listen loopback.
- **Sidebar thu gọn**: nút mũi tên `◀`/`▶` ở góc thanh tiêu đề.
- **Auto update**: `AUTO-UPDATE.cmd` — kéo bản mới, backup `SonixTerminal-data` trước, khôi phục nếu lỗi.

## Build

`BUILD-PORTABLE.cmd` → staging sạch trong `%TEMP%`, `npm install --ignore-scripts` (node-pty dùng prebuild sẵn — không Python/VS), electron-builder `--win portable --x64`, rồi chạy PTY smoke test trên bản packaged.

## Lưu ý môi trường

- Gõ `claude` trong tab PowerShell sẽ dính `claude.ps1` bị execution policy chặn — đó là Windows, không phải lỗi Sonix. Phiên Claude do Sonix mở dùng `claude.cmd` qua PATH nên không bị.
