import { openOfficialControls } from './official-window';
import { accentText } from '../domain/settings';
import modelTypes from '../cloud/model-types.json';
import { ja11 } from '../hardware/registry';
import { canApplyPreset } from '../hardware/compatible';
import { app, net, BrowserWindow, ipcMain, session, dialog, Tray, Menu, nativeImage, screen, safeStorage, globalShortcut, shell } from 'electron';
import { join, dirname, extname } from 'node:path';
import { existsSync, mkdirSync, accessSync, constants as fsConstants } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { Repository } from './repository';
import { CommandDispatcher } from './dispatcher';
import type { AppState, Command } from './contracts';
import { record, finite, validatePreset, newPreset } from '../domain/preset';
import { standardTuning, neutralShape } from '../domain/optimizer';
import { CurveRepository, runOptimizer } from './curves';
import { exportPreset, importPreset, type PresetFormat } from '../domain/formats';
import { AuthVault } from '../cloud/vault';
import { AuthService } from '../cloud/auth';
import { OfficialHttp } from '../cloud/http';
import { PeqClient, type PeqOperation } from '../cloud/peq';
import { SyncService } from '../cloud/sync';
import { fromOfficial, toOfficial } from '../cloud/preset-map';
import { registerHotkeys } from '../domain/hotkeys';
import { en, id, type TextKey } from '../ui/locales';
import { loadLibrary } from '../domain/builtins';
import { FirmwareCatalogue } from '../cloud/firmware';
import { AtomicJson } from './repository';
const windows = new Map<string, BrowserWindow>();
if (process.argv.includes('--test-mode') && process.env.FIIO_TEST_DATA) app.setPath('userData', process.env.FIIO_TEST_DATA);
else if (existsSync(join(dirname(app.getPath('exe')), 'portable.json'))) {
  const portableData = join(dirname(app.getPath('exe')), 'data');
  try { mkdirSync(portableData, { recursive: true }); accessSync(portableData, fsConstants.W_OK); app.setPath('userData', portableData); } catch { /* read-only portable location uses the standard user profile */ }
}
let host: BrowserWindow; let tray: Tray; let dispatcher: CommandDispatcher; let state: AppState; let exiting = false;
let nextId = 0; const requests = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
let osdTimer: ReturnType<typeof setTimeout> | undefined;
const text = (key: TextKey) => (state.settings.locale === 'id' ? id : en)[key];
const uiFile = join(__dirname, 'ui/index.html');
const hostFile = join(__dirname, 'ui/hardware.html');
const icon = join(app.getAppPath(), 'assets/app_icon.ico');
const broadcast = () => { for (const window of windows.values()) if (!window.isDestroyed()) window.webContents.send('state', state); };
function secure(window: BrowserWindow): void {
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.webContents.on('will-attach-webview', event => event.preventDefault());
}
function placeQuickControl(panel: BrowserWindow, area: Electron.Rectangle) {
  const width = Math.min(448, area.width);
  const desiredHeight = state.connection !== 'ready' ? 424 : state.model === ja11.model ? 530 : 498;
  const height = Math.min(desiredHeight, area.height - 16);
  panel.setBounds({width, height, x: area.x + Math.max(0, area.width - width - 16), y: area.y + Math.max(0, area.height - height - 16)});
}
async function openWindow(view: string): Promise<BrowserWindow> {
  const existing = windows.get(view); if (existing && !existing.isDestroyed()) { if (view === 'osd') existing.showInactive(); else { if (view === 'quick') placeQuickControl(existing, screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea); existing.show(); existing.focus(); } return existing; }
  const quick = view === 'quick', osd = view === 'osd';
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const appearance = quick && !state.settings.followStudio ? state.settings.quick : state.settings.studio;
  const window = new BrowserWindow({ width: osd ? 380 : quick ? Math.min(428, area.width) : Math.min(1240, area.width), height: osd ? 110 : quick ? Math.min(410, area.height - 16) : Math.min(840, area.height), minWidth: osd ? 380 : quick ? Math.min(360, area.width) : Math.min(800, area.width), minHeight: osd ? 110 : quick ? Math.min(210, area.height - 16) : Math.min(580, area.height), show: false, title: 'FiiO Control', ...(!quick && !osd && process.platform==='win32' ? {titleBarStyle:'hidden' as const, titleBarOverlay:{color:appearance.accent,symbolColor:accentText(appearance.accent),height:44}} : {}), backgroundColor: appearance.theme === 'light' && !osd ? '#f6f6f8' : '#17181d', icon, autoHideMenuBar: true, frame: !quick && !osd, resizable: !quick && !osd, skipTaskbar: quick || osd, focusable: !osd, alwaysOnTop: osd, webPreferences: { preload: join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, additionalArguments: [`--view=${view}`] } });
  windows.set(view, window); secure(window);
  if (quick) window.on('hide', () => window.webContents.send('quick-hidden'));
  window.on('close', event => { if (!exiting) { event.preventDefault(); window.hide(); } });
  await window.loadFile(uiFile);
  if (quick) placeQuickControl(window, screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea);
  else if (osd) { const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea; window.setPosition(Math.max(area.x, area.x + area.width - window.getBounds().width - 16), Math.max(area.y, area.y + area.height - window.getBounds().height - 16)); }
  if (osd) { window.setIgnoreMouseEvents(true); window.showInactive(); } else window.show(); return window;
}
async function showOsd(message: string) {
  state.osd = message;
  state.osdSequence = (state.osdSequence ?? 0) + 1;
  const sequence = state.osdSequence;
  clearTimeout(osdTimer);
  const osd = await openWindow('osd');
  if (sequence !== state.osdSequence || osd.isDestroyed()) return;
  osd.webContents.send('state', state);
  osdTimer = setTimeout(() => { if (!osd.isDestroyed()) osd.hide(); }, 2200);
}
let draftOwner: Electron.WebContents | undefined;
let awaitingDraft: { id: number; finish: (allow: boolean) => void } | undefined;
function checkDraft(destination?: unknown): Promise<boolean> {
  if (!draftOwner || draftOwner.isDestroyed()) return Promise.resolve(true);
  if (awaitingDraft) return Promise.resolve(false);
  const id = ++nextId;
  return new Promise(resolve => {
    awaitingDraft = { id, finish: resolve };
    draftOwner!.send('check-draft', id, destination);
  });
}
function replacesDraft(type: string, value: unknown) {
  if (['workspace.switch-profile','workspace.load-profile','workspace.load','preset.create','preset.apply','preset.next','preset.previous'].includes(type) || /^favorite\.[1-9]$/.test(type)) return true;
  if (type === 'preset.delete') return value === state.workspacePreset?.id;
  if (type === 'preset.remove-factory') return state.workspacePreset?.id.startsWith('builtin-');
  if (type === 'window.edit-preset') return value !== state.workspacePreset?.id;
  return state.model === ja11.model && (type === 'device.select-slot' && value !== 4 || type === 'eq.toggle' && !state.eq || type === 'dac.gain-up' || type === 'dac.gain-down');
}
async function dispatch(command: unknown) {
  if (command && typeof command === 'object' && 'type' in command) {
    const value = 'value' in command ? command.value : undefined;
    const destination = command.type === 'preset.apply' ? (typeof value === 'string' ? state.presets.find(p=>p.id===value) : value) : undefined;
    if (replacesDraft(String(command.type),value) && !await checkDraft(destination)) return {ok:false, error:'draft-cancelled',state};
  }
  const reply = await dispatcher.dispatch(command); if (!reply.ok) return reply; const c = record(command);
  if (c.type === 'settings.save' && process.platform === 'win32') {
    const accent = state.settings.studio.accent;
    windows.get('studio')?.setTitleBarOverlay({ color: accent, symbolColor: accentText(accent), height: 44 });
  }
  if (['preset.create', 'preset.save', 'preset.delete', 'preset.remove-factory', 'preset.restore-factory', 'device.simulator', 'device.disconnect'].includes(String(c.type))) refreshIntegration();
  if (reply.ok && (c.type === 'preset.apply' || c.type === 'preset.next' || c.type === 'preset.previous' || /^favorite\./.test(String(c.type)) || c.type === 'eq.toggle' || String(c.type).startsWith('dac.'))) {
    const message = c.type === 'eq.toggle' ? `${text('eq')}: ${text(state.eq ? 'on' : 'off')}` : String(c.type).startsWith('dac.') ? `${text('preamp')}: ${state.globalGain ?? 0} dB` : state.presets.find(p => p.id === state.activePreset)?.name ?? (typeof c.value === 'object' && c.value && 'name' in c.value ? String(c.value.name) : text('apply'));
    await showOsd(message);
  }
  return reply;
}
function refreshIntegration(): void {
  state.hotkeyConflicts = registerHotkeys(globalShortcut, state.settings.hotkeys, command => { void dispatch({ type: command }); });
  if (!process.argv.includes('--test-mode')) app.setLoginItemSettings({ openAtLogin: state.settings.startup, path: app.getPath('exe'), args: ['--startup'] });
  refreshTray();
}
function refreshTray(): void {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: text('studio'), click: () => { void dispatch({ type: 'window.studio' }); } }, { label: text('quick'), click: () => { void dispatch({ type: 'window.quick' }); } },
    { label: text('presets'), enabled: state.connection === 'ready', submenu: state.presets.filter(p=>canApplyPreset(p,state.model)).slice(0,30).map(p => ({ label: p.name, click: () => { void dispatch({ type: 'preset.apply', value: p.id }); } })) },
    { type: 'separator' }, { label: text('startup'), type: 'checkbox', checked: state.settings.startup, click: item => { void dispatch({ type: 'settings.save', value: { ...state.settings, startup: item.checked } }); } },
    { label: text('startMinimized'), type: 'checkbox', checked: state.settings.startMinimized, click: item => { void dispatch({ type: 'settings.save', value: { ...state.settings, startMinimized: item.checked } }); } },
    { label: text('createShortcuts'), click: () => { void dispatch({ type: 'shortcuts.create' }); } }, { type: 'separator' }, { label: text('exit'), click: () => app.quit() },
  ]));
}
async function hardware(command: Command): Promise<unknown> {
  if (!host || host.isDestroyed()) throw new Error('hardware-unavailable');
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { requests.delete(id); reject(new Error('hardware-timeout')); }, 30000);
    requests.set(id, { resolve, reject, timer }); host.webContents.send('hardware-command', id, command);
  });
}
async function dataDirectory(): Promise<{ directory: string; mode: string }> {
  if (process.env.FIIO_TEST_DATA && process.argv.includes('--test-mode')) return { directory: process.env.FIIO_TEST_DATA, mode: 'test' };
  const executableDirectory = dirname(app.getPath('exe'));
  if (existsSync(join(executableDirectory, 'portable.json'))) {
    const directory = join(executableDirectory, 'data');
    try { await mkdir(directory, { recursive: true }); await writeFile(join(directory, '.writable'), '1'); return { directory, mode: 'portable' }; } catch { /* show actual fallback in Settings */ }
    return { directory: app.getPath('userData'), mode: 'portable-fallback' };
  }
  return { directory: app.getPath('userData'), mode: 'installed' };
}
const desktopFetch: typeof fetch = (url, init) => net.fetch(url instanceof URL ? url.href : url, { ...init, cache: 'no-store' });
const healthClient = new PeqClient(new OfficialHttp(desktopFetch, 4000));
let networkProbe: Promise<void> | undefined;
let probeGeneration = 0;
let rendererOffline = false;
function publishNetwork(status: AppState['network']) {
  if (state.network !== status) { state.network = status; broadcast(); }
}
function offline() {
  probeGeneration++;
  networkProbe = undefined;
  publishNetwork('offline');
}
function refreshNetwork(): Promise<void> {
  if (rendererOffline || !net.isOnline()) { offline(); return Promise.resolve(); }
  if (networkProbe) return networkProbe;
  const generation = ++probeGeneration;
  networkProbe = (async () => {
    try {
      const page = record(await healthClient.request('community', { pageNumber: 1, pageSize: 1, totalRow: -1 }));
      if (generation === probeGeneration) publishNetwork(Array.isArray(page.records) ? 'online' : 'unreachable');
    } catch {
      if (generation === probeGeneration) publishNetwork(net.isOnline() ? 'unreachable' : 'offline');
    } finally {
      if (generation === probeGeneration) networkProbe = undefined;
    }
  })();
  return networkProbe;
}
async function start(): Promise<void> {
  const data = await dataDirectory(); const repository = new Repository(data.directory); await repository.initialize();
  const settings = await repository.settings.read();
  state = { workspacePreset:newPreset(), workspaceRevision:0, profileNumber:1, presets: loadLibrary(await repository.presets.read(), settings.removedFactoryPresets), settings, connection: 'absent', model: null, activePreset: null, eq: null, busy: false, account: { name: 'User', status: 'signed-out' }, dataMode: data.mode };
  const http = new OfficialHttp(desktopFetch);
  const vault = new AuthVault(join(data.directory, 'session.dpapi'), { available: () => safeStorage.isAsyncEncryptionAvailable(), encrypt: value => safeStorage.encryptStringAsync(value), decrypt: async value => (await safeStorage.decryptStringAsync(value)).result });
  const auth = new AuthService(http, vault); await auth.initialize(); state.account = auth.identity;
  const curves = new CurveRepository(app.isPackaged ? join(process.resourcesPath, 'curves') : join(app.getAppPath(), 'resources/curves'), data.directory);
  const clients = new Map<string, SyncService>();
  const sync = () => { const account = auth.accountId ?? 'public'; if (!clients.has(account)) clients.set(account, new SyncService(data.directory, account, new PeqClient(http))); return clients.get(account)!; };
  dispatcher = new CommandDispatcher(state, repository, hardware, broadcast, async command => {
    switch (command.type) {
      case 'firmware.check': { if (typeof command.value !== 'string') throw new Error('invalid-model'); const cache = new AtomicJson<Record<string, unknown>>(join(data.directory, 'firmware-cache.json'), record, () => ({})); const current = await cache.read(); try { const result = await new FirmwareCatalogue(http).latest(command.value); current[command.value] = result; await cache.write(current); return { data: result, cached: false }; } catch (error) { if (current[command.value]) return { data: current[command.value], cached: true }; throw error; } }
      case 'curves.list': if (command.value !== 'measurement' && command.value !== 'target') throw new Error('invalid-curve-kind'); return curves.list(command.value);
      case 'curves.preview': {
        const v = record(command.value);
        if (v.kind !== 'measurement' && v.kind !== 'target') throw new Error('invalid-kind');
        const data = await curves.detail(v.kind, finite(v.id, 1, 10000000));
        return data[v.kind === 'measurement' ? 'frData' : 'fr'];
      }
      case 'curves.fit': { const v = record(command.value); return curves.fit(v.measurement ? 0 : finite(v.measurementId, 1, 10000000), v.target ? 0 : finite(v.targetId, 1, 10000000), finite(v.bands, 1, 31), finite(v.maxGain ?? 12, 0, 12), finite(v.headroom ?? 1, 0, 12), v.shape ? { ...neutralShape, ...record(v.shape) } : neutralShape, {...standardTuning,...(v.tuning ? record(v.tuning) : {})}, {measurement:v.measurement,target:v.target}); }
      case 'preset.import': {
        let text: string, format: PresetFormat, name = 'Imported preset';
        if (command.value) { const v = record(command.value); if (typeof v.text !== 'string' || !['json', 'apo', 'peace', 'wavelet', 'squiglink'].includes(v.format as string)) throw new Error('invalid-import'); text = v.text; format = v.format as PresetFormat; }
        else { const chosen = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Equalizer presets', extensions: ['json', 'txt', 'peace', 'csv'] }] }); if (chosen.canceled || !chosen.filePaths[0]) return null; text = await readFile(chosen.filePaths[0], 'utf8'); const extension = extname(chosen.filePaths[0]).toLowerCase(); format = extension === '.json' ? 'json' : extension === '.peace' ? 'peace' : /GraphicEQ:/i.test(text) ? 'wavelet' : /^Filter\s/im.test(text) ? 'apo' : 'squiglink'; }
        const imported = importPreset(text, format, name);
        if (imported.kind === 'preset') return { preset: imported.preset, approximate: false };
        return runOptimizer({ mode: 'graphic', curve: imported.curve });
      }
      case 'preset.export': {
        const v = record(command.value); if (!['json', 'apo', 'peace', 'wavelet', 'squiglink'].includes(v.format as string)) throw new Error('invalid-format'); const preset = validatePreset(v.preset); const format = v.format as PresetFormat; const content = exportPreset(preset, format);
        const chosen = await dialog.showSaveDialog({ defaultPath: `${preset.name.replace(/[^a-zA-Z0-9 _-]/g, '_')}.${format === 'json' ? 'json' : format === 'peace' ? 'peace' : 'txt'}` }); if (!chosen.canceled && chosen.filePath) await writeFile(chosen.filePath, content, 'utf8'); return;
      }
      case 'auth.captcha': return auth.captcha();
      case 'auth.sms': return auth.sendSms(command.value);
      case 'auth.login': try { await auth.login(command.value); } finally { state.account = auth.identity; } return;
      case 'auth.logout': await auth.logout(); state.account = auth.identity; return;
      case 'auth.verify': try { await auth.verify(); } finally { state.account = auth.identity; } return;
      case 'cloud.list': {
        const v = record(command.value); const operation = v.operation as PeqOperation;
        if (!['personal', 'official', 'community', 'search', 'officialSearch'].includes(operation)) throw new Error('invalid-operation');
        const deviceType = typeof v.model === 'string' ? modelTypes[v.model as keyof typeof modelTypes] : undefined;
        const scope = deviceType === undefined ? {} : { deviceType: operation === 'community' ? [deviceType] : deviceType };
        const payload = operation === 'search' || operation === 'officialSearch'
          ? { deviceType: deviceType ?? -1, searchValue: String(v.search ?? '').trim().slice(0, 100) }
          : { ...scope, pageNumber: typeof v.page === 'number' ? Math.max(1, Math.min(10000, Math.floor(v.page))) : 1, pageSize: 20,
              ...(operation === 'official' ? { totalRows: -1 } : { totalRow: -1 }), ...(operation === 'personal' ? { userId: auth.accountId } : {}) };
        if (operation === 'personal' && !auth.accountId) throw new Error('auth-required');
        if (v.cached === true) return sync().cached(operation, payload);
        if (operation === 'personal') { try { await auth.verify(); } finally { state.account = auth.identity; } }
        return sync().refresh(operation, payload);
      }
      case 'cloud.download': {
        const preset = fromOfficial(command.value); const next = [...state.presets, preset]; await repository.presets.write(next.filter(p => !p.id.startsWith('builtin-'))); state.presets = next; return preset;
      }
      case 'cloud.upload': {
        try { await auth.verify(); } finally { state.account = auth.identity; }
        const preset = state.presets.find(p => p.id === command.value); if (!preset || !auth.accountId) throw new Error('preset-missing');
        await sync().enqueue('create', { userId: auth.accountId, peqList: [toOfficial(preset, auth.accountId)] }); return sync().flush();
      }
      case 'cloud.outbox': return sync().listOutbox();
      case 'cloud.delete': case 'cloud.update': {
        try { await auth.verify(); } finally { state.account = auth.identity; }
        const v = record(command.value); const item = record(v.item); fromOfficial(item);
        if (!auth.accountId || (typeof item.id !== 'number' && typeof item.id !== 'string')) throw new Error('invalid-cloud-preset');
        let outgoing: Record<string, unknown> = { ...item, userId: auth.accountId };
        if (command.type === 'cloud.update') { const preset = state.presets.find(p => p.id === v.presetId); if (!preset) throw new Error('preset-missing'); outgoing = { ...toOfficial(preset, auth.accountId), id: item.id, userId: auth.accountId }; }
        await sync().enqueue(command.type === 'cloud.delete' ? 'delete' : 'update', { userId: auth.accountId, peqList: [outgoing] }); return sync().flush();
      }
      case 'support.controls': return openOfficialControls(
        () => hardware({type:'device.handoff'}),
        () => { if (!exiting) void hardware({type:'device.resume'}).catch(() => {}); },
        text('officialWorkspace'), text('cancel'));
      case 'support.author': return shell.openExternal('https://github.com/Rama-X2');
      case 'support.repository': return shell.openExternal('https://github.com/Rama-X2/fiio-control-desktop');
      case 'support.driver': return shell.openExternal('https://forum.fiio.com/note/showNoteContent.do?id=202105191527366657910');
      case 'support.firmware': return shell.openExternal(command.value === 'JadeAudio JA11'
        ? 'https://forum.fiio.com/note/showNoteContent.do?id=202406211150090736905&tid=77'
        : 'https://fiiocontrol.fiio.com/');
      case 'window.edit-preset': {
        const preset = command.value === state.workspacePreset?.id ? state.workspacePreset : state.presets.find(p => p.id === command.value);
        if (!preset) throw new Error('preset-missing');
        const studio = await openWindow('studio');
        studio.webContents.send('state', { ...state, openPresetId: preset.id });
        windows.get('quick')?.hide();
        return;
      }
      case 'window.studio': case 'window.quick': { const view = command.type.split('.')[1]!; const window = windows.get(view); if (window?.isVisible()) window.hide(); else await openWindow(view); return; }
      case 'settings.changed': refreshIntegration(); return;
      case 'shortcuts.create': {
        const desktop = process.argv.includes('--test-mode') ? data.directory : app.getPath('desktop');
        const programs = process.argv.includes('--test-mode') ? data.directory : join(app.getPath('appData'), 'Microsoft/Windows/Start Menu/Programs');
        await mkdir(programs, { recursive: true });
        for (const path of new Set([desktop, programs])) if (!shell.writeShortcutLink(join(path, 'FiiO Control.lnk'), 'create', { target: app.getPath('exe'), args: app.isPackaged ? '' : `"${app.getAppPath()}"`, description: 'FiiO Control Desktop - Rama-X2', icon, iconIndex: 0, appUserModelId: 'com.ramax2.fiiocontrol' })) throw new Error('shortcut-failed'); return;
      }
      case 'wallpaper.select': {
        const selected = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
        if (selected.canceled || !selected.filePaths[0]) return null;
        const buffer = await readFile(selected.filePaths[0]); if (buffer.length > 12 * 1024 * 1024 || nativeImage.createFromBuffer(buffer).isEmpty()) throw new Error('invalid-image');
        const extension = extname(selected.filePaths[0]).toLowerCase().replace('jpeg', 'jpg'); const id = createHash('sha256').update(buffer).digest('hex') + extension;
        await mkdir(join(data.directory, 'wallpapers'), { recursive: true }); await writeFile(join(data.directory, 'wallpapers', id), buffer); return id;
      }
      case 'wallpaper.read': {
        if (typeof command.value !== 'string' || !/^[a-f0-9]{64}\.(png|jpg|webp)$/.test(command.value)) throw new Error('invalid-image');
        const buffer = await readFile(join(data.directory, 'wallpapers', command.value)); return `data:image/${command.value.endsWith('.jpg') ? 'jpeg' : command.value.split('.').pop()};base64,${buffer.toString('base64')}`;
      }
      default: throw new Error('unsupported-command');
    }
  });
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  const hardwareSession = session.fromPartition('hardware');
  hardwareSession.setPermissionCheckHandler((contents, permission) => contents === host?.webContents && ['hid', 'serial'].includes(permission));
  hardwareSession.setPermissionRequestHandler((contents, permission, callback) => callback(contents === host?.webContents && ['hid', 'serial'].includes(permission)));
  hardwareSession.setDevicePermissionHandler(({ deviceType, device, origin }) =>
    !process.argv.includes('--no-physical-dac') && deviceType === 'hid' && origin.startsWith('file://') &&
    'vendorId' in device && device.vendorId === ja11.identity.vendorId && device.productId === ja11.identity.productId &&
    'name' in device && device.name === ja11.model);
  hardwareSession.on('select-hid-device', (event, _details, callback) => { event.preventDefault(); callback(''); });
  hardwareSession.on('select-serial-port', (event, _ports, _contents, callback) => { event.preventDefault(); callback(''); });
  host = new BrowserWindow({ show: false, webPreferences: { preload: join(__dirname, 'hardware-preload.cjs'), partition: 'hardware', sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, backgroundThrottling: false } }); secure(host);
  host.webContents.on('render-process-gone', () => { state.connection = 'failed'; state.model = null; for (const r of requests.values()) { clearTimeout(r.timer); r.reject(new Error('hardware-unavailable')); } requests.clear(); broadcast(); });
  function isStudio(event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) {
    return event.sender === windows.get('studio')?.webContents && event.senderFrame === event.sender.mainFrame && event.senderFrame?.url === pathToFileURL(uiFile).href;
  }
  ipcMain.on('draft-ready', event => {
    if (!isStudio(event) || draftOwner === event.sender) return;
    draftOwner = event.sender;
    const owner = event.sender;
    const forget = () => {
      if (draftOwner !== owner) return;
      draftOwner = undefined;
      awaitingDraft?.finish(false);
      awaitingDraft = undefined;
    };
    owner.once('render-process-gone', forget);
    owner.once('destroyed', forget);
  });
  ipcMain.on('draft-answer', (event, id, allowed) => {
    if (!isStudio(event) || !awaitingDraft || awaitingDraft.id !== id) return;
    awaitingDraft.finish(allowed === true);
    awaitingDraft = undefined;
  });
  ipcMain.handle('command', async (event, command: unknown) => {
    if (![...windows.values()].some(w => !w.isDestroyed() && w.webContents === event.sender) || event.senderFrame !== event.sender.mainFrame || event.senderFrame.url !== pathToFileURL(uiFile).href) throw new Error('unauthorized-sender');
    if (command && typeof command === 'object' && 'type' in command && command.type === 'studio.draft-choice') {
      if (!isStudio(event)) throw new Error('unauthorized-sender');
      const studio = windows.get('studio')!;
      studio.show(); studio.focus();
      const result = await dialog.showMessageBox(studio, { type:'question', message:text('draftQuestion'), buttons:[text('save'),text('discardDraft'),text('cancel')], defaultId:2,cancelId:2,noLink:true });
      return {ok:true,state,value:result.response};
    }
    if (command && typeof command === 'object' && 'type' in command && command.type === 'workspace.draft' && 'value' in command) {
      if (event.sender !== windows.get('studio')?.webContents) throw new Error('unauthorized-sender');
      return dispatcher.dispatch(command);
    }
    if (command && typeof command === 'object' && 'type' in command && command.type === 'window.dismiss-quick') {
      const quick = windows.get('quick');
      if (!quick || event.sender !== quick.webContents) throw new Error('unauthorized-sender');
      quick.hide();
      return { ok: true, state };
    }
    if (command && typeof command === 'object' && 'type' in command && command.type === 'network.check') {
      if ('value' in command) rendererOffline = command.value === 'offline';
      if (rendererOffline) offline();
      else void refreshNetwork();
      return { ok: true, state };
    }
    return dispatch(command);
  });
  ipcMain.on('hardware-result', (event, id: number, input: unknown) => {
    if (event.sender !== host.webContents || event.senderFrame !== host.webContents.mainFrame) return;
    const request = requests.get(id); if (!request) return; requests.delete(id); clearTimeout(request.timer);
    try { const result = record(input); if (result.ok === true) request.resolve(result.value); else request.reject(new Error(typeof result.error === 'string' ? result.error : 'hardware-error')); } catch { request.reject(new Error('invalid-response')); }
  });
  ipcMain.on('hardware-state', (event, input: unknown) => {
    if (event.sender !== host.webContents || event.senderFrame !== host.webContents.mainFrame) return;
    try {
      const wasConnected = state.connection === 'ready' && state.model === ja11.model;
      const update = record(input);
      if (!['absent', 'discovered', 'opening', 'probing', 'ready', 'ambiguous', 'unsupported', 'failed', 'disconnecting'].includes(update.connection as string)) return;
      if (update.connection === 'ready' && update.model === ja11.model) {
        const snapshot = record(update.snapshot);
        const preset = validatePreset(snapshot.preset, ja11.capabilities!);
        if (!canApplyPreset(preset, ja11.model) || typeof snapshot.slot !== 'number' || !Number.isInteger(snapshot.slot) || snapshot.slot < 0 || snapshot.slot > 4) return;
        state.attachedPreset = preset;
        if (!windows.has('studio')) {
          state.workspacePreset = preset;
          state.workspaceLive = true;
          state.workspaceRevision = (state.workspaceRevision ?? 0) + 1;
        }
        state.slot = snapshot.slot;
        state.eq = snapshot.slot !== 4;
        state.globalGain = preset.preamp;
      }
      state.connection = update.connection as AppState['connection']; state.model = typeof update.model === 'string' ? update.model : null; if (state.connection !== 'ready') { state.attachedPreset=undefined; state.applyingProfile=undefined; state.unconfirmedProfile=undefined; state.slot=undefined; state.eq = null; state.globalGain = undefined; state.activePreset = null; }
      const panel = windows.get('quick');
      if (panel?.isVisible()) placeQuickControl(panel, screen.getDisplayMatching(panel.getBounds()).workArea);
      refreshTray(); broadcast();
      const connected = state.connection === 'ready' && state.model === ja11.model;
      if (wasConnected !== connected) void showOsd(ja11.model + ' · ' + text(connected ? 'usbReady' : 'usbAbsent')).catch(console.error);
    } catch { /* invalid bridge message */ }
  });
  await host.loadFile(hostFile);
  void refreshNetwork();
  let nextCheck = Date.now() + 12000;
  const networkTimer = setInterval(() => {
    if (rendererOffline || !net.isOnline()) { if (state.network !== 'offline') offline(); }
    else if (Date.now() >= nextCheck || state.network === 'offline') {
      nextCheck = Date.now() + 12000;
      void refreshNetwork();
    }
  }, 1000);
  app.on('browser-window-focus', () => { void refreshNetwork(); });
  app.once('will-quit', () => clearInterval(networkTimer));
  tray = new Tray(icon); tray.setToolTip('FiiO Control'); tray.on('click', () => {
    const quick = windows.get('quick');
    if (quick?.isVisible()) quick.hide();
    else void openWindow('quick');
  });
  refreshIntegration();
  if (!state.settings.startMinimized || process.argv.includes('--test-mode')) await openWindow('studio');
}
if (!app.requestSingleInstanceLock()) app.quit();
else { app.on('second-instance', () => { if (state) void openWindow('studio'); }); app.whenReady().then(start).catch(error => { console.error('startup-failed', error instanceof Error ? error.message : 'unknown'); app.quit(); }); }
app.on('window-all-closed', () => {});
app.on('before-quit', event => {
  if (exiting || !draftOwner || draftOwner.isDestroyed()) { exiting = true; return; }
  event.preventDefault();
  void checkDraft().then(allowed => { if (allowed) { exiting = true; app.quit(); } });
});
app.on('will-quit', () => globalShortcut.unregisterAll());
