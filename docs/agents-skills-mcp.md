# Skills, Agents & MCP Inventory (`docs/agents-skills-mcp.md`)

Tài liệu tổng hợp toàn bộ **Workspace Skills**, **Agents / Subagents**, và **MCP Servers** đang sử dụng trong dự án **Travel Planner**.

---

## 1. Governance & Agent Entry Points

| Thành phần | Vị trí | Vai trò |
| :--- | :--- | :--- |
| **Project Rules** | `AGENTS.md` | Quy tắc kiến trúc toàn cục, Docs-First & Reverse-Sync protocol, giới hạn kích thước file/bundle, quy trình kiểm thử và Git safety (`<= 160` dòng). |
| **Docs Index** | `docs/index.md` | Cổng tra cứu tài liệu bắt buộc trước khi lập kế hoạch hoặc sửa mã nguồn. |
| **Session Handover** | `HANDOVER.md` | Trạng thái bàn giao giữa các phiên làm việc (scope, file đã sửa, kết quả verify, backlog). |
| **Doc-Drift Gate** | `scripts/checks/check-docs.js` | Cổng tự động (`npm run check:docs`) kiểm tra trần dòng (`AGENTS.md <= 160`, `docs/*.md <= 250`, `.agents/skills/*/SKILL.md <= 250`), đường dẫn hợp lệ và script `npm run`. |

---

## 2. Workspace Skills (`.agents/skills/`)

Hiện tại dự án có **13 skill nội bộ** nằm trong `.agents/skills/`:

### A. Quy trình phát triển, chất lượng & bàn giao
| Skill | Đường dẫn | Mục đích & Khi nào dùng |
| :--- | :--- | :--- |
| `session-handover` | `.agents/skills/session-handover/SKILL.md` | Ghi nhận scope đầu phiên và cập nhật kết quả, file đã sửa, trạng thái `IDLE` vào `HANDOVER.md` cuối phiên. |
| `project-engineering` | `.agents/skills/project-engineering/SKILL.md` | Quy trình kỹ thuật SDD (`Spec -> Implement -> Verify`), DDD Web Components, bảo mật và hiệu năng. |
| `systemic-quality-guard` | `.agents/skills/systemic-quality-guard/SKILL.md` | Bảo vệ các bất biến kiến trúc (DRY, media/locale/offline integrity, Keep-Alive DOM) và vòng lặp Incident-to-Guard cho lỗi lặp lại. |
| `media-integrity-guard` | `.agents/skills/media-integrity-guard/SKILL.md` | Bất biến & quy trình kiểm chứng pipeline ảnh/media (CORS/JSON, thumbnail 429, chặn tên cụt, Geo-Fence, lọc sách scan/tranh vẽ, Hotel Geosearch Gate, Mapillary, cache invalidation). |
| `unslop-anything` | `.agents/skills/unslop-anything/SKILL.md` | Chống visual slop và kiểm soát ngân sách không gian màn hình (Mobile `375×812` chrome `<= 42%`, tap target `>= 44×44px`). |

### B. Kiểm toán, kiểm thử & QA trình duyệt
| Skill | Đường dẫn | Mục đích & Khi nào dùng |
| :--- | :--- | :--- |
| `audit` | `.agents/skills/audit/SKILL.md` | Tự động kiểm tra toàn diện code, kiến trúc, bundle, UI/UX, A11y, UT/CT/E2E đa nền tảng, LCP/memory leak, Lighthouse và tự sửa (`/audit`). |
| `audit-test` | `.agents/skills/audit-test/SKILL.md` (kèm `.agents/skills/audit-test/scripts/scan-tests.js`) | Kiểm toán chất lượng bộ test và Node built-in V8 Coverage 100% (truy quét coverage ảo, `node:coverage disable`, trần 300 dòng, cô lập state). |
| `test-logic` | `.agents/skills/test-logic/SKILL.md` | Kiểm tra toàn diện logic nghiệp vụ và luồng trạng thái đầu-cuối (tạo lịch trình → sửa/xoá → Keep-Alive → offline/sync) (`/test-logic`). |
| `project-browser-qa` | `.agents/skills/project-browser-qa/SKILL.md` | Quy trình Browser Visual QA, kiểm tra Responsive (`Desktop/Tablet/Mobile`), Dark Mode và E2E. |
| `e2e-user-journey-audit` | `.agents/skills/e2e-user-journey-audit/SKILL.md` | Mô phỏng hành trình người dùng A→Z ngẫu nhiên theo `TEST_SEED` để kiểm toán ảnh, giá, địa chỉ, thời tiết, bản đồ và lịch trình đã lưu. |

