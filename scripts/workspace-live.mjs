import { _electron as electron } from '@playwright/test';
import { mkdir,mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
await mkdir('build/qa',{recursive:true});
const profile=await mkdtemp(resolve('build/qa/workspace-'));
const executablePath=process.argv[2];
const app=await electron.launch({executablePath,args:[...(executablePath?[]:['.']),'--test-mode'],env:{...process.env,FIIO_TEST_DATA:profile}});
try {
  const page=app.windows().find(w=>w.url().endsWith('index.html')) ?? await app.waitForEvent('window',{predicate:w=>w.url().endsWith('index.html')});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.getByRole('heading',{name:'Studio',exact:true}).waitFor();
  await page.getByRole('button',{name:'FiiO online'}).waitFor({timeout:15000});
  const state=await page.evaluate(async()=>(await window.desktop.invoke({type:'state'})).state);
  if(state.model==='JadeAudio JA11') {
    await page.waitForFunction(()=>document.querySelector('.console-toolbar input')?.value==='JadeAudio JA11' && document.querySelectorAll('.plot-handle').length===5);
    await page.locator('nav').getByRole('button',{name:'Devices'}).click();
    await page.locator('.scene-panel:not(.local-profiles) .scene-bank button[aria-pressed="true"]').waitFor({timeout:8000});
    console.log('Physical JA11 current slot:',await page.locator('.scene-panel:not(.local-profiles) .scene-bank button[aria-pressed="true"]').innerText());
    await page.screenshot({path:'build/qa/workspace-device.png'});
    await page.locator('nav').getByRole('button',{name:'Studio'}).click();
  }
  const handle=page.locator('.plot-handle').first();
  const box=await handle.boundingBox(); const gain=page.locator('.band input[type=number]').first();
  const before=await gain.inputValue();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2); await page.mouse.down(); await page.mouse.move(box.x+box.width/2+28,box.y+box.height/2+18,{steps:5}); await page.mouse.up(); assert.notEqual(await gain.inputValue(),before);
  await page.getByRole('button',{name:'Revert edits'}).click();assert.equal(await gain.inputValue(),before);
  await page.screenshot({path:'build/qa/workspace-studio.png'});
  await page.locator('nav').getByRole('button',{name:'Preset library'}).click();
  assert.equal(await page.locator('.sound-card').count(),12);
  await page.getByRole('button',{name:'Official',exact:true}).click();
  await page.locator('.sound-card,.empty').first().waitFor({timeout:45000});
  const official = await page.evaluate(async () => {
    const { state } = await window.desktop.invoke({ type: 'state' });
    return window.desktop.invoke({ type: 'cloud.list', value: {
      operation: 'official', page: 1, model: state.model, cached: true,
    } });
  });
  assert.ok(official.ok && Array.isArray(official.value?.records));
  assert.equal(await page.locator('.sound-card').count(), official.value.records.length);
  console.log('Official records returned:', official.value.totalRows);
  await page.getByRole('button',{name:'Handpicked'}).click();
  await page.locator('.sound-card .mini').first().waitFor({timeout:30000});
  await page.getByRole('searchbox').fill('renka');await page.getByRole('searchbox').press('Enter');
  await page.locator('.sound-card').filter({hasText:/Renka-X2/i}).locator('.mini').first().waitFor({timeout:45000});
  console.log('Handpicked search:',await page.locator('.sound-head').first().innerText());
  await page.screenshot({path:'build/qa/workspace-handpicked.png'});
  await page.locator('nav').getByRole('button',{name:'Auto-EQ'}).click();
  await page.getByText('4544 Measurements / 4578 Targets').waitFor();
  const selects=page.locator('.auto-controls select');
  await selects.nth(0).selectOption('4');await selects.nth(1).selectOption('2');
  await page.getByRole('button',{name:'Fit locally'}).click();
  await page.locator('.fit-summary').waitFor({timeout:30000});
  assert.equal(await page.locator('.trace-key span').count(),4);
  await page.screenshot({path:'build/qa/workspace-autoeq.png'});
  await page.getByRole('button',{name:'Open in editor'}).click();assert.equal(await page.locator('.band').count(),5);
  assert.equal(await page.getByText('The operation could not be completed.').count(),0);assert.deepEqual(errors,[]);console.log('PASS Studio drag/revert, legacy library, public search, offline fitting and editor transfer');
} finally { await app.close(); }
