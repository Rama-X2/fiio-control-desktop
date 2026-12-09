import { _electron as electron } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';

const executablePath=process.argv[2];
const app=await electron.launch({executablePath,args:[...(executablePath ? [] : ['.']),'--test-mode'],env:{...process.env,FIIO_TEST_DATA:await mkdtemp(resolve('build/qa/official-controls-'))}});
try {
  const studio=app.windows().find(w=>w.url().endsWith('index.html')) ?? await app.waitForEvent('window',{predicate:w=>w.url().endsWith('index.html')});
  await studio.locator('nav').getByRole('button',{name:'Devices'}).click();
  await studio.getByRole('button',{name:'Read EQ from DAC'}).waitFor({timeout:10000});
  const opened=app.waitForEvent('window');
  await studio.getByRole('button',{name:'FiiO Web controls'}).click();
  const web=await opened;
  await web.waitForURL('https://fiiocontrol.fiio.com/**',{timeout:30000});
  await web.waitForFunction(()=>document.body.innerText.trim().length>20);
  assert.equal(await web.evaluate(()=>typeof window.desktop),'undefined');
  assert.equal(await web.evaluate(()=>typeof window.require),'undefined');
  const getState=()=>studio.evaluate(async()=>(await window.desktop.invoke({type:'state'})).state);
  assert.equal((await getState()).connection,'absent');
  // Select the JA11 from the actual chooser entries using the native menu model.
  await app.evaluate(({Menu})=>{
    const popup=Menu.prototype.popup;
    Menu.prototype.popup=function(options){
      const dac=this.items.find(item=>item.label==='JadeAudio JA11');
      Menu.prototype.popup=popup;
      if(!dac) throw new Error('JA11 missing in official device chooser');
      dac.click(); options.callback();
    };
  });
  const connect=web.getByRole('button',{name:/connect device/i});
  if (!await connect.count()) console.log('Official welcome controls:',await web.locator('button').allTextContents());
  await connect.click({timeout:12000});
  const usb=web.getByText('USB',{exact:true});
  await usb.waitFor(); await usb.click();
  await web.getByRole('button',{name:'Connect',exact:true}).last().click();
  try {
    await web.getByText('JadeAudio JA11',{exact:true}).first().waitFor({timeout:14000});
  } catch (error) {
    console.log('Connection view:',web.url(),(await web.locator('body').innerText()).slice(-1600));
    throw error;
  }
  await web.waitForURL(/equalizer|configuration|other/,{timeout:25000});
  console.log('Official connected view:', new URL(web.url()).pathname);
  await (await app.browserWindow(web)).evaluate(win=>win.close());
  await studio.getByRole('button',{name:'Read EQ from DAC'}).waitFor({timeout:12000});
  assert.equal((await getState()).model,'JadeAudio JA11');
  console.log('PASS official site, isolated renderer, native JA11 chooser and Studio reconnection.');
}finally{await app.close()}
