# vozkeebs

Trang công khai là file tĩnh trong `site/`, do app Node xuất ra. App chỉ trả lời `/admin` và `/submit`. Dữ liệu là một file SQLite và các thư mục ảnh trong `data/`.

## Chạy trên máy nhà

Cần Node 24.

```sh
npm ci
npm run db:migrate
npm run seed
DEV_ADMIN_EMAIL=ban@example.com npm run dev
```

Web ở http://localhost:5290, quản trị ở http://localhost:5290/admin. `DEV_ADMIN_EMAIL` bỏ qua đăng nhập và ghi email đó vào nhật ký; bản production thấy biến này thì không khởi động.

Xem bản tĩnh như người xem sẽ thấy, ở http://localhost:5291:

```sh
npm run build && npm run export && npm run serve:site
```

## Bản đang chạy

https://vozkeebs.net chạy trên `dcn-prod`, không phải NAS. Các bước ở phần dưới vẫn dùng được, chỉ thay `nas` bằng `dcn-prod` và `/opt/docker/vozkeebs` bằng `/opt/vozkeebs`. Những chỗ khác:

- Tunnel là `vozkeebs-prod` trên Cloudflare, container `vozkeebs-tunnel`. Nameserver của domain đặt ở Porkbun.
- Lịch sao lưu nằm ở `/etc/cron.d/vozkeebs`, nhật ký ở `/var/log/vozkeebs-backup.log`.
- Crawler chạy cùng app nhờ `COMPOSE_PROFILES=crawler` trong `.env`. Key DeepSeek ở `crawler/.env`, trạng thái và outbox ở `crawler/data`. Bản trên NAS đã dừng, đừng bật lại: hai bên sẽ cùng đọc geekhack và tốn tiền DeepSeek gấp đôi.
- Đăng nhập `/admin` là application `vozkeebs.net` trong Cloudflare Access, chỉ dùng One-time PIN. `www` được chuyển về `vozkeebs.net` bằng Redirect Rule.
- `admin@vozkeebs.net` là địa chỉ chuyển tiếp tạo ở Porkbun, dựa vào hai bản ghi MX `fwd1` và `fwd2.porkbun.com` trong DNS của Cloudflare.

## Deploy lên NAS

Các lệnh Docker dưới đây đã chạy trên máy Mac, gồm cả image cho x86_64. Những bước cần SSH vào NAS, domain hoặc Cloudflare thì chưa thử.

`compose.yaml` gồm `app`, `caddy`, và `crawler` chỉ chạy khi gọi `--profile crawler`. NAS đã có crawler riêng nên đừng bật cái này ở đó. Nếu lỡ bật, Docker từ chối vì trùng tên container `vozkeebs-crawler`.

### Lần đầu

1. Trên máy dev, commit xong thì chép mã nguồn và một bản sao lưu dữ liệu:

   ```sh
   npm run backup
   git archive HEAD | ssh nas 'mkdir -p /opt/docker/vozkeebs && tar x -C /opt/docker/vozkeebs'
   rsync -a backups/<tên bản> nas:/opt/docker/vozkeebs/backups/
   ```

2. Trên NAS, trong `/opt/docker/vozkeebs`, dùng tài khoản có uid 1000 vì app và crawler đều chạy với uid này:

   ```sh
   mkdir -p data/public backups
   cp .env.example .env && chmod 600 .env
   ```

3. Điền `.env`. `HOST_OUTBOX_DIR` đã trỏ sẵn vào outbox của crawler đang chạy; app chỉ đọc ở đó. Phần `ACCESS_*` và `TURNSTILE_*` xem hai mục bên dưới.

4. Dựng image, nạp dữ liệu rồi chạy:

   ```sh
   docker compose build
   docker compose run --rm app npm run restore -- /backups/<tên bản>
   docker compose up -d
   ```

   Khoảng 10 giây sau, `curl -I http://127.0.0.1:5291/` trả 200. Trước đó web báo đang được chuẩn bị.

5. Tạo tunnel trong Cloudflare Zero Trust, trỏ hostname của web vào `http://10.231.77.2:8080`. Lưu token thành dòng `TUNNEL_TOKEN=...` trong `.env.tunnel`, quyền 600, rồi chạy cloudflared đúng địa chỉ mà Caddy tin:

   ```sh
   docker run -d --name vozkeebs-tunnel --restart unless-stopped --network vozkeebs_edge --ip 10.231.77.3 --env-file .env.tunnel cloudflare/cloudflared:latest tunnel --no-autoupdate run
   ```

   Caddy chỉ nhận IP người xem (`CF-Connecting-IP`) từ địa chỉ này. cloudflared chạy ở chỗ khác thì web vẫn mở được, nhưng mọi người dùng chung 10 lần gửi mỗi ngày ở `/submit`.

