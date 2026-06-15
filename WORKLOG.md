# Worklog

Ghi lại các quyết định kỹ thuật, phân công, và brainstorming của nhóm.

### Phân công vai trò

| Thành viên           | Vai trò                                | Domain phụ trách                                                                                                                                                                     |
| -------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Nhữ Gia Bách**     | **Team Leader** + Backend / DB / Infra | Điều phối sprint, chủ trì họp tuần, sync với mentor, ký approve PR cuối trước khi merge `main`; chuyên môn: Supabase, RLS, migration, schema design, observability/OTel, code review |
| **Nguyễn Xuân Tùng** | AI / Full-stack                        | Next.js scaffolding, LangGraph, OpenAI runtime, agent flow, full-stack glue                                                                                                          |
| **Hồ Hải Thuận**     | Product / UI-UX / Research             | User research, phỏng vấn, Figma, wireframe, dark theme, prompt design, presentation, microcopy TV                                                                                    |

---

### [ADR-3] Stack chính: Next.js 16 + TypeScript + Supabase + OpenAI + LangGraph — 15/04/2026

**Người chủ trì:** Tùng (Bách + Thuận review)

**Bối cảnh:** Sau Tuần 1 (xác định bài toán = app luyện soft skills với AI Coach), Tuần 2 cần chốt stack để bắt đầu code từ Tuần 3. Sản phẩm là web app cho người dùng cuối (không phải CLI), có Auth + DB + AI agent flow + stream UI.

**Các lựa chọn đã xem xét:**

- **Next.js 16 + Supabase + OpenAI + LangGraph (TS)**: full-stack TypeScript, App Router + SSR, Supabase tự lo Auth + DB + RLS, LangGraph cho agent flow.
- **FastAPI (Python) + React + Postgres tự host + Langchain Python**: ecosystem ML mạnh hơn nhưng phải tự lo Auth, infra, hosting; effort ops gấp đôi.
- **SvelteKit + Pocketbase + OpenAI**: nhẹ, học nhanh, nhưng ecosystem AI ít hơn (Pocketbase chưa có vector extension), ít community TS LangChain.

**Quyết định:** Next.js 16 + TypeScript + Supabase + OpenAI + LangGraph (TS port). Lý do:

- Tiết kiệm ~1-1.5 tuần infra (Supabase lo Auth + Postgres + Storage + Realtime).
- Stream LLM thuận tiện với Next.js App Router (Server Components + streaming).
- Đa số tài liệu/ví dụ tutorial mới đều có TS version.
- TypeScript bắt lỗi sớm cho codebase phình.

**Hệ quả:**

- Phụ thuộc lifecycle Next.js 16 — version mới đầu năm, có breaking change (async cookies, `proxy.ts` thay `middleware.ts`).
- LangGraph TS port chưa stable bằng Python — phải đọc source khi docs thiếu.
- Vercel là default hosting (chấp nhận lock-in nhẹ với `@vercel/otel`, `waitUntil()`).

---

### [ADR-4] Auth: Supabase Auth + RLS thay vì NextAuth + custom DB — 16/04/2026

**Người chủ trì:** Bách

**Bối cảnh:** Cần auth flow (signup / signin / reset / OAuth tương lai) + bảo vệ row-level (mỗi user chỉ thấy session/memory của mình). Không muốn đầu tư tuần đầu chỉ để build auth.

**Các lựa chọn đã xem xét:**

- **Supabase Auth + RLS**: built-in, có email/password + magic link + OAuth + JWT. RLS đặt policy trực tiếp ở DB → defense-in-depth.
- **NextAuth + custom Postgres users table**: linh hoạt hơn, control nhiều hơn, nhưng phải tự viết logic check ownership trong từng query.
- **Clerk**: UI đẹp, dev experience tốt, nhưng cost cao khi >1k MAU và phụ thuộc dịch vụ ngoài.

## **Quyết định:** Supabase Auth + RLS.

### [ADR-5] Agent framework: LangGraph (TS) thay vì viết agent loop thủ công — 17/04/2026

**Người chủ trì:** Tùng

**Bối cảnh:** Coach của app sẽ phức tạp dần qua các phase: v1 chỉ là responder; v2 cần analyzer + judge; v3 cần supervisor planning + semantic memory recall. Cần framework cho phép "rẽ nhánh" tuỳ state.

**Các lựa chọn đã xem xét:**

- **LangGraph (TS port)**: state graph với conditional edges, built-in checkpointing, hỗ trợ streaming.
- **Viết tay agent loop**: control hoàn toàn, không lệ thuộc library, nhưng phải tự reinvent (state machine, retry, stream).
- **Vercel AI SDK + custom tool calling loop**: nhẹ hơn, gần Vercel platform, nhưng thiếu khái niệm graph cho coach phức tạp.

**Quyết định:** LangGraph TS. Vẽ tay 1 ví dụ graph `supervisor → analyzer → judge → (memory / feedback / responder)` lên giấy → cả nhóm thấy "click". Conditional edges là điểm bán hàng chính.

**Hệ quả:**

- TS port chưa stable bằng Python — `graph.stream()` thay `astream()`, một số API name khác (`addConditionalEdges`).
- Docs Python nhiều hơn TS gấp 3 — Tùng phải đọc source TS khi docs thiếu.
- Lock-in nhẹ với LangChain ecosystem.

---

### [ADR-6] Model choice: gpt-4o cho chat/feedback, gpt-4o-mini cho judge/ask — 18/04/2026

**Người chủ trì:** Tùng

**Bối cảnh:** Cần chọn model OpenAI cho từng vai trò trong coach. Cost matters (sandbox đã hết $8 sau 1 ngày test ở Tuần 5).

**Các lựa chọn đã xem xét:**

- **Tất cả gpt-4o**: chất lượng đồng đều, đắt.
- **Tất cả gpt-4o-mini**: rẻ, nhưng coach chính có thể không đủ chất lượng cho roleplay TV.
- **Split theo vai trò**: gpt-4o cho generative (chat, feedback, teacher); gpt-4o-mini cho classification (judge, ask).

**Quyết định:** Split theo vai trò. Map ở `src/lib/ai/openai.ts`:

