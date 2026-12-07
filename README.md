# vozkeebs

## Quản trị

Trang quản trị nằm ở `/admin`. Cloudflare Access hỏi đăng nhập ở ngoài, và app tự kiểm tra lại token của Access ở mọi request, nên gọi thẳng vào app trong mạng nhà cũng không vào được.

### Trên máy dev

```sh
DEV_ADMIN_EMAIL=ban@example.com npm run dev
```

Biến này bỏ qua đăng nhập và ghi email đó vào nhật ký. `npm start` thấy nó thì không khởi động.

### Tạo Access application

Cần có domain đã đưa vào Cloudflare. Tên mục trên dashboard có thể thay đổi theo thời gian.

1. Mở Cloudflare Zero Trust. Lần đầu sẽ được hỏi tên team; địa chỉ team là `<tên team>.cloudflareaccess.com`.
2. Trong phần cài đặt đăng nhập, bật **One-time PIN** để người được mời đăng nhập bằng mã gửi qua email.
3. Vào **Access > Applications**, thêm một application loại **Self-hosted**:
   - Hostname là domain của web, path là `admin`. Access chặn cả `/admin` và mọi đường dẫn bên dưới.
   - Session duration: 24 giờ.
   - Cách đăng nhập: chỉ chọn One-time PIN.
4. Thêm một policy với action **Allow**, phần Include chọn **Emails** rồi điền email từng người được mời. Đừng chọn Everyone: khi đó ai có email cũng vào được.
5. Lưu, mở lại application và chép **Application Audience (AUD) Tag**.
6. Đặt ba biến cho app rồi khởi động lại:

| Biến | Giá trị |
|---|---|
| `ACCESS_TEAM_DOMAIN` | `<tên team>.cloudflareaccess.com` |
| `ACCESS_AUD` | AUD Tag ở bước 5 |
| `SITE_URL` | Địa chỉ web, ví dụ `https://vozkeebs.example` |

Thiếu hoặc sai một trong hai biến `ACCESS_*` thì `/admin` trả 403 cho tất cả mọi người. Thiếu `SITE_URL` thì xem được nhưng không lưu được.

Kiểm tra sau khi làm xong:

- Mở `/admin` trong cửa sổ ẩn danh phải ra trang đăng nhập của Cloudflare.
- Từ một máy có quyền gọi thẳng vào app, `curl -i http://<địa chỉ app>:5290/admin` phải trả 403.

### Thêm hoặc bớt admin

Sửa danh sách email trong policy ở bước 4, không phải khởi động lại app. Khi bớt người, thu hồi luôn phiên của họ trong Zero Trust. Token đã cấp vẫn dùng được cho tới khi hết hạn nếu người đó gọi thẳng được vào app, nên đừng đặt session duration quá dài.

## Form gửi ảnh và báo giá

Form ở `/gui` do app trả lời, không nằm trong bản tĩnh, nên Caddy phải chuyển `/gui` và `/gui.data` vào app. Trên máy dev không cần đặt gì: app dùng key thử của Turnstile. Muốn nhận giá bằng VND thì nhập tỷ giá ở `/admin/ty-gia`.

Production cần các biến dưới đây, cùng `SITE_URL`. Thiếu một biến bắt buộc hoặc dùng key thử thì `/gui` báo tạm ngừng nhận, phần còn lại của web vẫn chạy; lý do có trong log.

| Biến | Giá trị |
|---|---|
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Tạo widget trong mục Turnstile trên Cloudflare, chế độ Managed, hostname là domain của web |
| `IP_HASH_KEY` | Ít nhất 32 ký tự, tạo bằng `openssl rand -hex 32`. Dùng để băm IP khi đếm 10 lần gửi mỗi ngày. Đổi khoá thì số lần đã đếm trong ngày tính lại từ đầu |
| `TRUSTED_PROXIES` | Địa chỉ của Caddy theo phía app nhìn thấy, ví dụ `172.18.0.5`. Nhiều mục cách nhau bằng dấu phẩy, nhận cả dải như `172.18.0.0/16`. Mặc định trống |

Request đi qua Cloudflare Tunnel, Caddy rồi mới tới app, nên app chỉ thấy địa chỉ của Caddy. IP người gửi nằm trong header `CF-Connecting-IP`, và app chỉ đọc header này khi kết nối đến từ `TRUSTED_PROXIES`.

- Để trống `TRUSTED_PROXIES` thì mọi người dùng chung 10 lần gửi mỗi ngày.
- Đừng khai cả mạng nhà: máy nào trong dải đó cũng tự viết được header để né giới hạn.
- Caddy chuyển nguyên header nó nhận được. Nếu có đường vào Caddy mà không qua tunnel, hãy cho Caddy xoá header trên đường đó:

```
@khong_qua_tunnel not remote_ip <địa chỉ của cloudflared>
request_header @khong_qua_tunnel -CF-Connecting-IP
```

Ảnh chờ duyệt nằm ở `data/pending-images`. App tự xoá ảnh quá 60 ngày chưa duyệt và IP đã băm sau 7 ngày.
