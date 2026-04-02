# Ollama Chat

Application web de chat IA similaire à ChatGPT utilisant Ollama comme moteur LLM local.

## 🚀 Fonctionnalités

- **Interface moderne** : Style ChatGPT avec thème sombre
- **Streaming en temps réel** : Réponses fluides et instantanées
- **Gestion des conversations** : Historique persistant avec SQLite
- **Support multi-modèles** : llama3, mistral, codellama, etc.
- **Paramètres configurables** : Température, max tokens, system prompt
- **Export** : JSON et TXT
- **Sécurité** : Rate limiting, protection XSS, validation des entrées

## 📋 Prérequis

- Node.js (v16+)
- Ollama installé et démarré (http://localhost:11434)
- Au moins un modèle installé dans Ollama

## 🛠️ Installation

### 1. Cloner et installer les dépendances

```bash
cd ollama-chat
npm install
```

### 2. Vérifier Ollama

Assurez-vous qu'Ollama est démarré :

```bash
ollama --version
ollama list  # Voir les modèles disponibles
```

Pour installer un modèle :

```bash
ollama pull llama3
```

### 3. Démarrer l'application

```bash
# Mode production
npm start

# Mode développement (avec auto-reload)
npm run dev
```

L'application sera accessible sur http://localhost:3000

## 📁 Structure du projet

```
ollama-chat/
├── backend/
│   ├── server.js           # Serveur Express principal
│   ├── ollama.js           # Client API Ollama
│   ├── database.js         # Module SQLite
│   └── routes/
│       ├── ollama.js       # Routes API Ollama
│       ├── conversations.js # Routes gestion conversations
│       └── settings.js     # Routes paramètres
├── frontend/
│   ├── index.html          # Interface utilisateur
│   ├── app.js              # Logique frontend
│   └── style.css           # Styles additionnels
├── data/                   # Base de données SQLite (créé automatiquement)
└── package.json
```

## 🔧 Configuration

### Variables d'environnement (optionnel)

```bash
PORT=3000                    # Port du serveur
OLLAMA_HOST=localhost        # Hôte Ollama
OLLAMA_PORT=11434           # Port Ollama
```

### Paramètres via l'interface

- **Modèle** : Choix parmi les modèles Ollama installés
- **Température** : 0 à 2 (créativité des réponses)
- **Max tokens** : Limite de tokens générés
- **System Prompt** : Instructions de contexte pour l'IA

## 🔒 Sécurité

- Rate limiting : 100 requêtes / 15 minutes par IP
- Protection XSS via DOMPurify
- Validation des entrées utilisateur
- Headers de sécurité (Helmet)

## 🌐 Déploiement VPS Linux

### 1. Préparer le serveur

```bash
# Installer Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Installer Ollama
curl -fsSL https://ollama.com/install.sh | sh

# Télécharger un modèle
ollama pull llama3
```

### 2. Déployer l'application

```bash
# Copier les fichiers
scp -r ollama-chat user@vps:/opt/

# Sur le VPS
cd /opt/ollama-chat
npm install --production
npm start
```

### 3. Configuration avec PM2 (recommandé)

```bash
# Installer PM2
sudo npm install -g pm2

# Démarrer l'application
pm2 start backend/server.js --name ollama-chat

# Sauvegarder la configuration
pm2 save
pm2 startup
```

### 4. Configuration Nginx (optionnel)

```nginx
server {
    listen 80;
    server_name votre-domaine.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

## 🐛 Dépannage

### Ollama non accessible

```bash
# Vérifier le statut
curl http://localhost:11434/api/tags

# Redémarrer Ollama
sudo systemctl restart ollama
```

### Erreurs de permission SQLite

```bash
# Créer le dossier data avec les bonnes permissions
mkdir -p data
chmod 755 data
```

### Port déjà utilisé

```bash
# Trouver le processus
lsof -i :3000

# Ou changer le port
PORT=3001 npm start
```

## 📝 API Endpoints

### Ollama
- `GET /api/ollama/status` - Statut de connexion
- `GET /api/ollama/models` - Liste des modèles
- `POST /api/ollama/chat` - Chat streaming

### Conversations
- `GET /api/conversations` - Liste des conversations
- `POST /api/conversations` - Créer une conversation
- `GET /api/conversations/:id` - Détails d'une conversation
- `PUT /api/conversations/:id` - Mettre à jour
- `DELETE /api/conversations/:id` - Supprimer
- `POST /api/conversations/:id/messages` - Ajouter un message
- `GET /api/conversations/:id/export` - Exporter

### Paramètres
- `GET /api/settings` - Paramètres globaux
- `PUT /api/settings` - Mettre à jour les paramètres

## 🤝 Contribution

Les contributions sont les bienvenues ! N'hésitez pas à ouvrir une issue ou une pull request.

## 📄 Licence

MIT License - voir LICENSE pour les détails.

---

**Note** : Cette application nécessite Ollama en local. Aucune donnée n'est envoyée à des services externes.
