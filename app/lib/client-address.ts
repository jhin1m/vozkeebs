import {BlockList, isIP, isIPv4} from 'node:net';
import {createContext, type RouterContext, RouterContextProvider} from 'react-router';

type Env = Record<string, string | undefined>;

// server.ts nạp file này trực tiếp, còn route dùng bản đã đóng gói trong build/, nên hai bên phải lấy chung một context qua globalThis.
const KEY = Symbol.for('vozkeebs.socket-address');
const shared = globalThis as {[KEY]?: RouterContext<string>};
/** Địa chỉ ở đầu kia của kết nối vào app. Không có giá trị mặc định, để quên truyền thì lỗi chứ không gộp mọi người làm một. */
export const socketAddressContext = shared[KEY] ??= createContext<string>();
export const withSocketAddress = (address: string | undefined) => new RouterContextProvider(new Map([[socketAddressContext, address ?? '']]));

/** Tám nhóm của một địa chỉ IPv6, viết gọn thế nào cũng ra cùng kết quả. */
const ipv6Groups = (address: string) => {
  const [head = '', tail] = new URL(`http://[${address.split('%')[0]}]`).hostname.slice(1, -1).split('::');
  const [left, right] = [head, tail ?? ''].map(part => (part ? part.split(':') : [])) as [string[], string[]];
  return [...left, ...Array<string>(8 - left.length - right.length).fill('0'), ...right];
};

/** Node ghi địa chỉ IPv4 là `::ffff:1.2.3.4` khi cổng nghe cả IPv6. */
const unmapped = (address: string) => {
  if (isIP(address) !== 6) return address;
  const groups = ipv6Groups(address);
  if (groups.slice(0, 5).some(group => group !== '0') || groups[5] !== 'ffff') return address;
  return groups.slice(6).flatMap(group => [parseInt(group, 16) >> 8, parseInt(group, 16) & 255]).join('.');
};

const isTrustedProxy = (address: string, list: string | undefined) => {
  if (!isIP(address)) return false;
  const trusted = new BlockList();
  for (const entry of list?.split(',').map(part => part.trim()).filter(Boolean) ?? []) {
    const [net = '', prefix] = entry.split('/');
    try {
      const family = isIPv4(net) ? 'ipv4' : 'ipv6';
      if (prefix === undefined) trusted.addAddress(net, family);
      else trusted.addSubnet(net, /^\d+$/.test(prefix) ? Number(prefix) : NaN, family);
    } catch {
      console.error(`TRUSTED_PROXIES có mục không đọc được: ${entry}`);
    }
  }
  return trusted.check(address, isIPv4(address) ? 'ipv4' : 'ipv6');
};

/**
 * Mạng của người gửi: một địa chỉ IPv4, hoặc dải /64 của IPv6 vì một nhà thường được cấp cả dải.
 * Ai cũng tự viết được header, nên chỉ đọc `CF-Connecting-IP` khi kết nối đến từ proxy trong `TRUSTED_PROXIES`.
 */
export const clientNetwork = (headers: Headers, socketAddress: string, env: Env = process.env) => {
  const socket = unmapped(socketAddress);
  const forwarded = isTrustedProxy(socket, env.TRUSTED_PROXIES) ? headers.get('CF-Connecting-IP')?.trim() : undefined;
  const address = forwarded && isIP(forwarded) ? unmapped(forwarded) : socket;
  return isIP(address) === 6 ? `${ipv6Groups(address).slice(0, 4).join(':')}::/64` : address;
};
