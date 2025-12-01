// =============================================
// STATE
// =============================================
const DEFAULT_MODEL = 'gemini-2.5-flash';

const state = {
    model: DEFAULT_MODEL,
    mode: 'flash',
    visionActive: false,
    hasApiKey: false,
    apiProfiles: [],
    activeProfileId: null,
    showAddKeyForm: false,
    presetIndex: 1,
    presets: ['33%', '50%', '67%'],
    history: [],
    apps: [
        { id: 'google', name: 'Google', icon: 'fa-brands fa-google', url: 'https://google.com', color: '#4285F4' },
        { id: 'reddit', name: 'Reddit', icon: 'fa-brands fa-reddit', url: 'https://reddit.com', color: '#FF4500' },
        { id: 'youtube', name: 'YouTube', icon: 'fa-brands fa-youtube', url: 'https://youtube.com', color: '#FF0000' },
        { id: 'github', name: 'GitHub', icon: 'fa-brands fa-github', url: 'https://github.com', color: '#fff' },
        { id: 'notion', name: 'Notion', icon: 'fa-solid fa-n', url: 'https://notion.so', color: '#fff' }
    ]
};

const PROVIDER_LABELS = {
    google: 'Google AI Studio',
    openai: 'OpenAI',
    anthropic: 'Anthropic',
    custom: 'Custom Provider'
};

function getProviderLabel(provider) {
    return PROVIDER_LABELS[provider] || 'Custom Provider';
}

