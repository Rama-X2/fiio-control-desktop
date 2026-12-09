import { _electron as electron, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';

const out = resolve('build/qa');
await mkdir(out, { recursive: true });
const profile = await mkdtemp(resolve(out, 'layout-'));
const executablePath = process.argv[2];
const app = await electron.launch({
  executablePath,
  args: [...(executablePath ? [] : ['.']), '--test-mode', '--no-physical-dac'],
  env: { ...process.env, FIIO_TEST_DATA: profile },
});
try {
  const page = app.windows().find(window => window.url().endsWith('/index.html'))
    ?? await app.waitForEvent('window', { predicate: window => window.url().endsWith('/index.html') });
  await page.locator('.shell.light .band').first().waitFor();
  // Replace the native confirmation only in this isolated QA process.
  await app.evaluate(({dialog}) => {
    globalThis.draftChoices = [];
    dialog.showMessageBox = async () => {
      globalThis.draftPrompts = (globalThis.draftPrompts ?? 0) + 1;
      return {response:globalThis.draftChoices.shift() ?? 2, checkboxChecked:false};
    };
  });
  const win = await app.browserWindow(page);
  const nav = name => page.locator('nav').getByRole('button', { name, exact: true }).click();
  async function check(label) {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const box = await page.locator('main').evaluate(main => ({
      viewport: [innerWidth, innerHeight],
      extraWidth: main.scrollWidth - main.clientWidth,
      extraHeight: main.scrollHeight - main.clientHeight,
      outerHeight: document.documentElement.scrollHeight - innerHeight,
      scrollbar: getComputedStyle(main).scrollbarWidth,
      lastControl: document.querySelector('.studio-console > .actions')?.getBoundingClientRect().bottom,
    }));
    await page.screenshot({ path: resolve(out, 'layout-' + label + '.png') });
    assert.ok(box.extraWidth <= 1 && box.outerHeight <= 1, JSON.stringify(box));
    assert.equal(box.scrollbar, 'none');
    if (box.lastControl !== undefined) assert.ok(box.lastControl <= box.viewport[1] + 1, JSON.stringify(box));
    console.log(label, JSON.stringify(box));
  }
  await win.evaluate(w => w.setContentSize(800, 580));
  await page.waitForFunction(() => innerWidth <= 810);
  await check('compact');
  async function checkSurface(surface, selector) {
    const label = surface.locator(selector).first();
    const box = await label.boundingBox();
    assert.ok(box);
    await surface.mouse.move(box.x + 2, box.y + box.height / 2);
    await surface.mouse.down();
    await surface.mouse.move(box.x + box.width - 2, box.y + box.height / 2, {steps: 8});
    await surface.mouse.up();
    await surface.keyboard.press('Control+a');
    assert.equal(await surface.evaluate(() => getSelection().toString()), '');
    assert.equal(await label.evaluate(el => el.dispatchEvent(new DragEvent('dragstart', {bubbles:true,cancelable:true}))), false);
  }
  await checkSurface(page, '.scope-pane h2');
  const name = page.locator('.studio-console input:not([type])').first();
  await name.focus();
  await name.press('Control+a');
  assert.equal(await name.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)), await name.inputValue());
  await name.press('End');
  const gainSlider = page.locator('.master-strip input[type=range]');
  const gainBefore = await gainSlider.inputValue();
  await gainSlider.press('ArrowDown');
  assert.notEqual(await gainSlider.inputValue(), gainBefore);
  await gainSlider.press('ArrowUp');
  const handle = page.locator('.plot-handle').first();
  const handleBox = await handle.boundingBox();
  const beforeDrag = await handle.getAttribute('aria-label');
  const cx = handleBox.x + handleBox.width / 2;
  const cy = handleBox.y + handleBox.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 12, cy - 8, {steps: 6});
  await page.mouse.up();
  assert.notEqual(await handle.getAttribute('aria-label'), beforeDrag);
  assert.equal(await page.evaluate(() => getSelection().toString()), '');
  const format = page.locator('.studio-console .format-select');
  const profileField = page.locator('.studio-profile select');
  const unit = page.locator('.master-strip > div');
  const choice = page.locator('.rack-header select');
  const unitBox = await unit.boundingBox();
  const choiceBox = await choice.boundingBox();
  await page.mouse.move(unitBox.x + unitBox.width - 2, unitBox.y + unitBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(choiceBox.x + 5, choiceBox.y + choiceBox.height / 2, {steps: 16});
  await page.mouse.up();
  assert.equal(await page.evaluate(() => getSelection().toString()), '');
  async function checkArrow(field) {
    const style = await field.evaluate(el => {
      const css = getComputedStyle(el);
      return { appearance: css.appearance, padding: parseFloat(css.paddingRight), image: css.backgroundImage };
    });
    assert.equal(style.appearance, 'none');
    assert.ok(style.padding >= 26 && style.image.includes('svg'), JSON.stringify(style));
  }
  await checkArrow(profileField);
  await checkArrow(format);
  await format.focus();
  await format.press('ArrowDown');
  assert.equal(await format.inputValue(), 'apo');
  await format.press('Home');
  assert.equal(await format.inputValue(), 'json');
  await page.emulateMedia({ forcedColors: 'active' });
  assert.equal(await format.evaluate(el => getComputedStyle(el).appearance), 'auto');
  await page.emulateMedia({ forcedColors: 'none' });
  const bands = page.locator('.band-number');
  assert.deepEqual(await bands.allTextContents(), ['01','02','03','04','05']);
  await page.locator('.compact-band-tabs').getByRole('button', {name:'03'}).click();
  const frequency = page.locator('.band.active').getByLabel('Hz', {exact:true});
  await frequency.fill('222');
  await page.locator('.bank-switch').getByRole('button',{name:'Next'}).click();
  assert.equal(await bands.first().innerText(), '06');
  // Nearby frequencies can share a pointer hit area. Each handle remains keyboard accessible.
  await page.locator('.plot-handle').nth(2).press('Enter');
  assert.equal(await frequency.inputValue(), '222');
  await page.getByRole('button', {name:'Add band'}).click();
  assert.equal(await bands.first().innerText(), '11');
  await page.locator('.band.active .band-remove').click();
  assert.equal(await bands.last().innerText(), '10');
  await page.locator('.plot-handle').first().click();
  assert.equal(await bands.first().innerText(), '01');
  await nav('Preset library');
  await check('library-compact');
  const main = page.locator('main');
  await main.focus();
  await page.keyboard.press('End');
  await page.waitForFunction(() => document.querySelector('main').scrollTop > 10);
  await nav('Auto-EQ');
  await check('autoeq-compact');
  await nav('Devices');
  await check('devices-compact');
  await nav('Studio');
  await win.evaluate(w => w.setContentSize(960, 700));
  await check('restored');
  await win.evaluate(w => w.setContentSize(1240, 800));
  await page.waitForFunction(() => innerWidth >= 1200);
  await check('window');
  await profileField.screenshot({ path: resolve(out, 'studio-profile-dropdown.png') });
  await format.screenshot({ path: resolve(out, 'studio-export-dropdown.png') });
  await nav('Settings');
  await checkArrow(page.locator('.language-field select'));
  await page.getByRole('button', {name: 'Dark', exact: true}).first().click();
  await page.locator('.shell:not(.light)').waitFor();
  await nav('Studio');
  await checkArrow(format);
  await check('studio-dark');
  await nav('Settings');
  await page.getByRole('button', {name: 'Light', exact: true}).first().click();
  await page.locator('.shell.light').waitFor();
  await nav('FiiO account');
  await checkArrow(page.locator('.cloud-kind'));
  await nav('Studio');
  await win.evaluate(w => w.maximize());
  assert.ok(await win.evaluate(w => w.isMaximized()));
  await check('maximized');
  await win.evaluate(w => w.setFullScreen(true));
  assert.ok(await win.evaluate(w => w.isFullScreen()));
  await check('fullscreen');
  await nav('Preset library');
  await check('library-wide');
  await nav('Devices');
  await check('devices-wide');
  await win.evaluate(w => w.setFullScreen(false));
  const opened = app.waitForEvent('window');
  await page.getByRole('button', { name: 'Quick Control', exact:true }).click();
  const quick = await opened;
  await quick.locator('.quick.light').waitFor();
  await checkSurface(quick, '.qprofiles h2');
  assert.ok(await quick.locator('main').evaluate(m => m.scrollWidth === m.clientWidth &&
    m.querySelector('.full').getBoundingClientRect().bottom <= innerHeight + 1));
  await quick.screenshot({ path: resolve(out, 'layout-flyout.png') });
  const switchFromQuick = () => quick.getByRole('button',{name:'USER2',exact:true}).click();
  const promptCount = () => app.evaluate(() => globalThis.draftPrompts ?? 0);
  assert.equal(await promptCount(),0);
  const nextChoice = value => app.evaluate((_electron, answer) => globalThis.draftChoices.push(answer),value);
  await nextChoice(2);
  await switchFromQuick();
  await expect.poll(promptCount).toBe(1);
  await nav('Studio');
  await page.getByText('Unsaved changes',{exact:true}).waitFor();
  await nextChoice(0);
  await switchFromQuick();
  await page.waitForFunction(() => document.querySelector('.studio-profile select')?.value === '2');
  assert.equal(await page.evaluate(async () => (await window.desktop.invoke({type:'state'})).state.presets.some(p=>p.bands.some(b=>b.frequency===222))),true);
  await name.fill('Saved local profile');
  await page.getByText('Saved on this PC',{exact:true}).waitFor();
  await page.getByRole('button',{name:'New preset',exact:true}).click();
  await name.fill('Discard this draft');
  await nextChoice(1);
  await page.getByRole('button',{name:'New preset',exact:true}).click();
  await page.waitForFunction(() => document.querySelector('.console-toolbar input').value !== 'Discard this draft');
  await name.fill('Keep on exit');
  await nextChoice(2);
  await app.evaluate(({app}) => app.quit());
  await expect.poll(promptCount).toBe(4);
  assert.equal(await name.inputValue(),'Keep on exit');
  await nextChoice(1);
  console.log('PASS responsive layout, preserved tab edits, cross-window cancellation, save, discard and local autosave');
} finally {
  await app.evaluate(() => { globalThis.draftChoices = [1]; }).catch(() => {});
  await app.close();
}
