/**
 * Routes API pour PrumaGPT
 * Gère le chat streaming et les modèles
 */

const express = require('express');
const router = express.Router();
const { streamChat, getModels, checkModel, checkConnection } = require('../ollama');
const db = require('../database');

/**
 * GET /api/ollama/status
 * Vérifie la connexion à l'API PrumaGPT
 */
router.get('/status', async (req, res) => {
  try {
    const settings = db.getSettings();
    if (!settings.api_key) {
      return res.status(400).json({
        success: false,
        error: 'Clé API manquante',
        message: 'Veuillez configurer votre clé API dans les paramètres'
      });
    }
    const status = await checkConnection(settings.api_key);
    res.json({ success: true, ...status });
  } catch (error) {
    res.status(503).json({ 
      success: false, 
      error: 'API non disponible',
      message: error.message 
    });
  }
});

/**
 * GET /api/ollama/models
 * Liste les modèles disponibles
 */
router.get('/models', async (req, res) => {
  try {
    const models = await getModels();
    res.json({ success: true, models });
  } catch (error) {
    res.status(503).json({ 
      success: false, 
      error: 'Impossible de récupérer les modèles',
      message: error.message 
    });
  }
});

/**
 * POST /api/ollama/chat
 * Chat streaming avec PrumaGPT
 */
router.post('/chat', async (req, res) => {
  const { model, messages, temperature, maxTokens, conversationId } = req.body;

  if (!model || !messages || !Array.isArray(messages)) {
    return res.status(400).json({
      success: false,
      error: 'Paramètres manquants: model et messages sont requis'
    });
  }

  // Récupérer la clé API
  const settings = db.getSettings();
  if (!settings.api_key) {
    return res.status(400).json({
      success: false,
      error: 'Clé API manquante',
      message: 'Veuillez configurer votre clé API dans les paramètres'
    });
  }

  // Configurer le streaming SSE
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  let fullContent = '';
  let cancelled = false;

  // Gestion de l'annulation
  req.on('close', () => {
    cancelled = true;
  });

  try {
    await streamChat(
      {
        apiKey: settings.api_key,
        model,
        messages,
        temperature,
        maxTokens
      },
      (chunk, done) => {
        if (!cancelled) {
          fullContent += chunk;
          // Envoyer le chunk au client
          res.write(`data: ${JSON.stringify({ chunk, done: false })}\n\n`);
        }
      },
      (error) => {
        if (!cancelled) {
          res.write(`data: ${JSON.stringify({ error: error.message, done: true })}\n\n`);
          res.end();
        }
      },
      (finalData) => {
        if (!cancelled) {
          res.write(`data: ${JSON.stringify({ 
            fullContent, 
            done: true,
            conversationId 
          })}\n\n`);
          res.end();
        }
      }
    );
  } catch (error) {
    if (!cancelled) {
      res.write(`data: ${JSON.stringify({ error: error.message, done: true })}\n\n`);
      res.end();
    }
  }
});

module.exports = router;
