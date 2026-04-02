/**
 * Module de communication avec l'API Ollama locale
 * Gère le streaming des réponses
 */

const http = require('http');

const OLLAMA_HOST = process.env.OLLAMA_HOST || '151.240.100.19';
const OLLAMA_PORT = process.env.OLLAMA_PORT || 11434;

/**
 * Vérifie la connexion à Ollama et récupère la liste des modèles
 */
function checkConnection() {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: OLLAMA_HOST,
      port: OLLAMA_PORT,
      path: '/api/tags',
      method: 'GET',
      timeout: 5000
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const models = JSON.parse(data);
          resolve({ connected: true, models: models.models || [] });
        } catch (e) {
          reject(new Error('Réponse invalide d\'Ollama'));
        }
      });
    });

    req.on('error', (err) => {
      reject(new Error(`Impossible de se connecter à Ollama: ${err.message}`));
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout de connexion à Ollama'));
    });

    req.end();
  });
}

/**
 * Stream une conversation avec Ollama
 * @param {Object} params - Paramètres de la requête
 * @param {Function} onData - Callback pour chaque chunk de données
 * @param {Function} onError - Callback en cas d'erreur
 * @param {Function} onEnd - Callback à la fin du stream
 */
async function streamChat(params, onData, onError, onEnd) {
  const requestData = JSON.stringify({
    model: params.model || 'llama3',
    messages: params.messages || [],
    stream: true,
    options: {
      temperature: params.temperature ?? 0.7,
      num_predict: params.maxTokens || 2048,
      ...params.options
    }
  });

  const options = {
    hostname: OLLAMA_HOST,
    port: OLLAMA_PORT,
    path: '/api/chat',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(requestData)
    },
    timeout: 60000 * 5 // 5 minutes timeout pour les longues générations
  };

  const req = http.request(options, (res) => {
    let buffer = '';

    res.on('data', (chunk) => {
      buffer += chunk.toString();
      
      // Traiter les lignes JSON complètes
      const lines = buffer.split('\n');
      buffer = lines.pop(); // Garder la dernière ligne incomplète

      for (const line of lines) {
        if (line.trim()) {
          try {
            const data = JSON.parse(line);
            if (data.message && data.message.content) {
              onData(data.message.content, data.done || false);
            }
            if (data.done) {
              onEnd(data);
              return;
            }
          } catch (e) {
            console.error('Erreur parsing JSON:', e.message);
          }
        }
      }
    });

    res.on('end', () => {
      onEnd({ done: true });
    });

    res.on('error', (err) => {
      onError(err);
    });
  });

  req.on('error', (err) => {
    onError(err);
  });

  req.on('timeout', () => {
    req.destroy();
    onError(new Error('Timeout de la requête Ollama'));
  });

  req.write(requestData);
  req.end();

  // Retourner une fonction pour annuler la requête
  return () => {
    req.destroy();
  };
}

/**
 * Génère une réponse complète sans streaming (pour les tests)
 */
function generateCompletion(params) {
  return new Promise((resolve, reject) => {
    const requestData = JSON.stringify({
      model: params.model || 'llama3',
      messages: params.messages || [],
      stream: false,
      options: {
        temperature: params.temperature ?? 0.7,
        num_predict: params.maxTokens || 2048
      }
    });

    const options = {
      hostname: OLLAMA_HOST,
      port: OLLAMA_PORT,
      path: '/api/chat',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(requestData)
      },
      timeout: 300000 // 5 minutes
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const response = JSON.parse(data);
          resolve(response);
        } catch (e) {
          reject(new Error('Réponse invalide'));
        }
      });
    });

    req.on('error', reject);
    req.write(requestData);
    req.end();
  });
}

/**
 * Récupère la liste des modèles disponibles
 */
function getModels() {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: OLLAMA_HOST,
      port: OLLAMA_PORT,
      path: '/api/tags',
      method: 'GET',
      timeout: 5000
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const response = JSON.parse(data);
          resolve(response.models || []);
        } catch (e) {
          reject(e);
        }
      });
    });

    req.on('error', reject);
    req.end();
  });
}

/**
 * Vérifie si un modèle spécifique existe
 */
async function checkModel(modelName) {
  try {
    const models = await getModels();
    return models.some(m => m.name === modelName || m.name.startsWith(modelName + ':'));
  } catch (e) {
    return false;
  }
}

module.exports = {
  checkConnection,
  streamChat,
  generateCompletion,
  getModels,
  checkModel
};
