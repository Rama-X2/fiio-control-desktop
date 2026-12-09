import test from 'node:test';
import assert from 'node:assert/strict';
import { applyJa11 } from '../app/hardware/ja11';
import { ja11 } from '../app/hardware/registry';
import type { DeviceSession } from '../app/hardware/session';
import { newPreset } from '../app/domain/preset';
import { encodeBand, encodeGain } from '../app/hardware/protocols/hid';

function fixture(slot: number, failAt?: number) {
  const preset=newPreset(); preset.bands=preset.bands.slice(0,5);
  const values=[...preset.bands.map((b,i)=>encodeBand(i,b)),encodeGain(0)];
  const running = new Map<number, Uint8Array>();
  const writes:number[]=[];
  const device = { entry:ja11, execute:(op:Parameters<DeviceSession['execute']>[0])=>op(async (cmd,bytes,mode)=>{
    if(cmd===0x16) { if(mode==='write') slot=bytes![0]!; return Uint8Array.of(slot); }
    const i=cmd===0x17?5:bytes![0]!;
    if(mode==='write') {
      writes.push(i);
      if(i!==failAt) { values[i]=bytes!.slice(); running.set(i, bytes!.slice()); }
      return new Uint8Array();
    }
    return values[i]!.slice();
  })} as unknown as DeviceSession;
  return {device,values,preset,writes,running,slot:()=>slot};
}
test('explicit Apply replays five bands then master gain after reconnect even with identical USER1 readback',async()=>{
  const f=fixture(3);
  f.preset.preamp=12;
  await applyJa11(f.device,f.preset);
  f.running.clear(); // Emulate retained settings and a lost runtime filter bank.
  f.writes.length=0;
  await applyJa11(f.device,f.preset);
  assert.deepEqual(f.writes,[0,1,2,3,4,5]);
  assert.deepEqual([...f.running.values()],f.values);
  assert.equal(f.slot(),3);
});
test('JA11 changes only the edited register in USER1 and verifies its value',async()=>{
  const f=fixture(3); f.preset.preamp=-1.2;
  await applyJa11(f.device,f.preset,5);
  assert.deepEqual(f.writes,[5]); assert.deepEqual(f.values[5],encodeGain(-1.2));
  await applyJa11(f.device,f.preset,5); assert.deepEqual(f.writes,[5]);
});
test('JA11 rejects incompatible presets before writing or selecting USER1',async()=>{
  const f=fixture(1); f.preset.bands.pop();
  await assert.rejects(applyJa11(f.device,f.preset),/unsupported-band-layout/);
  assert.equal(f.slot(),1); assert.deepEqual(f.writes,[]);
});
test('applying from Bypass activates USER1 and writes every field',async()=>{
  const f=fixture(4);
  await applyJa11(f.device,f.preset);
  assert.deepEqual(f.writes,[0,1,2,3,4,5]);
  assert.equal(f.slot(),3);
});
test('coalesced live previews keep unchanged fields out of the write queue',async()=>{
  const f=fixture(3);
  f.preset.bands[1]!.gain=-5.5;
  f.preset.bands[4]!.gain=5;
  await applyJa11(f.device,f.preset,'all');
  assert.deepEqual(f.writes,[1,4]);
});
test('JA11 restores USER1 and the previous slot after an unconfirmed field',async()=>{
  const f=fixture(0,1); const originals=f.values.map(b=>b.slice());
  f.preset.bands[0]!.gain=3; f.preset.bands[1]!.gain=-2;
  await assert.rejects(applyJa11(f.device,f.preset),/readback-failed/);
  assert.deepEqual(f.values,originals); assert.equal(f.slot(),0);
});
