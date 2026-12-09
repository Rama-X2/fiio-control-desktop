import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { builtinPresets, loadLibrary } from '../app/domain/builtins';
import { Repository } from '../app/desktop/repository';
import { newLocalProfile, newPreset } from '../app/domain/preset';
import { defaultSettings } from '../app/domain/settings';
import { CommandDispatcher } from '../app/desktop/dispatcher';
import type { AppState } from '../app/desktop/contracts';
test('returning to unsaved local USER1 reads the active DAC curve without selecting a scene or writing a preset', async () => {
  const live = newLocalProfile(1);
  live.preamp = 12;
  live.bands[0] = {type:'lowShelf',frequency:50,gain:7.5,q:0.7,enabled:true};
  const state: AppState = {presets:[], settings:defaultSettings(), connection:'ready', model:'JadeAudio JA11', activePreset:null,
    eq:true, slot:3, globalGain:12, busy:false, account:{name:'User',status:'signed-out'}, dataMode:'test'};
  const calls: string[] = [];
  let fail = false;
  const dispatcher = new CommandDispatcher(state, new Repository('build/unused-profile-test'), async command => {
    calls.push(command.type);
    assert.equal(command.type,'device.read-active-user1');
    if (fail) throw new Error('device-timeout');
    return state.slot === 3 ? live : null;
  }, () => {});
  const load = (n:number) => dispatcher.dispatch({type:'workspace.load-profile',value:n});
  await load(2);
  assert.equal(state.workspacePreset?.preamp,0);
  assert.ok((await load(1)).ok);
  assert.equal(state.workspacePreset?.preamp,12);
  assert.deepEqual(state.workspacePreset?.bands,live.bands);
  assert.deepEqual(calls,['device.read-active-user1']);
  assert.equal(state.presets.length,0);
  await load(5);
  fail = true;
  assert.equal((await load(1)).error,'device-timeout');
  assert.equal(state.profileNumber,5);
  fail = false;
  state.slot = 0;
  await load(1);
  assert.equal(state.workspacePreset?.preamp,0);
  const reads = calls.length;
  state.slot = 3;
  const saved = newLocalProfile(1);
  saved.preamp = -5;
  state.presets.push(saved);
  await load(1);
  assert.equal(state.workspacePreset?.preamp,-5);
  assert.equal(state.globalGain,12);
  assert.equal(calls.length,reads);
});
test('switching saved PC profiles preserves active USER1, applies in order and leaves the last verified selection on failure', async () => {
  const dir = await mkdtemp(join('build/', 'switch-test-'));
  const repo = new Repository(dir);
  await repo.initialize();
  try {
    const bass = newLocalProfile(2);
    bass.preamp = -6;
    const original = newLocalProfile(1);
    original.bands[2]!.gain = -2.5;
    const state: AppState = {presets:[bass], settings:defaultSettings(), connection:'ready', model:'JadeAudio JA11',
      activePreset:null, eq:true, slot:3, busy:false, account:{name:'User',status:'signed-out'}, dataMode:'test'};
    let fail = false;
    const writes: unknown[] = [];
    const pending: number[] = [];
    const dispatcher = new CommandDispatcher(state, repo, async command => {
      if (command.type === 'device.read-active-user1') return original;
      assert.equal(command.type,'preset.apply');
      if (fail) throw new Error('readback-failed');
      writes.push(command.value);
    }, () => { if (state.applyingProfile) pending.push(state.applyingProfile); });
    const select = (n:number) => dispatcher.dispatch({type:'workspace.switch-profile',value:n});
    assert.ok((await select(5)).ok);
    const flat = state.workspacePreset!;
    assert.equal(flat.preamp,0);
    assert.ok(flat.bands.every(b => b.gain === 0));
    assert.deepEqual(writes,[flat]);
    const revision = state.workspaceRevision;
    const edited = {...flat, preamp:-4};
    const saving = dispatcher.dispatch({type:'workspace.draft',value:{revision,preset:edited,live:true}});
    const results = await Promise.all([select(2),select(1)]);
    assert.ok(results.every(result=>result.ok));
    const saved = (await repo.presets.read()).find(p=>p.id===original.id)!;
    assert.deepEqual(saved.bands,original.bands);
    assert.ok((await saving).ok);
    assert.deepEqual(writes,[flat,bass,saved]);
    const delayed = {revision,preset:{...edited,preamp:8},part:'all'};
    await dispatcher.dispatch({type:'device.preview',value:delayed});
    await dispatcher.dispatch({type:'workspace.draft',value:delayed});
    assert.equal((await repo.presets.read()).find(p=>p.id===flat.id)?.preamp,-4);
    assert.equal(state.profileNumber,1);
    assert.equal(state.activePreset,original.id);
    fail = true;
    assert.equal((await select(2)).error,'readback-failed');
    assert.equal(state.profileNumber,1);
    assert.deepEqual(pending,[5,2,1,2]);
    assert.equal(state.applyingProfile,undefined);
    assert.equal(state.unconfirmedProfile,2);
    assert.equal(state.activePreset,null);
    state.connection = 'absent';
    assert.ok((await select(2)).ok);
    assert.equal(state.workspaceLive,false);
    assert.equal(state.workspacePreset?.preamp,-6);
    assert.equal(writes.length,3);
    assert.ok((await select(5)).ok);
    assert.equal(state.workspacePreset?.preamp,-4);
  } finally { await rm(dir, {recursive:true,force:true}); }
});
test('a late profile response cannot label a newly reconnected JA11', async () => {
  const original = newLocalProfile(1);
  const target = newLocalProfile(2);
  const state: AppState = {presets:[original,target], settings:defaultSettings(), connection:'ready', model:'JadeAudio JA11',
    attachedPreset:original, workspacePreset:original, activePreset:null, slot:3, eq:true, busy:false,
    account:{name:'User',status:'signed-out'}, dataMode:'test'};
  const dispatcher = new CommandDispatcher(state,new Repository('build/unused-reconnect-test'),async command => {
    assert.equal(command.type,'preset.apply');
    state.attachedPreset = structuredClone(original);
  },()=>{});
  const reply = await dispatcher.dispatch({type:'workspace.switch-profile',value:2});
  assert.equal(reply.error,'device-not-ready');
  assert.equal(state.activePreset,null);
  assert.equal(state.unconfirmedProfile,undefined);
  assert.equal(state.applyingProfile,undefined);
  assert.equal(state.workspacePreset,original);
});
test('atomic persistence recovers last valid version and rejects mock migration', async () => {
  const dir = await mkdtemp(join('build/', 'repo-test-')); const repo = new Repository(dir); await repo.initialize();
  try { const a = newPreset(); await repo.presets.write([a]); await repo.presets.write([{ ...a, name: 'Second' }]); await writeFile(repo.presets.path, '{broken'); assert.equal((await repo.presets.read())[0]!.name, a.name); await writeFile(join(dir, 'legacy.json'), JSON.stringify({ token: 'offline_mock', name: 'User' })); assert.equal(await repo.migrate([join(dir, 'legacy.json')]), 0); } finally { await rm(dir, { recursive: true }); }
});
test('dispatcher persists offline and never claims a failed hardware apply', async () => {
  const dir = await mkdtemp(join('build/', 'dispatcher-test-')); const repo = new Repository(dir); await repo.initialize();
  const state: AppState = { presets: [], settings: defaultSettings(), connection: 'absent', model: null, activePreset: null, eq: null, busy: false, account: { name: 'User', status: 'signed-out' }, dataMode: 'test' };
  let calls = 0; const dispatcher = new CommandDispatcher(state, repo, async () => { calls++; throw new Error('write-failed'); }, () => {});
  try { const p = newPreset(); assert.equal((await dispatcher.dispatch({ type: 'preset.save', value: p })).ok, true); assert.equal((await dispatcher.dispatch({ type: 'preset.apply', value: p.id })).ok, false); assert.equal(calls, 0); state.connection = 'ready'; assert.equal((await dispatcher.dispatch({ type: 'preset.apply', value: p.id })).ok, false); assert.equal(state.activePreset, null); assert.equal(state.busy, false); assert.equal((await repo.presets.read()).length, 1); } finally { await rm(dir, { recursive: true }); }
});

