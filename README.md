# MotoAtlas Studio v3.0 — Cockpit de Planeamento de Expedições de Mota

**MotoAtlas Studio** é uma Progressive Web App (PWA) *offline-first* desenhada para planear expedições e viagens de mota com rigor cartográfico, segurança documental e gestão colaborativa de comitiva.

## Funcionalidades Principais (v3.0)

* **Identidade Visual & Boot Blackbox:** Splash Screen interativo de diagnóstico (PWA Service Worker, IndexedDB Map Cache, Web Crypto API AES-256 e ligação Supabase) com ícones oficiais MotoAtlas Studio.
* **Autenticação & Modo Offline Encriptado:** Login via Supabase Auth, PIN local de proteção do Cofre, *Magic Setup Link* para partilha instantânea da configuração e **exportação/importação de pacotes completos de viagem em `.json` encriptado (AES-256-GCM)**.
* **Constructor de Etapas & Mapas Táticos:**
  * Importação direta de **GPX, KML e KMZ** (via JSZip) com cálculo de distância e perfil de elevação.
  * Recálculo rodoviário via **OSRM** e exportação de etapas em `.gpx`.
  * **Ecrã Expandido (2.º Monitor):** Janela destacável sincronizada em tempo real via `BroadcastChannel` para planeamento em *dual-screen*.
  * **Mapas Offline Locais (IndexedDB):** Download de corredores topográficos por nível de zoom ou importação de pacotes `.zip` de mosaicos locais.
  * **Cronograma Inteligente & Fronteiras:** Deteção automática de fusos horários (ex: Portugal/Espanha/Açores) e sub-roteiros pedestres integrados nos *waypoints*.
* **Guia Cultural IA, Cofre Digital & Alojamentos:** Síntese histórica/turística por ponto de interesse, upload privado com *Signed URLs* temporárias e registo de hotéis com garagem para motas.
* **Orçamento, Autonomia & Comitiva ICE:** Cálculo automático de litros/custos de combustível por etapa, rateio por mota e fichas de pilotos com grupo sanguíneo e contactos de emergência.

---

## Estrutura do Repositório

```text
motoatlas-studio-v3.0.0/
├── .github/workflows/deploy.yml   # Deploy automático para GitHub Pages
├── database/
│   ├── 01_schema_base_v2.13.sql   # Esquema completo das 9 tabelas e bucket Storage
│   └── 02_rls_hardening_v3.sql    # Políticas RLS estritas por membro da comitiva
├── public/
│   ├── manifest.json              # Manifesto PWA standalone (#241738)
│   ├── sw.js                      # Service Worker offline-first
│   ├── icon-192.png               # Ícone oficial 192x192
│   ├── icon-512.png               # Ícone oficial 512x512
│   ├── icon-squircle-512.png      # Emblema squircle 512x512
│   └── apple-touch-icon.png       # Ícone iOS 180x180
├── src/
│   ├── components/
│   │   ├── auth/                  # SplashScreen.jsx & LoginPanel.jsx
│   │   ├── map/                   # StageBuilder.jsx, DetachedMapWindow.jsx & OfflineMapModal.jsx
│   │   └── studio/                # CulturalStudio, VaultAndStaysStudio, BudgetStudio, TravelersAndAccessStudio & OfflinePackageModal
│   ├── lib/                       # supabase.js & cryptoStorage.js
│   └── utils/                     # timelineUtils.js, routeParsers.js & mapOfflineManager.js
├── .env.example
├── index.html
├── package.json
├── tailwind.config.js
└── vite.config.js
```

---

## Guia Rápido de Instalação & Publicação no GitHub

1. **Base de Dados (Supabase):**
   * No **SQL Editor** do teu projeto Supabase, executa primeiro `database/01_schema_base_v2.13.sql` e de seguida `database/02_rls_hardening_v3.sql`.
2. **Desenvolvimento Local:**
   ```bash
   npm install
   cp .env.example .env   # Preenche VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (ou usa o ecrã de configuração na app)
   npm run dev
   ```
3. **Publicação no Novo Repositório GitHub & GitHub Pages:**
   ```bash
   git init
   git add .
   git commit -m "feat: MotoAtlas Studio v3.0.0 release"
   git branch -M main
   git remote add origin https://github.com/SEU_UTILIZADOR/motoatlas-studio.git
   git push -u origin main
   ```
   * No GitHub, acede a **Settings → Pages → Build and deployment → Source** e seleciona **GitHub Actions**. O workflow `.github/workflows/deploy.yml` compila e publica a PWA automaticamente.
