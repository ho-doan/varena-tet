const accountsKey = 'songbai52_accounts_v1';
const sessionKey = 'songbai52_session_v1';

interface Account {
  name: string;
  salt: string;
  verifier: string;
}

export const accountId = (name: string) => name.trim().normalize('NFC').toLowerCase();

function accounts(): Account[] {
  const list = JSON.parse(localStorage.getItem(accountsKey) ?? '[]');
  if (!Array.isArray(list)) throw new Error('Không đọc được tài khoản trên trình duyệt này.');
  return list;
}

// The first account inherits the original browser profile and match history.
export function playerKey(key: string, account: string) {
  const owner = accounts()[0];
  return owner?.name === account ? key : key + ':' + account;
}

export function restoreAccount() {
  try {
    const name = localStorage.getItem(sessionKey);
    return name && accounts().some(a => a.name === name) ? name : null;
  } catch {
    return null;
  }
}

export function signOut() {
  localStorage.removeItem(sessionKey);
}

async function passwordVerifier(password: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 600000,
  }, key, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

export async function authenticate(name: string, password: string, register: boolean) {
  const id = accountId(name);
  if (!crypto.subtle) throw new Error('Hãy mở game qua HTTPS hoặc localhost để dùng tài khoản.');
  if (!id || id.length > 20) throw new Error('Nhập tên tài khoản từ 1 đến 20 ký tự.');
  if (password.length < 6) throw new Error('Mật khẩu cần ít nhất 6 ký tự.');
  if (register) {
    const salt = crypto.randomUUID();
    const verifier = await passwordVerifier(password, salt);
    const list = accounts();
    if (list.some(a => a.name === id)) throw new Error('Tên này đã được đăng ký trên trình duyệt này.');
    localStorage.setItem(accountsKey, JSON.stringify([...list, { name: id, salt, verifier }]));
  } else {
    const existing = accounts().find(a => a.name === id);
    if (!existing || await passwordVerifier(password, existing.salt) !== existing.verifier) {
      throw new Error('Tên tài khoản hoặc mật khẩu chưa đúng.');
    }
  }
  localStorage.setItem(sessionKey, id);
  return id;
}
