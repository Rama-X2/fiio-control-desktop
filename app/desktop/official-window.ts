import { BrowserWindow, Menu, session } from 'electron';

const origin = 'https://fiiocontrol.fiio.com';
let current: BrowserWindow | undefined;
const allowed = (url: string) => {
  try { return new URL(url).origin === origin; } catch { return false; }
};

export async function openOfficialControls(pause: () => Promise<unknown>, resume: () => void, title: string, cancel: string) {
  if (current && !current.isDestroyed()) { current.show(); current.focus(); return; }
  await pause();
  const isolated = session.fromPartition('official-fiio-controls');
  const win = new BrowserWindow({title, width:1200, height:800, autoHideMenuBar:true,
    webPreferences:{session:isolated, sandbox:true, contextIsolation:true, nodeIntegration:false, webSecurity:true}});
  current = win;
  const contents = win.webContents;
  const permitted = (permission: string) => ['hid','serial'].includes(permission);
  isolated.setPermissionCheckHandler((wc, permission, requestingOrigin) =>
    wc === contents && allowed(requestingOrigin) && permitted(permission));
  isolated.setPermissionRequestHandler((wc, permission, cb, details) =>
    cb(wc === contents && details.isMainFrame && allowed(details.requestingUrl) && permitted(permission)));
  function choose(options: {label:string;id:string}[], cb:(id?:string|null)=>void) {
    if (!options.length || win.isDestroyed()) { cb(); return; }
    let selected: string | undefined;
    Menu.buildFromTemplate([...options.map(o=>({label:o.label, click:()=>{selected=o.id;}})),{label:cancel}])
      .popup({window:win, callback:()=>cb(selected)});
  }
  isolated.on('select-hid-device',(event,{frame,deviceList},cb)=>{
    event.preventDefault();
    if (frame !== contents.mainFrame || !allowed(contents.getURL())) { cb(); return; }
    choose(deviceList.map(d=>({label:d.name || d.productId.toString(16),id:d.deviceId})),cb);
  });
  isolated.on('select-serial-port',(event,ports,wc,cb)=>{
    event.preventDefault();
    if (wc !== contents || !allowed(contents.getURL())) { cb(''); return; }
    choose(ports.map(p=>({label:p.displayName || p.portName,id:p.portId})),id=>cb(id ?? ''));
  });
  contents.setWindowOpenHandler(()=>({action:'deny'}));
  contents.on('will-navigate',(e,url)=>{ if(!allowed(url)) e.preventDefault(); });
  contents.on('will-redirect',(e,url)=>{ if(!allowed(url)) e.preventDefault(); });
  contents.on('will-attach-webview',e=>e.preventDefault());
  win.once('closed',()=>{
    current=undefined;
    isolated.removeAllListeners('select-hid-device');
    isolated.removeAllListeners('select-serial-port');
    isolated.setPermissionCheckHandler(null);
    isolated.setPermissionRequestHandler(null);
    resume();
  });
  try { await win.loadURL(origin+'/welcome'); }
  catch (error) { if(!win.isDestroyed()) win.destroy(); throw error; }
}
