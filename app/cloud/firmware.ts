import { OfficialHttp } from './http';
import { PEQ_KEY } from './keys';
import { requestKey, cipherSign, decrypt } from './crypto';
import { record } from '../domain/preset';
import modelTypes from './model-types.json';
export class FirmwareCatalogue {
  constructor(private http: OfficialHttp) {}
  async latest(model: string): Promise<unknown> {
    const deviceType = modelTypes[model as keyof typeof modelTypes]; if (deviceType === undefined) throw new Error('unsupported-model');
    const key = requestKey(); const query = new URLSearchParams({ deviceType: String(deviceType), lang: 'en', state: '1', cipherSign: cipherSign(PEQ_KEY, key) });
    const response = record(await this.http.request(`/ucenter-api/get-latest-firmware?${query}`)); if (response.code !== 200) throw new Error('service-unavailable'); return decrypt(key, response.data);
  }
}
