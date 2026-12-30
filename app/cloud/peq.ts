import { cipherSign, decrypt, encrypt, requestKey } from './crypto';
import { PEQ_KEY } from './keys';
import { OfficialHttp } from './http';
import { record } from '../domain/preset';
const paths = { personal: '/get-peq', create: '/add-peq', update: '/update-peq', delete: '/delete-peq', community: '/get-share-peq', share: '/set-peq-isshare', search: '/search-peq', official: '/get-peq-official-list', officialSearch: '/search-peq-official' } as const;
export type PeqOperation = keyof typeof paths;
export class PeqClient {
  constructor(private http: OfficialHttp, private publicKey = PEQ_KEY) {}
  async request(operation: PeqOperation, payload: unknown): Promise<unknown> {
    if (!Object.hasOwn(paths, operation)) throw new Error('invalid-operation');
    const key = requestKey();
    const response = record(await this.http.request('/ucenter-api' + paths[operation], { method: 'POST', headers: { 'Content-Type': 'application/json', ...(operation === 'community' ? { Accept: 'application/vnd.fiio.v1+json' } : {}) }, body: JSON.stringify({ cipherSign: cipherSign(this.publicKey, key), cipherText: encrypt(key, payload) }) }));
    if (response.code !== 200) throw new Error('cloud-rejected');
    const data = decrypt(key, response.data);
    if (['create', 'update', 'delete', 'share'].includes(operation) && (!Array.isArray(data) || data.some(item => record(item).successOrNot !== true))) throw new Error('cloud-rejected');
    return data;
  }
}