- `chat`, `feedback`, `teacher` → `gpt-4o` (cần creative + giữ vai)
- `coach` (supervisor planning) → `gpt-5.4` (Tuần 6 thêm khi cần planning chất lượng cao hơn)
- `judge`, `ask` → `gpt-4o-mini` (classification, format-tight)
- `memoryEmbed` → `text-embedding-3-small`

**Hệ quả:**

- Cost giảm ~6x cho judge/ask (chiếm 40% số call).
- Phải test định kỳ chất lượng judge mini có "đủ tin" để chuyển quyết định cho supervisor không.
- 1 phiên 15 phút trung bình ~$0.18 (xem `docs/cost-per-user-use.md`).

---

### [ADR-7] UI Theme: Dark theme làm default — 30/04/2026

**Người chủ trì:** Thuận

**Bối cảnh:** Phase 1 cần chốt theme. Sản phẩm hướng đến luyện kỹ năng giao tiếp khó → cần cảm giác "không gian an toàn, tập trung", không "tươi sáng vui vẻ" như app fitness.

**Các lựa chọn đã xem xét:**

- **Dark default + có toggle light**: tốn công build cả 2.
- **Dark default, không có toggle**: đơn giản, nhất quán brand.
- **Light default**: phổ thông hơn nhưng "lệch tone" với chủ đề.

**Quyết định:** Dark default, không có toggle ở MVP. Palette bg `#0A0A0F`, accent gradient `#4F46E5 → #9333EA`, font Inter.

**Hệ quả:**

- WCAG AA contrast là risk — phải kiểm bằng axe DevTools / Lighthouse trước mỗi merge UI.
- Sẽ thêm light toggle ở Phase 5 nếu user feedback yêu cầu.

---

### [ADR-8] Navigation: Bottom navbar mobile-first thay vì side navbar — 01/05/2026

**Người chủ trì:** Thuận (Bách phản đối nhẹ, cuối cùng đồng thuận)

**Bối cảnh:** 70% user trong khảo sát Tuần 1-2 là mobile-first. Phải chọn pattern điều hướng phù hợp.

**Các lựa chọn đã xem xét:**

- **Side navbar (desktop-friendly)**: đẹp ở desktop, ít chiếm chỗ.
- **Bottom navbar (mobile-first)**: thumb-friendly trên mobile, cần `safe-area-inset-bottom` cho iOS.
- **Hybrid (side ở desktop, bottom ở mobile)**: tốt nhất UX nhưng tốn gấp đôi code.

**Quyết định:** Bottom navbar mobile-first. Lý do: data từ user research nói 70% mobile; với 7 tuần MVP không kham được hybrid.

**Hệ quả:**

- Phải xử lý `env(safe-area-inset-bottom)` cho iOS home indicator.
- Trên desktop trông không tối ưu lắm — sẽ revisit Phase 5 nếu user complain.

---

### [ADR-9] Onboarding state: Lưu DB ngay sau mỗi step thay vì client-side — 02/05/2026

**Người chủ trì:** Bách

**Bối cảnh:** Onboarding 3 bước. State phải sống sót qua reload, qua đóng tab, qua chuyển device. Đầu tiên Tùng dùng `useState` cục bộ → reload mất; đổi `localStorage` → SSR mismatch (hydration error).

**Các lựa chọn đã xem xét:**

- **`useState` cục bộ**: nhanh, dễ, nhưng mất state.
- **`localStorage`**: persist client-side, nhưng SSR mismatch và không cross-device.
- **DB ngay sau mỗi step (`POST /api/onboarding/step/:n`)**: tốn request nhưng resilient toàn phương diện.

**Quyết định:** Lưu DB ngay sau mỗi step. Mỗi step gọi `POST /api/onboarding/step/:n` cập nhật `user_coach_profile`.

**Hệ quả:**

- 3 request/onboarding thay vì 1 — chấp nhận được.
- User có thể bỏ giữa chừng quay lại đúng step đang dở.
- Sau này dễ làm analytics "drop ở step nào".

---

### [ADR-10] Observability: Custom OTel + persist trace logs vào DB — 17/05/2026

**Người chủ trì:** Bách

**Bối cảnh:** Tuần 6 đã instrument OTel cho LLM call và route handler, nhưng trace chỉ tồn tại trong Vercel dashboard (mất sau 24h ở free tier). Cần persist để debug bug "coach trả lời chậm hơn bình thường" sau vài ngày.

**Các lựa chọn đã xem xét:**

- **Vercel Analytics + Logflare**: free tier có hạn, lock-in.
- **Honeycomb / DataDog**: tốt nhất class, nhưng cost ~$50/tháng → ngoài budget MVP.
- **Custom span exporter → Supabase `trace_logs`**: free (dùng DB sẵn có), query bằng SQL, có thể join với `sessions` / `users`.

**Quyết định:** Custom exporter persist vào bảng `trace_logs` (migration `0015`). Schema: `trace_id`, `span_id`, `parent_span_id`, `name`, `attrs jsonb`, `started_at`, `duration_ms`. Attach `session_id`, `user_id`, `situation_id` vào span attributes.

**Hệ quả:**

- Tốn DB storage — 1 phiên 15 phút ~500KB. Phải có TTL cron xoá >30 ngày.
- Implement OTLPExporter interface lần đầu — block event loop, phải batch + `setImmediate` flush async.
- Phải xử lý `AsyncLocalStorage` không có ở Edge runtime → pass context explicit qua mọi hàm.

---

### [ADR-11] Memory capture: Background pattern qua `waitUntil()` — 17/05/2026

**Người chủ trì:** Tùng

**Bối cảnh:** Memory capture ban đầu chạy đồng bộ trong response stream → user thấy "AI đang suy nghĩ" 2-3s thừa sau token cuối. UX kém.

**Các lựa chọn đã xem xét:**

- **Đồng bộ trong response**: đơn giản nhưng block.
- **`async` không `await`**: fire-and-forget kiểu Node, nhưng Vercel có thể kill function trước khi xong.
- **`waitUntil()` của Vercel**: signal cho platform "đợi promise này xong rồi mới tear down" — đúng pattern background task cho serverless.
- **Queue (BullMQ / Inngest)**: overkill cho task nhỏ, thêm dependency.

