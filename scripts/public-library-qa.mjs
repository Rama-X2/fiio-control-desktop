import assert from 'node:assert/strict';
import { mkdtemp, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { _electron as electron } from '@playwright/test';

await mkdir('build/qa', {recursive:true});
const profile = await mkdtemp(resolve('build/qa/public-'));
const executablePath = process.argv[2];
const withDac = process.argv.includes('--with-dac');
const app = await electron.launch({ executablePath,
  args: [...(executablePath ? [] : ['.']), '--test-mode', ...(withDac ? [] : ['--no-physical-dac'])],
  env: {...process.env, FIIO_TEST_DATA:profile} });
try {
  const page = app.windows().find(w => w.url().endsWith('index.html')) ??
    await app.waitForEvent('window',{predicate:w=>w.url().endsWith('index.html')});
  const online = page.getByRole('button',{name:'FiiO online'});
  await online.waitFor({timeout:20000});
  await page.locator('nav').getByRole('button',{name:'Preset library'}).click();
  await page.getByRole('button',{name:'Handpicked',exact:true}).click();
  await page.locator('.sound-card').first().waitFor();
  console.log('Live public feed:',await page.locator('.sound-card').count());
  // Exercise the same model scoping sent by a connected JA11 even on a USB-free test machine.
  const scoped = await page.evaluate(async () => {
    const load = async (operation,search) => {
      const reply = await window.desktop.invoke({type:'cloud.list',value:{operation,search,model:'JadeAudio JA11',page:1}});
      if (!reply.ok) throw new Error(reply.error);
      return (Array.isArray(reply.value) ? reply.value : reply.value.records).length;
    };
    return {feed:await load('community',''),renka:await load('search','renka')};
  });
  console.log('Live service with JA11 filter:',scoped);
  if (withDac) {
    const filter = page.getByRole('combobox',{name:'Devices'});
    await filter.waitFor();
    assert.equal(await filter.inputValue(),'false');
    await filter.selectOption({label:'JadeAudio JA11'});
    await page.getByRole('searchbox').fill('renka');
    await page.getByRole('searchbox').press('Enter');
    await page.locator('.sound-card').filter({hasText:/Renka-X2/i}).first().waitFor();
    console.log('Live JA11 search:',await page.locator('.sound-card').count());
    await filter.selectOption({label:'All devices'});
  }
  await page.getByRole('button',{name:'Local library',exact:true}).click();
  await page.getByRole('searchbox').fill('renka');
  await page.getByRole('button',{name:'Search Handpicked'}).click();
  const result = page.locator('.sound-card').filter({hasText:/Renka-X2/i}).first();
  await result.waitFor();
  const count = await page.locator('.sound-card').count();
  assert.ok(count > 0);
  console.log('Live all-device search:',count,await result.locator('h3').innerText());
  const search = page.getByRole('searchbox');
  await search.fill('zzqa-no-such-preset-984101');
  await search.press('Enter');
  await page.getByText('No matching presets.').waitFor();
  await search.fill('renka');
  await search.press('Enter');
  await result.waitFor();
  await app.evaluate(async ({session}) => {
    await session.defaultSession.setProxy({proxyRules:'127.0.0.1:1'});
    await session.defaultSession.closeAllConnections();
  });
  await page.getByRole('button',{name:'FiiO service unreachable'}).waitFor({timeout:22000});
  await page.getByText('Showing the saved copy.').waitFor();
  assert.equal(await page.locator('.sound-card').count(),count);
  await search.fill('zzqa-never-cached-855123');
  await search.press('Enter');
  await page.getByText('This page has not been saved for offline use.').waitFor();
  await search.fill('renka');
  await search.press('Enter');
  await result.waitFor();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  const conditions = {latency:0,downloadThroughput:-1,uploadThroughput:-1};
  await cdp.send('Network.emulateNetworkConditions',{...conditions,offline:true});
  await page.getByRole('button',{name:'Network offline'}).waitFor({timeout:4000});
  await app.evaluate(async ({session}) => { await session.defaultSession.setProxy({mode:'system'}); await session.defaultSession.closeAllConnections(); });
  // Exercise a complete background refresh interval while the renderer is still offline.
  await new Promise(resolve => setTimeout(resolve, 12500));
  assert.equal(await page.getByRole('button',{name:'Network offline'}).count(), 1);
  await cdp.send('Network.emulateNetworkConditions',{...conditions,offline:false});
  await cdp.detach();
  await online.waitFor({timeout:22000});
  await result.waitFor();
  await page.locator('nav').getByRole('button',{name:'Devices'}).click();
  await page.screenshot({path:'build/qa/public-catalogue.png'});
  await page.getByPlaceholder('Search devices').fill('KA17');
  const image = page.locator('.device-art').first();
  await image.scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelector('.device-art')?.naturalWidth > 0);
  assert.match(await image.getAttribute('src'), /product-ka17/);
  await page.getByRole('button',{name:'Check firmware catalogue'}).click();
  await page.getByText(/Catalogue version \d/).waitFor();
  const opened = app.waitForEvent('window');
  await page.getByRole('button',{name:'Quick Control',exact:true}).click();
  const quick = await opened;
  await quick.getByRole('button',{name:'Choose a preset'}).click();
  const name = withDac ? 'Bass Boost (+3dB)' : 'Gentle bass';
  await quick.getByRole('dialog',{name:'Choose a preset'}).getByRole('button').filter({hasText:name}).click();
  await quick.screenshot({path:'build/qa/public-quick.png'});
  await quick.getByRole('button',{name:'Edit in Studio'}).click();
  await page.waitForFunction(value=>document.querySelector('.console-toolbar input')?.value === value,name);
  console.log('PASS automatic service loss, offline event, cached search, recovery, artwork, firmware version and compact editor handoff');
} finally { await app.close(); }
