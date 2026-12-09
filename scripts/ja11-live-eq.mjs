import { _electron as electron } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';

const executablePath=process.argv[2];
const communityPreset=process.argv[3] ?? 'KZ EDC Pro - BassCurve V2';
const app=await electron.launch({executablePath,args:[...(executablePath ? [] : ['.']),'--test-mode'],env:{...process.env,FIIO_TEST_DATA:await mkdtemp(resolve('build/qa/live-eq-'))}});
try {
  const p=app.windows().find(w=>w.url().endsWith('index.html')) ?? await app.waitForEvent('window',{predicate:w=>w.url().endsWith('index.html')});
  async function command(type,value) {
    const reply=await p.evaluate(async c=>window.desktop.invoke(c),{type,value});
    assert.ok(reply.ok,type+': '+reply.error); return reply.value;
  }
  await p.getByRole('button',{name:'Read EQ from DAC'}).first().waitFor({timeout:10000});
  const slot=await command('device.slot');
  let saved;
  const curve = data => [data.preamp,...data.bands.map(b=>[b.frequency,b.type,b.q,b.gain])];
  try {
    await command('device.select-slot',3); saved=await command('device.read-preset');
    const nav=name=>p.locator('nav').getByRole('button',{name,exact:true}).click();
    await nav('Devices');
    for(const [index,name] of ['Vocal','Classic','Bass','USER1','EQ Off','USER1'].entries()){
      const button=p.locator('.scene-panel:not(.local-profiles) .scene-bank').getByRole('button',{name,exact:true});
      await button.click();
      await p.waitForFunction(s=>document.querySelector('.scene-panel:not(.local-profiles) .scene-bank [aria-pressed="true"]')?.textContent===s,name);
      assert.equal(await command('device.slot'),index===5?3:index);
    }
    await nav('Studio'); await p.getByRole('button',{name:'Read EQ from DAC'}).click();
    const gain=saved.preamp<=-12?-11.9:Math.round((saved.preamp-.1)*10)/10;
    await p.locator('.master-fader').focus();
    await p.locator('.master-fader').press(saved.preamp<=-12?'ArrowUp':'ArrowDown');
    // Use the numeric entry as well, independently of platform range key direction.
    const number=p.locator('.master-strip input[type=number]');
    await number.fill(String(gain)); await number.press('Tab');
    const field=p.locator('.band-fields input[type=number]').first();
    const band=saved.bands[0].gain<=-12?-11.9:Math.round((saved.bands[0].gain-.1)*10)/10;
    await field.fill(String(band)); await field.press('Tab');
    let read;
    for(let i=0;i<8;i++) { read=await command('device.read-preset'); if(read.preamp===gain&&read.bands[0].gain===band) break; }
    if(read.preamp!==gain || read.bands[0].gain!==band) {
      console.error('Live edit readback', {wanted:[gain,band], actual:[read.preamp,read.bands[0].gain], editor:await field.inputValue(), notice:await p.locator('.notice').allTextContents()});
    }
    assert.equal(read.preamp,gain);assert.equal(read.bands[0].gain,band);
    const controls=p.locator('.band-fields').first();
    const hz=read.bands[0].frequency===19999?19998:Math.min(19999,read.bands[0].frequency+1);
    const q=read.bands[0].q>=127.99?127.98:Math.round((read.bands[0].q+.01)*100)/100;
    const kind=read.bands[0].type==='peak'?'lowShelf':'peak';
    await controls.locator('input').nth(1).fill(String(hz)); await controls.locator('input').nth(1).press('Tab');
    await controls.locator('input').nth(2).fill(String(q)); await controls.locator('input').nth(2).press('Tab');
    await controls.locator('select').selectOption(kind);
    for(let i=0;i<8;i++){
      read=await command('device.read-preset');
      if(read.bands[0].frequency===hz && read.bands[0].q===q && read.bands[0].type===kind) break;
    }
    assert.deepEqual([read.bands[0].frequency,read.bands[0].q,read.bands[0].type],[hz,q,kind]);
    const handle=p.locator('.plot-handle').first(), box=await handle.boundingBox();
    await p.mouse.move(box.x+box.width/2,box.y+box.height/2); await p.mouse.down();
    await p.mouse.move(box.x+box.width/2+16,box.y+box.height/2+8,{steps:5}); await p.mouse.up();
    const moved=await controls.locator('input').evaluateAll(els=>els.slice(0,2).map(e=>e.valueAsNumber));
    assert.notDeepEqual(moved,[read.bands[0].gain,read.bands[0].frequency]);
    for(let i=0;i<8;i++){
      read=await command('device.read-preset');
      if(read.bands[0].gain===moved[0]&&read.bands[0].frequency===moved[1]) break;
    }
    assert.deepEqual([read.bands[0].gain,read.bands[0].frequency],moved);
    assert.ok(await p.locator('.fader-scale').first().getByText('+6',{exact:true}).count());
    await nav('Preset library'); await p.getByRole('button',{name:'Handpicked',exact:true}).click();
    await p.getByRole('searchbox').fill('renka'); await p.getByRole('searchbox').press('Enter');
    const card=p.locator('.sound-card').filter({hasText:communityPreset}).first();
    await card.getByRole('button',{name:'Apply to device'}).click();
    const dialog=p.getByRole('dialog');
    assert.equal(await dialog.locator('select').inputValue(),'USER1');
    await dialog.getByRole('button',{name:'Cancel'}).click();
    assert.deepEqual(curve(await command('device.read-preset')),curve(read));
    await card.getByRole('button',{name:'Apply to device'}).click();
    await dialog.getByRole('button',{name:'Confirm'}).click();
    await p.locator('.console-toolbar input').waitFor();
    const applied=await command('device.read-preset');
    assert.equal(applied.preamp,Number(await number.inputValue()));
    for (const [i,b] of applied.bands.entries()) {
      const controls=p.locator('.band-fields').nth(i);
      assert.deepEqual(await controls.locator('input').evaluateAll(els=>els.map(e=>e.valueAsNumber)),[b.gain,b.frequency,b.q]);
      assert.equal(await controls.locator('select').inputValue(),b.type);
    }
    assert.equal(await command('device.slot'),3);
    console.log('PASS five physical JA11 scenes, live master/band, cloud preset cancel and verified USER1 apply.');
  } finally {
    if(saved) {
      await command('preset.apply',saved);
      assert.deepEqual(curve(await command('device.read-preset')),curve(saved));
    }
    await command('device.select-slot',slot);
    assert.equal(await command('device.slot'),slot);
    console.log('Restored original USER1 and slot',slot);
  }
} finally {await app.close();}
