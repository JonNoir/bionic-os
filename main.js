// --- main.js ---
require('dotenv').config();
const { app, BrowserWindow, BrowserView, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs').promises;
const { GoogleGenerativeAI } = require("@google/generative-ai");

// --- CONFIG ---
const STATE_FILE = path.join(app.getPath('userData'), 'bionic_state.json');
const CONFIG_FILE = path.join(app.getPath('userData'), 'bionic_config.json');
const GOOGLE_MODELS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1/models';

// Scrollbar CSS - using overlay scrollbars
const SCROLLBAR_CSS = `
    /* Enable overlay scrollbars */
    html {
        overflow: overlay !important;
        scrollbar-width: thin !important;
        scrollbar-color: #333 transparent !important;
    }
    
    body {
        overflow: overlay !important;
        scrollbar-width: thin !important;
        scrollbar-color: #333 transparent !important;
    }
    
    * {
        scrollbar-width: thin !important;
        scrollbar-color: #333 transparent !important;
    }

    ::-webkit-scrollbar {
        width: 6px !important;
        height: 6px !important;
        background: transparent !important;
    }
    
    ::-webkit-scrollbar-track {
        background: transparent !important;
    }
    
    ::-webkit-scrollbar-thumb {
        background: #333 !important;
        border-radius: 3px !important;
    }
    
    ::-webkit-scrollbar-thumb:hover {
        background: #555 !important;
    }
    
    ::-webkit-scrollbar-corner {
        background: transparent !important;
    }

    *::-webkit-scrollbar {
        width: 6px !important;
        height: 6px !important;
        background: transparent !important;
    }
    
    *::-webkit-scrollbar-track {
        background: transparent !important;
    }
    
    *::-webkit-scrollbar-thumb {
        background: #333 !important;
        border-radius: 3px !important;
    }
    
    *::-webkit-scrollbar-thumb:hover {
        background: #555 !important;
    }
`;

// --- AI SETUP ---
let genAI = null;
let currentModel = null;
let apiKey = '';
let currentModelName = 'gemini-2.5-flash';
let apiProfiles = [];
let activeProfileId = null;

// Load/Save config
async function loadConfig() {
    try {
        const data = await fs.readFile(CONFIG_FILE, 'utf-8');
        const config = JSON.parse(data);
        applyConfig(normalizeConfig(config));
    } catch (e) {
        applyConfig(normalizeConfig({}));
    }
    return buildConfigResponse();
}

async function saveConfig() {
    try {
        await fs.writeFile(CONFIG_FILE, JSON.stringify({ apiProfiles, activeProfileId }, null, 2));
    } catch (e) {
        console.error('Failed to save config:', e);
    }
}

function normalizeConfig(raw = {}) {
    const profiles = Array.isArray(raw.apiProfiles) ? raw.apiProfiles : [];
    let normalized = profiles
        .filter(p => p && p.apiKey)
        .map(p => ({
            id: p.id || generateProfileId(),
            label: p.label || 'API Key',
            provider: p.provider || 'google',
            apiKey: p.apiKey,
            modelName: p.modelName || raw.modelName || 'gemini-2.5-flash'
        }));

    if (!normalized.length && raw.apiKey) {
        normalized = [{
            id: generateProfileId(),
            label: raw.profileLabel || 'API Key',
            provider: 'google',
            apiKey: raw.apiKey,
            modelName: raw.modelName || 'gemini-2.5-flash'
        }];
    }

    let activeId = raw.activeProfileId;
    if (!normalized.find(p => p.id === activeId)) {
        activeId = normalized[0]?.id || null;
    }

    return { profiles: normalized, activeId };
}

function applyConfig({ profiles, activeId }) {
    apiProfiles = profiles;
    activeProfileId = activeId;
    applyActiveProfile();
}

function getActiveProfile() {
    return apiProfiles.find(p => p.id === activeProfileId) || null;
}

function applyActiveProfile() {
    const profile = getActiveProfile();
    if (profile && profile.apiKey) {
        apiKey = profile.apiKey;
        currentModelName = profile.modelName || 'gemini-2.5-flash';
        try {
            genAI = new GoogleGenerativeAI(apiKey);
            currentModel = genAI.getGenerativeModel({ model: currentModelName });
        } catch (err) {
            console.error('Failed to initialize model:', err.message);
            genAI = null;
            currentModel = null;
            apiKey = '';
        }
    } else {
        apiKey = '';
        currentModelName = 'gemini-2.5-flash';
        genAI = null;
        currentModel = null;
    }
}

function buildConfigResponse() {
    return {
        hasApiKey: apiProfiles.length > 0 && !!apiKey,
        currentModel: currentModelName,
        apiKeyPreview: apiKey ? `...${apiKey.slice(-4)}` : '',
        activeProfileId,
        profiles: apiProfiles.map(p => ({
            id: p.id,
            label: p.label,
            provider: p.provider,
            modelName: p.modelName,
            preview: p.apiKey ? `...${p.apiKey.slice(-4)}` : '',
            active: p.id === activeProfileId
        }))
    };
}

function generateProfileId() {
    return `profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

async function validateApiKey(candidateKey) {
    const testGenAI = new GoogleGenerativeAI(candidateKey);
    const testModel = testGenAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
    const result = await testModel.generateContent('Say "OK" if you can hear me.');
    const text = result.response.text();
    if (!text) {
        throw new Error('No response from API');
    }
}

async function addProfile({ label, apiKey: newKey, provider = 'google' }) {
    const normalizedProvider = provider || 'google';
    if (normalizedProvider !== 'google') {
        throw new Error('Only Google AI Studio keys are supported right now.');
    }

    await validateApiKey(newKey);
    const profile = {
        id: generateProfileId(),
        label: label || `API Key ${apiProfiles.length + 1}`,
        provider: normalizedProvider,
        apiKey: newKey,
        modelName: 'gemini-2.5-flash'
    };
    apiProfiles.push(profile);
    activeProfileId = profile.id;
    applyActiveProfile();
    await saveConfig();
    return buildConfigResponse();
}

async function activateProfile(profileId) {
    if (activeProfileId === profileId) {
        return buildConfigResponse();
    }
    const exists = apiProfiles.find(p => p.id === profileId);
    if (!exists) {
        throw new Error('Profile not found');
    }
    activeProfileId = profileId;
    applyActiveProfile();
    await saveConfig();
    return buildConfigResponse();
}

async function removeProfile(profileId) {
    const index = apiProfiles.findIndex(p => p.id === profileId);
    if (index === -1) {
        throw new Error('Profile not found');
    }
    const removed = apiProfiles.splice(index, 1);
    if (activeProfileId === profileId) {
        activeProfileId = apiProfiles[0]?.id || null;
        applyActiveProfile();
    }
    await saveConfig();
    return buildConfigResponse();
}

async function fetchAvailableModels() {
    if (!apiKey) {
        throw new Error('No API key configured');
    }

    const collected = [];
    let pageToken;

    do {
        const params = new URLSearchParams({ key: apiKey, pageSize: '200' });
        if (pageToken) params.set('pageToken', pageToken);

        const response = await fetch(`${GOOGLE_MODELS_ENDPOINT}?${params.toString()}`);
        if (!response.ok) {
            const text = await response.text();
            throw new Error(text || `HTTP ${response.status}`);
        }

        const payload = await response.json();
        if (Array.isArray(payload.models)) {
            collected.push(...payload.models);
        }

        pageToken = payload.nextPageToken;
    } while (pageToken);

    return collected;
}

// --- WINDOWS ---
let mainWindow;
let workspaceView;

// Function to inject scrollbar CSS
function injectScrollbarCSS() {
    if (!workspaceView || !workspaceView.webContents) return;
    
    // Insert CSS with user origin (highest priority)
    workspaceView.webContents.insertCSS(SCROLLBAR_CSS, { cssOrigin: 'user' })
        .then(() => console.log('Scrollbar CSS injected'))
        .catch((err) => console.log('CSS injection error:', err));
    
    // Also inject as a style element via JS
    const escapedCSS = SCROLLBAR_CSS.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$/g, '\\$');
    workspaceView.webContents.executeJavaScript(`
        (function() {
            // Remove existing
            const existing = document.getElementById('bionic-custom-scrollbar');
            if (existing) existing.remove();
            
            // Create style element
            const style = document.createElement('style');
            style.id = 'bionic-custom-scrollbar';
            style.setAttribute('type', 'text/css');
            style.textContent = \`${escapedCSS}\`;
            
            // Append to head (or html if head not available)
            (document.head || document.documentElement).appendChild(style);
            
            // Also try to set on document element directly
            document.documentElement.style.scrollbarWidth = 'thin';
            document.documentElement.style.scrollbarColor = '#333 transparent';
        })();
    `).catch(() => {});
}

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1500, height: 900,
        minWidth: 1000, minHeight: 700,
        frame: false,
        backgroundColor: '#000000',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    mainWindow.loadFile('index.html');

    workspaceView = new BrowserView({
        webPreferences: { 
            nodeIntegration: false, 
            contextIsolation: true,
            // Enable experimental features for better scrollbar control
            experimentalFeatures: true
        }
    });
    mainWindow.setBrowserView(workspaceView);
    workspaceView.setBounds({ x: 0, y: 0, width: 0, height: 0 });

    // Inject scrollbar CSS on various events
    workspaceView.webContents.on('did-finish-load', () => {
        injectScrollbarCSS();
        setTimeout(injectScrollbarCSS, 300);
        setTimeout(injectScrollbarCSS, 1000);
        setTimeout(injectScrollbarCSS, 3000);
    });

    workspaceView.webContents.on('did-navigate', (e, url) => {
        mainWindow.webContents.send('browser-update', url);
        setTimeout(injectScrollbarCSS, 100);
    });

    workspaceView.webContents.on('did-navigate-in-page', () => {
        setTimeout(injectScrollbarCSS, 100);
    });

    workspaceView.webContents.on('dom-ready', () => {
        injectScrollbarCSS();
    });
    
    // Send config after window loads
    mainWindow.webContents.on('did-finish-load', async () => {
        const config = await loadConfig();
        mainWindow.webContents.send('config-loaded', config);
    });
}

// --- IPC HANDLERS ---

// Window Controls
ipcMain.on('win-close', () => app.quit());
ipcMain.on('win-max', () => mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize());
ipcMain.on('win-min', () => mainWindow.minimize());

// Browser Controls
ipcMain.on('browser-nav', (e, url) => {
    if (!url.startsWith('http')) url = 'https://' + url;
    workspaceView.webContents.loadURL(url);
});
ipcMain.on('browser-back', () => workspaceView.webContents.canGoBack() && workspaceView.webContents.goBack());
ipcMain.on('browser-reload', () => workspaceView.webContents.reload());
ipcMain.on('browser-hide', () => workspaceView.setBounds({ x: 0, y: 0, width: 0, height: 0 }));

ipcMain.on('browser-resize', (e, bounds) => {
    if (!workspaceView) return;
    
    const safeBounds = {
        x: Math.round(bounds.x),
        y: Math.round(bounds.y),
        width: Math.round(bounds.width),
        height: Math.round(bounds.height)
    };
    
    if (safeBounds.width > 50 && safeBounds.height > 50) {
        workspaceView.setBounds(safeBounds);
    } else {
        workspaceView.setBounds({ x: 0, y: 0, width: 0, height: 0 });
    }
});

// Config
ipcMain.handle('get-config', async () => {
    return buildConfigResponse();
});

// Save API Key with validation
ipcMain.handle('save-api-key', async (e, newKey) => {
    try {
        const config = await addProfile({ label: null, apiKey: newKey, provider: 'google' });
        return { success: true, config };
    } catch (err) {
        console.error('API Key validation failed:', err);
        return { success: false, error: err.message || 'Invalid API key' };
    }
});

ipcMain.handle('add-api-profile', async (e, payload) => {
    try {
        const config = await addProfile({
            label: payload?.label,
            apiKey: payload?.apiKey,
            provider: payload?.provider || 'google'
        });
        return { success: true, config };
    } catch (err) {
        return { success: false, error: err.message || 'Failed to add API key' };
    }
});

ipcMain.handle('activate-api-profile', async (e, profileId) => {
    try {
        const config = await activateProfile(profileId);
        return { success: true, config };
    } catch (err) {
        return { success: false, error: err.message || 'Failed to activate key' };
    }
});

ipcMain.handle('remove-api-profile', async (e, profileId) => {
    try {
        const config = await removeProfile(profileId);
        return { success: true, config };
    } catch (err) {
        return { success: false, error: err.message || 'Failed to remove key' };
    }
});

// Fetch available models
ipcMain.handle('fetch-models', async () => {
    if (!genAI) {
        return { error: 'No API key configured' };
    }
    
    try {
        const rawModels = await fetchAvailableModels();
        const models = rawModels
            .filter((m) => m.name && m.supportedGenerationMethods?.includes('generateContent'))
            .map((m) => ({
                id: m.name.replace('models/', ''),
                name: m.displayName || m.name.replace('models/', ''),
                supportsVision: Boolean(m.inputTokenLimit) && (m.name.includes('vision') || m.name.includes('gemini-1.5') || m.name.includes('gemini-2'))
            }));
        
        models.sort((a, b) => {
            if (a.id.includes('2.5') && !b.id.includes('2.5')) return -1;
            if (!a.id.includes('2.5') && b.id.includes('2.5')) return 1;
            if (a.id.includes('2.0') && !b.id.includes('2.0')) return -1;
            if (!a.id.includes('2.0') && b.id.includes('2.0')) return 1;
            return a.id.localeCompare(b.id);
        });
        
        return { models };
    } catch (err) {
        console.error('Failed to fetch models:', err);
        return { error: err.message };
    }
});

// Set model
ipcMain.handle('set-model', async (e, modelId) => {
    try {
        if (!genAI) {
            return { success: false, error: 'No API key configured' };
        }
        
        currentModelName = modelId;
        currentModel = genAI.getGenerativeModel({ model: modelId });
        const profile = getActiveProfile();
        if (profile) {
            profile.modelName = modelId;
        }
        await saveConfig();
        
        return { success: true };
    } catch (err) {
        return { success: false, error: err.message };
    }
});

// AI Streaming
ipcMain.on('ask-ai-stream', async (e, { prompt, useVision, history, messageId, thinkingMode }) => {
    if (!currentModel) {
        mainWindow.webContents.send('ai-stream-chunk', { 
            messageId, 
            chunk: "Error: No API key configured. Click the model selector to add your API key.", 
            done: true 
        });
        return;
    }

    try {
        const recentHistory = (history || []).slice(-10);
        
        let systemPrompt = 'You are Bionic OS, a helpful AI assistant. Use Markdown formatting.';
        if (thinkingMode === 'thinking') {
            systemPrompt += ' Think step by step and show your reasoning.';
        } else if (thinkingMode === 'pro') {
            systemPrompt += ' Provide detailed, comprehensive responses.';
        }
        
        const fullPrompt = `${systemPrompt}

${recentHistory.length ? `Previous conversation:\n${recentHistory.map(h => `${h.role}: ${h.text}`).join('\n')}\n` : ''}
User: ${prompt}`;

        const userParts = [{ text: fullPrompt }];
        
        if (useVision && workspaceView) {
            try {
                const img = await workspaceView.webContents.capturePage();
                const resized = img.resize({ width: 800 });
                const dataUrl = resized.toDataURL();
                if (dataUrl && dataUrl.includes(',')) {
                    userParts.push({ 
                        inlineData: { 
                            data: dataUrl.split(',')[1], 
                            mimeType: "image/png" 
                        } 
                    });
                }
            } catch (imgErr) {
                console.log('Vision capture failed:', imgErr.message);
            }
        }

        const result = await currentModel.generateContentStream([
            {
                role: 'user',
                parts: userParts
            }
        ]);
        
        let fullText = '';
        
        for await (const chunk of result.stream) {
            const chunkText = chunk.text();
            if (chunkText) {
                fullText += chunkText;
                mainWindow.webContents.send('ai-stream-chunk', { 
                    messageId, 
                    chunk: chunkText, 
                    done: false 
                });
            }
        }

        mainWindow.webContents.send('ai-stream-chunk', { 
            messageId, 
            chunk: '', 
            done: true
        });

    } catch (err) {
        console.error('AI Stream Error:', err);
        mainWindow.webContents.send('ai-stream-chunk', { 
            messageId, 
            chunk: "Error: " + err.message, 
            done: true 
        });
    }
});

// Legacy non-streaming
ipcMain.handle('ask-ai', async (e, { prompt }) => {
    if (!currentModel) return { text: "Error: No API key configured" };
    
    try {
        const result = await currentModel.generateContent(prompt);
        return { text: result.response.text() };
    } catch (err) {
        return { text: "Error: " + err.message };
    }
});

// Enable command line switches for overlay scrollbars
app.commandLine.appendSwitch('enable-features', 'OverlayScrollbar');
app.commandLine.appendSwitch('enable-prefer-compositing-to-lcd-text');

app.whenReady().then(async () => {
    await loadConfig();
    createWindow();
});

app.on('window-all-closed', () => app.quit());
