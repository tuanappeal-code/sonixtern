# Sonix Terminal 1.0.1 — Báo cáo bàn giao

Ngày: 2026-02-27 · Source: `H:\SonixTerminal-3.0` · Artifact: `dist-3.0\SonixTerminal-1.0.1-Portable.exe`
SHA-256 EXE: `2426abf5c40b1a33ca0cc2956428d9e654410078e7812a3c2ed1cfb46297b2f4`

## ĐÃ KIỂM THỬ (E2E trên máy thật)
- Build portable EXE x64: PASS. Staging sạch, `npm install --ignore-scripts`, không Python/VS. `npm audit` prod: 0 vuln.
- PTY trong bản packaged (`Sonix Terminal.exe check-native.cjs`): PASS (`PTY check: true`).
- Một-Enter gửi prompt: PASS — mock PowerShell PTY (`echo ONE_ENTER_TEST_77` chỉ cần 1 Enter) + Claude Code thật (prompt `Reply with exactly: SONIX_OK` được giao vào composer và CLI xử lý — `✶ Pouncing…`).
- Claude Code boot qua Sonix session: PASS (TUI `Claude Code v2.1.332 · Opus 5.5` hiện đầy đủ).
- Devin boot + submit: PASS (người dùng xác nhận trên app đang chạy).
- UI render: PASS (`e2e-check.js` — title, cli-status, nút mũi tên ◀▶, composer/band/oldSess/tabs đều hiện).
- PowerShell session + submit-prompt + chặn multiline khi không có bracketed-paste: PASS.
- Paste ảnh → lưu temp + chèn path: PASS (người dùng xác nhận "đã pass link dc").

## CHƯA KIỂM THỬ / cần dùng thử
- Nút "Đọc từ CLI" (usage band): code scrape `/usage`+`/context` viết xong nhưng chưa E2E trên TUI thật (cần tài khoản đang có usage — test thủ công bằng nút trên UI).
- List/xóa "PHIÊN CŨ" Devin (`devin list` scrape, `devin rm`): code xong; CLI của Devin lưu session ở daemon — cần verify trên máy có phiên Devin cũ. Claude jsonl list/resume/delete: logic đơn giản, đọc `~/.claude/projects/<slug>/` — nên bấm thử Resume trên 1 phiên cũ.
- Termius remote (SSH/Tailscale): giữ nguyên cơ chế V2.8 + hardening — chưa kết nối thử từ điện thoại trong session này.
- Auto-update `AUTO-UPDATE.cmd`: chưa chạy thử 1 vòng update thật (cần bản mới hơn để test backup/khôi phục).
- Submit tới CLI đang BẬN xử lý (queue): chờ-quiet có max 6s — nếu CLI xử lý lâu, prompt gửi vào hàng chờ của TUI; hành vi đúng nhưng chưa test chuyên sâu.

## LỖI ĐÃ BIẾT / giới hạn
- Gõ `claude` tay trong tab PowerShell → dính `claude.ps1` bị execution policy (đặc tính Windows, dùng phiên Claude của Sonix thay thế).
- Paste ảnh chèn **đường dẫn file** (cách CLI thật nhận ảnh), không hiện thumbnail trong composer.
- Single-instance lockfile cũ trong `%APPDATA%\sonix-terminal` từng gây exit-im-lặng khi dev — portable dùng `SonixTerminal-data` cạnh EXE nên không bị.
