/**
 * PrumaGPT Chat - Application Frontend
 * Interface style ChatGPT avec API PrumaGPT
 */

// État global de l'application
const AppState = {
  currentConversationId: null,
  conversations: [],
  settings: {
    default_model: 'gemma2:2b',
    temperature: 0.7,
    max_tokens: 2048,
    system_prompt: '',
    api_key: ''
  },
  isGenerating: false,
  abortController: null,
  sidebarOpen: true,
  availableModels: []
};

// ============================================
// INITIALISATION
// ============================================

document.addEventListener('DOMContentLoaded', async () => {
  lucide.createIcons();
  await initializeApp();
  setupEventListeners();
  setupAutoResize();
});

async function initializeApp() {
  try {
    // Charger les paramètres d'abord (pour avoir la clé API)
    await loadSettings();
    
    // Vérifier la connexion à l'API
    await checkAPIConnection();
    
    // Charger les conversations
    await loadConversations();
    
    // Mettre à jour l'UI
    updateConnectionStatus(true);
  } catch (error) {
    console.error('Erreur initialisation:', error);
    updateConnectionStatus(false, error.message);
  }
}

// ============================================
// API FUNCTIONS
// ============================================

async function checkAPIConnection() {
  try {
    // Vérifier si la clé API est configurée
    if (!AppState.settings.api_key) {
      console.log('Clé API non configurée');
      return false;
    }
    
    const response = await fetch('/api/ollama/status');
    const data = await response.json();
    
    if (data.success) {
      AppState.availableModels = [
        'gemma2:2b', 'gemma2:9b', 'llama3.1:8b', 'llama3.2:3b',
        'mistral:7b', 'qwen2.5:7b', 'deepseek-r1:7b', 'phi4:14b',
        'claude-3-haiku', 'claude-3-sonnet'
      ];
      return true;
    }
    throw new Error(data.message || 'API non disponible');
  } catch (error) {
    console.error('Erreur connexion API:', error);
    return false;
  }
}

async function loadSettings() {
  try {
    const response = await fetch('/api/settings');
    const data = await response.json();
    if (data.success) {
      AppState.settings = { ...AppState.settings, ...data.settings };
      updateSettingsUI();
    }
  } catch (error) {
    console.error('Erreur chargement paramètres:', error);
  }
}

async function saveSettings() {
  try {
    const settings = {
      default_model: document.getElementById('setting-model').value,
      temperature: parseFloat(document.getElementById('setting-temperature').value),
      max_tokens: parseInt(document.getElementById('setting-max-tokens').value),
      system_prompt: document.getElementById('setting-system-prompt').value,
      api_key: document.getElementById('setting-api-key').value.trim()
    };
    
    // Validation de la clé API
    if (!settings.api_key) {
      showNotification('Clé API requise', 'error');
      return;
    }
    
    const response = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings)
    });
    
    const data = await response.json();
    if (data.success) {
      AppState.settings = settings;
      showNotification('Paramètres enregistrés', 'success');
      closeSettingsModal();
      // Re-vérifier la connexion avec la nouvelle clé
      await checkAPIConnection();
    }
  } catch (error) {
    showNotification('Erreur lors de la sauvegarde', 'error');
  }
}

async function loadConversations() {
  try {
    const response = await fetch('/api/conversations');
    const data = await response.json();
    if (data.success) {
      AppState.conversations = data.conversations;
      renderConversationsList();
    }
  } catch (error) {
    console.error('Erreur chargement conversations:', error);
  }
}

async function createConversation(title = 'Nouvelle conversation') {
  try {
    const response = await fetch('/api/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        model: AppState.settings.default_model,
        systemPrompt: AppState.settings.system_prompt
      })
    });
    
    const data = await response.json();
    if (data.success) {
      AppState.conversations.unshift(data.conversation);
      AppState.currentConversationId = data.conversation.id;
      renderConversationsList();
      loadConversation(data.conversation.id);
      return data.conversation;
    }
  } catch (error) {
    showNotification('Erreur création conversation', 'error');
  }
}

async function loadConversation(id) {
  try {
    const response = await fetch(`/api/conversations/${id}`);
    const data = await response.json();
    
    if (data.success) {
      AppState.currentConversationId = id;
      renderMessages(data.conversation.messages);
      updateChatTitle(data.conversation.title);
      highlightActiveConversation(id);
      hideWelcomeMessage();
    }
  } catch (error) {
    console.error('Erreur chargement conversation:', error);
  }
}

