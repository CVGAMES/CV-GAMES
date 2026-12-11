# CV GAMES

![Logo do CV GAMES](img/favicon/cv-games-logo-natal.png)

**CV GAMES** é um portal independente de jogos para navegador, criado por **Eduardo Valentin Carneiro**, no Brasil. O projeto apresenta jogos originais e uma seleção identificada de títulos de terceiros. Os jogos externos abrem diretamente nos sites de origem.

🌐 **Site:** [cvgames.com.br](https://cvgames.com.br/)  
🕹️ **Jogos:** [Explorar o catálogo](https://cvgames.com.br/#jogos)  
✨ **Novidades:** [Atualizações do site](https://cvgames.com.br/novidades.html)  
📚 **Arquivo de novidades:** [Atualizações anteriores](https://cvgames.com.br/novidades-2.html)

### Atualizações públicas — outubro de 2026

- **30/10 — CV STARFALL:** ranking Top 5 renovado com destaques para o pódio e relatórios da missão divididos por categoria de melhoria.
- **30/10 — CV Jogo da Velha:** modo contra computador com estratégia completa, alternância de quem começa e placares separados por modo.
- **30/10 — Formulário de feedback:** canal para enviar sugestões e relatar problemas em jogos ou no portal. A mensagem abre como rascunho no Gmail e depende de confirmação pelo visitante.
- **30/10 — Ajustes para celular:** cartões mais fáceis de ler e efeitos visuais limitados em jogos para reduzir o trabalho gráfico em aparelhos móveis.
- **19/10 — 2048:** jogo de lógica incluído no catálogo, aberto pelo site oficial do jogo.
- **19/10 — Minecraft - GX Launcher:** acesso ao Minecraft 26.3 pelo GX Launcher, agora como a única opção de Minecraft no catálogo.
- **14/10 — WASM Arcade:** portal externo de jogos de arcade disponível na área Todos os jogos.

## Sobre o projeto

O CV GAMES foi desenvolvido para tornar fácil descobrir e jogar diretamente no navegador, tanto no computador quanto no celular. A interface, a organização do portal e os jogos identificados como projetos CV foram feitos para este projeto.

### Jogos autorais

- **CV STARFALL** — ação espacial com naves, habilidades, ondas e chefes.
- **CV NEON BREAKER** — arcade de blocos com fases e habilidades.
- **CV XADREZ ARENA 3D** — projeto em desenvolvimento, apresentado no catálogo sem acesso ao jogo até ficar pronto.
- **CV XADREZ** e **CV DAMAS** — jogos de tabuleiro para duas pessoas no mesmo dispositivo.
- **CV QUADRADOS** e **CV JOGO DA VELHA** — desafios locais para dois jogadores.
- **NEXUS: Rota Zero** — aventura narrativa interativa criada por educvv.

O CV XADREZ ARENA 3D é o único projeto anunciado como estando em desenvolvimento no catálogo público.

## Recursos do portal

- Catálogo pesquisável, filtros por categoria e jogos em destaque.
- Layout responsivo para celular e computador, com temas claro e escuro.
- Login Google opcional com nick único confirmado; o modo Jogador offline continua disponível neste aparelho.
- Estatísticas, favoritos, conquistas, CV Coins e progresso do Starfall vinculados à conta Google e sincronizados entre dispositivos após configurar o Supabase.
- Ranking público do CV STARFALL; cada conta autenticada grava resultados somente para seu próprio nick.
- O perfil protegido Poder conserva as ações administrativas e as vantagens especiais do Starfall.
- Formulário de feedback que abre um rascunho no Gmail ou permite copiar o texto; o site não armazena as respostas.
- Páginas próprias para os jogos CV, com controles e configurações específicos de cada jogo.
- Central gamer e páginas informativas.
- Emulador de NES que carrega arquivos compatíveis escolhidos pelo usuário no próprio navegador. O portal não fornece ROMs comerciais.
- Link para o PPSSPP Web, serviço externo para abrir jogos PSP do próprio usuário.

## Tecnologias

O site é uma aplicação estática feita com **HTML, CSS e JavaScript**, sem etapa de compilação. Os jogos usam recursos do navegador, como Canvas, áudio e armazenamento local, conforme a experiência.

## Organização dos arquivos

| Caminho | Conteúdo |
| --- | --- |
| `index.html` | Página inicial e catálogo |
| `data/jogos.js` | Cadastro dos jogos e destinos do catálogo |
| `games/` | Páginas, código e recursos dos jogos |
| `css/` | Estilos do portal e dos jogos |
| `js/` | Busca, perfil local, estatísticas e interações do site |
| `js/supabase-config.js` | URL e chave pública do Supabase; nenhum segredo de conta |
| `js/account-auth.js` | Sessão Google e identificação do perfil protegido Poder |
| `games/cv-starfall/google-login-setup.md` | Configuração de Google OAuth, Supabase e migração de contas |
| `games/cv-starfall/AUTH-SETUP.md` | Atalho para a configuração atual; as antigas regras por apelido foram substituídas |
| `img/logo jogos/` | Capas do catálogo, com nomes baseados nos jogos |
| `img/favicon/` | Ícones e marcas do site |
| `img/cv-coin/` | Imagens da CV Coin |
| `img/perfil/` | Imagens usadas no perfil |
| `audios/` | Músicas separadas por jogo |
| `central.html` | Central gamer e links de utilidade |
| `emuladores.html` | Seletor e informações dos emuladores |
| `novidades.html` | Registro público das atualizações |
| `novidades-2.html` | Arquivo das atualizações anteriores |

## Executar localmente

Como o projeto é estático, não é necessário instalar dependências ou compilar. Você pode servir a pasta do projeto com qualquer servidor HTTP local. Por exemplo, com Python instalado:

```bash
python -m http.server 8000
```

Depois, abra `http://localhost:8000` no navegador.

## Publicação

O site é publicado pelo **GitHub Pages** e usa o domínio personalizado [cvgames.com.br](https://cvgames.com.br/). Para publicar alterações, envie os arquivos atualizados para o repositório configurado nas opções de Pages do GitHub.

## Autoria e conteúdo de terceiros

Os jogos CV listados como autorais, o código e os elementos visuais criados especificamente para eles fazem parte do projeto CV GAMES. O catálogo também contém links para jogos e serviços de terceiros — por exemplo, o **WASM Arcade**, o **GX Launcher** e o **2048** — que abrem sites externos e não são propriedade do CV GAMES. Marcas, jogos, bibliotecas e materiais de terceiros pertencem aos respectivos titulares e podem ter termos e licenças próprios.

O código do repositório está coberto pela licença [MIT](LICENSE). Essa licença não substitui os termos aplicáveis a conteúdo de terceiros incluído ou referenciado no projeto.

---

**CV GAMES © 2026 · Criado por Eduardo Valentin Carneiro · Brasil**
