/**
 * Routes API pour la gestion des conversations
 */

const express = require('express');
const router = express.Router();
const db = require('../database');

/**
 * GET /api/conversations
 * Liste toutes les conversations
 */
router.get('/', (req, res) => {
  try {
    const conversations = db.getAllConversations();
    res.json({ success: true, conversations });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/conversations
 * Crée une nouvelle conversation
 */
router.post('/', (req, res) => {
  try {
    const { title, model, systemPrompt } = req.body;
    const conversation = db.createConversation(title, model, systemPrompt);
    res.status(201).json({ success: true, conversation });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/conversations/:id
 * Récupère une conversation avec ses messages
 */
router.get('/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const conversation = db.getConversation(id);
    
    if (!conversation) {
      return res.status(404).json({ success: false, error: 'Conversation non trouvée' });
    }
    
    res.json({ success: true, conversation });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PUT /api/conversations/:id
 * Met à jour une conversation (titre)
 */
router.put('/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { title, model, systemPrompt } = req.body;
    
    let updated = false;
    
    if (title !== undefined) {
      updated = db.updateConversation(id, title) || updated;
    }
    
    if (model !== undefined || systemPrompt !== undefined) {
      updated = db.updateConversationModel(id, model, systemPrompt) || updated;
    }
    
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Conversation non trouvée' });
    }
    
    res.json({ success: true, message: 'Conversation mise à jour' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * DELETE /api/conversations/:id
 * Supprime une conversation
 */
router.delete('/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const deleted = db.deleteConversation(id);
    
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Conversation non trouvée' });
    }
    
    res.json({ success: true, message: 'Conversation supprimée' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/conversations/:id/messages
 * Ajoute un message à une conversation
 */
router.post('/:id/messages', (req, res) => {
  try {
    const conversationId = parseInt(req.params.id);
    const { role, content } = req.body;
    
    if (!role || !content) {
      return res.status(400).json({ 
        success: false, 
        error: 'role et content sont requis' 
      });
    }
    
    if (!['user', 'assistant', 'system'].includes(role)) {
      return res.status(400).json({ 
        success: false, 
        error: 'role doit être user, assistant ou system' 
      });
    }
    
    const message = db.addMessage(conversationId, role, content);
    res.status(201).json({ success: true, message });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/conversations/:id/export
 * Exporte une conversation en JSON
 */
router.get('/:id/export', (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const format = req.query.format || 'json';
    
    if (format === 'text') {
      const text = db.exportConversationText(id);
      if (!text) {
        return res.status(404).json({ success: false, error: 'Conversation non trouvée' });
      }
      res.setHeader('Content-Type', 'text/plain');
      res.setHeader('Content-Disposition', `attachment; filename="conversation-${id}.txt"`);
      res.send(text);
    } else {
      const data = db.exportConversation(id);
      if (!data) {
        return res.status(404).json({ success: false, error: 'Conversation non trouvée' });
      }
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="conversation-${id}.json"`);
      res.json(data);
    }
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