async function deleteConversation(id) {
  if (!confirm('Supprimer cette conversation ?')) return;
  
  try {
    const response = await fetch(`/api/conversations/${id}`, { method: 'DELETE' });
    const data = await response.json();
    
    if (data.success) {
      AppState.conversations = AppState.conversations.filter(c => c.id !== id);
      renderConversationsList();
      
      if (AppState.currentConversationId === id) {
        AppState.currentConversationId = null;
        clearMessages();
        showWelcomeMessage();
        updateChatTitle('Nouvelle conversation');
      }
    }
  } catch (error) {
    showNotification('Erreur suppression', 'error');
  }
}

async function renameConversation(id, newTitle) {
  try {
    const response = await fetch(`/api/conversations/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: newTitle })
    });
    
    const data = await response.json();
    if (data.success) {
      const conv = AppState.conversations.find(c => c.id === id);
      if (conv) conv.title = newTitle;
      renderConversationsList();
      if (AppState.currentConversationId === id) {
        updateChatTitle(newTitle);
      }
    }
  } catch (error) {
    showNotification('Erreur renommage', 'error');
  }
}

async function addMessageToDB(conversationId, role, content) {
  try {
    await fetch(`/api/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role, content })
    });
  } catch (error) {
    console.error('Erreur sauvegarde message:', error);
  }
}

async function exportConversation(format = 'json') {
  if (!AppState.currentConversationId) {
    showNotification('Aucune conversation à exporter', 'error');
    return;
  }
  
  try {
    const response = await fetch(`/api/conversations/${AppState.currentConversationId}/export?format=${format}`);
    const blob = await response.blob();
    
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `conversation-${AppState.currentConversationId}.${format}`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
    
    showNotification('Conversation exportée', 'success');
  } catch (error) {
    showNotification('Erreur export', 'error');
  }
}

// ============================================
// CHAT FUNCTIONS
// ============================================

async function sendMessage() {
  const input = document.getElementById('chat-input');
  const content = input.value.trim();
  
  if (!content || AppState.isGenerating) return;
  
  // Créer une conversation si nécessaire
  if (!AppState.currentConversationId) {
    const conv = await createConversation(content.slice(0, 50) + '...');
    if (!conv) return;
  }
  
  // Ajouter le message utilisateur
  const userMessage = { role: 'user', content };
  addMessageToUI(userMessage);
  await addMessageToDB(AppState.currentConversationId, 'user', content);
  
  // Vider l'input
  input.value = '';
  input.style.height = 'auto';
  
  // Cacher le message de bienvenue
  hideWelcomeMessage();
  
  // Démarrer la génération
  await generateResponse(content);
}

async function generateResponse(userContent) {
  AppState.isGenerating = true;
  showTypingIndicator();
  updateSendButtonState();
  
  // Créer le conteneur pour la réponse
  const messageId = 'msg-' + Date.now();
  const assistantMessage = { role: 'assistant', content: '', id: messageId };
  addMessageToUI(assistantMessage);
  
  const contentDiv = document.getElementById(`content-${messageId}`);
  let fullContent = '';
  
  try {
    // Préparer les messages
    const messages = [
      { role: 'system', content: AppState.settings.system_prompt },
      { role: 'user', content: userContent }
    ];
    
    // Appel API avec streaming
    const response = await fetch('/api/ollama/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: AppState.settings.default_model,
        messages,
        temperature: AppState.settings.temperature,
        maxTokens: AppState.settings.max_tokens,
        conversationId: AppState.currentConversationId
      })
    });
    
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split('\n').filter(line => line.trim());
      
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            
            if (data.error) {
              throw new Error(data.error);
            }
            
            if (data.chunk) {
              fullContent += data.chunk;
              updateMessageContent(messageId, fullContent);
            }
            
            if (data.done) {
              break;
            }
          } catch (e) {
            console.error('Erreur parsing SSE:', e);
          }
        }
      }
    }
    
    // Sauvegarder la réponse complète
    await addMessageToDB(AppState.currentConversationId, 'assistant', fullContent);
    
  } catch (error) {
    console.error('Erreur génération:', error);
    updateMessageContent(messageId, `**Erreur:** ${error.message}`);
  } finally {
    AppState.isGenerating = false;
    hideTypingIndicator();
    updateSendButtonState();
    highlightCode();
  }
}

function stopGeneration() {
  AppState.isGenerating = false;
  hideTypingIndicator();
  updateSendButtonState();
}

