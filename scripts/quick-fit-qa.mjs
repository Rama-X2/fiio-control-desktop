import { _electron as electron } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';

const executablePath = process.argv[2];
const out = resolve('build/qa');
await mkdir(out, {recursive:true});
const app = await electron.launch({
  executablePath, args:[...(executablePath ? [] : ['.']), '--test-mode'],
  env:{...process.env, FIIO_TEST_DATA:await mkdtemp(resolve(out,'quick-fit-'))},
});
try {
  const page = app.windows().find(p=>p.url().endsWith('index.html')) ??
    await app.waitForEvent('window',{predicate:p=>p.url().endsWith('index.html')});
  const command = async (type,value) => {
    const reply = await page.evaluate(c=>window.desktop.invoke(c),{type,value});
    assert.ok(reply.ok, type+' '+reply.error);
    return reply.value;
  };
  await page.locator('nav').getByRole('button',{name:'Auto-EQ'}).click();
  await page.locator('.auto-controls select').first().selectOption('4');
  await page.locator('.auto-controls select').last().selectOption('2');
  await page.getByRole('button',{name:'Fit locally'}).click();
  await page.locator('.fit-filters fieldset').first().waitFor();
  assert.equal(await page.locator('.fit-filters fieldset').count(),5);
  assert.equal(await page.locator('.trace-key span').count(),4);
  await page.locator('.auto-graph button').click({timeout:7000});
  await page.waitForFunction(()=>document.querySelectorAll('.trace-key span').length===5);
  const studio = await app.browserWindow(page);
  await studio.evaluate(w=>w.maximize());
  await page.screenshot({path:resolve(out,'auto-eq-214.png')});
  const filter=page.locator('.fit-filters fieldset').first();
  await filter.locator('input[type=number]').first().fill('-1.5');
  await filter.locator('input[type=number]').first().press('Tab');
  await page.getByText('Edited response',{exact:false}).first().waitFor();
  const file={name:'measurement.csv',mimeType:'text/csv',buffer:Buffer.from('Frequency,Level\n25,1.2\n200,2.3\n1000,1.2\n19000,0.3')};
  await page.locator('input[type=file]').first().setInputFiles(file);
  await page.getByRole('button',{name:'Fit locally'}).click();
  await page.locator('.fit-filters').waitFor();
  await page.locator('.fit-summary button').first().click();
  await page.waitForFunction(async()=> {
    const {state}=await window.desktop.invoke({type:'state'});
    return state.presets.some(p=>p.name.startsWith('Imported measurement /') && p.bands.length===5);
  });
  console.log('PASS catalogue and imported curve fit, editable bands, save, five plotted traces');

  const curve = p=>[p.preamp,...p.bands.map(b=>[b.type,b.frequency,b.gain,b.q])];
  const originalSlot=await command('device.slot');
  let saved;
  try {
    await command('device.select-slot',3);
    saved=await command('device.read-preset');
    await page.locator('.auto-controls select').first().selectOption('4');
    await page.getByRole('button',{name:'Fit locally'}).click();
    await page.locator('.fit-summary').waitFor();
    const expectedBands=await page.locator('.fit-filters fieldset').evaluateAll(els=>els.map(el=>{
      const [gain,frequency,q]=Array.from(el.querySelectorAll('input[type=number]'),n=>n.valueAsNumber);
      return [el.querySelector('select').value,frequency,gain,q];
    }));
    await page.locator('.fit-summary').getByRole('button',{name:'Apply to device'}).click();
    await page.locator('.apply-dialog').getByRole('button',{name:'Confirm'}).click();
    await page.locator('.master-strip input[type=number]').waitFor();
    const fitted=await command('device.read-preset');
    assert.deepEqual(curve(fitted),[Number(await page.locator('.master-strip input[type=number]').inputValue()),...expectedBands]);
    console.log('PASS fitted filters applied to USER1 and compared with independent readback');
    const opened=app.waitForEvent('window');
    await page.getByRole('button',{name:'Quick Control',exact:true}).click();
    const q=await opened;
    await q.locator('.qslots button[aria-pressed=true]').waitFor();
    await q.getByRole('button',{name:'Choose a preset'}).click();
    assert.equal(await q.locator('.qoptions button').filter({hasText:/10 bands/}).count(),0);
    const picker=q.getByRole('dialog',{name:'Choose a preset'});
    await picker.getByRole('searchbox').fill('Bass Boost');
    await picker.getByRole('button',{name:/Bass Boost \(\+3dB\)/i}).click();
    const target = await page.evaluate(async()=>(await window.desktop.invoke({type:'state'})).state.presets.find(p=>p.name==='Bass Boost (+3dB)'));
    const apply=q.getByRole('button',{name:'Apply to USER1',exact:true});
    await apply.click();
    await q.locator('.apply-dialog').getByRole('button',{name:'Cancel'}).click();
    assert.deepEqual(curve(await command('device.read-preset')),curve(fitted));
    await apply.click();
    await q.locator('.apply-dialog').getByRole('button',{name:'Confirm'}).click();
    await q.waitForFunction(()=>document.querySelector('.qstatus')?.textContent.includes('Applied to device'));
    assert.deepEqual(curve(await command('device.read-preset')),curve(target));
    assert.equal(await command('device.slot'),3);
    assert.ok(await q.locator('.qfooter').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1));
    await q.screenshot({path:resolve(out,'quick-control-214.png')});
    await q.getByRole('button',{name:'Decrease preamp'}).click();
    await q.waitForFunction(g=>document.querySelector('.qgain output')?.textContent.trim()===g+' dB',target.preamp-1);
    assert.equal((await command('device.read-preset')).preamp,target.preamp-1);
    await q.getByRole('button',{name:'Vocal',exact:true}).click();
    await q.waitForFunction(()=>document.querySelector('.qslots [aria-pressed=true]')?.textContent==='Vocal');
    assert.equal(await command('device.slot'),0);
    console.log('PASS quick picker, confirmed USER1 hardware readback, preamp, scene and visible footer');
  } finally {
    if(saved){await command('preset.apply',saved);assert.deepEqual(curve(await command('device.read-preset')),curve(saved));}
    await command('device.select-slot',originalSlot);
    assert.equal(await command('device.slot'),originalSlot);
    console.log('Restored USER1 and scene',originalSlot);
  }
} finally {await app.close();}
