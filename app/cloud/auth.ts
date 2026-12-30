import { record, label, finite } from '../domain/preset';
import { OfficialHttp } from './http';
import { cipherSign, decrypt, requestKey } from './crypto';
import { AUTH_KEY } from './keys';
import type { AuthVault } from './vault';
const CLIENT = { client_id: 'ELP6WFJ6Q0VXV6J3', client_secret: '63ZEP47VJEFCBPMXQJD3X1ZHLMM44AAK' };
interface Session { accessToken: string; refreshToken: string; expiresAt: number; userId: string; name: string }
export class AuthService {
  private session: Session | null = null; private client: { token: string; expiresAt: number } | null = null;
  private captchaToken = ''; private smsToken = ''; private status = 'signed-out';
  constructor(private http: OfficialHttp, private vault: AuthVault) {}
  get identity() { return { name: this.session?.name ?? 'User', status: this.status }; }
  get accountId(): string | null { return this.session?.userId ?? null; }
  async initialize(): Promise<void> {
    const stored = await this.vault.read();
    try { const v = record(stored); this.session = { accessToken: label(v.accessToken, 20000), refreshToken: typeof v.refreshToken === 'string' ? v.refreshToken : '', expiresAt: finite(v.expiresAt, 0, Number.MAX_SAFE_INTEGER), userId: label(v.userId, 100), name: label(v.name) }; this.status = this.session.expiresAt > Date.now() ? 'cached-session-offline' : 'reauthentication-required'; } catch { this.session = null; this.status = 'signed-out'; }
  }
  private async grant(body: Record<string, string>, bearer?: string): Promise<Record<string, unknown>> {
    const value = record(await this.http.request('/usersystem-api/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) }, body: new URLSearchParams({ ...CLIENT, ...body }).toString() }));
    if (typeof value.access_token !== 'string' || !value.access_token) throw new Error('auth-required'); return value;
  }
  private async clientToken(): Promise<string> {
    if (!this.client || this.client.expiresAt <= Date.now()) { const token = await this.grant({ grant_type: 'client_credentials' }); this.client = { token: label(token.access_token, 20000), expiresAt: Date.now() + finite(token.expires_in, 1, 31536000) * 1000 }; }
    return this.client.token;
  }
  async captcha(): Promise<{ image: string }> {
    const bearer = await this.clientToken(); const response = record(await this.http.request('/usersystem-api/api/portal/captcha/pic', { method: 'POST', headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' }, body: '{}' })); const result = record(response.result);
    const raw = label(result.basePic, 1000000); const image = raw.startsWith('data:') ? raw : `data:image/png;base64,${raw}`;
    if (!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(image)) throw new Error('invalid-captcha');
    this.captchaToken = label(result.token, 10000); return { image };
  }
  async sendSms(input: unknown): Promise<void> { const v = record(input); if (!this.captchaToken) throw new Error('captcha-required'); const bearer = await this.clientToken(); const response = record(await this.http.request('/usersystem-api/api/portal/captcha/mobile/login', { method: 'POST', headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: label(v.phone, 40), picCaptcha: label(v.captcha, 20), picToken: this.captchaToken }) })); if (response.success !== true) throw new Error('captcha-rejected'); this.smsToken = label(record(response.result).token, 10000); }
  async login(input: unknown): Promise<void> {
    const v = record(input); const bearer = await this.clientToken(); let body: Record<string, string>;
    if (v.mode === 'mobile') { if (!this.smsToken) throw new Error('captcha-required'); body = { grant_type: 'mobile', phone: label(v.username, 40), captcha: label(v.captcha, 20), captchaToken: this.smsToken }; }
    else { if (!this.captchaToken) throw new Error('captcha-required'); body = { grant_type: 'password', username: label(v.username, 200), password: label(v.password, 1000), picCaptcha: label(v.captcha, 20), captchaToken: this.captchaToken }; }
    try {
      const token = await this.grant(body, bearer); const accessToken = label(token.access_token, 20000); const user = await this.userInfo(accessToken);
      const next = { accessToken, refreshToken: typeof token.refresh_token === 'string' ? token.refresh_token : '', expiresAt: Date.now() + finite(token.expires_in, 1, 31536000) * 1000, userId: String(user.userId), name: label(user.userName) };
      if (!next.userId || next.userId === 'undefined') throw new Error('invalid-user'); await this.vault.write(next); this.session = next; this.status = 'authenticated-online';
    } finally { this.captchaToken = ''; this.smsToken = ''; }
  }
  private async userInfo(token: string): Promise<Record<string, unknown>> { const key = requestKey(); const response = await this.http.request(`/usersystem-api/api/portal/user/user_info?cipherSign=${encodeURIComponent(cipherSign(AUTH_KEY, key))}`, { headers: { Authorization: `Bearer ${token}` } }); return record(decrypt(key, response)); }
  async verify(): Promise<void> {
    if (!this.session || this.session.expiresAt <= Date.now()) { this.status = this.session ? 'reauthentication-required' : 'signed-out'; throw new Error('auth-required'); }
    try { const user = await this.userInfo(this.session.accessToken); if (String(user.userId) !== this.session.userId) throw new Error('auth-required'); this.status = 'authenticated-online'; }
    catch (error) { this.status = error instanceof Error && error.message === 'auth-required' ? 'reauthentication-required' : 'cached-session-offline'; throw error; }
  }
  async logout(): Promise<void> { await this.vault.clear(); this.session = null; this.client = null; this.status = 'signed-out'; this.captchaToken = ''; this.smsToken = ''; }
}
