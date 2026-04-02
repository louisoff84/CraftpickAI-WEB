/**
 * Routes API pour les paramètres globaux
 */

const express = require('express');
const router = express.Router();
const db = require('../database');

/**
 * GET /api/settings
 * Récupère les paramètres globaux
 */
router.get('/', (req, res) => {
  try {
    const settings = db.getSettings();
    res.json({ success: true, settings });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PUT /api/settings
 * Met à jour les paramètres globaux
 */
router.put('/', (req, res) => {
  try {
    const { default_model, temperature, max_tokens, system_prompt, api_key } = req.body;
    
    const updates = {};
    if (default_model !== undefined) updates.default_model = default_model;
    if (temperature !== undefined) updates.temperature = temperature;
    if (max_tokens !== undefined) updates.max_tokens = max_tokens;
    if (system_prompt !== undefined) updates.system_prompt = system_prompt;
    if (api_key !== undefined) updates.api_key = api_key;
    
    db.updateSettings(updates);
    
    // Ne pas renvoyer la clé API en clair pour la sécurité
    const settings = db.getSettings();
    const safeSettings = {
      ...settings,
      api_key: settings.api_key ? '***' + settings.api_key.slice(-4) : ''
    };
    
    res.json({ success: true, settings: safeSettings });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