// ============================================
// UI FUNCTIONS
// ============================================

function addMessageToUI(message) {
  const container = document.getElementById('chat-messages');
  const messageId = message.id || 'msg-' + Date.now();
  
  const messageDiv = document.createElement('div');
  messageDiv.id = messageId;
  messageDiv.className = 'message-enter flex gap-4 p-4 hover:bg-gray-900/50 rounded-lg';
  
  const isUser = message.role === 'user';
  const avatarBg = isUser ? 'bg-blue-600' : 'bg-green-600';
  const avatarIcon = isUser ? 'user' : 'bot';
  
  const content = isUser 
    ? escapeHtml(message.content) 
    : renderMarkdown(message.content);
  
  messageDiv.innerHTML = `
    <div class="flex-shrink-0">
      <div class="w-8 h-8 ${avatarBg} rounded-full flex items-center justify-center">
        <i data-lucide="${avatarIcon}" class="w-4 h-4 text-white"></i>
      </div>
    </div>
    <div class="flex-1 min-w-0">
      <div class="font-medium text-sm text-gray-400 mb-1">
        ${isUser ? 'Vous' : 'Assistant'}
      </div>
      <div id="content-${messageId}" class="markdown-content text-sm leading-relaxed ${isUser ? '' : 'prose prose-invert max-w-none'}">
        ${content}
      </div>
      ${!isUser ? `
        <div class="flex gap-2 mt-2 opacity-0 hover:opacity-100 transition-opacity">
          <button onclick="copyMessage('${messageId}')" class="p-1 hover:bg-gray-800 rounded" title="Copier">
            <i data-lucide="copy" class="w-4 h-4 text-gray-500"></i>
          </button>
          <button onclick="regenerateMessage('${messageId}')" class="p-1 hover:bg-gray-800 rounded" title="Régénérer">
            <i data-lucide="refresh-cw" class="w-4 h-4 text-gray-500"></i>
          </button>
        </div>
      ` : ''}
    </div>
  `;
  
  container.appendChild(messageDiv);
  lucide.createIcons();
  scrollToBottom();
}

function updateMessageContent(messageId, content) {
  const contentDiv = document.getElementById(`content-${messageId}`);
  if (contentDiv) {
    contentDiv.innerHTML = renderMarkdown(content);
    scrollToBottom();
  }
}

function renderMarkdown(content) {
  if (!content) return '';
  
  // Configurer marked
  marked.setOptions({
    highlight: function(code, lang) {
      if (lang && hljs.getLanguage(lang)) {
        return hljs.highlight(code, { language: lang }).value;
      }
      return hljs.highlightAuto(code).value;
    },
    langPrefix: 'hljs language-',
    breaks: true,
    gfm: true
  });
  
  // Rendre le markdown
  const html = marked.parse(content);
  
  // Nettoyer avec DOMPurify
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'p', 'br', 'strong', 'em', 'u', 'strike', 'code', 'pre', 'blockquote',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'ul', 'ol', 'li',
      'a', 'img',
      'table', 'thead', 'tbody', 'tr', 'th', 'td',
      'div', 'span'
    ],
    ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'class', 'language']
  });
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function highlightCode() {
  document.querySelectorAll('pre code').forEach((block) => {
    hljs.highlightElement(block);
  });
}

function renderConversationsList() {
  const container = document.getElementById('conversations-list');
  container.innerHTML = '';
  
  AppState.conversations.forEach(conv => {
    const div = document.createElement('div');
    div.className = `group flex items-center gap-2 p-3 rounded-lg cursor-pointer transition-colors ${
      conv.id === AppState.currentConversationId ? 'bg-gray-800' : 'hover:bg-gray-800/50'
    }`;
    div.dataset.id = conv.id;
    
    div.innerHTML = `
      <i data-lucide="message-square" class="w-4 h-4 text-gray-500 flex-shrink-0"></i>
      <span class="flex-1 truncate text-sm">${escapeHtml(conv.title)}</span>
      <div class="hidden group-hover:flex gap-1">
        <button class="rename-btn p-1 hover:bg-gray-700 rounded" title="Renommer">
          <i data-lucide="edit-2" class="w-3 h-3"></i>
        </button>
        <button class="delete-btn p-1 hover:bg-red-900/50 rounded text-red-400" title="Supprimer">
          <i data-lucide="trash-2" class="w-3 h-3"></i>
        </button>
      </div>
    `;
    
    // Click sur la conversation
    div.addEventListener('click', (e) => {
      if (!e.target.closest('.rename-btn') && !e.target.closest('.delete-btn')) {
        loadConversation(conv.id);
      }
    });
    
    // Renommer
    div.querySelector('.rename-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const newTitle = prompt('Nouveau titre:', conv.title);
      if (newTitle && newTitle.trim()) {
        renameConversation(conv.id, newTitle.trim());
      }
    });
    
    // Supprimer
    div.querySelector('.delete-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteConversation(conv.id);
    });
    
    container.appendChild(div);
  });
  
  lucide.createIcons();
}

