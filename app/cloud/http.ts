export const ORIGIN = 'https://fiiocontrol.fiio.com';
export type Fetcher = typeof fetch;
export class OfficialHttp {
  constructor(private fetcher: Fetcher = fetch, private timeout = 10000) {}
  async request(path: string, init: RequestInit = {}): Promise<unknown> {
    if (!/^\/(usersystem-api|ucenter-api|fasthub)\//.test(path) || path.includes('..') || path.includes('\\')) throw new Error('invalid-endpoint');
    let response: Response;
    try { response = await this.fetcher(ORIGIN + path, { ...init, redirect: 'error', signal: AbortSignal.timeout(this.timeout) }); } catch { throw new Error('network-unavailable'); }
    if (response.status === 401 || response.status === 403) throw new Error('auth-required');
    if (!response.ok) throw new Error('service-unavailable');
    const text = await response.text(); if (text.length > 16000000) throw new Error('response-too-large');
    try { return JSON.parse(text); } catch { return text; }
  }
}