test('Quick Control creates independent copies and deleting them only updates the local library', async () => {
  const dir = await mkdtemp(join('build/', 'quick-library-test-'));
  const repo = new Repository(dir);
  await repo.initialize();
  try {
    const original = newLocalProfile(2);
    original.preamp = -3;
    const state: AppState = {presets:[original], workspacePreset:original, activePreset:original.id,
      settings:defaultSettings(), connection:'ready', model:'JadeAudio JA11', eq:true, slot:3,
      globalGain:-3, busy:false, account:{name:'User',status:'signed-out'}, dataMode:'test'};
    const dispatcher = new CommandDispatcher(state,repo,async () => { throw new Error('unexpected-hardware-command'); },()=>{});
    const result = await dispatcher.dispatch({type:'preset.create',value:{...original,name:'Evening copy'}});
    assert.ok(result.ok);
    const copy = state.workspacePreset!;
    assert.notEqual(copy.id,original.id);
    assert.deepEqual(copy.bands,original.bands);
    assert.equal(state.activePreset,original.id);
    state.settings.favorites = [copy.id];
    assert.ok((await dispatcher.dispatch({type:'preset.delete',value:copy.id})).ok);
    assert.deepEqual((await repo.presets.read()).map(p=>p.id),[original.id]);
    assert.deepEqual((await repo.settings.read()).favorites,[]);
    assert.notEqual(state.workspacePreset?.id,copy.id);
    assert.equal(state.activePreset,original.id);
    assert.equal(state.globalGain,-3);
  } finally { await rm(dir,{recursive:true,force:true}); }
});