6. Đặt lịch [sao lưu](#sao-lưu-và-khôi-phục).

### Lên bản mới

Chạy lại lệnh `git archive` ở trên. Trên NAS, đổi `VOZKEEBS_TAG` trong `.env` sang tên chưa dùng, ví dụ mã commit, rồi:

```sh
docker compose build
docker compose up -d
docker compose restart caddy
```

App tự chạy migration khi khởi động và chụp database vào `backups/before-migration/` trước khi đổi. Dòng cuối để Caddy đọc lại `Caddyfile`.

### Quay lại bản trước

Đặt `VOZKEEBS_TAG` về tên cũ rồi chạy:

```sh
docker compose up -d --no-build
```

Migration chỉ thêm, không xoá cột, nên bản cũ vẫn chạy được với database mới. `compose.yaml` và `Caddyfile` không nằm trong image; nếu chúng cũng đổi thì chép lại bằng `git archive <commit cũ>`. Cần cả database cũ thì khôi phục file trong `before-migration/`, và mọi thay đổi sau lúc đó sẽ không còn trên web.

## Sao lưu và khôi phục

Mỗi bản là một thư mục gồm database, ảnh đã duyệt, ảnh bài viết và ảnh chờ duyệt. App đang chạy vẫn sao lưu được. Lệnh giữ 14 bản mới nhất; nếu database hỏng, trống hoặc thiếu ảnh thì nó báo lỗi và không xoá bản cũ nào.

| Việc | Máy nhà | NAS |
|---|---|---|
| Sao lưu | `npm run backup` | `docker compose run --rm -T app npm run backup` |
| Khôi phục, sau khi tắt app | `npm run restore -- backups/<tên bản>` | `docker compose run --rm app npm run restore -- /backups/<tên bản>` |

Trên NAS, tắt app bằng `docker compose stop app` và bật lại bằng `docker compose up -d`.

Dữ liệu trước khi khôi phục được chuyển vào `data/before-restore/`, không bị xoá. Muốn lấy lại thì khôi phục từ chính thư mục đó; trong container nó là `/data/before-restore/<tên>`. Trỏ vào một file `.sqlite` thì chỉ database được thay.

Lịch mỗi đêm, thêm vào crontab của tài khoản uid 1000 trên NAS (chưa thử). Đặt trước lịch sao lưu 05:00 sẵn có, và cho lịch đó chép cả `/opt/docker/vozkeebs/backups`:

```
30 4 * * * cd /opt/docker/vozkeebs && docker compose run --rm -T app npm run --silent backup >> backups/backup.log 2>&1
```

- `.env` không nằm trong bản sao lưu, hãy giữ riêng một bản.
- Mục của crawler được nhập sau bản sao lưu sẽ mất khỏi hàng chờ khi khôi phục. Xoá `data/outbox-done/imported` trước khi bật lại app thì app nhập lại chúng từ outbox.
- Các bản dùng chung file ảnh bằng hard link. Chép sang ổ khác bằng `rsync` thì thêm `-H` để không nặng gấp nhiều lần.

## Quản trị

Trang quản trị nằm ở `/admin`. Cloudflare Access hỏi đăng nhập ở ngoài, và app tự kiểm tra lại token của Access ở mọi request, nên gọi thẳng vào app trong mạng nhà cũng không vào được.

### Tạo Access application

Cần có domain đã đưa vào Cloudflare. Các bước này chưa thử trên Cloudflare thật, và tên mục trên dashboard có thể thay đổi theo thời gian.

1. Mở Cloudflare Zero Trust. Lần đầu sẽ được hỏi tên team; địa chỉ team là `<tên team>.cloudflareaccess.com`.
2. Trong phần cài đặt đăng nhập, bật **One-time PIN** để người được mời đăng nhập bằng mã gửi qua email.
3. Vào **Access > Applications**, thêm một application loại **Self-hosted**:
   - Hostname là domain của web, path là `admin`. Access chặn cả `/admin` và mọi đường dẫn bên dưới.
   - Thêm hostname thứ hai trong cùng application: cùng domain, path là `admin.data`. Nút ở hàng chờ gửi tới đường dẫn này; nếu Access không phủ nó thì request không có token và app trả 403.
   - Session duration: 24 giờ.
   - Cách đăng nhập: chỉ chọn One-time PIN.
4. Thêm một policy với action **Allow**, phần Include chọn **Emails** rồi điền email từng người được mời. Đừng chọn Everyone: khi đó ai có email cũng vào được.
5. Lưu, mở lại application và chép **Application Audience (AUD) Tag**.
6. Đặt ba biến trong `.env` rồi chạy `docker compose up -d`:

| Biến | Giá trị |
|---|---|
| `ACCESS_TEAM_DOMAIN` | `<tên team>.cloudflareaccess.com` |
| `ACCESS_AUD` | AUD Tag ở bước 5 |
| `SITE_URL` | Địa chỉ web, ví dụ `https://vozkeebs.example` |

Thiếu hoặc sai một trong hai biến `ACCESS_*` thì `/admin` trả 403 cho tất cả mọi người. Thiếu `SITE_URL` thì Compose không chạy.

Kiểm tra sau khi làm xong:

- Mở `/admin` trong cửa sổ ẩn danh phải ra trang đăng nhập của Cloudflare.
- Trên NAS, `curl -I http://127.0.0.1:5291/admin` phải trả 403.
- Đăng nhập rồi bấm "Từ chối" một mục ở hàng chờ. Báo lỗi 403 thì xem lại path `admin.data`.

### Thêm hoặc bớt admin

Sửa danh sách email trong policy ở bước 4, không phải khởi động lại app. Khi bớt người, thu hồi luôn phiên của họ trong Zero Trust. Token đã cấp vẫn dùng được cho tới khi hết hạn nếu người đó gọi thẳng được vào app, nên đừng đặt session duration quá dài.

## Form gửi ảnh và báo giá

Form ở `/submit` do app trả lời, không nằm trong bản tĩnh. Trên máy dev không cần đặt gì: app dùng key thử của Turnstile. Muốn nhận giá bằng VND thì nhập tỷ giá ở `/admin/ty-gia`.

Production cần các biến dưới đây, cùng `SITE_URL`. Thiếu một biến bắt buộc hoặc dùng key thử thì `/submit` báo tạm ngừng nhận, phần còn lại của web vẫn chạy; lý do có trong log.

| Biến | Giá trị |
|---|---|
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Tạo widget trong mục Turnstile trên Cloudflare, chế độ Managed, hostname là domain của web |
| `IP_HASH_KEY` | Ít nhất 32 ký tự, tạo bằng `openssl rand -hex 32`. Dùng để băm IP khi đếm 10 lần gửi mỗi ngày. Đổi khoá thì số lần đã đếm trong ngày tính lại từ đầu |

App chỉ đọc IP người gửi từ header `CF-Connecting-IP` khi kết nối đến từ `TRUSTED_PROXIES`. `compose.yaml` đã đặt biến này là địa chỉ của Caddy, còn Caddy xoá header đó nếu request không đến từ cloudflared. Đừng khai cả dải mạng: máy nào trong dải cũng tự viết được header để né giới hạn.

Ảnh chờ duyệt nằm ở `data/pending-images`. App tự xoá ảnh quá 60 ngày chưa duyệt và IP đã băm sau 7 ngày.

### Khi có người yêu cầu gỡ ảnh

Gỡ ảnh ở trang sửa trong `/admin`, khoảng 10 giây sau ảnh biến mất khỏi web. File ảnh được cache một năm, nên cần xoá thêm cache của URL `/anh/...` đó trong Cloudflare (Purge cache, chưa thử). Muốn xoá hẳn thì xoá file trong `data/images` hoặc `data/article-images`; các bản sao lưu còn giữ ảnh thêm tối đa 14 bản.

## Crawler IC/GB

`crawler/` đọc board 70 và 132 của geekhack 3 giờ một lần, nhờ DeepSeek soạn nháp rồi ghi từng mục vào `outbox/`. App nhập outbox vào hàng chờ khi khởi động và sau đó 5 phút một lần; nhập tay bằng `npm run outbox:import`. Không có gì lên web khi chưa được duyệt.

Crawler chạy trong container `vozkeebs-crawler` trên `dcn-prod`, thư mục `/opt/vozkeebs/crawler`. Trạng thái và outbox nằm trong `data/` của thư mục đó. Xoá `data/state.sqlite` thì crawler đọc lại mọi topic từ đầu.

| Việc | Lệnh, chạy trên `dcn-prod` trong `/opt/vozkeebs` |
|---|---|
| Xem nhật ký | `docker logs --tail 50 vozkeebs-crawler` |
| Dừng hẳn | `docker compose stop crawler` |
| Chạy lại | `docker compose up -d crawler` |
| Chạy ngay một lượt | `docker exec vozkeebs-crawler python crawl.py --once` |

Mã của crawler được cập nhật cùng app, xem [Lên bản mới](#lên-bản-mới).

Key DeepSeek nằm trong `.env` cạnh `compose.yaml`, quyền 600, một dòng `DEEPSEEK_API_KEY=...`. Model và số lần gọi tối đa mỗi lượt đặt trong `compose.yaml`.

### Lấy dữ liệu của crawler về máy dev

```sh
./scripts/pull-outbox.sh
```

Lệnh này không xoá gì trên server và chạy lại không tạo mục trùng. Crawler tự xoá mục quá 90 ngày, nên mục không được kéo về trước đó sẽ mất.

Bản trên server không cần lệnh này: app ở đó tự đọc outbox qua `HOST_OUTBOX_DIR`.

### Khi hàng chờ cảnh báo

- Thất bại nhiều lần hoặc quá lâu không chạy được: xem nhật ký của container.
- geekhack trả về 0 topic: thử mở board trên trình duyệt. Nếu vẫn xem được thì trang đã đổi cấu trúc, sửa `crawler/geekhack.py`.
- DeepSeek lỗi `HTTP 402` là hết tiền, `HTTP 401` là sai key. Sửa xong crawler tự đọc lại các mục còn thiếu.
- Mục lỗi khi nhập có một file cùng tên trong `data/outbox-done/failed`, bên trong ghi lý do. Xoá file đó thì app nhập lại mục; chuyển nó sang `data/outbox-done/imported` thì app bỏ hẳn mục.
