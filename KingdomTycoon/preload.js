const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    // Console window sends commands to main process
    sendConsoleCommand: (cmd) => ipcRenderer.send('console:run', cmd),
    // Console window receives results from main process
    onConsoleResult: (handler) => ipcRenderer.on('console:result', (_event, data) => handler(data)),
    // Main game window receives run requests from main process
    onConsoleRun: (handler) => ipcRenderer.on('console:run', (_event, cmd) => handler(cmd)),
    // Main game window sends results back to main process
    sendConsoleResult: (data) => ipcRenderer.send('console:result', data),
    // Export current state to a file via main process
    exportSave: (name, dataString) => ipcRenderer.send('save:export', { name, data: dataString }),
    // Request import of a save file via OS picker
    requestImport: () => ipcRenderer.send('save:import-request'),
    // Receive imported data back in the main game window
    onImportData: (handler) => ipcRenderer.on('save:import-data', (_event, dataString) => handler(dataString)),
    // Open start menu from app menu
    onOpenStartMenu: (handler) => ipcRenderer.on('menu:open-start', () => handler()),
    // Quit app from UI
    quitApp: () => ipcRenderer.send('app:quit'),
});
