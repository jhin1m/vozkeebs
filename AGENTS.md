# vozkeebs

Chạy lần đầu: `npm ci && npm run db:migrate && npm run seed`, rồi `npm run dev` (cổng 5290).
Bản tĩnh: `npm run build && npm run export && npm run serve:site` (cổng 5291).
Kiểm tra: `npm test`, `npm run typecheck`, `npm run build`.

- Node 24 chạy thẳng file `.ts`. File mà `server.ts` hoặc `scripts/` dùng tới phải import kèm đuôi `.ts` và không chứa JSX.
- Dữ liệu chạy nằm trong `data/` (đổi bằng `DATA_DIR`), không vào git. `data/images` được phục vụ công khai, nên ảnh chờ duyệt phải để thư mục khác.
- `seed/` nằm trong git, gồm cả 234 ảnh (13 MB): bộ ảnh cố định, và nhờ vậy máy mới nạp được dữ liệu mà không phải tải lại từ geekhack. Ảnh thêm sau này chỉ nằm trong `data/`.
- Sau lần seed đầu, SQLite là bản gốc. Seed chạy lại chỉ thêm mục chưa có. Sheet mới đi qua `npm run sheet:diff` vào hàng chờ.
- Đổi `app/db/schema.ts` thì chạy `npm run db:generate -- --name <tên>` và commit `migrations/`. Đổi `app/theme.ts` thì chạy `npm run theme`. Web theo chế độ sáng hoặc tối của máy, trừ khi người xem chọn ở nút Sáng/Tối (`app/lib/color-scheme.ts`, ghi vào `data-scheme` của `<html>` và localStorage): màu mới là cặp `[sáng, tối]` trong file đó, CSS chỉ dùng token. Đổi `app/lib/keyboard-keys.ts` hoặc `scripts/draw-decor.ts` (nền mạch, hình tách lớp) thì chạy `npm run layouts`. Đổi `app/lib/logo.ts` thì chạy `npm run logo` để vẽ lại icon của tab và điện thoại.
- Chuyển động của trang công khai nằm trong `app/motion.css`: trạng thái cuối để ở `public.css`, hiệu ứng chạy một lần rồi dừng và chỉ chạy khi máy không bật giảm chuyển động. Hiệu ứng theo cuộn và theo thời gian phải khác tên `@keyframes`, không thì lọc danh sách sẽ để thẻ kẹt mờ. Đổi trạng thái có chuyển cảnh thì gọi `withTransition`; phần tử có `view-transition-name` được vẽ đè lên cả hộp xem nhanh, nên tên mới phải được bỏ ở luật `[data-scene]`; phần tử đang chuyển không được bị React thay bằng phần tử khác.
- Hộp xem nhanh tải `/api/phim/<slug>.json` bằng `useBoardDetails`, không dùng `useFetcher`: lỗi mạng của `useFetcher` thay cả trang bằng trang báo lỗi.
- Trang công khai mới cần thêm vào cả `app/routes.ts` (trong `public-layout`) và `app/lib/public-paths.ts`; mục trên thanh điều hướng nằm ở `NAV` trong `app/components/public-frame.tsx`.
- Bản tĩnh không biết `?...` và có thể được xuất từ hôm trước: bộ lọc đọc bằng `useUrlFilters`, ngày hôm nay bằng `useVietnamToday`, đừng đọc thẳng lúc vẽ.
- `SITE_URL` là địa chỉ công khai cho sitemap và thẻ chia sẻ (mặc định `http://localhost:5290`). `CONTACT_URL` (`https:` hoặc `mailto:`) là nơi nhận yêu cầu gỡ ảnh ở chân trang. Đổi một trong hai thì phải xuất lại.
- Trang quản trị là route con của `routes/admin/layout.tsx`, nơi kiểm tra đăng nhập. Action đọc form qua `runAction`, nơi khác qua `withForm`, không gọi `request.formData()`: hai hàm này giữ app trong 1 GB bộ nhớ bằng cách giới hạn từng phần của form và mỗi lúc chỉ nhận một form có ảnh. Chạy máy dev cần `DEV_ADMIN_EMAIL`, xem `README.md`.
- Khung quản trị là `AppShell`; trang mới thêm vào `SECTIONS` trong `routes/admin/layout.tsx`. Trang chờ duyệt lấy nhóm, thứ tự và mục kế tiếp từ `app/lib/review-queue.ts`; loại đề xuất mới phải có nhóm ở đó và câu `purpose` trong `review-view.ts`.
- Ghi phím, IC/GB, giá và ảnh qua `app/lib/edit.ts` hoặc `app/lib/review.ts`: ở đó dữ liệu, mốc giá, nhật ký và lệnh xuất lại trang đi cùng nhau. Nơi khác ghi dữ liệu công khai thì gọi `requestExport()` sau khi ghi xong.
- Đề xuất vào hàng chờ phải đúng schema trong `app/lib/proposals.ts`, ảnh kèm theo lưu vào `pendingImagesDir`.
- Bài viết ghi qua `app/lib/article-edit.ts`. Markdown chỉ đổi thành HTML ở `app/lib/markdown.ts`; trang đọc, xem trước và kiểm tra khi lưu dùng chung hàm đó. `[[slug]]` là thẻ phím, dựng lại ở mỗi lần xuất.
- Ảnh của bài viết nằm ở `data/article-images`, không phải `data/images`, vì ảnh của bài nháp không được ra ngoài. Ảnh đầu tiên là ảnh bìa, cột `articles.cover_image_id` không dùng tới.
- `npm run articles:import` nạp `content/*.md` thành bài nháp. Bài đã nạp một lần thì sửa trên web, sửa file không còn tác dụng.
- `npm run profiles:import` đưa `content/phim/<slug>.md` (giới thiệu, thông số kèm link nguồn, video) vào hàng chờ, không ghi thẳng vào phím. File đã nhận mà đổi nội dung thì thành đề xuất mới. Bài giới thiệu chỉ có chữ, dựng bằng `renderIntro` (bản xem trước trong quản trị là `introHtml`): link ngoài thành số nguồn gom xuống cuối, mỗi mục `##` một khối, danh sách `- **R1:** …` dưới tiêu đề "Các đợt khác nhau ra sao" thành dòng thời gian, mục "Hợp với ai" thành ô kết luận. Đổi tên các tiêu đề này thì sửa hằng số trong `app/lib/markdown.ts`.
- Hộp xem nhanh chỉ lấy `toBoardDetails`; bài giới thiệu, thông số thêm và video chỉ có ở trang riêng của phím.
- `/submit` là trang động (`/gui` cũ được Caddy chuyển hướng sang), không thêm vào `public-paths.ts`. Caddy chỉ chuyển vào app những đường dẫn trong `@app` của `Caddyfile`, nên trang động mới phải có ở đó, cả bản `.data`. Link tới nó đi qua `RouterLink` để tải cả trang. `admitSubmission` (Origin, giới hạn, Turnstile) phải chạy trước khi đọc form.
- File trong `pendingImagesDir` có thể được nhiều đề xuất dùng chung: xoá bằng `removeUnheldFiles`. `clean-up.ts` dọn file không ai giữ sau một ngày.
- `crawler/` là chương trình Python riêng, chỉ nói chuyện với app qua thư mục outbox. Kiểm tra: `uv run --no-project --python 3.13 --with-requirements crawler/requirements-dev.txt pytest crawler/tests`. Đổi prompt hoặc model thì chạy lại `crawler/compare_dates.py`. Đổi hình dạng `item.json` thì sửa cả `itemSchema` trong `app/lib/import-outbox.ts`.
- Màu keycap (`projects.colorway`) và bảng mã GMK, SA nằm ở `app/lib/keycap-colors.ts`. Thư viện bộ có sẵn của `/phoi-mau` là `seed/colorways.json`, dựng lại bằng `npm run colorways -- <keysim> <matrixzj>` (đường dẫn tới bản clone của hai repo). Dữ liệu matrixzj theo CC BY-NC-ND, keysim theo MIT: chỗ nào hiện màu cũng ghi nguồn cả hai. Màu crawler đọc được vào hàng chờ thành đề xuất `colorway`, duyệt xong mới ghi vào project. `itemSchema` không nhận khoá lạ, nên lên production thì cập nhật app trước crawler.
- `app/lib/import-outbox.ts` chỉ được ghi `review_items`, không ghi `projects`. Nó chỉ đọc outbox; mục đã xử lý được ghi trong `data/outbox-done`.
- Component chỉ import giá trị từ module không dùng `node:`; hằng số của module server thì trả qua loader.
- `npm run backup` và `npm run restore` nằm ở `app/lib/backup.ts`. Thêm thư mục dữ liệu mới thì thêm vào `IMAGE_DIRS` ở đó. `db:migrate` tự chụp database trước khi đổi; migration chỉ thêm, để bản image trước vẫn chạy được.
- `.dockerignore` chặn tất cả rồi mới cho từng mục: file mới ở gốc repo mà app cần thì phải thêm vào đó. Trang tải thứ gì từ tên miền khác thì sửa CSP trong `Caddyfile`.
- `site` là symlink tới một bản trong `site-releases/`. Container cần mount thư mục cha chứa cả hai.