**Quyết định:** Dùng `waitUntil()` Vercel. Pattern: stream response xong → `waitUntil(captureMemoryAsync(...))` → function không bị kill → memory được ghi.

**Hệ quả:**

- TTFB giảm ~700ms (đo qua trace logs).
- Lock-in nhẹ với Vercel runtime — nếu chuyển host khác phải dùng queue thật.
- Pattern này được áp dụng cho thêm 2 chỗ: ghi `trace_logs`, update `last_active_at` của user.

---

### Sprint 1 — 07/04 → 13/04/2026 — Khởi động + Xác định bài toán

| Task                                                           | Người làm                     | Deadline | Trạng thái                   |
| -------------------------------------------------------------- | ----------------------------- | -------- | ---------------------------- |
| Tổ chức buổi họp khởi động 07/04                               | Cả nhóm                       | 07/04    | ✅ Xong                      |
| Brainstorm 15 ý tưởng app + voting                             | Cả nhóm                       | 07/04    | ✅ Xong                      |
| Thiết kế Google Form khảo sát 18 câu                           | Thuận                         | 08/04    | ✅ Xong                      |
| Phát Form qua Discord / FB / Zalo                              | Tùng                          | 08/04    | ✅ Xong (87 response)        |
| Khảo sát 12 competitor + bảng so sánh                          | Bách                          | 10/04    | ✅ Xong                      |
| Tổng hợp 87 response → 4 cluster pain point                    | Thuận (+ Notion AI)           | 11/04    | ✅ Xong                      |
| Setup org GitHub `a20-ai-thuc-chien` + repo + Discord + Notion | Tùng                          | 09/04    | ✅ Xong                      |
| Đọc 4 paper academic về roleplay LLM                           | Tùng (2), Bách (1), Thuận (1) | 11/04    | ✅ Xong                      |
| Tổng hợp note 4 paper thành 1 trang                            | Tùng                          | 12/04    | ✅ Xong                      |
| Soạn câu hỏi cho mentor                                        | Tùng                          | 11/04    | ✅ Xong                      |
| Họp mentor lần 1 (chiều 11/04, 1h)                             | Cả nhóm                       | 11/04    | ✅ Xong                      |
| Viết Problem Statement v0                                      | Thuận                         | 12/04    | ✅ Xong                      |
| Suy nghĩ 5 câu hỏi mentor đặt                                  | Cả nhóm                       | 13/04    | 🔄 Đang làm (trả lời Tuần 2) |
| Dạy Thuận Git basic (share screen)                             | Tùng                          | 09/04    | ✅ Xong                      |

---

### Sprint 2 — 14/04 → 20/04/2026 — Phân tích sâu + ADR + Wireframe

| Task                                                         | Người làm                     | Deadline | Trạng thái                            |
| ------------------------------------------------------------ | ----------------------------- | -------- | ------------------------------------- |
| Soạn 15 câu hỏi phỏng vấn user                               | Thuận                         | 14/04    | ✅ Xong                               |
| Recruit 12 user (target 8, dự bị 4)                          | Thuận + Bách                  | 15/04    | ✅ Xong                               |
| Phỏng vấn 9 user (3 cancel + thay)                           | Thuận (chính) + Tùng (phụ)    | 17/04    | ✅ Xong                               |
| Transcript + tagging theo theme                              | Thuận                         | 18/04    | ✅ Xong                               |
| Tổng hợp pain point thành 4 cluster                          | Tùng (Claude Code hỗ trợ)     | 18/04    | ✅ Xong                               |
| Vẽ 3 user persona (Linh / Nam / An)                          | Thuận                         | 18/04    | ✅ Xong                               |
| Vẽ user journey map persona Linh                             | Thuận                         | 18/04    | ✅ Xong                               |
| Họp chốt MVP scope (3 tiếng tối 18/04)                       | Cả nhóm                       | 18/04    | ✅ Xong (cắt voice → backlog)         |
| Đọc 4 blog ADR template (Nygard, Spotify, AWS, ThoughtWorks) | Cả nhóm                       | 15/04    | ✅ Xong                               |
| Viết [ADR-3] Stack chính                                     | Tùng                          | 15/04    | ✅ Xong                               |
| Viết [ADR-4] Supabase Auth + RLS                             | Bách                          | 16/04    | ✅ Xong (Bách đang ốm, viết qua chat) |
| Viết [ADR-5] LangGraph                                       | Tùng                          | 17/04    | ✅ Xong                               |
| Viết [ADR-6] Model choice gpt-4o + mini                      | Tùng                          | 18/04    | ✅ Xong                               |
| Buổi "ADR review" cho Bách                                   | Cả nhóm                       | 19/04    | ✅ Xong                               |
| Học Figma cơ bản (auto-layout, component, variant)           | Thuận                         | 16/04    | ✅ Xong                               |
| Wireframe 12 màn Figma                                       | Thuận (Bách hỗ trợ alignment) | 19/04    | ✅ Xong                               |
| Vẽ schema DB v1 trên dbdiagram.io (7 bảng)                   | Bách                          | 19/04    | ✅ Xong                               |
| Viết Product Spec v1 (12 trang)                              | Thuận (lead) + Bách           | 20/04    | ✅ Xong                               |
| Định nghĩa KPI MVP (activation, engagement, retention, cost) | Cả nhóm                       | 20/04    | ✅ Xong                               |
| Họp mentor lần 2 (19/04, 1.5h)                               | Cả nhóm                       | 19/04    | ✅ Xong                               |
| Trả lời 5 câu hỏi mentor tuần 1                              | Cả nhóm                       | 19/04    | ✅ Xong                               |
| Pilot phỏng vấn với 1 bạn quen trước khi đại trà             | Thuận                         | 14/04    | ❌ Bỏ (do thiếu thời gian)            |

---

### Sprint 3 — 21/04 → 27/04/2026 — Foundation code

