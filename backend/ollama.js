/**
 * Module de communication avec l'API PrumaGPT
 * https://gpt.prumahost.fr / https://prumagpt.com/api/chat
 */

const https = require('https');

const API_HOST = 'gpt.prumahost.fr';
const API_PATH = '/api/chat';

/**
 * Vérifie la connexion à l'API avec la clé fournie
 * @param {string} apiKey - Clé API PrumaGPT
 */
function checkConnection(apiKey) {
  return new Promise((resolve, reject) => {
    if (!apiKey) {
      reject(new Error('Clé API manquante'));
      return;
    }

    const requestData = JSON.stringify({
      model: 'gemma2:2b',
      messages: [{ role: 'user', content: 'Hello' }]
    });

    const options = {
      hostname: API_HOST,
      port: 443,
      path: API_PATH,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'Content-Length': Buffer.byteLength(requestData)
      },
      timeout: 10000
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        if (res.statusCode === 200) {
          try {
            const response = JSON.parse(data);
            resolve({ 
              connected: true, 
              message: 'API PrumaGPT connectée',
              response
            });
          } catch (e) {
            resolve({ connected: true, message: 'API connectée' });
          }
        } else if (res.statusCode === 401) {
          reject(new Error('Clé API invalide'));
        } else {
          reject(new Error(`Erreur API: ${res.statusCode}`));
        }
      });
    });

    req.on('error', (err) => {
      reject(new Error(`Erreur connexion: ${err.message}`));
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout connexion API'));
    });

    req.write(requestData);
    req.end();
  });
}

/**
 * Envoie un message à l'API PrumaGPT et récupère la réponse
 * @param {Object} params - Paramètres
 * @param {string} params.apiKey - Clé API
 * @param {string} params.model - Modèle à utiliser
 * @param {Array} params.messages - Historique des messages
 * @param {number} params.temperature - Température (0-2)
 * @param {number} params.maxTokens - Tokens max
 */
function chatCompletion(params) {
  return new Promise((resolve, reject) => {
    const apiKey = params.apiKey;
    
    if (!apiKey) {
      reject(new Error('Clé API manquante. Configurez votre clé dans les paramètres.'));
      return;
    }

    const requestData = JSON.stringify({
      model: params.model || 'gemma2:2b',
      messages: params.messages || [],
      options: {
        temperature: params.temperature ?? 0.7,
        num_predict: params.maxTokens || 2048
      }
    });

    const options = {
      hostname: API_HOST,
      port: 443,
      path: API_PATH,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'Content-Length': Buffer.byteLength(requestData)
      },
      timeout: 120000
    };

    const req = https.request(options, (res) => {
      let data = '';
      
      res.on('data', (chunk) => {
        data += chunk;
      });
      
      res.on('end', () => {
        try {
          if (res.statusCode === 200) {
            const response = JSON.parse(data);
            resolve({
              success: true,
              content: response.message?.content || response.response || response.text || data,
              model: response.model || params.model,
              usage: response.usage
            });
          } else if (res.statusCode === 401) {
            reject(new Error('Clé API invalide ou expirée'));
          } else if (res.statusCode === 429) {
            reject(new Error('Quota dépassé. Veuillez réessayer plus tard.'));
          } else {
            let errorMsg = `Erreur API (${res.statusCode})`;
            try {
              const errorData = JSON.parse(data);
              errorMsg = errorData.error || errorData.message || errorMsg;
            } catch (e) {}
            reject(new Error(errorMsg));
          }
        } catch (e) {
          reject(new Error('Réponse invalide de l\'API'));
        }
      });
    });

    req.on('error', (err) => {
      reject(new Error(`Erreur requête: ${err.message}`));
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout - La requête a pris trop de temps'));
    });

    req.write(requestData);
    req.end();
  });
}

/**
 * Récupère la liste des modèles disponibles
 */
function getModels() {
  return Promise.resolve([
    { name: 'gemma2:2b', description: 'Google Gemma 2 - 2B paramètres (rapide)' },
    { name: 'gemma2:9b', description: 'Google Gemma 2 - 9B paramètres' },
    { name: 'llama3.1:8b', description: 'Meta Llama 3.1 - 8B paramètres' },
    { name: 'llama3.2:3b', description: 'Meta Llama 3.2 - 3B paramètres' },
    { name: 'mistral:7b', description: 'Mistral AI - 7B paramètres' },
    { name: 'qwen2.5:7b', description: 'Alibaba Qwen 2.5 - 7B paramètres' },
    { name: 'deepseek-r1:7b', description: 'DeepSeek R1 - 7B paramètres' },
    { name: 'phi4:14b', description: 'Microsoft Phi-4 - 14B paramètres' },
    { name: 'claude-3-haiku', description: 'Anthropic Claude 3 Haiku' },
    { name: 'claude-3-sonnet', description: 'Anthropic Claude 3 Sonnet' }
  ]);
}

/**
 * Vérifie si un modèle existe dans la liste
 */
async function checkModel(modelName) {
  const models = await getModels();
  return models.some(m => 
    m.name === modelName || 
    m.name.startsWith(modelName + ':') ||
    modelName.startsWith(m.name)
  );
}

/**
 * Stream simulation pour compatibilité avec l'interface existante
 */
async function streamChat(params, onData, onError, onEnd) {
  try {
    const result = await chatCompletion(params);
    
    const content = result.content;
    const chunks = content.split(/([.!?]+|\n)/).filter(c => c.trim());
    
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      await new Promise(resolve => setTimeout(resolve, 50));
      onData(chunk, i === chunks.length - 1);
    }
    
    onEnd({ done: true, fullContent: content });
    
  } catch (error) {
    onError(error);
  }
}

module.exports = {
  checkConnection,
  chatCompletion,
  streamChat,
  getModels,
  checkModel
};
