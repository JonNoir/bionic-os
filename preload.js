const { contextBridge, ipcRenderer } = require('electron');

// Expose as 'api' to match what index.html expects
contextBridge.exposeInMainWorld('api', {
    // Window controls
    closeWindow: () => ipcRenderer.send('win-close'),
    maximizeWindow: () => ipcRenderer.send('win-max'),
    minimizeWindow: () => ipcRenderer.send('win-min'),
    
    // Browser controls
    navigate: (url) => ipcRenderer.send('browser-nav', url),
    goBack: () => ipcRenderer.send('browser-back'),
    reload: () => ipcRenderer.send('browser-reload'),
    hideBrowser: () => ipcRenderer.send('browser-hide'),
    resizeWorkspace: (bounds) => ipcRenderer.send('browser-resize', bounds),
    
    // Config
    getConfig: () => ipcRenderer.invoke('get-config'),
    saveApiKey: (key) => ipcRenderer.invoke('save-api-key', key),
    addApiProfile: (payload) => ipcRenderer.invoke('add-api-profile', payload),
    activateApiProfile: (profileId) => ipcRenderer.invoke('activate-api-profile', profileId),
    removeApiProfile: (profileId) => ipcRenderer.invoke('remove-api-profile', profileId),
    fetchModels: () => ipcRenderer.invoke('fetch-models'),
    setModel: (modelId) => ipcRenderer.invoke('set-model', modelId),
    
    // AI
    askAI: (data) => ipcRenderer.invoke('ask-ai', data),
    askAIStream: (data) => ipcRenderer.send('ask-ai-stream', data),
    onAIStreamChunk: (callback) => {
        ipcRenderer.on('ai-stream-chunk', (event, data) => callback(data));
    },
    
    // Events
    onConfigLoaded: (callback) => {
        ipcRenderer.on('config-loaded', (event, config) => callback(config));
    },
    onBrowserUpdate: (callback) => {
        ipcRenderer.on('browser-update', (event, url) => callback(url));
    }
});