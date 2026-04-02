/**
 * Module de base de données SQLite
 * Gère la persistence des conversations
 */

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

// Assurer l'existence du dossier data
const dataDir = path.join(__dirname, '../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'conversations.db');
const db = new Database(dbPath);

// Activer les clés étrangères
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Initialisation des tables
db.exec(`
  CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL DEFAULT 'Nouvelle conversation',
    model TEXT DEFAULT 'llama3',
    system_prompt TEXT DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    default_model TEXT DEFAULT 'gemma2:2b',
    temperature REAL DEFAULT 0.7,
    max_tokens INTEGER DEFAULT 2048,
    system_prompt TEXT DEFAULT '',
    api_key TEXT DEFAULT '',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  -- Insérer les paramètres par défaut si ils n'existent pas
  INSERT OR IGNORE INTO settings (id) VALUES (1);
`);

// Statements préparés pour les performances
const statements = {
  // Conversations
  createConversation: db.prepare(
    'INSERT INTO conversations (title, model, system_prompt) VALUES (?, ?, ?)'
  ),
  getAllConversations: db.prepare(
    'SELECT * FROM conversations ORDER BY updated_at DESC'
  ),
  getConversation: db.prepare(
    'SELECT * FROM conversations WHERE id = ?'
  ),
  updateConversation: db.prepare(
    'UPDATE conversations SET title = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
  ),
  updateConversationModel: db.prepare(
    'UPDATE conversations SET model = ?, system_prompt = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
  ),
  deleteConversation: db.prepare(
    'DELETE FROM conversations WHERE id = ?'
  ),
  
  // Messages
  addMessage: db.prepare(
    'INSERT INTO messages (conversation_id, role, content) VALUES (?, ?, ?)'
  ),
  getMessages: db.prepare(
    'SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC'
  ),
  deleteMessages: db.prepare(
    'DELETE FROM messages WHERE conversation_id = ?'
  ),
  
  // Settings
  getSettings: db.prepare('SELECT * FROM settings WHERE id = 1'),
  updateSettings: db.prepare(`
    UPDATE settings 
    SET default_model = ?, temperature = ?, max_tokens = ?, system_prompt = ?, api_key = ?, updated_at = CURRENT_TIMESTAMP 
    WHERE id = 1
  `)
};

/**
 * Crée une nouvelle conversation
 */
function createConversation(title = 'Nouvelle conversation', model = 'gemma2:2b', systemPrompt = '') {
  const result = statements.createConversation.run(title, model, systemPrompt);
  return {
    id: result.lastInsertRowid,
    title,
    model,
    system_prompt: systemPrompt,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
}

/**
 * Récupère toutes les conversations
 */
function getAllConversations() {
  return statements.getAllConversations.all();
}

/**
 * Récupère une conversation avec ses messages
 */
function getConversation(id) {
  const conversation = statements.getConversation.get(id);
  if (!conversation) return null;
  
  const messages = statements.getMessages.all(id);
  return {
    ...conversation,
    messages
  };
}

/**
 * Met à jour le titre d'une conversation
 */
function updateConversation(id, title) {
  const result = statements.updateConversation.run(title, id);
  return result.changes > 0;
}

/**
 * Met à jour le modèle d'une conversation
 */
function updateConversationModel(id, model, systemPrompt) {
  const result = statements.updateConversationModel.run(model, systemPrompt, id);
  return result.changes > 0;
}

/**
 * Supprime une conversation et ses messages
 */
function deleteConversation(id) {
  const result = statements.deleteConversation.run(id);
  return result.changes > 0;
}

/**
 * Ajoute un message à une conversation
 */
function addMessage(conversationId, role, content) {
  const result = statements.addMessage.run(conversationId, role, content);
  
  // Met à jour le timestamp de la conversation
  db.prepare('UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(conversationId);
  
  return {
    id: result.lastInsertRowid,
    conversation_id: conversationId,
    role,
    content,
    created_at: new Date().toISOString()
  };
}

/**
 * Récupère les messages d'une conversation
 */
function getMessages(conversationId) {
  return statements.getMessages.all(conversationId);
}

/**
 * Récupère les paramètres globaux
 */
function getSettings() {
  return statements.getSettings.get();
}

/**
 * Met à jour les paramètres globaux
 */
function updateSettings(settings) {
  const current = getSettings();
  const result = statements.updateSettings.run(
    settings.default_model || current.default_model,
    settings.temperature ?? current.temperature,
    settings.max_tokens || current.max_tokens,
    settings.system_prompt !== undefined ? settings.system_prompt : current.system_prompt,
    settings.api_key !== undefined ? settings.api_key : current.api_key
  );
  return result.changes > 0;
}

/**
 * Exporte une conversation au format JSON
 */
function exportConversation(id) {
  const conversation = getConversation(id);
  if (!conversation) return null;
  
  return {
    ...conversation,
    exported_at: new Date().toISOString()
  };
}

/**
 * Exporte une conversation au format texte
 */
function exportConversationText(id) {
  const conversation = getConversation(id);
  if (!conversation) return null;
  
  let text = `# ${conversation.title}\n`;
  text += `Modèle: ${conversation.model}\n`;
  text += `Date: ${conversation.created_at}\n`;
  text += `---\n\n`;
  
  for (const msg of conversation.messages) {
    const role = msg.role === 'user' ? 'Utilisateur' : 'Assistant';
    text += `## ${role}\n${msg.content}\n\n`;
  }
  
  return text;
}

module.exports = {
  createConversation,
  getAllConversations,
  getConversation,
  updateConversation,
  updateConversationModel,
  deleteConversation,
  addMessage,
  getMessages,
  getSettings,
  updateSettings,
  exportConversation,
  exportConversationText
};