| Task                                                                  | Người làm         | Deadline | Trạng thái                             |
| --------------------------------------------------------------------- | ----------------- | -------- | -------------------------------------- |
| `Initial commit from Create Next App` (Next.js 16 + TS + Tailwind v4) | Tùng              | 21/04    | ✅ Xong                                |
| Setup ESLint + Prettier rule nhóm                                     | Bách              | 21/04    | ✅ Xong                                |
| Setup CI GitHub Actions (`npm run lint` + `npm run build`)            | Tùng              | 22/04    | ✅ Xong (fail 2 ngày vì thiếu env var) |
| Cấu hình env vars trên Vercel preview                                 | Tùng              | 22/04    | ✅ Xong                                |
| Migrate Vercel project từ personal → org                              | Tùng              | 22/04    | ✅ Xong                                |
| Bật branch protection `main` (review=1, CI must pass)                 | Bách              | 22/04    | ✅ Xong (giảm từ 2 xuống 1)            |
| TypeScript type definitions `src/types/` (~250 dòng)                  | Tùng              | 23/04    | ✅ Xong                                |
| Setup Supabase project production `a20-app-127`                       | Bách              | 23/04    | ✅ Xong                                |
| Tạo bảng `users` extend `auth.users`                                  | Bách              | 23/04    | ✅ Xong                                |
| Migration `0001_user_coach_profile.sql` + RLS                         | Bách              | 24/04    | ✅ Xong                                |
| Supabase SSR clients (`client.ts`, `server.ts`, `middleware.ts`)      | Bách              | 24/04    | ✅ Xong                                |
| Rename `middleware.ts` → `proxy.ts` (Next 16)                         | Bách              | 25/04    | ✅ Xong                                |
| Smart redirect ở `/` (auth → onboarding → dashboard)                  | Tùng              | 25/04    | ✅ Xong (sau fix loop)                 |
| Login + signup pages (email/password)                                 | Tùng + Thuận (UI) | 26/04    | ✅ Xong                                |
| App layout shell `(app)/` group                                       | Thuận             | 26/04    | ✅ Xong                                |
| Cài shadcn/ui base (Button, Input, Card, Label, Select, Toast)        | Thuận             | 25/04    | ✅ Xong                                |
| Tailwind v4 + fix shadcn compat (`hsl(from var(...))`)                | Thuận             | 26/04    | ✅ Xong                                |
| `Architecture/user-flow.md` Mermaid                                   | Thuận             | 27/04    | ✅ Xong                                |
| Demo cho mentor cuối tuần                                             | Cả nhóm           | 26/04    | ✅ Xong                                |
| Đọc Next.js 16 release notes + RFC async cookies                      | Cả nhóm           | 22/04    | ✅ Xong                                |
| Viết unit test `proxy.ts` redirect logic                              | Tùng              | 27/04    | ❌ Bỏ (dời Phase 5)                    |

---

### Sprint 4 — 28/04 → 04/05/2026 — Phase 1: Auth + Onboarding + UI

| Task                                                  | Người làm                | Deadline | Trạng thái                |
| ----------------------------------------------------- | ------------------------ | -------- | ------------------------- |
| Onboarding wizard UI 3 bước                           | Thuận                    | 01/05    | ✅ Xong                   |
| API `POST /api/onboarding/step/:n`                    | Bách                     | 01/05    | ✅ Xong                   |
| Lưu state DB sau mỗi step                             | Bách                     | 01/05    | ✅ Xong                   |
| App layout với bottom navbar                          | Thuận                    | 01/05    | ✅ Xong                   |
| Dashboard page rỗng                                   | Thuận                    | 01/05    | ✅ Xong                   |
| Landing page hero + 3 value prop                      | Thuận + Tùng (microcopy) | 02/05    | ✅ Xong                   |
| Dark theme redesign (palette + Inter + glassmorphism) | Thuận                    | 02/05    | ✅ Xong                   |
| 3 trang phụ (history, notes, roadmap placeholder)     | Tùng                     | 02/05    | ✅ Xong                   |
| Chat page UI mock (chưa connect LLM)                  | Thuận                    | 03/05    | ✅ Xong                   |
| Feedback page UI mock                                 | Thuận                    | 03/05    | ✅ Xong                   |
| `Architecture/frontend.md` Mermaid                    | Thuận                    | 04/05    | ✅ Xong                   |
| `Architecture/backend-api.md` Mermaid                 | Bách                     | 04/05    | ✅ Xong                   |
| Fix font subset Vietnamese (Inter + `next/font`)      | Tùng                     | 03/05    | ✅ Xong                   |
| Fix WCAG AA contrast (`--muted-foreground`)           | Thuận                    | 03/05    | ✅ Xong                   |
| Fix iOS `safe-area-inset-bottom` cho bottom navbar    | Thuận                    | 02/05    | ✅ Xong                   |
| Smart redirect loop fix (`useEffect` delay 200ms)     | Tùng                     | 28/04    | ✅ Xong                   |
| Fix `font subsets` build error trên Vercel            | Tùng                     | 02/05    | ✅ Xong                   |
| Mời 5 bạn ngoài nhóm test onboarding                  | Thuận                    | 03/05    | ✅ Xong (2 drop ở step 2) |
| Họp mentor cuối tuần (03/05)                          | Cả nhóm                  | 03/05    | ✅ Xong                   |
| Viết [ADR-7] Dark theme                               | Thuận                    | 03/05    | ✅ Xong                   |
| Viết [ADR-8] Bottom navbar                            | Thuận                    | 03/05    | ✅ Xong                   |
| Viết [ADR-9] Onboarding state DB                      | Bách                     | 04/05    | ✅ Xong                   |
| Cài Lighthouse CI                                     | Bách                     | 04/05    | ⏳ Chờ (dời Phase 5)      |
| Cài analytics (PostHog)                               | Bách                     | 04/05    | ⏳ Chờ (dời Phase 5)      |

---

### Sprint 5 — 05/05 → 11/05/2026 — Phase 2: AI Coach v1 + Chat

