import {expect, test, vi} from 'vitest';
import {clientNetwork} from './client-address.ts';

const network = (socket: string, header?: string, proxies?: string) =>
  clientNetwork(new Headers(header === undefined ? {} : {'CF-Connecting-IP': header}), socket, {TRUSTED_PROXIES: proxies});

test('mặc định không tin ai: header bị bỏ qua', () => {
  expect(network('203.0.113.9', '1.2.3.4')).toBe('203.0.113.9');
  expect(network('127.0.0.1', '1.2.3.4', '')).toBe('127.0.0.1');
  expect(network('10.0.0.6', '1.2.3.4', '10.0.0.5, 172.18.0.0/16')).toBe('10.0.0.6');
});

test('chỉ đọc header khi kết nối đến từ proxy đã khai, theo địa chỉ hoặc dải', () => {
  for (const [socket, proxies] of [['10.0.0.5', '10.0.0.5'], ['::ffff:10.0.0.5', '10.0.0.5'], ['172.18.3.4', '10.0.0.5, 172.18.0.0/16'], ['fd00::5', 'fd00::/64'], ['::1', '::1']] as const) {
    expect(network(socket, '1.2.3.4', proxies), socket).toBe('1.2.3.4');
  }
  // Proxy không gửi header hợp lệ thì tính cho chính proxy, không nhận chữ tuỳ ý làm địa chỉ.
  for (const header of [undefined, '', 'abc', '1.2.3.4, 5.6.7.8', '1.2.3.4/8']) expect(network('10.0.0.5', header, '10.0.0.5')).toBe('10.0.0.5');
});

test('mục sai trong TRUSTED_PROXIES không mở rộng thành tin tất cả', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  for (const bad of ['*', 'caddy', '10.0.0.5/', '10.0.0.5/99', '10.0.0.5/x', '/0']) expect(network('10.0.0.5', '1.2.3.4', bad), bad).toBe('10.0.0.5');
  expect(network('10.0.0.5', '1.2.3.4', 'caddy,10.0.0.5')).toBe('1.2.3.4');
  expect(log).toHaveBeenCalled();
  log.mockRestore();
});

test('IPv6 gom theo /64, mọi cách viết cùng địa chỉ ra cùng kết quả', () => {
  const same = ['2001:db8:1:2::1', '2001:DB8:1:2:ffff:ffff:ffff:ffff', '2001:0db8:0001:0002:0:0:0:9', '2001:db8:1:2::1%en0'];
  expect(new Set(same.map(address => network(address)))).toEqual(new Set(['2001:db8:1:2::/64']));
  expect(network('2001:db8:1:3::1')).toBe('2001:db8:1:3::/64');
  expect(network('::1')).toBe('0:0:0:0::/64');
  for (const address of ['::ffff:1.2.3.4', '::ffff:102:304', '0:0:0:0:0:ffff:1.2.3.4']) expect(network(address)).toBe('1.2.3.4');
});