test('a queued appearance save cannot restore a cleared wallpaper', async () => {
  const dir = await mkdtemp(join('build/', 'wallpaper-test-'));
  const repo = new Repository(dir);
  await repo.initialize();
  try {
    const settings = defaultSettings();
    settings.studio.wallpaper = 'a'.repeat(64) + '.png';
    settings.quick.wallpaper = 'b'.repeat(64) + '.png';
    const state: AppState = {presets: [], settings, connection: 'absent', model: null, activePreset: null,
      eq: null, busy: false, account: {name: 'User', status: 'signed-out'}, dataMode: 'test'};
    const dispatcher = new CommandDispatcher(state, repo, async () => {}, () => {}, async () => {});
    const clear = dispatcher.dispatch({type: 'wallpaper.set', value: {target: 'studio', id: null}});
    const changeTheme = dispatcher.dispatch({type: 'settings.save', value: {...settings, locale: 'id'}});
    for (const reply of await Promise.all([clear, changeTheme])) assert.ok(reply.ok);
    const stored = await repo.settings.read();
    assert.equal(stored.studio.wallpaper, null);
    assert.equal(stored.quick.wallpaper, settings.quick.wallpaper);
    assert.equal(stored.locale, 'id');
  } finally { await rm(dir, {recursive: true, force: true}); }
});

test('clearing the Quick Control list preserves the library and playing EQ', async () => {
  const dir = await mkdtemp(join('build/', 'quick-clear-test-'));
  const repo = new Repository(dir);
  await repo.initialize();
  try {
    const personal = newLocalProfile(2);
    const factory = {...newPreset(), id: 'builtin-neutral'};
    await repo.presets.write([personal]);
    const state: AppState = {presets: [personal, factory], settings: defaultSettings(),
      connection: 'ready', model: 'JadeAudio JA11', activePreset: personal.id, eq: true,
      busy: false, account: {name: 'User', status: 'signed-out'}, dataMode: 'test'};
    const dispatcher = new CommandDispatcher(state, repo, async () => {throw new Error('unexpected-device-write');}, () => {});
    assert.ok((await dispatcher.dispatch({type: 'quick.list-visible', value: {visible: false}})).ok);
    assert.deepEqual((await repo.settings.read()).hiddenQuickPresets, [personal.id, factory.id]);
    assert.deepEqual(await repo.presets.read(), [personal]);
    assert.equal(state.activePreset, personal.id);
    assert.ok((await dispatcher.dispatch({type: 'quick.list-visible', value: {id: factory.id, visible: true}})).ok);
    assert.deepEqual((await repo.settings.read()).hiddenQuickPresets, [personal.id]);
    assert.ok((await dispatcher.dispatch({type: 'preset.delete', value: personal.id})).ok);
    assert.deepEqual((await repo.settings.read()).hiddenQuickPresets, []);
  } finally { await rm(dir, {recursive: true, force: true}); }
});

test('factory removal survives restart and restore keeps independent personal copies', async () => {
  const dir = await mkdtemp(join('build/', 'factory-library-'));
  const repo = new Repository(dir);
  await repo.initialize();
  try {
    const personal = {...newLocalProfile(3), name: 'Neutral'};
    await repo.presets.write([personal]);
    const settings = defaultSettings();
    settings.favorites = ['builtin-neutral', personal.id];
    settings.hiddenQuickPresets = ['builtin-neutral', personal.id];
    const state: AppState = {presets: loadLibrary([personal], []), settings, connection: 'ready',
      model: 'JadeAudio JA11', activePreset: personal.id, eq: true, globalGain: -3, busy: false,
      account: {name:'User',status:'signed-out'}, dataMode: 'test'};
    const dispatcher = new CommandDispatcher(state, repo, async () => {throw new Error('unexpected-device-write');}, () => {});
    assert.ok((await dispatcher.dispatch({type:'preset.delete', value:'builtin-neutral'})).ok);
    assert.deepEqual(state.settings.favorites, [personal.id]);
    assert.deepEqual(state.settings.hiddenQuickPresets, [personal.id]);
    assert.deepEqual(state.presets.filter(p => p.name === 'Neutral'), [personal]);
    assert.ok((await dispatcher.dispatch({type:'preset.remove-factory'})).ok);
    assert.deepEqual(state.presets, [personal]);
    const stored = await repo.settings.read();
    assert.deepEqual(loadLibrary(await repo.presets.read(), stored.removedFactoryPresets), [personal]);
    assert.ok((await dispatcher.dispatch({type:'preset.restore-factory'})).ok);
    assert.deepEqual(state.presets, [...builtinPresets, personal]);
    assert.deepEqual((await repo.settings.read()).removedFactoryPresets, []);
    assert.deepEqual(state.settings.hiddenQuickPresets, [personal.id]);
    assert.equal(state.activePreset, personal.id);
    assert.equal(state.globalGain, -3);
  } finally { await rm(dir, {recursive:true, force:true}); }
});