<!-- ASTRYX:START -->
Astryx v0.7.19 · 174 components
CLI: run every command as `npx astryx <cmd>` (shown below as `astryx ...`).

SETUP (once, in app entry e.g. main.tsx) — without these, components render unstyled:
  import "@astryxdesign/core/reset.css";
  import "@astryxdesign/core/astryx.css";

WORKFLOW — start every page from a template, never from scratch:
1. `astryx build "<idea>"` — names the template to scaffold from and the parts it lacks.
2. `astryx template <name> <path>` — scaffold it; keep its frame, gap and padding; replace the content.
3. `astryx component <Name>` to read props before using one; `astryx template <Block>` prints a block example to read for a part it lacks. Astryx names differ from other libraries: buttons, badges, tokens and tabs take their text in `label` (Text, Heading and Link take children), booleans start with `is` or `has` (`isOpen`, `isDisabled`), and every input takes `value` and `onChange`.
Changing an existing page? Keep it: skip step 2 and add components inside its sections; read a block example when it helps.
Before you deliver a build, run `astryx doctor --built <dir>`; don't deliver it if it fails.
When asked to share a page as one file, run `astryx experimental export <page.tsx>`: the file opens anywhere and its controls work; `--reverse` gets the source back.

RULES:
- No <div> — components handle all layout and spacing.
- Read `astryx docs layout` before changing a template's frame.
- Dense data = rows (Table, List/Item), not Card-wrapped lists. Badge = counts only.
- Style with component props first, then tokens (var(--color-*|--spacing-*|--radius-*)). No raw hex/px. No StyleX/Tailwind compiler here — don't use xstyle/utility classes directly. Some templates use StyleX and need a compiler plugin; see `astryx docs styling-overview`.
- Palettes and custom colors go through the theme, never :root overrides; so does a denser or roomier app, never gap and padding changes page by page. A change to one kind of part (the sidebar, its selected item, the gaps in a form) is a theme change too, not props on one page. Run `astryx theme add <slug>` to import; in code, extend an imported theme to customize it; `theme eject <slug>` only forks source. See `astryx docs theme`.
- SELF-CHECK: re-read the file; replace any raw <div>/<span>, imported .css/@apply, or hardcoded #hex/px with the component or a token.

`astryx help` lists every command. Key ones beyond the workflow:
  search "<query>"   find any component / hook / doc / template
  discover <words>   integrations you could add
  docs <topic>       getting-started, principles, tokens, theme … (`astryx docs` lists all)
  docs cli           commands and API reference
  docs authoring     build an integration package, and every field it holds
  upgrade --from <old version> --apply   run after a dependency bump
To remove this block, run `astryx init --remove-agents`, which removes it from the agent files at the project root and in the folder you run it in; from any other file it leaves, delete everything from ASTRYX:START to ASTRYX:END.
<!-- ASTRYX:END -->
