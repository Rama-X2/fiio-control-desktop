"""Capture a public official optimizer fixture, with no account or hardware access."""
import json, pathlib, requests
body = {
    'measurement': {'id': 4}, 'target': {'id': 2}, 'fs': 48000,
    'parametric_eq': True, 'graphic_eq': False, 'fixed_band_eq': False, 'convolution_eq': False,
    'sound_signature': None, 'bass_boost_gain': 0, 'treble_boost_gain': 0,
    'max_gain': 12, 'max_slope': 18, 'tilt': 0, 'window_size': .08,
    'treble_window_size': 2, 'treble_gain_k': 1, 'treble_f_lower': 6000, 'treble_f_upper': 8000,
    'preamp': 0,
    'parametric_eq_config': {
        'optimizer': {'min_f': 20, 'max_f': 20000, 'max_time': .5, 'min_change_rate': None, 'min_std': None},
        'filters': [{'type': 'PEAKING', 'fc': None, 'q': None, 'gain': None, 'min_fc': 20, 'max_fc': 20000, 'min_q': .25, 'max_q': 8, 'min_gain': -12, 'max_gain': 12} for _ in range(10)]
    },
    'response': {'base64fp16': False, 'fr_f_step': 1.02, 'fr_fields': ['frequency', 'raw', 'target', 'equalization', 'error']}
}
url = 'https://fiiocontrol.fiio.com/fasthub/auto-eq/equalize'
response = requests.post(url, json=body, timeout=60)
if not response.ok: print(response.text[:1200])
response.raise_for_status()
output = pathlib.Path(__file__).resolve().parents[1] / 'tests/fixtures/official-optimizer.json'
output.write_text(json.dumps({'source': url, 'request': body, 'response': response.json()}, ensure_ascii=True), encoding='utf-8')
print('Saved official optimizer fixture:', list(response.json()))
