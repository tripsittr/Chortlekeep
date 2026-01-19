const { app, BrowserWindow, Menu, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;
let consoleWindow = null;

function createMainWindow() {
    mainWindow = new BrowserWindow({
        width: 1024,
        height: 768,
        minWidth: 900,
        minHeight: 600,
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            preload: path.join(__dirname, 'preload.js'),
        }
    });

    mainWindow.setTitle('Chortlekeep');
    mainWindow.loadFile(path.join(__dirname, 'index.html'));
}

function createConsoleWindow() {
    if (consoleWindow && !consoleWindow.isDestroyed()) {
        consoleWindow.focus();
        return;
    }
    consoleWindow = new BrowserWindow({
        width: 720,
        height: 480,
        minWidth: 600,
        minHeight: 360,
        title: 'Developer Console',
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            preload: path.join(__dirname, 'preload.js'),
        }
    });
    consoleWindow.loadFile(path.join(__dirname, 'src/ui/console.html'));
    consoleWindow.on('closed', () => { consoleWindow = null; });
}

function buildMenu() {
    const template = [
        ...(process.platform === 'darwin' ? [{
            label: app.name,
            submenu: [
                { role: 'about' },
                { type: 'separator' },
                { role: 'services' },
                { type: 'separator' },
                { role: 'hide' },
                { role: 'hideOthers' },
                { role: 'unhide' },
                { type: 'separator' },
                { role: 'quit' }
            ]
        }] : []),
        {
            label: 'Edit',
            submenu: [
                { role: 'undo' },
                { role: 'redo' },
                { type: 'separator' },
                { role: 'cut' },
                { role: 'copy' },
                { role: 'paste' },
                { role: 'selectAll' },
                { type: 'separator' },
                { label: 'Developer Console', accelerator: 'CmdOrCtrl+Shift+Y', click: () => createConsoleWindow() },
            ]
        },
        {
            label: 'Game',
            submenu: [
                {
                    label: 'Start Menu', accelerator: 'CmdOrCtrl+Shift+S', click: () => {
                        if (mainWindow && !mainWindow.isDestroyed()) {
                            mainWindow.webContents.send('menu:open-start');
                        }
                    }
                },
                { label: 'Quit', role: 'quit' }
            ]
        },
        {
            label: 'View',
            submenu: [
                { role: 'reload' },
                { role: 'toggleDevTools' },
                { type: 'separator' },
                { role: 'resetZoom' },
                { role: 'zoomIn' },
                { role: 'zoomOut' },
                { type: 'separator' },
                { role: 'togglefullscreen' }
            ]
        }
    ];
    const menu = Menu.buildFromTemplate(template);
    Menu.setApplicationMenu(menu);
}

app.whenReady().then(() => {
    buildMenu();
    createMainWindow();
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

// IPC bridge between console window and main game window
ipcMain.on('console:run', (_event, cmd) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('console:run', cmd);
    }
});
ipcMain.on('console:result', (_event, data) => {
    if (consoleWindow && !consoleWindow.isDestroyed()) {
        consoleWindow.webContents.send('console:result', data);
    }
});

// Export/import save files
ipcMain.on('save:export', async (_event, { name, data }) => {
    try {
        const defaultPath = path.join(app.getPath('documents'), `${name || 'kingdom-save'}.kingdomsave`);
        const { canceled, filePath } = await dialog.showSaveDialog({
            title: 'Export Save',
            defaultPath,
            filters: [
                { name: 'Kingdom Save', extensions: ['kingdomsave'] },
                { name: 'JSON', extensions: ['json'] }
            ]
        });
        if (canceled || !filePath) {
            if (consoleWindow) consoleWindow.webContents.send('console:result', 'Export cancelled');
            return;
        }
        fs.writeFileSync(filePath, data, 'utf-8');
        if (consoleWindow) consoleWindow.webContents.send('console:result', `Exported save to ${filePath}`);
    } catch (err) {
        if (consoleWindow) consoleWindow.webContents.send('console:result', `Export failed: ${err?.message || String(err)}`);
    }
});

ipcMain.on('app:quit', () => {
    app.quit();
});

ipcMain.on('save:import-request', async () => {
    try {
        const { canceled, filePaths } = await dialog.showOpenDialog({
            title: 'Import Save',
            filters: [{ name: 'Kingdom Save', extensions: ['kingdomsave', 'json'] }],
            properties: ['openFile']
        });
        if (canceled || !filePaths || !filePaths[0]) {
            if (consoleWindow) consoleWindow.webContents.send('console:result', 'Import cancelled');
            return;
        }
        const filePath = filePaths[0];
        const data = fs.readFileSync(filePath, 'utf-8');
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('save:import-data', data);
        }
        if (consoleWindow) consoleWindow.webContents.send('console:result', `Imported save from ${filePath}`);
    } catch (err) {
        if (consoleWindow) consoleWindow.webContents.send('console:result', `Import failed: ${err?.message || String(err)}`);
    }
});