function renderMessages(messages) {
  const container = document.getElementById('chat-messages');
  container.innerHTML = '';
  
  if (!messages || messages.length === 0) {
    showWelcomeMessage();
    return;
  }
  
  hideWelcomeMessage();
  messages.forEach(msg => addMessageToUI(msg));
  highlightCode();
}

// ============================================
// UI HELPERS
// ============================================

function updateConnectionStatus(connected, message = '') {
  const statusEl = document.getElementById('connection-status');
  if (connected) {
    statusEl.innerHTML = `
      <span class="w-2 h-2 rounded-full bg-green-500"></span>
      <span>Connecté</span>
    `;
    statusEl.className = 'flex items-center gap-2 text-sm text-green-400';
  } else {
    statusEl.innerHTML = `
      <span class="w-2 h-2 rounded-full bg-red-500"></span>
      <span>${message || 'Déconnecté'}</span>
    `;
    statusEl.className = 'flex items-center gap-2 text-sm text-red-400';
  }
}

function updateChatTitle(title) {
  document.getElementById('current-chat-title').textContent = title;
}

function highlightActiveConversation(id) {
  document.querySelectorAll('#conversations-list > div').forEach(el => {
    if (parseInt(el.dataset.id) === id) {
      el.classList.add('bg-gray-800');
      el.classList.remove('hover:bg-gray-800/50');
    } else {
      el.classList.remove('bg-gray-800');
      el.classList.add('hover:bg-gray-800/50');
    }
  });
}

function showTypingIndicator() {
  document.getElementById('typing-indicator').classList.remove('hidden');
}

function hideTypingIndicator() {
  document.getElementById('typing-indicator').classList.add('hidden');
}

function updateSendButtonState() {
  const btn = document.getElementById('send-btn');
  btn.disabled = AppState.isGenerating;
}

function showWelcomeMessage() {
  document.getElementById('welcome-message').classList.remove('hidden');
}

function hideWelcomeMessage() {
  document.getElementById('welcome-message').classList.add('hidden');
}

function clearMessages() {
  document.getElementById('chat-messages').innerHTML = '';
}

function scrollToBottom() {
  const container = document.getElementById('chat-messages');
  container.scrollTop = container.scrollHeight;
}

function updateSettingsUI() {
  document.getElementById('setting-model').value = AppState.settings.default_model || 'gemma2:2b';
  document.getElementById('setting-temperature').value = AppState.settings.temperature;
  document.getElementById('temp-value').textContent = AppState.settings.temperature;
  document.getElementById('setting-max-tokens').value = AppState.settings.max_tokens;
  document.getElementById('setting-system-prompt').value = AppState.settings.system_prompt || '';
  
  // Afficher la clé API (masquée si elle existe déjà)
  const apiKeyInput = document.getElementById('setting-api-key');
  if (AppState.settings.api_key && AppState.settings.api_key.includes('***')) {
    apiKeyInput.placeholder = 'Clé API déjà configurée (***...)';
    apiKeyInput.value = '';
  }
}

function updateModelSelect() {
  const select = document.getElementById('setting-model');
  select.innerHTML = '';
  
  AppState.availableModels.forEach(model => {
    const option = document.createElement('option');
    option.value = model.split(':')[0]; // Prendre juste le nom sans tag
    option.textContent = model;
    select.appendChild(option);
  });
  
  // Sélectionner le modèle par défaut si disponible
  if (AppState.settings.default_model) {
    const baseModel = AppState.settings.default_model.split(':')[0];
    const option = select.querySelector(`option[value="${baseModel}"]`);
    if (option) option.selected = true;
  }
}

function showNotification(message, type = 'info') {
  // Créer une notification toast
  const toast = document.createElement('div');
  const colors = {
    success: 'bg-green-600',
    error: 'bg-red-600',
    info: 'bg-blue-600'
  };
  
  toast.className = `fixed bottom-4 right-4 ${colors[type] || colors.info} text-white px-4 py-2 rounded-lg shadow-lg z-50 animate-fadeIn`;
  toast.textContent = message;
  
  document.body.appendChild(toast);
  
  setTimeout(() => {
    toast.remove();
  }, 3000);
}