function escapeHtml(str = '') {
    const safe = (str ?? '').toString();
    return safe
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function applyConfigState(config = {}) {
    let profiles = Array.isArray(config.profiles)
        ? config.profiles.filter(Boolean).map(profile => ({ ...profile }))
        : [];

    if (!profiles.length && config.hasApiKey) {
        const fallbackId = 'legacy-profile';
        profiles = [{
            id: fallbackId,
            label: config.profileLabel || 'Primary Key',
            provider: config.provider || 'google',
            preview: config.apiKeyPreview || '',
            modelName: config.currentModel || state.model || DEFAULT_MODEL,
            active: true,
            legacy: true
        }];
        config.activeProfileId = fallbackId;
    }

    state.apiProfiles = profiles;

    let activeFromConfig = config.activeProfileId || profiles.find(p => p.active)?.id || null;
    if (!activeFromConfig && profiles.length) {
        activeFromConfig = profiles[0].id;
    }
    state.activeProfileId = activeFromConfig;

    if (config.currentModel) {
        state.model = config.currentModel;
    }

    const computedHasKey = profiles.length > 0;
    if (typeof config.hasApiKey === 'boolean') {
        state.hasApiKey = config.hasApiKey;
    } else {
        state.hasApiKey = computedHasKey;
    }
    updateModelDisplay();
    renderApiProfiles();
    updateApiKeyInputs();
}

function renderApiProfiles() {
    const container = document.getElementById('api-profile-list');
    if (!container) return;

    if (!state.apiProfiles.length) {
        container.innerHTML = '<div class="empty-state">Add an API key to get started.</div>';
        return;
    }

    container.innerHTML = state.apiProfiles.map(profile => {
        const isActive = profile.id === state.activeProfileId || profile.active;
        const profileId = profile.id;
        const label = escapeHtml(profile.label || 'API Key');
        const preview = profile.preview ? escapeHtml(profile.preview) : '';
        const rawModel = profile.modelName ? profile.modelName.replace('models/', '') : DEFAULT_MODEL;
        const modelName = escapeHtml(rawModel);
        const providerLabel = escapeHtml(getProviderLabel(profile.provider));
        const isLegacy = Boolean(profile.legacy);
        const metaParts = [];
        if (preview) metaParts.push(`Key ${preview}`);
        if (modelName) metaParts.push(`Model ${modelName}`);
        const infoParts = [];
        if (metaParts.length) infoParts.push(metaParts.join(' • '));
        if (isLegacy) infoParts.push('Legacy profile (update app to manage)');
        const meta = infoParts.join(' • ');

        const actions = [];
        if (isActive) {
            actions.push('<span class="pill">Active</span>');
        } else if (!isLegacy) {
            actions.push(`<button class="primary" onclick="activateProfile('${profileId}')">Activate</button>`);
        }

        if (!isLegacy) {
            actions.push(`<button class="danger" onclick="removeProfile('${profileId}')">Remove</button>`);
        } else {
            actions.push('<span class="pill muted">Legacy</span>');
        }

        return `
            <div class="api-profile ${isActive ? 'active' : ''}" data-profile-id="${profileId}">
                <div class="api-profile-info">
                    <div class="label">${label} <span class="api-provider-pill">${providerLabel}</span></div>
                    <div class="meta">${meta || 'Ready to use'}</div>
                </div>
                <div class="api-profile-actions">
                    ${actions.join('')}
                </div>
            </div>
        `;
    }).join('');
}

function setApiKeyStatus(message = '', variant = '') {
    const statusEl = document.getElementById('api-key-status');
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.className = `api-key-status${variant ? ' ' + variant : ''}`;
}

function updateApiKeyInputs() {
    const labelInput = document.getElementById('api-label-input');
    if (labelInput) {
        labelInput.placeholder = state.apiProfiles.length ? 'Label (e.g. Work, Personal)' : 'Label for this key';
    }
    const keyInput = document.getElementById('api-key-input');
    if (keyInput) {
        keyInput.placeholder = state.apiProfiles.length ? 'Add another API key...' : 'Enter your API key...';
    }
    updateApiKeyFormVisibility();
}

function clearApiKeyInputs() {
    const labelInput = document.getElementById('api-label-input');
    const keyInput = document.getElementById('api-key-input');
    if (labelInput) labelInput.value = '';
    if (keyInput) keyInput.value = '';
}

function toggleApiKeyForm() {
    state.showAddKeyForm = !state.showAddKeyForm;
    if (!state.showAddKeyForm) {
        clearApiKeyInputs();
    }
    updateApiKeyFormVisibility();
    if (state.showAddKeyForm) {
        document.getElementById('api-label-input')?.focus();
    }
}

function showApiKeyForm() {
    if (!state.showAddKeyForm) {
        state.showAddKeyForm = true;
        updateApiKeyFormVisibility();
    }
    document.getElementById('api-label-input')?.focus();
}

function hideApiKeyForm(clearInputs = true) {
    state.showAddKeyForm = false;
    if (clearInputs) clearApiKeyInputs();
    updateApiKeyFormVisibility();
}

function updateApiKeyFormVisibility() {
    const form = document.getElementById('api-key-form');
    const addBtn = document.getElementById('api-add-btn');
    if (form) {
        form.classList.toggle('show', state.showAddKeyForm);
    }
    if (addBtn) {
        addBtn.classList.toggle('active', state.showAddKeyForm);
        addBtn.innerHTML = state.showAddKeyForm ? '<i class="fa-solid fa-minus"></i>' : '<i class="fa-solid fa-plus"></i>';
    }
}

let currentMessageId = 0;
const pendingMessages = new Map();
let lastWorkspaceBounds = null;
let workspaceSuspended = false;

// =============================================
// INIT
// =============================================
async function init() {
    renderApps();
    setupSlider();
    setupStreamListener();
    setupResizeObserver();
    updateApiKeyFormVisibility();
    await loadConfig();
    setTimeout(updateLayout, 100);
}

function openExternal(url) {
    window.open(url, '_blank');
}

async function loadConfig() {
    if (!window.api?.getConfig) return;

    try {
        const config = await window.api.getConfig();
        applyConfigState(config);
    } catch (e) {
        console.error('Failed to load config:', e);
    }
}

function updateModelDisplay() {
    const label = document.getElementById('model-label');
    const trigger = document.getElementById('model-trigger');

    if (!state.hasApiKey) {
        trigger.classList.add('no-api-key');
        label.textContent = 'Set API Key';
    } else {
        trigger.classList.remove('no-api-key');
        let name = state.model;
        if (name.includes('gemini-2.5-flash')) name = '2.5 Flash';
        else if (name.includes('gemini-2.5-pro')) name = '2.5 Pro';
        else if (name.includes('gemini-2.0')) name = '2.0';
        else if (name.includes('gemini-1.5-flash')) name = '1.5 Flash';
        else if (name.includes('gemini-1.5-pro')) name = '1.5 Pro';
        else if (name.includes('gemini')) name = name.replace('models/', '').replace('gemini-', '');
        else name = name.replace('models/', '');
        label.textContent = name;
    }
}

function renderApps() {
    document.getElementById('app-grid').innerHTML = state.apps.map(app => `
        <div class="app-tile" onclick="openApp('${app.url}')">
            <i class="${app.icon}" style="color: ${app.color}"></i>
            <span>${app.name}</span>
        </div>
    `).join('');

    document.getElementById('taskbar-right').innerHTML = state.apps.map(app => `
        <div class="app-icon" onclick="openApp('${app.url}')" title="${app.name}">
            <i class="${app.icon}"></i>
        </div>
    `).join('');
}

// =============================================
// SETTINGS MODAL
// =============================================
async function openSettingsModal() {
    document.getElementById('settings-modal').classList.add('show');
    if (!workspaceSuspended) {
        workspaceSuspended = true;
        window.api?.resizeWorkspace?.({ x: 0, y: 0, width: 0, height: 0 });
    }
    await loadApiKeyStatus();
    if (state.hasApiKey) {
        loadModelList();
    }
    updateThinkingModeUI();
}

function closeSettingsModal() {
    document.getElementById('settings-modal').classList.remove('show');
    hideApiKeyForm();
    if (workspaceSuspended) {
        workspaceSuspended = false;
        if (lastWorkspaceBounds) {
            window.api?.resizeWorkspace?.(lastWorkspaceBounds);
        } else {
            updateLayout();
        }
    }
}

function handleModalClick(e) {
    if (e.target.id === 'settings-modal') {
        closeSettingsModal();
    }
}

async function loadApiKeyStatus() {
    if (!window.api?.getConfig) return null;

    try {
        const config = await window.api.getConfig();
        applyConfigState(config);
        const activeProfile = state.apiProfiles.find(p => p.id === state.activeProfileId);

        if (state.apiProfiles.length && state.hasApiKey) {
            const preview = activeProfile?.preview ? ` (${activeProfile.preview})` : '';
            const providerLabel = activeProfile ? getProviderLabel(activeProfile.provider) : '';
            const descriptor = [activeProfile?.label || 'Unnamed', providerLabel].filter(Boolean).join(' • ');
            setApiKeyStatus(`Active profile: ${descriptor || 'Ready'}${preview}`, 'success');
        } else if (state.apiProfiles.length) {
            setApiKeyStatus('API keys found but none are active. Activate one to continue.', 'error');
        } else {
            setApiKeyStatus('Add an API key to start chatting.');
        }

        updateApiKeyInputs();
        return config;
    } catch (e) {
        console.error('Failed to load API status:', e);
        setApiKeyStatus(`Failed to load API status: ${e.message}`, 'error');
        return null;
    }
}

async function saveApiKey() {
    if (!window.api?.addApiProfile) {
        setApiKeyStatus('API bridge unavailable', 'error');
        return;
    }

    if (!state.showAddKeyForm) {
        showApiKeyForm();
        return;
    }

    const labelInput = document.getElementById('api-label-input');
    const keyInput = document.getElementById('api-key-input');
    const btn = document.getElementById('save-key-btn');
    const label = labelInput.value.trim();
    const key = keyInput.value.trim();

    if (!key) {
        setApiKeyStatus('Please enter an API key', 'error');
        keyInput?.focus();
        return;
    }

    btn.disabled = true;
    btn.textContent = 'Saving...';
    setApiKeyStatus('Validating API key...');

    try {
        const result = await window.api.addApiProfile({ label, apiKey: key, provider: 'google' });

        if (result.success) {
            applyConfigState(result.config);
            hideApiKeyForm();
            btn.textContent = 'Save';
            setApiKeyStatus('API key saved and activated!', 'success');
            loadModelList();
        } else {
            btn.textContent = 'Save';
            setApiKeyStatus(result.error || 'Failed to save API key', 'error');
        }
    } catch (e) {
        btn.textContent = 'Save';
        setApiKeyStatus(`Error: ${e.message}`, 'error');
    }

    btn.disabled = false;
}

async function activateProfile(profileId) {
    if (!window.api?.activateApiProfile) {
        setApiKeyStatus('API bridge unavailable', 'error');
        return;
    }

    setApiKeyStatus('Switching active key...');
    try {
        const result = await window.api.activateApiProfile(profileId);
        if (result.success) {
            applyConfigState(result.config);
            const activeProfile = state.apiProfiles.find(p => p.id === state.activeProfileId);
            const providerLabel = activeProfile ? getProviderLabel(activeProfile.provider) : '';
            const descriptor = [activeProfile?.label || 'Unnamed', providerLabel].filter(Boolean).join(' • ');
            setApiKeyStatus(`Active API key updated: ${descriptor}.`, 'success');
            loadModelList();
        } else {
            setApiKeyStatus(result.error || 'Failed to activate key', 'error');
        }
    } catch (e) {
        setApiKeyStatus(`Error: ${e.message}`, 'error');
    }
}

async function removeProfile(profileId) {
    if (!window.api?.removeApiProfile) {
        setApiKeyStatus('API bridge unavailable', 'error');
        return;
    }

    const profile = state.apiProfiles.find(p => p.id === profileId);
    const confirmed = window.confirm(`Remove API key${profile ? ` "${profile.label}"` : ''}?`);
    if (!confirmed) return;

    setApiKeyStatus('Removing API key...');
    try {
        const result = await window.api.removeApiProfile(profileId);
        if (result.success) {
            applyConfigState(result.config);
            if (state.hasApiKey) {
                setApiKeyStatus('API key removed.', 'success');
                loadModelList();
            } else {
                setApiKeyStatus('All API keys removed. Add a new key to continue.');
                const modelListEl = document.getElementById('model-list');
                if (modelListEl) {
                    modelListEl.innerHTML = '<div style="color: #666; padding: 16px; text-align: center;">Add an API key to see models</div>';
                }
            }
        } else {
            setApiKeyStatus(result.error || 'Failed to remove key', 'error');
        }
    } catch (e) {
        setApiKeyStatus(`Error: ${e.message}`, 'error');
    }
}

async function loadModelList() {
    const list = document.getElementById('model-list');

    if (!state.hasApiKey) {
        list.innerHTML = '<div style="color: #666; padding: 16px; text-align: center;">Add an API key to see models</div>';
        return;
    }

    list.innerHTML = '<div class="loading-spinner"><i class="fa-solid fa-spinner"></i> Loading...</div>';

    try {
        const result = await window.api.fetchModels();

        if (result.error) {
            list.innerHTML = `<div style="color: #ff6b6b; padding: 16px;">${result.error}</div>`;
            return;
        }

        const models = result.models || [];

        if (models.length === 0) {
            list.innerHTML = '<div style="color: #666; padding: 16px;">No models available</div>';
            return;
        }

        list.innerHTML = models.map(m => `
            <div class="model-item ${m.id === state.model ? 'active' : ''}" onclick="selectModel('${m.id}')">
                <div>
                    <div class="model-name">${m.name}</div>
                    <div class="model-id">${m.id}</div>
                </div>
                ${m.supportsVision ? '<span class="model-badge">👁</span>' : ''}
            </div>
        `).join('');
    } catch (e) {
        list.innerHTML = `<div style="color: #ff6b6b; padding: 16px;">Error: ${e.message}</div>`;
    }
}

async function selectModel(modelId) {
    try {
        const result = await window.api.setModel(modelId);

        if (result.success) {
            state.model = modelId;
            updateModelDisplay();
            const activeProfile = state.apiProfiles.find(p => p.id === state.activeProfileId);
            if (activeProfile) {
                activeProfile.modelName = modelId;
                renderApiProfiles();
            }

            document.querySelectorAll('#model-list .model-item').forEach(item => {
                item.classList.remove('active');
            });
            event.target.closest('.model-item')?.classList.add('active');
        }
    } catch (e) {
        console.error('Failed to select model:', e);
    }
}

function setThinkingMode(mode) {
    state.mode = mode;
    updateThinkingModeUI();
}

function updateThinkingModeUI() {
    const modeLabel = document.getElementById('mode-label');
    const labels = { flash: 'Flash', pro: 'Pro', thinking: 'Think' }; 
    modeLabel.textContent = labels[state.mode] || 'Flash';
    document.querySelectorAll('.modal [data-mode]').forEach(item => {
        item.classList.toggle('active', item.dataset.mode === state.mode);
    });
}

// =============================================
// DROPDOWN MENUS
// =============================================
function toggleModelDropdown(e) {
    e.stopPropagation();
    const menu = document.getElementById('model-menu');
    const trigger = document.getElementById('model-trigger');
    const wasOpen = menu.classList.contains('show');

    closeAllDropdowns();

    if (!wasOpen) {
        menu.classList.add('show');
        trigger.classList.add('active');
        loadModelDropdown();
    }
}

function toggleModeDropdown(e) {
    e.stopPropagation();
    const menu = document.getElementById('mode-menu');
    const trigger = document.getElementById('mode-trigger');
    const wasOpen = menu.classList.contains('show');

    closeAllDropdowns();

    if (!wasOpen) {
        menu.classList.add('show');
        trigger.classList.add('active');
    }
}

function closeAllDropdowns() {
    document.querySelectorAll('.dropdown-menu').forEach(m => m.classList.remove('show'));
    document.querySelectorAll('.pill-section').forEach(t => t.classList.remove('active'));
}

async function loadModelDropdown() {
    const list = document.getElementById('model-list-dropdown');

    if (!state.hasApiKey) {
        list.innerHTML = `
            <div class="dropdown-item" style="color: #888; cursor: default;">
                <span class="check"></span>
                <span class="item-label">Add API key to see models</span>
            </div>
        `;
        return;
    }

    list.innerHTML = `
        <div class="dropdown-item" style="color: #888; cursor: default;">
            <span class="check"><i class="fa-solid fa-spinner fa-spin"></i></span>
            <span class="item-label">Loading models...</span>
        </div>
    `;

    try {
        const result = await window.api.fetchModels();

        if (result.error) {
            list.innerHTML = `
                <div class="dropdown-item" style="color: #f66; cursor: default;">
                    <span class="check"></span>
                    <span class="item-label">${result.error}</span>
                </div>
            `;
            return;
        }

        const models = result.models || [];

        if (models.length === 0) {
            list.innerHTML = `
                <div class="dropdown-item" style="color: #888; cursor: default;">
                    <span class="check"></span>
                    <span class="item-label">No models available</span>
                </div>
            `;
            return;
        }

        list.innerHTML = models.map(m => `
            <div class="dropdown-item ${m.id === state.model ? 'selected' : ''}" onclick="selectModelFromDropdown('${m.id}')">
                <span class="check">${m.id === state.model ? '✓' : ''}</span>
                <span class="item-label">${m.name}</span>
                ${m.supportsVision ? '<span class="item-badge">👁</span>' : ''}
            </div>
        `).join('');
    } catch (e) {
        list.innerHTML = `
            <div class="dropdown-item" style="color: #f66; cursor: default;">
                <span class="check"></span>
                <span class="item-label">Error: ${e.message}</span>
            </div>
        `;
    }
}

async function selectModelFromDropdown(modelId) {
    try {
        const result = await window.api.setModel(modelId);

        if (result.success) {
            state.model = modelId;
            updateModelDisplay();
            const activeProfile = state.apiProfiles.find(p => p.id === state.activeProfileId);
            if (activeProfile) {
                activeProfile.modelName = modelId;
                renderApiProfiles();
            }
            closeAllDropdowns();
        }
    } catch (e) {
        console.error('Failed to select model:', e);
    }
}

function selectMode(mode) {
    state.mode = mode;
    const modeLabel = document.getElementById('mode-label');
    const labels = { flash: 'Flash', pro: 'Pro', thinking: 'Think' };
    modeLabel.textContent = labels[mode] || 'Flash';

    document.querySelectorAll('#mode-menu .dropdown-item').forEach(item => {
        const isSelected = item.dataset.mode === mode;
        item.classList.toggle('selected', isSelected);
        item.querySelector('.check').textContent = isSelected ? '✓' : '';
    });

    document.querySelectorAll('.modal [data-mode]').forEach(item => {
        item.classList.toggle('active', item.dataset.mode === mode);
    });

    closeAllDropdowns();
}

document.addEventListener('click', (e) => {
    if (e.target.closest('.modal-overlay')) {
        return;
    }
    if (!e.target.closest('.dropdown-wrapper')) {
        closeAllDropdowns();
    }
});

// =============================================
// CHAT
// =============================================
function handleKey(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
}

async function sendMessage() {
    const input = document.getElementById('chat-input');
    const text = input.value.trim();
    if (!text) return;

    if (!state.hasApiKey) {
        openSettingsModal();
        return;
    }

    addMessage(text, 'user');
    input.value = '';
    setStatus('THINKING...');

    const messageId = ++currentMessageId;

    const aiMsg = document.createElement('div');
    aiMsg.className = 'msg ai typing';
    aiMsg.id = `msg-${messageId}`;
    aiMsg.innerHTML = '<span class="thinking-dots">●●●</span>';
    document.getElementById('chat-history').appendChild(aiMsg);
    document.getElementById('chat-history').scrollTop = 999999;

    pendingMessages.set(messageId, { element: aiMsg, text: '' });

    window.api.askAIStream({
        prompt: text,
        useVision: state.visionActive,
        history: state.history,
        messageId: messageId,
        thinkingMode: state.mode
    });

    state.history.push({ role: 'user', text });
}

function setupStreamListener() {
    if (!window.api?.onAIStreamChunk) return;

    window.api.onAIStreamChunk((data) => {
        const { messageId, chunk, done } = data;
        const pending = pendingMessages.get(messageId);
        if (!pending) return;

        if (done) {
            pending.element.classList.remove('typing');

            const copyBtn = document.createElement('button');
            copyBtn.className = 'copy-btn';
            copyBtn.textContent = 'Copy';
            copyBtn.onclick = () => {
                navigator.clipboard.writeText(pending.text);
                copyBtn.textContent = 'Copied!';
                setTimeout(() => copyBtn.textContent = 'Copy', 1500);
            };
            pending.element.appendChild(copyBtn);

            state.history.push({ role: 'ai', text: pending.text });
            pendingMessages.delete(messageId);
            setStatus('READY');
        } else {
            if (pending.text === '') pending.element.innerHTML = '';
            pending.text += chunk;
            pending.element.innerHTML = renderMarkdown(pending.text);
            document.getElementById('chat-history').scrollTop = 999999;
            setStatus('STREAMING...');
        }
    });
}

function renderMarkdown(text) {
    return text
        .replace(/```(\w*)\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>')
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>')
        .replace(/\n/g, '<br>');
}

function addMessage(text, type) {
    const history = document.getElementById('chat-history');
    const msg = document.createElement('div');
    msg.className = `msg ${type}`;
    msg.innerHTML = type === 'ai' ? renderMarkdown(text) : text;
    history.appendChild(msg);
    history.scrollTop = 999999;
}

function clearChat() {
    document.getElementById('chat-history').innerHTML = '<div class="msg ai">Chat cleared. How can I assist you?</div>';
    state.history = [];
}

// =============================================
// LAYOUT
// =============================================
function setupSlider() {
    const slider = document.getElementById('slider');
    const aiPanel = document.getElementById('ai-panel');
    const viewport = document.getElementById('viewport');
    let isDragging = false;

    slider.addEventListener('mousedown', (e) => {
        isDragging = true;
        document.body.style.cursor = 'col-resize';
        aiPanel.style.transition = 'none';
        e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        const rect = viewport.getBoundingClientRect();
        let w = e.clientX - rect.left - 8;
        w = Math.max(0, Math.min(rect.width - 16, w));
        aiPanel.style.width = w + 'px';
        updateLayout();
    });

    document.addEventListener('mouseup', () => {
        if (!isDragging) return;
        isDragging = false;
        document.body.style.cursor = '';
        aiPanel.style.transition = 'width 0.3s ease';
        updateLayout();
    });
}

function updateLayout() {
    const ws = document.getElementById('workspace');
    if (!ws) return;

    const rect = ws.getBoundingClientRect();
    const browserBar = document.getElementById('browser-bar');
    const barHeight = browserBar ? browserBar.offsetHeight : 36;

    const bounds = {
        x: Math.round(rect.x),
        y: Math.round(rect.y) + barHeight,
        width: Math.round(rect.width),
        height: Math.round(rect.height) - barHeight
    };
    lastWorkspaceBounds = bounds;

    if (workspaceSuspended) return;
    if (bounds.width > 50 && bounds.height > 50) {
        window.api?.resizeWorkspace?.(bounds);
    } else {
        window.api?.resizeWorkspace?.({ x: 0, y: 0, width: 0, height: 0 });
    }
}

function cyclePreset() {
    state.presetIndex = (state.presetIndex + 1) % 3;
    const aiPanel = document.getElementById('ai-panel');
    aiPanel.style.width = state.presets[state.presetIndex];
    setTimeout(updateLayout, 50);
    setTimeout(updateLayout, 150);
    setTimeout(updateLayout, 350);
}

function togglePanel(side) {
    const aiPanel = document.getElementById('ai-panel');
    const viewport = document.getElementById('viewport');
    const viewportWidth = viewport.offsetWidth - 24;
    const currentWidth = aiPanel.offsetWidth;
    const pct = (currentWidth / viewportWidth) * 100;

    if (side === 'ai') {
        if (pct > 95) {
            aiPanel.style.width = '50%';
        } else {
            aiPanel.style.width = '100%';
        }
    } else {
        if (pct < 5) {
            aiPanel.style.width = '50%';
        } else {
            aiPanel.style.width = '0%';
        }
    }

    setTimeout(updateLayout, 50);
    setTimeout(updateLayout, 150);
    setTimeout(updateLayout, 300);
    setTimeout(updateLayout, 400);
}

function setupResizeObserver() {
    const workspace = document.getElementById('workspace');
    if (!workspace) return;

    const observer = new ResizeObserver(() => {
        updateLayout();
    });

    observer.observe(workspace);
}

// =============================================
// MISC
// =============================================
function toggleVision() {
    state.visionActive = !state.visionActive;
    const btn = document.getElementById('vision-btn');
    btn.classList.toggle('active', state.visionActive);
    btn.querySelector('i').className = state.visionActive ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
}

function openApp(url) {
    document.getElementById('url-display').textContent = url;
    document.getElementById('app-grid').classList.add('hidden');
    window.api?.navigate?.(url);
    updateLayout();
    setTimeout(updateLayout, 100);
    setTimeout(updateLayout, 300);
}

function goHome() {
    document.getElementById('url-display').textContent = 'No page loaded';
    document.getElementById('app-grid').classList.remove('hidden');
    window.api?.hideBrowser?.();
}

function browserBack() { window.api?.goBack?.(); }
function browserReload() { window.api?.reload?.(); }
function closeBrowser() { goHome(); }
function setStatus(text) { document.getElementById('status-text').textContent = text; }

// =============================================
// INIT
// =============================================
init();

window.api?.onBrowserUpdate?.((url) => {
    document.getElementById('url-display').textContent = url;
});

window.api?.onConfigLoaded?.((config) => {
    applyConfigState(config);
});
