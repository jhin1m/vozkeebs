/** Lỗi do người dùng nhập hoặc do dữ liệu đã đổi; câu chữ hiện thẳng ra màn hình. */
export class UserError extends Error {
  readonly status: number;
  readonly fields: Record<string, string>;

  constructor(message: string, {status = 400, fields = {}}: {status?: number; fields?: Record<string, string>} = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}