function openSettingsModal() {
  document.getElementById('settings-modal').classList.remove('hidden');
  document.getElementById('settings-modal').classList.add('flex');
  updateSettingsUI();
}

function closeSettingsModal() {
  document.getElementById('settings-modal').classList.add('hidden');
  document.getElementById('settings-modal').classList.remove('flex');
}

function toggleSidebar() {
  AppState.sidebarOpen = !AppState.sidebarOpen;
  const sidebar = document.getElementById('sidebar');
  
  if (AppState.sidebarOpen) {
    sidebar.classList.remove('sidebar-hidden');
    document.getElementById('mobile-overlay').classList.add('hidden');
  } else {
    sidebar.classList.add('sidebar-hidden');
    if (window.innerWidth < 1024) {
      document.getElementById('mobile-overlay').classList.remove('hidden');
    }
  }
}

function copyMessage(messageId) {
  const contentDiv = document.getElementById(`content-${messageId}`);
  const text = contentDiv.textContent;
  
  navigator.clipboard.writeText(text).then(() => {
    showNotification('Message copié', 'success');
  });
}

function regenerateMessage(messageId) {
  // À implémenter : régénérer la dernière réponse
  showNotification('Fonctionnalité en développement', 'info');
}

// ============================================
// EVENT LISTENERS
// ============================================

function setupEventListeners() {
  // Nouvelle conversation
  document.getElementById('new-chat-btn').addEventListener('click', () => {
    AppState.currentConversationId = null;
    clearMessages();
    showWelcomeMessage();
    updateChatTitle('Nouvelle conversation');
    renderConversationsList();
  });
  
  // Envoi message
  document.getElementById('send-btn').addEventListener('click', sendMessage);
  
  document.getElementById('chat-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });
  
  // Arrêter génération
  document.getElementById('stop-btn').addEventListener('click', stopGeneration);
  
  // Sidebar
  document.getElementById('sidebar-toggle').addEventListener('click', toggleSidebar);
  document.getElementById('sidebar-toggle-desktop').addEventListener('click', toggleSidebar);
  document.getElementById('mobile-overlay').addEventListener('click', toggleSidebar);
  
  // Paramètres
  document.getElementById('settings-btn').addEventListener('click', openSettingsModal);
  document.getElementById('close-settings').addEventListener('click', closeSettingsModal);
  document.getElementById('save-settings').addEventListener('click', saveSettings);
  document.getElementById('reset-settings').addEventListener('click', () => {
    AppState.settings = {
      default_model: 'gemma2:2b',
      temperature: 0.7,
      max_tokens: 2048,
      system_prompt: '',
      api_key: ''
    };
    document.getElementById('setting-api-key').value = '';
    updateSettingsUI();
  });
  
  // Température slider
  document.getElementById('setting-temperature').addEventListener('input', (e) => {
    document.getElementById('temp-value').textContent = e.target.value;
  });
  
  // Export
  document.getElementById('export-btn').addEventListener('click', () => {
    exportConversation('json');
  });
  
  // Suggestion chips
  document.querySelectorAll('.suggestion-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.getElementById('chat-input').value = chip.textContent;
      sendMessage();
    });
  });
  
  // Effacer tout
  document.getElementById('clear-all-btn').addEventListener('click', async () => {
    if (!confirm('Supprimer toutes les conversations ? Cette action est irréversible.')) return;
    
    for (const conv of [...AppState.conversations]) {
      await fetch(`/api/conversations/${conv.id}`, { method: 'DELETE' });
    }
    
    AppState.conversations = [];
    AppState.currentConversationId = null;
    renderConversationsList();
    clearMessages();
    showWelcomeMessage();
    updateChatTitle('Nouvelle conversation');
  });
  
  // Fermer modal sur click extérieur
  document.getElementById('settings-modal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) {
      closeSettingsModal();
    }
  });
}

function setupAutoResize() {
  const textarea = document.getElementById('chat-input');
  
  textarea.addEventListener('input', () => {
    textarea.style.height = 'auto';
    textarea.style.height = Math.min(textarea.scrollHeight, 128) + 'px';
  });
}

// Exposer les fonctions globalement pour les boutons inline
window.copyMessage = copyMessage;
window.regenerateMessage = regenerateMessage;