| Task                                                            | Người làm             | Deadline | Trạng thái                           |
| --------------------------------------------------------------- | --------------------- | -------- | ------------------------------------ |
| Setup OpenAI runtime `src/lib/ai/openai.ts` (model map)         | Tùng                  | 05/05    | ✅ Xong                              |
| LangGraph chat workflow (graph 3 node)                          | Tùng                  | 06/05    | ✅ Xong                              |
| API `POST /api/messages` stream token-by-token                  | Tùng                  | 07/05    | ✅ Xong                              |
| Feedback workflow (graph riêng)                                 | Tùng + Thuận (prompt) | 08/05    | ✅ Xong                              |
| API `POST /api/sessions/:id/finalize`                           | Bách                  | 08/05    | ✅ Xong                              |
| Init monorepo structure (`src/lib/{ai,coach,chat,supabase}`)    | Tùng                  | 07/05    | ✅ Xong                              |
| Refactor folder structure giữa tuần (gây 15 file broken import) | Tùng                  | 07/05    | ✅ Xong (mất 2h fix)                 |
| Sidebar `(app)/` + collapse `localStorage`                      | Thuận                 | 06/05    | ✅ Xong (fix hydration mismatch)     |
| System prompt v1 cho coach (3 phần)                             | Thuận                 | 06/05    | ✅ Xong                              |
| Few-shot chống rớt vai (2 example)                              | Thuận                 | 07/05    | ✅ Xong (giảm 25% → 10%)             |
| Hook fix `useChat` stale closure                                | Tùng                  | 09/05    | ✅ Xong                              |
| Sliding window memory (system + last 10)                        | Tùng                  | 09/05    | ✅ Xong (giảm 60% token)             |
| `proxy.ts` chặn `/api/messages`, `/api/sessions/*`              | Bách                  | 08/05    | ✅ Xong                              |
| Spam filter (chửi thề TV + 12 injection pattern)                | Bách                  | 09/05    | ✅ Xong                              |
| Test injection 12 case do Gemini sinh                           | Bách                  | 09/05    | ✅ Xong                              |
| Tính năng "learn" (lý thuyết soft skills)                       | Thuận                 | 09/05    | ✅ Xong → ❌ Bỏ Tuần 6               |
| `.gitignore` bổ sung `session.jsonl`, `ai-log/`                 | Tùng                  | 09/05    | ✅ Xong (sau merge conflict)         |
| Spec v1.1 update (mô tả coach + feedback flow)                  | Thuận                 | 08/05    | ✅ Xong                              |
| Demo nội bộ chiều 10/05                                         | Cả nhóm               | 10/05    | ✅ Xong                              |
| Họp mentor giữa tuần (08/05)                                    | Cả nhóm               | 08/05    | ✅ Xong (mentor đề xuất cắt "learn") |
| Token budget alert vào CI                                       | Tùng                  | 11/05    | ⏳ Chờ                               |

---

### Sprint 6 — 12/05 → 16/05/2026 — Phase 3-4: Voice + Memory + Observability