### C. Công cụ phân tích cục bộ (Local Git & Manifest)
| Skill | Đường dẫn | Mục đích & Khi nào dùng |
| :--- | :--- | :--- |
| `commit-archaeologist` | `.agents/skills/commit-archaeologist/SKILL.md` (kèm `.agents/skills/commit-archaeologist/scripts/archaeologist.py`) | Truy xuất lịch sử git cục bộ để giải thích lý do tồn tại của đoạn code/hàm trước khi refactor hoặc sửa rủi ro. |
| `dependency-doctor` | `.agents/skills/dependency-doctor/SKILL.md` (kèm `.agents/skills/dependency-doctor/scripts/dep_doctor.py`) | Kiểm tra manifest (`package.json`, `pyproject.toml`, `requirements.txt`) phát hiện xung đột, gói bị bỏ rơi hoặc thiếu pin version. |
| `scope-creep-detector` | `.agents/skills/scope-creep-detector/SKILL.md` (kèm `.agents/skills/scope-creep-detector/scripts/scope_creep.py`) | Phân tích `git diff` so với mục tiêu ban đầu để phát hiện file ngoài phạm vi, PR quá rộng hoặc thay đổi không liên quan. |

---

## 3. Agents & Subagents sử dụng trong dự án

Dự án sử dụng kiến trúc điều phối từ **Agent chính** kết hợp các **Built-in Subagents** theo quy định tại `AGENTS.md`:

| Agent / Subagent | Vai trò trong dự án | Lưu ý cấu hình |
| :--- | :--- | :--- |
| **Primary Agent** | Lập kế hoạch, đọc tài liệu Docs-First, chỉnh sửa mã nguồn, chạy `npm run check:all` / `npm run build:web`, đồng bộ `docs/*.md` và `HANDOVER.md`. | Luôn tuân thủ `AGENTS.md` và không chạy `git push` nếu user không yêu cầu. |
| **`browser`** | Thực hiện Browser Visual QA, kiểm thử tương tác UI trên Desktop/Tablet/Mobile (Light/Dark, VI/EN), chụp ảnh kiểm chứng và kiểm tra console/network. | Mặc định dùng `Model: "flash"` (theo `AGENTS.md`), hoạt động trên webview sandbox. |
| **`research`** | Khảo sát codebase diện rộng hoặc tra cứu tài liệu ở chế độ chỉ đọc (`read-only`) để không làm phình ngữ cảnh agent chính. | Chạy sandbox chỉ đọc, không có mạng. |
| **`self`** | Chạy tác vụ độc lập trong phiên ngữ cảnh riêng nhưng giữ đầy đủ công cụ của agent chính. | Dùng cho tác vụ cần tách context hoặc chạy song song. |
| **`image-generator`** | Tạo hoặc chỉnh sửa hình ảnh/asset minh hoạ khi có yêu cầu thiết kế mới. | Trả về đường dẫn ảnh đã lưu. |
| **`media-auditor`** (`.agents/agents/media-auditor.md`) | Kiểm toán chất lượng ảnh địa điểm trên cả 3 tab **Khách sạn / Món ăn / Vui chơi**, soát request Wikimedia/Mapillary (`origin=*`, `formatversion=2`, không `429`/CORS) và đối chiếu `.agents/skills/media-integrity-guard/SKILL.md`. | Chế độ chỉ đọc + MCP (`chrome-devtools-mcp`), mặc định `Model: "flash"`. |

---

## 4. MCP Servers & Plugin Skills môi trường

> **Lưu ý cấu hình:** Dự án không lưu file `.mcp.json` trong repository; MCP server được cấu hình ở cấp môi trường IDE / plugin của người dùng.

### `chrome-devtools-mcp`
MCP server đang kích hoạt để debug trình duyệt, kiểm tra hiệu năng và kiểm toán UI chuyên sâu:
- **Điều hướng & Tương tác trang:** `list_pages`, `new_page`, `select_page`, `close_page`, `navigate_page`, `resize_page`, `emulate`, `click`, `hover`, `fill`, `fill_form`, `type_text`, `press_key`, `drag`, `upload_file`, `handle_dialog`, `wait_for`.
- **Kiểm tra DOM, CSS, Console & Network:** `take_snapshot`, `take_screenshot`, `get_css_styles`, `evaluate_script`, `list_console_messages`, `get_console_message`, `list_network_requests`, `get_network_request`, `open_devtools`, `reveal_in_devtools`, `set_logpoints`, `get_devtools_comments`, `resolve_devtools_comment`, `screencast_start`, `screencast_stop`.
- **Hiệu năng, Bộ nhớ & Kiểm toán:** `lighthouse_audit`, `performance_start_trace`, `performance_stop_trace`, `performance_analyze_insight`, `performance_analyze_custom_track`, `take_heapsnapshot`.

### Plugin Skills đi kèm `chrome-devtools-mcp`
Các skill cấp plugin hỗ trợ trực tiếp cho `/audit` và debug runtime:
- `chrome-devtools`: Tự động hoá thao tác trình duyệt, kiểm tra network/console và debug trang web.
- `a11y-debugging`: Kiểm toán khả năng truy cập (ARIA, semantic HTML, focus, bàn phím, độ tương phản màu).
- `debug-optimize-lcp`: Đo và tối ưu chỉ số Largest Contentful Paint (LCP) / Core Web Vitals.
- `memory-leak-debugging`: Chụp và so sánh heap snapshot để phát hiện rò rỉ bộ nhớ JS.
- `cookie-debugging`: Kiểm tra cookie, session và lỗi xác thực `401`/`403`.
- `inspect-in-devtools` & `troubleshooting`: Kết nối phiên DevTools đang mở và xử lý sự cố kết nối MCP.
