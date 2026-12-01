export function normalizeSecret(value: string): string {
  return value.replace(/\s/g, '').toUpperCase().replace(/=+$/, '');
}

export function validateSecret(value: string): string | null {
  const secret = normalizeSecret(value);
  if (!secret) return '请输入密钥或先识别二维码';
  if (!/^[A-Z2-7]+$/.test(secret) || ![0, 2, 4, 5, 7].includes(secret.length % 8)) {
    return '请输入有效的 Base32 密钥（字母 A–Z、数字 2–7）';
  }
  return null;
}

export interface ParsedOTP {
  name: string;
  issuer: string;
  secret: string;
  notice?: string;
}

export function parseOTP(value: string): ParsedOTP {
  let url: URL;
  try { url = new URL(value); } catch { throw new Error('二维码不是有效的认证链接'); }
  if (url.protocol === 'otpauth-migration:') return parseMigration(url);
  if (url.protocol !== 'otpauth:' || url.hostname !== 'totp') {
    throw new Error('仅支持基于时间的 TOTP 二维码');
  }
  if ((url.searchParams.get('algorithm') || 'SHA1').toUpperCase() !== 'SHA1'
    || Number(url.searchParams.get('digits') || 6) !== 6
    || Number(url.searchParams.get('period') || 30) !== 30) {
    throw new Error('当前仅支持 SHA1、6 位、30 秒的 TOTP');
  }
  const secret = normalizeSecret(url.searchParams.get('secret') || '');
  const error = validateSecret(secret);
  if (error) throw new Error(error);
  let label: string;
  try { label = decodeURIComponent(url.pathname.replace(/^\//, '')); }
  catch { throw new Error('二维码中的账户名称编码无效'); }
  const separator = label.indexOf(':');
  return {
    secret,
    name: separator < 0 ? label : label.slice(separator + 1),
    issuer: url.searchParams.get('issuer') || (separator < 0 ? '' : label.slice(0, separator)),
  };
}

// Decode length-delimited protobuf fields with varint lengths, including long labels.
function parseMigration(url: URL): ParsedOTP {
  try {
    const bytes = Uint8Array.from(atob(url.searchParams.get('data') || ''), c => c.charCodeAt(0));
    function fields(data: Uint8Array): Map<number, (number | Uint8Array)[]> {
      let offset = 0;
      const result = new Map<number, (number | Uint8Array)[]>();
      const read = () => {
        let value = 0;
        for (let shift = 0; shift < 49; shift += 7) {
          if (offset >= data.length) throw new Error();
          const byte = data[offset++];
          value += (byte & 127) * 2 ** shift;
          if (!(byte & 128)) return value;
        }
        throw new Error();
      };
      while (offset < data.length) {
        const tag = read();
        const wire = tag & 7;
        if (!(tag >> 3)) throw new Error();
        let value: number | Uint8Array;
        if (wire === 0) value = read();
        else if (wire === 2) {
          const length = read();
          if (offset + length > data.length) throw new Error();
          value = data.slice(offset, offset + length);
          offset += length;
        } else throw new Error();
        const key = tag >> 3;
        result.set(key, [...(result.get(key) || []), value]);
      }
      return result;
    }
    const payload = fields(bytes);
    const entries = payload.get(1) || [];
    if (!entries.length || !(entries[0] instanceof Uint8Array)) throw new Error();
    const entry = fields(entries[0]);
    // Google migration enums: SHA1=1, six digits=1, TOTP=2.
    if ((entry.get(4)?.[0] ?? 1) !== 1 || (entry.get(5)?.[0] ?? 1) !== 1
      || (entry.get(6)?.[0] ?? 2) !== 2) {
      throw new Error('当前仅支持 SHA1、6 位、30 秒的 TOTP');
    }
    const raw = entry.get(1)?.[0];
    if (!(raw instanceof Uint8Array) || !raw.length) throw new Error();
    let secret = '', buffer = 0, bits = 0;
    for (const byte of raw) {
      buffer = (buffer << 8) | byte;
      bits += 8;
      while (bits >= 5) { bits -= 5; secret += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[(buffer >>> bits) & 31]; }
    }
    if (bits) secret += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[(buffer << (5 - bits)) & 31];
    const text = (key: number) => {
      const value = entry.get(key)?.[0];
      return value instanceof Uint8Array ? new TextDecoder().decode(value) : '';
    };
    return { secret, name: text(2), issuer: text(3),
      notice: entries.length > 1 ? `检测到 ${entries.length} 个账户，本次仅添加第一个；其他账户请分别添加。` : undefined };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('当前仅支持')) throw error;
    throw new Error('无法解析 Google Authenticator 迁移二维码');
  }
}