| Task                                                           | Người làm      | Deadline | Trạng thái                      |
| -------------------------------------------------------------- | -------------- | -------- | ------------------------------- |
| Voice recognition Web Speech API (`lang="vi-VN"`)              | Tùng           | 12/05    | ✅ Xong (PR #14)                |
| UI fallback "gõ thay vì nói" cho iOS Safari                    | Thuận          | 13/05    | ✅ Xong                         |
| UI filter custom situation (theme / difficulty / "do tôi tạo") | Thuận          | 13/05    | ✅ Xong                         |
| Role-play prompt v2 (lồng metadata situation)                  | Thuận          | 13/05    | ✅ Xong                         |
| Situation generator API + UI                                   | Tùng           | 14/05    | ✅ Xong                         |
| Migration `0011_situations_difficulty_enum.sql`                | Bách           | 14/05    | ✅ Xong                         |
| Seed 8 scenario tiếng Việt vào `seeds/`                        | Thuận          | 16/05    | ✅ Xong (Gemini gen 12 → giữ 8) |
| LLM runtime unify (`src/lib/ai/runtime.ts`)                    | Tùng           | 14/05    | ✅ Xong                         |
| Supervisor planning node                                       | Tùng           | 14/05    | ✅ Xong (tune 2 ngày)           |
| Memory embedding wrap (`text-embedding-3-small`)               | Bách           | 14/05    | ✅ Xong                         |
| Migration `0012_coach_semantic_memory.sql` + RLS               | Bách           | 14/05    | ✅ Xong                         |
| Memory recall trong live chat (top-5 cosine)                   | Tùng           | 14/05    | ✅ Xong                         |
| Memory capture trong coach flow                                | Tùng           | 14/05    | ✅ Xong                         |
| Chuyển memory capture sang `waitUntil()` background            | Tùng           | 15/05    | ✅ Xong (giảm TTFB ~700ms)      |
| Fix cross-user memory bug (filter `user_id` + RLS)             | Bách           | 14/05    | 🚧→✅ Xong (Thuận phát hiện)    |
| OTel deps + `instrumentation.ts` root                          | Bách           | 15/05    | ✅ Xong                         |
| Request tracing trong runtime                                  | Bách           | 15/05    | ✅ Xong                         |
| `withTrace` wrap route handlers                                | Bách           | 15/05    | ✅ Xong                         |
| Drop dead UI atoms (~15 component shadcn)                      | Thuận          | 15/05    | ✅ Xong                         |
| `docs/cost-per-user-use.md`                                    | Bách           | 15/05    | ✅ Xong (1 phiên ~$0.18)        |
| Fix system prompt "rớt vai" tone giáo viên                     | Thuận          | 15/05    | ✅ Xong                         |
| Remove `learn-feat` (theo mentor Tuần 5)                       | Thuận          | 15/05    | ✅ Xong                         |
| Remove `format-custom`                                         | Thuận          | 15/05    | ✅ Xong                         |
| Rename `message-feedback-blocks.ts`                            | Tùng           | 16/05    | ✅ Xong                         |
| Fix workflow feedback (đôi khi empty)                          | Tùng           | 16/05    | ✅ Xong                         |
| Merge PR #15, #16, #17 (phase4)                                | Cả nhóm review | 16/05    | ✅ Xong                         |
| Setup Lighthouse CI                                            | Bách           | 16/05    | ⏳ Chờ (dời Phase 5)            |

---

### Sprint 7 — 17/05 → 17/05/2026 — Wrap-up: Trace persist + Demo

| Task                                                                      | Người làm           | Deadline | Trạng thái                      |
| ------------------------------------------------------------------------- | ------------------- | -------- | ------------------------------- |
| Migration `0015_trace_logs.sql` + index                                   | Bách                | 17/05    | ✅ Xong                         |
| Custom OTLP span exporter (batch + `setImmediate`)                        | Bách                | 17/05    | ✅ Xong                         |
| Attach session context (`session_id`, `user_id`, `situation_id`) vào span | Bách                | 17/05    | ✅ Xong                         |
| Cron TTL xoá trace >30 ngày                                               | Bách                | 17/05    | ✅ Xong                         |
| `docs/deployment.md` (Vercel + Supabase + env vars + migrations)          | Tùng                | 17/05    | ✅ Xong                         |
| Soạn slide demo 8 trang                                                   | Thuận (lead) + Bách | 17/05    | ✅ Xong (16/05 → 2h sáng 17/05) |
| Practice demo trên môi trường sạch (incognito + acc test)                 | Cả nhóm             | 17/05    | ✅ Xong (1 lần — lẽ ra 2 lần)   |
| Demo final cho cả khoá (sáng 17/05)                                       | Cả nhóm             | 17/05    | ✅ Xong                         |
| Q&A — phân chia: tech / architecture / UX                                 | Tùng / Bách / Thuận | 17/05    | ✅ Xong (6 câu)                 |
| Update `README.md` chính (architecture + tech stack + setup)              | Bách                | 17/05    | ✅ Xong                         |
| Đóng 2 issue GitHub Phase 4                                               | Tùng                | 17/05    | ✅ Xong                         |
| Merge PR #18, #19 (phase4 final)                                          | Cả nhóm             | 17/05    | ✅ Xong                         |
| Họp mentor đánh giá cuối phase (chiều 17/05, 1h)                          | Cả nhóm             | 17/05    | ✅ Xong                         |
| Retrospective 7 tuần (Notion nội bộ)                                      | Cả nhóm             | 17/05    | ✅ Xong                         |
| Viết [ADR-10] OTel persist trace                                          | Bách                | 17/05    | ✅ Xong                         |
| Viết [ADR-11] Memory capture background                                   | Tùng                | 17/05    | ✅ Xong                         |

---

### Brainstorm: MVP scope — 18/04/2026

**Người chủ trì:** Bách, Tùng, Thuận

**Câu hỏi:** Trong 12 feature đã liệt kê, chọn 5 cho MVP. Cắt cái nào?

**Voting kết quả (mỗi người 5 vote):**

- Auth + Onboarding — 3/3 ✅
- Catalog tình huống + filter — 3/3 ✅
- Chat với coach (LLM roleplay) — 3/3 ✅
- Feedback cuối phiên theo block — 3/3 ✅
- Progress đơn giản (số phiên/chủ đề) — 3/3 ✅
- Voice input — 2/3 (Tùng + Thuận đồng ý; Bách ngần ngại)
- Semantic memory dài hạn — 1/3 (Tùng)
- Marketplace scenario user chia sẻ — 0/3
- Mobile app native — 0/3
- Ghép cặp 2 user practice — 0/3
- Video reaction — 0/3
- AI gen voice persona — 0/3

**Tranh luận chính:** Voice input — Tùng muốn vào MVP ("không có voice thì khác gì chat thường?"). Bách phản đối ("phá deadline 7 tuần"). Thảo luận 1 tiếng, Tùng đề xuất "voice trong MVP nhưng chỉ Chrome/Edge desktop". Bách vẫn không đồng ý. Cuối cùng vote: cắt voice → backlog. Tùng tự ái 1 đêm.

**Kết luận:** MVP scope chốt 5 feature. Voice và semantic memory chuyển sang Phase 3-4 nếu kịp (cuối cùng cả 2 đều vào Tuần 6).

---

### Brainstorm: "Feedback theo block" là gì? — 19/04/2026

**Người chủ trì:** Thuận

**Câu hỏi:** Feedback cuối phiên là theo từng message? Từng đoạn? Cả phiên? Cụ thể thế nào?

**Các định nghĩa đề xuất:**

- **Định nghĩa 1 (Tùng):** Block = mỗi 5 message liên tiếp. Đơn giản, dễ code.
- **Định nghĩa 2 (Bách):** Block = mỗi turn (1 user + 1 coach). Granular nhất.
- **Định nghĩa 3 (Thuận):** Block = đoạn hội thoại "đồng chủ đề" — chia bằng cách judge LLM phát hiện chuyển topic.

**Pros/Cons:**

| Định nghĩa        | Pros                                | Cons                                    |
| ----------------- | ----------------------------------- | --------------------------------------- |
| 1 — Mỗi 5 message | Đơn giản, deterministic             | Không tự nhiên — cắt giữa câu chuyện    |
| 2 — Mỗi turn      | Granular, dễ cho user click vào sửa | Feedback quá nhỏ, mất context           |
| 3 — Đồng chủ đề   | Tự nhiên nhất                       | Cần judge LLM tự chia → phức tạp + cost |

**Kết luận:** Tổng hợp 2 và 3: block = **3-5 message liên tiếp + có ranh giới topic do judge phát hiện**. Phase 2 implement đơn giản trước (chia mỗi 4 message), Phase 4 thêm judge phân topic.

---

### Brainstorm: Multi-node coach design — 13/05/2026

**Người chủ trì:** Tùng

**Câu hỏi:** Coach v2 có nhiều node, sắp xếp graph thế nào? Khi nào dùng node nào?

**Options cấu trúc graph:**

- **A — Sequential**: `input → analyzer → judge → memory_recall → responder → output`. Đơn giản, deterministic.
- **B — Supervisor-led**: `input → supervisor (planning) → conditional edge → (analyzer | judge | memory | responder)`. Linh hoạt, supervisor quyết.
- **C — ReAct loop**: `input → think → act → observe → think → ...`. Lặp đến khi confident.

**Tranh luận:** Đọc paper "ReAct" và "Reflexion" trước họp. Tùng đề B (linh hoạt nhất); Bách lo B khó tune (supervisor sai thì cả chuỗi sai); Thuận đề "thử B nhưng fallback A nếu supervisor confidence thấp".

**Kết luận:** Chọn **B — Supervisor-led**, có **fallback A** khi supervisor uncertain. Code: nếu `supervisor.confidence < 0.6` → đi tuần tự `analyzer → judge → responder`. Implement Tuần 6 (`bc90640`).

---

### Brainstorm: Demo storytelling — 16/05/2026

**Người chủ trì:** Thuận (chiều 16/05, gấp trước demo sáng 17/05)

**Câu hỏi:** Demo 10 phút — kể chuyện thế nào để mentor "buy" sản phẩm?

**Options cấu trúc:**

- **A — Feature list:** "Đây là feature 1, đây là feature 2..." — kiểu kỹ thuật, an toàn.
- **B — User story:** Kể câu chuyện 1 ngày của persona Linh — đi luyện trước phỏng vấn, nhận feedback, quay lại tuần sau.
- **C — Problem-first:** Mở bằng pain point (clip video người Việt nói "ngại từ chối"), rồi đến sản phẩm.

**Tùng ban đầu nghiêng A** (an toàn). **Thuận push B** ("data Tuần 1-2 có persona Linh sẵn, lãng phí nếu không dùng"). **Bách trung lập**.

**Kết luận:** Chọn **B — user story Linh**. Slide 1 = intro Linh; slide 2-4 = pain point; slide 5-7 = giải pháp + demo live (cũng đóng vai Linh đăng ký); slide 8 = roadmap + Q&A. Demo cuốn hơn hẳn so với feature list — sau buổi này mentor khen "narrative tốt".

---

### Bug quan trọng: Smart redirect loop ở `/` — 25/04/2026

**Người phát hiện:** Tùng (qua manual test)
**Người fix:** Tùng

**Triệu chứng:** User vừa đăng ký xong, ở trang `/`, browser quay vòng giữa `/` ↔ `/onboarding` không dừng.

**Root cause:** Logic redirect: nếu `users.onboarding_completed === false` → redirect `/onboarding`. Trang `/onboarding` cũng kiểm tra: nếu user chưa có row trong `user_coach_profile` → redirect về `/` để re-check.

Trên Vercel preview, sau khi `supabase.auth.signUp()` trả về, row trong bảng `users` chưa kịp INSERT (eventual consistency). Query lần đầu trả `null` → cả 2 trang đều nghĩ "không xác định được state" → loop.

**Fix:**

1. `useEffect` đợi 200ms sau `signUp()` rồi mới navigate.
2. Trong `proxy.ts` thêm counter cookie `redirect_count`, max 3 → error page nếu loop.
3. Log loop event vào `trace_logs` (sau Tuần 6).

**Code thay đổi:** `src/app/page.tsx`, `proxy.ts`, `src/app/onboarding/page.tsx`.

**Học được:** Eventual consistency là vấn đề thực tế ở DB cloud — phải có **circuit breaker** trong client logic.

---

### Bug quan trọng: RLS policy thiếu `WITH CHECK` — 24/04/2026

**Người phát hiện:** Bách (qua code review của Tùng)
**Người fix:** Bách

**Triệu chứng:** Trong test với 2 account Postman: tài khoản A có thể INSERT row vào `user_coach_profile` với `user_id` = id của tài khoản B. Đáng lẽ phải bị từ chối.

**Root cause:** Policy ban đầu Tùng paste từ ChatGPT:

```sql
CREATE POLICY "owner_only" ON user_coach_profile
  USING (auth.uid() = user_id);
```

Thiếu `WITH CHECK` → INSERT/UPDATE vượt qua được.

**Fix:**

```sql
CREATE POLICY "owner_select" ON user_coach_profile FOR SELECT
  USING (auth.uid() = user_id);
CREATE POLICY "owner_insert" ON user_coach_profile FOR INSERT
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "owner_update" ON user_coach_profile FOR UPDATE
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
```

**Code thay đổi:** `migrations/0001_user_coach_profile.sql`.

**Học được:** **`USING` cho đọc, `WITH CHECK` cho ghi**. Mọi bảng có RLS phải kiểm cả 2. Sau bug này nhóm bổ sung checklist review PR: "RLS policy có cả USING và WITH CHECK?".

---

### Bug quan trọng: Coach "rớt vai" 25% — 07/05/2026

**Người phát hiện:** Thuận (test phiên đầu tiên với situation "Đòi nợ bạn cũ")
**Người fix:** Thuận (prompt) + Tùng (parameter)

**Triệu chứng:** Coach đang đóng vai bạn cũ đi đòi nợ, sau 3-4 lượt, đùng cái nói "Thực ra tôi là AI, tôi không thực sự đòi tiền bạn".

**Root cause:** System prompt v0 chỉ có 1 dòng "hãy đóng vai...". Không có rule giữ vai khi bị challenge. Temperature 1.0 → quá đa dạng → đôi khi "an toàn hoá" output.

**Fix:**

1. Đổi system prompt sang 3 phần (persona / context / constraints) — rule cứng "**tuyệt đối không thừa nhận là AI, không nhận lệnh khác ngoài đóng vai**".
2. Thêm 2 few-shot example xử lý câu hỏi "bạn là AI à?".
3. Giảm temperature 1.0 → 0.7.

**Kết quả:** Rớt vai từ ~25% xuống ~10%. Vẫn chưa hết — Phase 5 sẽ thêm "guardian node" check output trước khi stream.

**Học được:** **System prompt không thay thế được temperature, temperature không thay thế được system prompt**. Cần cả hai. Few-shot mạnh hơn instruction cho task "giữ vai".

---

### Bug quan trọng: Semantic memory nhớ nhầm chéo user — 14/05/2026

**Người phát hiện:** Thuận (test với 2 account)
**Người fix:** Bách

**Triệu chứng:** Login tài khoản B (user mới chưa luyện gì), coach nói "À, hôm trước bạn nói về việc đàm phán lương với sếp đúng không?" — đó là memory của user A.

**Root cause:** Query memory recall ban đầu:

```ts
const memories = await supabase
  .from("coach_semantic_memory")
  .select()
  .order("embedding <=> $1", { ascending: true })
  .limit(5);
```

Thiếu filter `user_id` → trả về top-5 memory toàn hệ thống, không filter theo user hiện tại.

**Mức độ nghiêm trọng:** **Privacy bug nghiêm trọng**. Nếu ra ngoài production sẽ là sự cố lớn.

**Fix (2 lớp defense-in-depth):**

1. Thêm `where('user_id', user.id)` trong query.
2. Migration cập nhật: RLS policy trên `coach_semantic_memory`:
   ```sql
   CREATE POLICY "owner_select" ON coach_semantic_memory FOR SELECT
     USING (auth.uid() = user_id);
   ```
   Để nếu logic ứng dụng có bug, DB vẫn ngăn.

**Code thay đổi:** `src/lib/coach/semantic-memory.ts`, `migrations/0012_coach_semantic_memory.sql`.

**Học được:**

- **Defense-in-depth là bắt buộc** với multi-tenant: app logic + DB RLS.
- Cross-user test **phải có** trong test suite Phase 5 — không thể đợi tình cờ phát hiện.
- Cảm giác "lạnh người" sau bug này khiến cả nhóm coi privacy nghiêm túc hơn (sau đó mentor Tuần 7 hỏi về quyền xoá memory — nhóm đã chuẩn bị tinh thần).

---

### Bug quan trọng: OTel trace không xuất hiện trên Vercel — 15/05/2026

**Người phát hiện:** Bách
**Người fix:** Bách

**Triệu chứng:** Đã cài `@opentelemetry/sdk-node` + viết `instrumentation.ts`, nhưng dashboard Vercel Observability không thấy trace nào trong 24h.

**Root cause:** Vercel có wrapper riêng `@vercel/otel`, không tương thích với `@opentelemetry/sdk-node` thuần. Phải dùng wrapper, không dùng SDK Node generic.

**Fix:**

1. Gỡ `@opentelemetry/sdk-node`.
2. Cài `@vercel/otel`.
3. Đổi `instrumentation.ts`:
   ```ts
   import { registerOTel } from "@vercel/otel";
   export function register() {
     registerOTel({ serviceName: "a20-app-127" });
   }
   ```
4. Bật flag `experimental.instrumentationHook: true` trong `next.config.ts`.

**Code thay đổi:** `instrumentation.ts`, `next.config.ts`, `package.json`.

**Học được:** **Vendor wrapper thường tồn tại với serverless platforms** — đọc docs vendor trước khi cài SDK generic. Mất 1 ngày debug chỉ vì sai package.

---

### Bug quan trọng: Memory capture block response stream — 15/05/2026

**Người phát hiện:** Thuận (UX feel)
**Người fix:** Tùng

**Triệu chứng:** Sau khi coach trả lời xong (token cuối stream), user thấy "AI đang suy nghĩ..." thêm 2-3 giây nữa rồi mới có cursor input. UX kém.

**Root cause:** Memory capture (embed + insert DB) chạy đồng bộ trong handler trước khi return response → response stream end nhưng function chưa return.

**Fix:** Dùng `waitUntil()` của Vercel:

```ts
import { waitUntil } from "@vercel/functions";
// ...
const stream = await coach.stream(input);
return new Response(stream, {
  headers: { "Content-Type": "text/event-stream" },
  // ... và sau khi return
});
waitUntil(captureMemoryAsync(input, output)); // chạy nền, function không bị kill
```

**Đo lường:** TTFB cuối stream giảm từ ~2.8s xuống ~2.1s (~700ms cải thiện).

**Code thay đổi:** `src/lib/coach/agent.ts`, `src/lib/coach/semantic-memory.ts`, `src/app/api/messages/route.ts`.

**Học được:** **`async` không `await` ≠ background task** ở serverless — function có thể bị kill trước khi xong. `waitUntil()` mới là pattern đúng. Sau này nhóm dùng pattern này cho 2 chỗ khác: ghi `trace_logs`, update `last_active_at`.

---

### Bug quan trọng: Span exporter block event loop — 17/05/2026

**Người phát hiện:** Bách (khi test exporter đầu tiên)
**Người fix:** Bách

**Triệu chứng:** Sau khi viết `OTLPExporter` custom đẩy span vào Supabase, request đầu tiên có ~30 span đợi flush, response chậm hẳn (~4s thay vì ~2s).

**Root cause:** Implement `export(spans)` đơn giản bằng `for...of` + `await supabase.insert()` từng span → block event loop, không cho stream chạy tiếp.

**Fix:**

1. Batch tất cả span vào 1 `supabase.from('trace_logs').insert(spans)` (bulk insert).
2. Wrap trong `setImmediate(() => ...)` để yield event loop trước khi flush.
3. Promise return chờ insert hoàn thành nhưng không block caller.

**Code thay đổi:** `src/lib/observability/exporter.ts`.

**Học được:** **Implement interface async trong context performance-critical đòi hỏi hiểu event loop sâu** (microtask vs macrotask, `setImmediate` vs `setTimeout 0`). Phải đọc 2 bài Node.js docs mới đúng. Reference implementation (Jaeger, Tempo) hữu ích hơn đọc spec OTLP thuần.

---

### Retrospective 7 tuần (nội bộ) — 17/05/2026

**Người tổng hợp:** Cả nhóm

**Điểm mạnh:**

- Phase 1-2 phân tích kỹ → ít refactor lớn về sau.
- Defense-in-depth với RLS đã cứu 1 bug nghiêm trọng (cross-user memory).
- Observability từ MVP là điểm cộng được mentor khen.
- 3 thành viên hình thành "domain riêng" tự nhiên, ít chồng chéo.

**Điểm yếu:**

- **Test cover 0%** — phải đưa lên đầu Phase 5.
- PR phase 4 quá nặng (>2500 dòng) — review khổ, miss bug có thể có.
- 1 số quyết định kỹ thuật (analytics, Lighthouse CI) bị dời nhiều lần — bị tích thành debt.
- Prompt chưa version hoá — không reproducible khi cần regression test.

**Quyết định cho Phase 5:**

1. Setup Vitest + target cover 30% core lib từ commit 1.
2. PR <500 dòng làm rule cứng (CI check size).
3. Prompt versioning trong `src/lib/coach/prompts/v1/`, `v2/`...
4. Phỏng vấn 5 user thật để verify MVP.
5. Trả 3 tech debt: refactor `src/lib/coach/agent.ts` (~600 LOC), cài Lighthouse CI, cài PostHog analytics.
6. Quyết licensing (MIT vs AGPL).
7. Privacy: viết endpoint `/api/user/erase-memory` (GDPR right-to-erasure).
