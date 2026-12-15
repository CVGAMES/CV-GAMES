/*
 * Catálogo estático do CV GAMES.
 * Os destinos originais são preservados. A ordem de "populares" é editorial
 * nesta fase e poderá usar estatísticas reais quando houver uma fonte confiável.
 * pcFraco recebe true somente para jogos 2D/simples com indicação razoável;
 * os demais ficam false até uma revisão manual de requisitos.
 */
window.CV_GAMES_CATALOG = [
  {
    id: 'tuxocide', title: 'Tuxocide', category: 'Ação', categoryKey: 'acao',
    description: 'Jogo de ação online com Tux.', tags: ['acao', 'online'],
    type: 'Jogo externo', platform: 'Navegador', href: 'https://mrbid.github.io/tuxocide/', image: 'img/logo jogos/tuxocide.png', fallback: '🎮',
    rating: 5, addedAt: '2026-01-15', featured: true, recent: false, popular: false, pcFraco: false, multiplayer: false
  },
  {
    id: 'super-mario', title: 'Super Mario', category: 'Aventura', categoryKey: 'aventura',
    description: 'Aventura clássica de plataforma com Mario.', tags: ['aventura', 'plataforma', 'classico', 'online', 'leve'],
    type: 'Jogo externo', platform: 'Navegador', href: 'https://jcw87.github.io/c2-smb1/', image: 'https://upload.wikimedia.org/wikipedia/en/0/03/Super_Mario_Bros._box.png', fallback: '🍄',
    rating: 5, addedAt: '2026-01-15', featured: true, recent: false, popular: true, pcFraco: true, multiplayer: false
  },
  {
    id: 'subway-surfers', title: 'Subway Surfers', category: 'Arcade', categoryKey: 'arcade',
    description: 'Corrida sem fim pelos trilhos em estilo arcade.', tags: ['arcade', 'corrida', 'online'],
    type: 'Jogo online', platform: 'Navegador', href: 'https://subwaysurfers76.github.io/', image: 'img/logo jogos/subway-surfers.png', fallback: '🏃',
    rating: 5, addedAt: '2026-01-15', featured: true, recent: false, popular: true, pcFraco: false, multiplayer: false
  },
  {
    id: 'fnaf', title: "Five Nights at Freddy's", category: 'Terror', categoryKey: 'terror',
    description: 'Sobreviva a uma noite de terror com animatrônicos.', tags: ['fnaf', 'terror', 'suspense', 'online'],
    type: 'Jogo online', platform: 'Navegador', href: 'https://dorukyum.github.io/FNAF-Web/', image: 'img/logo jogos/five-nights-at-freddys.jpg', fallback: '👻',
    rating: 5, addedAt: '2026-01-15', featured: true, recent: false, popular: true, pcFraco: false, multiplayer: false
  },
  {
    id: 'flappy-bird', title: 'Flappy Bird', category: 'Arcade', categoryKey: 'arcade',
    description: 'Desvie dos canos em um desafio arcade rápido.', tags: ['arcade', 'online', 'leve'],
    type: 'Jogo externo', platform: 'Navegador', href: 'https://nebez.github.io/floppybird/', image: 'img/logo jogos/flappy-bird.png', fallback: '🐦',
    rating: 4, addedAt: '2026-01-15', featured: true, recent: false, popular: true, pcFraco: true, multiplayer: false
  },
  {
    id: 'angry-birds', title: 'Angry Birds', category: 'Arcade', categoryKey: 'arcade',
    description: 'Arremesse os pássaros e derrube as estruturas neste clássico de física.', tags: ['arcade', 'fisica', 'online', 'passaros'],
    type: 'Jogo online', platform: 'Navegador', href: 'https://lrusso.github.io/AngryBirds/AngryBirds.htm', image: 'img/logo jogos/angry-birds.png', fallback: '🐦',
    rating: 5, addedAt: '2026-09-26', featured: true, recent: true, popular: true, pcFraco: true, multiplayer: false
  },
  {
    id: 'bad-ice-cream', title: 'Bad Ice Cream', category: 'Arcade', categoryKey: 'arcade',
    description: 'Explore labirintos e encare desafios em dupla neste jogo arcade de visual retrô.', tags: ['arcade', 'labirinto', 'puzzle', 'online', '2 jogadores'],
    type: 'Jogo online', platform: 'Navegador', href: 'https://badicecream.org/', image: 'img/logo jogos/bad-ice-cream.png', fallback: '🍦',
    rating: 4, addedAt: '2026-09-26', featured: true, recent: true, popular: false, pcFraco: true, multiplayer: true
  },
  {
    id: 'slow-roads', title: 'Slow Roads', category: 'Corrida', categoryKey: 'corrida',
    description: 'Dirija por estradas abertas em uma experiência de corrida.', tags: ['corrida', 'carro', 'online'],
    type: 'Jogo externo', platform: 'Navegador', href: 'https://slowroads.io/#A2-377196ed@2.00', image: 'img/logo jogos/slow-roads.jpg', fallback: '🏎️',
    rating: 4, addedAt: '2026-01-15', featured: false, recent: false, popular: true, pcFraco: false, multiplayer: false
  },
  {
    id: 'fnf', title: "Friday Night Funkin'", category: 'Arcade', categoryKey: 'arcade',
    description: 'Desafio musical de ritmo com comandos rápidos.', tags: ['arcade', 'musica', 'ritmo', 'online', 'leve'],
    type: 'Jogo online', platform: 'Navegador', href: 'https://fridaynightfunkin-fnf.github.io/', image: 'img/logo jogos/friday-night-funkin.jpg', fallback: '🎵',
    rating: 5, addedAt: '2026-01-15', featured: true, recent: false, popular: true, pcFraco: true, multiplayer: false
  },
  {
    id: 'stickman-hook', title: 'Stickman Hook', category: 'Ação', categoryKey: 'acao',
    description: 'Balance pelo cenário usando o gancho do Stickman.', tags: ['acao', 'arcade', 'online', 'leve'],
    type: 'Jogo online', platform: 'Navegador', href: 'https://sites.google.com/view/wdbgr/other/stickman-hook?pli=1&authuser=0', image: 'img/logo jogos/stickman-hook.avif', fallback: '🪝',
    rating: 4, addedAt: '2026-01-15', featured: true, recent: false, popular: true, pcFraco: true, multiplayer: false
  },
  {
    id: 'moto-x3m', title: 'Moto X3M', category: 'Corrida', categoryKey: 'corrida',
    description: 'Corrida de moto com pistas cheias de obstáculos.', tags: ['corrida', 'moto', 'online', 'leve'],
    type: 'Jogo online', href: 'https://moto3xmbike.github.io/', image: 'img/logo jogos/moto-x3m.png', fallback: '🏍️',
    rating: 4, addedAt: '2026-01-15', featured: true, recent: false, popular: true, pcFraco: true, multiplayer: false
  },
  {
    id: 'ninja-fruit', title: 'Ninja Fruit', category: 'Ação', categoryKey: 'acao',
    description: 'Corte frutas em um desafio rápido de ação.', tags: ['acao', 'frutas', 'online'],
    type: 'Jogo online', href: 'https://ubg98.github.io/fruit-ninja-unblocked.html', image: 'img/logo jogos/ninja-fruit.png', fallback: '🥷',
    rating: 4, addedAt: '2026-01-15', featured: false, recent: false, popular: false, pcFraco: false, multiplayer: false
  },
  {
    id: 'geometry-jump', title: 'Geometry Jump', category: 'Arcade', categoryKey: 'arcade',
    description: 'Salte por desafios de ritmo em uma corrida geométrica.', tags: ['arcade', 'ritmo', 'online', 'leve'],
    type: 'Jogo online', href: 'https://ubg98.github.io/geometry-jump-unblocked.html', image: 'img/logo jogos/geometry-jump.webp', fallback: '🔺',
    rating: 4, addedAt: '2026-01-15', featured: true, recent: false, popular: true, pcFraco: true, multiplayer: false
  },
  {
    id: 'rocket-soccer-derby', title: 'Rocket Soccer Derby', category: 'Esportes', categoryKey: 'esportes',
    description: 'Futebol com carros em partidas de ação.', tags: ['esportes', 'futebol', 'carro', 'online'],
    type: 'Jogo online', href: 'https://rocket-soccerderby.github.io/', image: 'img/logo jogos/rocket-soccer-derby.png', fallback: '⚽',
    rating: 4, addedAt: '2026-01-15', featured: false, recent: false, popular: false, pcFraco: false, multiplayer: false
  },
  {
    id: 'murder', title: 'Murder', category: 'Puzzle', categoryKey: 'puzzle',
    description: 'Jogo de mistério e decisões rápidas.', tags: ['puzzle', 'misterio', 'online', 'leve'],
    type: 'Jogo online', href: 'https://murdergame.github.io/', image: 'img/logo jogos/murder.png', fallback: '🕵️',
    rating: 4, addedAt: '2026-01-15', featured: false, recent: false, popular: false, pcFraco: true, multiplayer: false
  },
  {
    id: 'drive-mad', title: 'Drive Mad', category: 'Corrida', categoryKey: 'corrida',
    description: 'Supere obstáculos em pistas malucas de carro.', tags: ['corrida', 'carro', 'online'],
    type: 'Jogo online', href: 'https://ducky443747.github.io/games/DriveMad/', image: 'img/logo jogos/drive-mad.png', fallback: '🚗',
    rating: 5, addedAt: '2026-01-15', featured: true, recent: false, popular: true, pcFraco: false, multiplayer: false
  },
  {
    id: 'red-ball-4', title: 'Red Ball 4', category: 'Aventura', categoryKey: 'aventura',
    description: 'Aventura de plataforma com uma bola vermelha.', tags: ['aventura', 'plataforma', 'online', 'leve'],
    type: 'Jogo online', href: 'https://red-ball.gitlab.io/', image: 'img/logo jogos/red-ball-4.png', fallback: '🔴',
    rating: 4, addedAt: '2026-01-15', featured: false, recent: false, popular: false, pcFraco: true, multiplayer: false
  },
  {
    id: '8-ball-pool', title: '8 Ball Pool', category: 'Esportes', categoryKey: 'esportes',
    description: 'Partidas de sinuca online.', tags: ['esportes', 'sinuca', 'online'],
    type: 'Jogo online', href: 'https://8ballpool.com/game', image: 'img/logo jogos/8-ball-pool.png', fallback: '🎱',
    rating: 4, addedAt: '2026-01-15', featured: false, recent: false, popular: false, pcFraco: false, multiplayer: false
  },
  {
    id: 'stack-ball', title: 'Stack Ball', category: 'Arcade', categoryKey: 'arcade',
    description: 'Desafio arcade de quebrar e empilhar plataformas.', tags: ['arcade', 'online', 'leve'],
    type: 'Jogo online', href: 'https://ubg365.github.io/stack-ball/', image: 'img/logo jogos/stack-ball.jpg', fallback: '🟣',
    rating: 4, addedAt: '2026-01-15', featured: false, recent: false, popular: false, pcFraco: true, multiplayer: false
  },
  {
    id: 'eugenes-life', title: "Eugene's Life", category: 'Aventura', categoryKey: 'aventura',
    description: 'Aventura online protagonizada por Eugene.', tags: ['aventura', 'online'],
    type: 'Jogo online', href: 'https://poppyplaytimegames.github.io/play/eugenes-life.html', image: 'img/logo jogos/eugenes-life.jpg', fallback: '🌟',
    rating: 4, addedAt: '2026-01-15', featured: false, recent: false, popular: false, pcFraco: false, multiplayer: false
  },
  {
    id: 'we-become', title: 'We Become What We Behold', category: 'Puzzle', categoryKey: 'puzzle',
    description: 'Experiência interativa de escolhas e observação.', tags: ['puzzle', 'interativo', 'online', 'leve'],
    type: 'Jogo online', href: 'https://webecomewhatwebehold.gitlab.io/#', image: 'img/logo jogos/we-become-what-we-behold.jpg', fallback: '📺',
    rating: 4, addedAt: '2026-01-15', featured: false, recent: false, popular: false, pcFraco: true, multiplayer: false
  },
  {
    id: 'among-us', title: 'Among Us', category: 'Multiplayer', categoryKey: 'multiplayer',
    description: 'Descubra o impostor em partidas com outras pessoas.', tags: ['multiplayer', 'social', 'online'],
    type: 'Jogo online', href: 'https://freezenova-unblocked.github.io/projects/among-us/index.html', image: 'img/logo jogos/among-us.jpg', fallback: '👨🚀',
    rating: 5, addedAt: '2026-01-15', featured: true, recent: false, popular: true, pcFraco: false, multiplayer: true
  },
  {
    id: 'fireboy-watergirl', title: 'Fireboy and Watergirl', category: 'Aventura', categoryKey: 'aventura',
    description: 'Aventura de plataforma cooperativa para duas pessoas, com desafios de fogo e água.', tags: ['aventura', 'plataforma', 'online', 'leve', '2 jogadores', 'cooperativo'],
    type: 'Jogo online', href: 'https://amhooman.github.io/fireboywatergirl/game.html', image: 'img/logo jogos/fireboy-and-watergirl.avif', fallback: '🔥',
    rating: 5, addedAt: '2026-01-15', featured: true, recent: false, popular: true, pcFraco: true, multiplayer: true
  },
  {
    id: 'elastic-man', title: 'Elastic Man', category: 'Puzzle', categoryKey: 'puzzle',
    description: 'Experiência interativa com física elástica.', tags: ['puzzle', 'interativo', 'online'],
    type: 'Jogo online', href: 'https://elasticman.gitlab.io/', image: 'img/logo jogos/elastic-man.webp', fallback: '🌀',
    rating: 4, addedAt: '2026-01-15', featured: false, recent: false, popular: false, pcFraco: false, multiplayer: false
  },
  {
    id: '2048', title: '2048', category: 'Puzzle', categoryKey: 'puzzle',
    description: 'Combine peças com o mesmo número, alcance 2048 e tente superar sua pontuação.', tags: ['2048', 'puzzle', 'numeros', 'logica', 'quebra-cabeca', 'jogo online'],
    type: 'Jogo online', platform: 'Navegador', href: 'https://classic.play2048.co/', image: 'img/logo jogos/2048.png', imageFit: 'contain', fallback: '🔢',
    rating: 5, addedAt: '2026-10-19', featured: false, recent: true, popular: false, pcFraco: true, multiplayer: false
  },
  {
    id: 'mr-bullet', title: 'Mr Bullet', category: 'Ação', categoryKey: 'acao',
    description: 'Ação com tiros e desafios de mira.', tags: ['acao', 'tiro', 'online', 'leve'],
    type: 'Jogo online', href: 'https://wowksies.github.io/kivro-Game-Library/MrBullet/index.html', image: 'img/logo jogos/mr-bullet.webp', fallback: '🎯',
    rating: 4, addedAt: '2026-01-15', featured: false, recent: false, popular: false, pcFraco: true, multiplayer: false
  },
  {
    id: 'cv-neon-breaker', title: 'CV NEON BREAKER', category: 'Arcade', categoryKey: 'arcade',
    description: 'Destrua blocos, mantenha a esfera em jogo e avance pelas fases neste arcade original do CV GAMES.', tags: ['arcade', 'blocos', 'neon', 'cv neon breaker', 'cv games', 'leve'],
    type: 'Jogo online', platform: 'Navegador', href: 'games/cv-neon-breaker/index.html', image: 'img/logo jogos/cv-neon-breaker.svg', fallback: '🧱',
    rating: 5, addedAt: '2026-08-21', featured: true, recent: false, popular: false, pcFraco: true, multiplayer: false, exclusivo: true
  },
  {
    id: 'wasm-arcade', title: 'WASM Arcade', category: 'Arcade', categoryKey: 'arcade',
    description: 'Portal externo com jogos de arcade, clássicos retrô e experiências 3D para jogar no navegador.', tags: ['wasm arcade', 'arcade', 'jogos online', 'classicos', 'retro', 'flash', 'jogos 3d'],
    type: 'Portal externo', platform: 'Navegador', href: 'https://wasmarcade.com/', image: 'img/logo jogos/wasm-arcade.png', fallback: '🕹️',
    rating: 5, addedAt: '2026-10-14', featured: false, recent: true, popular: false, pcFraco: false, multiplayer: false, externalPortal: true, externalWarning: true
  },
  {
    id: 'nexus-rota-zero', title: 'NEXUS: Rota Zero', category: 'Aventura', categoryKey: 'aventura',
    description: 'Aventura sci-fi interativa com decisões, minigames e vários finais.', tags: ['aventura', 'ficcao cientifica', 'terror', 'historia', 'minigames', 'narrativo'],
    type: 'Jogo online', platform: 'Navegador', href: 'games/nexus-rota-zero/index.html', image: 'img/logo jogos/nexus-rota-zero.png', fallback: '🚚',
    rating: 5, addedAt: '2026-09-24', featured: false, recent: true, popular: false, pcFraco: false, multiplayer: false, exclusivo: true
  },
  {
    id: 'cv-starfall', title: 'CV STARFALL', category: 'Ação', categoryKey: 'acao',
    description: 'Pilote sua nave, sobreviva a ondas cósmicas, escolha melhorias e enfrente guardiões.', tags: ['acao', 'arcade', 'espaco', 'nave', 'sobrevivencia', 'ondas', 'melhorias', 'cv starfall'],
    type: 'Jogo online', platform: 'Navegador', href: 'games/cv-starfall/index.html', image: 'img/logo jogos/cv-starfall.png?v=cover-panel-20261126', fallback: '🚀',
    rating: 5, addedAt: '2026-09-24', featured: true, recent: true, popular: false, pcFraco: true, multiplayer: false, exclusivo: true, updateStatus: 'EM ATUALIZAÇÃO'
  },
  {
    id: 'gx-launcher', title: 'Minecraft - GX Launcher', category: 'Aventura', categoryKey: 'aventura',
    description: 'Acesse o GX Launcher e confira Minecraft 26.3 direto no navegador.', tags: ['gx launcher', 'minecraft', 'minecraft 26.3', 'aventura', 'construção', 'blocos', 'jogo online'],
    type: 'Portal externo', platform: 'Navegador', href: 'https://gx-launcher.github.io/', image: 'img/logo jogos/gx-launcher.png', fallback: '⛏️',
    rating: 5, addedAt: '2026-10-19', featured: true, recent: true, popular: false, pcFraco: false, multiplayer: false, externalPortal: true
  },
  {
    id: 'cv-xadrez', title: 'CV XADREZ', category: 'Puzzle', categoryKey: 'puzzle',
    description: 'Jogue xadrez com outra pessoa no mesmo dispositivo, com regras completas, histórico e tabuleiro giratório.', tags: ['xadrez', 'chess', 'estrategia', 'tabuleiro', '2 jogadores', 'multiplayer local', 'cv xadrez'],
    type: 'Jogo online', platform: 'Navegador', href: 'games/cv-xadrez/index.html', image: 'img/logo jogos/cv-xadrez.svg', fallback: '♟️',
    rating: 5, addedAt: '2026-09-24', featured: true, recent: true, popular: false, pcFraco: true, multiplayer: true, exclusivo: true
  },
  {
    id: 'cv-damas', title: 'CV DAMAS', category: 'Puzzle', categoryKey: 'puzzle',
    description: 'Desafie outra pessoa no mesmo dispositivo com capturas obrigatórias, jogadas em sequência e coroação das peças.', tags: ['damas', 'checkers', 'estrategia', 'tabuleiro', '2 jogadores', 'multiplayer local', 'cv damas'],
    type: 'Jogo online', platform: 'Navegador', href: 'games/cv-damas/index.html', image: 'img/logo jogos/cv-damas.svg', fallback: '●',
    rating: 5, addedAt: '2026-10-05', featured: true, recent: true, popular: false, pcFraco: true, multiplayer: true, exclusivo: true
  },
  {
    id: 'cv-jogo-da-velha', title: 'CV JOGO DA VELHA', category: 'Puzzle', categoryKey: 'puzzle',
    description: 'Desafie outra pessoa no mesmo dispositivo, complete três símbolos em linha e acompanhe o placar.', tags: ['jogo da velha', 'tic tac toe', '2 jogadores', 'multiplayer local', 'estrategia', 'cv jogo da velha'],
    type: 'Jogo online', platform: 'Navegador', href: 'games/cv-jogo-da-velha/index.html', image: 'img/logo jogos/cv-jogo-da-velha.svg', fallback: '⭕',
    rating: 5, addedAt: '2026-09-24', featured: true, recent: true, popular: false, pcFraco: true, multiplayer: true, exclusivo: true
  },
  {
    id: 'cv-quadrados', title: 'CV QUADRADOS', category: 'Puzzle', categoryKey: 'puzzle',
    description: 'Conecte pontos, complete quadrados e dispute o maior território em um tabuleiro 5×5 para dois jogadores.', tags: ['quadrados', 'dots and boxes', 'pontos e caixas', '2 jogadores', 'multiplayer local', 'estrategia', 'cv quadrados'],
    type: 'Jogo online', platform: 'Navegador', href: 'games/cv-quadrados/index.html', image: 'img/logo jogos/cv-quadrados.svg', fallback: '▦',
    rating: 5, addedAt: '2026-09-24', featured: true, recent: true, popular: false, pcFraco: true, multiplayer: true, exclusivo: true
  },
  {
    id: 'cv-xadrez-3d', title: 'CV XADREZ ARENA 3D', category: 'Estratégia', categoryKey: 'estrategia',
    description: 'Uma experiência de xadrez em terceira dimensão na qual você controla um personagem dentro do tabuleiro, movimenta fisicamente as peças e enfrenta uma inteligência artificial em quatro níveis de dificuldade. A arena também possui combate físico entre personagens, com socos e agarrões.', tags: ['xadrez', '3d', 'arena', 'estratégia', 'cv xadrez arena 3d'],
    type: 'Jogo em desenvolvimento', platform: 'Navegador', href: 'games/cv-xadrez-arena/portal.html', image: 'img/logo jogos/cv-xadrez-arena-3d.jpg', fallback: '♞',
    rating: 5, addedAt: '2026-11-16', featured: true, recent: true, popular: false, pcFraco: false, multiplayer: false, development: true, publicPlayable: true
  },
  {
    id: 'hexgl', title: 'HexGL', category: 'Corrida', categoryKey: 'corrida',
    description: 'Dispute corridas futuristas em pistas de alta velocidade.', tags: ['corrida', 'futurista', 'naves', '3d', 'hexgl'],
    type: 'Jogo externo', platform: 'Navegador', href: 'https://hexgl.bkcore.com/play/', image: 'img/logo jogos/hexgl.jpeg', fallback: '🏎️',
    rating: 5, addedAt: '2026-11-14', featured: true, recent: false, popular: false, pcFraco: false, multiplayer: false, externalPortal: true
  },
  {
    id: 'gta-5', title: 'GTA 5', category: 'Ação', categoryKey: 'acao',
    description: 'Acesse esta experiência de GTA pelo site externo indicado.', tags: ['ação', 'mundo aberto', 'carros', 'gta', 'gta 5'],
    type: 'Jogo externo', platform: 'Navegador', href: 'https://playgta5.com/', image: 'img/logo jogos/gta-5.png', fallback: '🚗',
    rating: 5, addedAt: '2026-11-15', featured: true, recent: false, popular: false, pcFraco: false, multiplayer: false, externalPortal: true
  },
  {
    id: 'level-devil', title: 'Level Devil', category: 'Aventura', categoryKey: 'aventura',
    description: 'Atravesse fases de plataforma cheias de armadilhas e mudanças inesperadas.', tags: ['plataforma', 'aventura', 'armadilhas', 'level devil'],
    type: 'Jogo externo', platform: 'Navegador', href: 'https://poki.com/en/g/level-devil', image: 'img/logo jogos/level-devil.png', fallback: '😈',
    rating: 5, addedAt: '2026-11-14', featured: true, recent: false, popular: false, pcFraco: true, multiplayer: false, externalPortal: true
  },
  {
    id: 'need-for-speed-underground-2', title: 'Need for Speed: Underground 2', category: 'Corrida', categoryKey: 'corrida',
    description: 'Corridas de rua e personalização de carros em uma experiência independente para navegador.', tags: ['corrida', 'carros', 'rua', 'need for speed', 'underground 2'],
    type: 'Jogo externo', platform: 'Navegador', href: 'https://nfsu2.xyz/', image: 'img/logo jogos/need-for-speed-underground-2.png', fallback: '🏁',
    rating: 5, addedAt: '2026-11-14', featured: true, recent: false, popular: false, pcFraco: false, multiplayer: false, externalPortal: true
  },
  {
    id: 'rocket-goal', title: 'Rocket Goal', category: 'Esportes', categoryKey: 'esportes',
    description: 'Marque gols com carros em partidas rápidas de futebol sobre rodas.', tags: ['esportes', 'futebol', 'carros', 'multiplayer', 'rocket goal'],
    type: 'Jogo externo', platform: 'Navegador', href: 'https://rocketgoal.io/', image: 'img/logo jogos/rocket-goal.jpg', fallback: '⚽',
    rating: 5, addedAt: '2026-11-14', featured: true, recent: false, popular: false, pcFraco: false, multiplayer: true, externalPortal: true
  },
  {
    id: 'bad-time-simulator', title: 'Bad Time Simulator', category: 'Ação', categoryKey: 'acao',
    description: 'Desvie de padrões de ataques em uma batalha arcade contra Sans.', tags: ['acao', 'arcade', 'desviar', 'undertale', 'sans', 'bad time simulator'],
    type: 'Jogo externo', platform: 'Navegador', href: 'https://jcw87.github.io/c2-sans-fight/', image: 'img/logo jogos/undertale.png', fallback: '💀',
    rating: 5, addedAt: '2026-11-14', featured: true, recent: false, popular: false, pcFraco: true, multiplayer: false, externalPortal: true
  },
  {
    id: 'super-mario-64', title: 'Super Mario 64', category: 'Aventura', categoryKey: 'aventura',
    description: 'Explore mundos em 3D, pule plataformas e colete estrelas. Controles: WASD move, L pula, I soca ou mergulha e K agacha. Remapeie em Keyboard and Gamepad nas configurações.', tags: ['super mario 64', 'mario', 'aventura', 'plataforma', 'nintendo 64', '3d'],
    type: 'Jogo externo', platform: 'Navegador', href: 'https://olivers.tools/play/?net=off', image: 'img/logo jogos/super-mario-64.jpg', fallback: '⭐',
    rating: 5, addedAt: '2026-11-14', featured: true, recent: false, popular: false, pcFraco: false, multiplayer: false, externalPortal: true
  },
  {
    id: 'skate-3', title: 'Skate 3', category: 'Esportes', categoryKey: 'esportes',
    description: 'Projeto de fã para navegador. O site informa que é necessário fornecer dados convertidos da sua própria cópia do jogo.', tags: ['skate', 'esportes', 'skateboard', 'fan game', 'skate 3'],
    type: 'Projeto externo', platform: 'Navegador', href: 'https://skate.aaddpp.lol/', image: 'img/logo jogos/skate-3.jpg', fallback: '🛹',
    rating: 5, addedAt: '2026-11-14', featured: true, recent: false, popular: false, pcFraco: false, multiplayer: false, externalPortal: true
  },
  {
    id: 'pes-6-web', title: 'PES 6 Web Online', category: 'Esportes', categoryKey: 'esportes',
    description: 'Versão para navegador mantida por um projeto externo; abre no site de origem e não é hospedada pelo CV GAMES.', tags: ['pes 6', 'futebol', 'esportes', 'pro evolution soccer', 'online'],
    type: 'Jogo externo', platform: 'Navegador', href: 'https://pes6.optijuegos.net/', image: 'img/logo jogos/pes6.jpg', fallback: '⚽',
    rating: 5, addedAt: '2026-11-14', featured: true, recent: false, popular: false, pcFraco: false, multiplayer: true, externalPortal: true
  },
  {
    id: 'simpsons-hit-and-run', title: 'The Simpsons: Hit & Run', category: 'Aventura', categoryKey: 'aventura',
    description: 'Aventura de ação em mundo aberto. Este port de navegador é carregado no site externo, não nos servidores do CV GAMES.', tags: ['simpsons', 'hit and run', 'aventura', 'carros', 'acao'],
    type: 'Jogo externo', platform: 'Navegador', href: 'https://shar-wasm.cjoseph.workers.dev/?skipmovie', image: 'img/logo jogos/simpsons-hit-and-run.jpg', fallback: '🚗',
    rating: 5, addedAt: '2026-11-14', featured: true, recent: false, popular: false, pcFraco: false, multiplayer: false, externalPortal: true
  },
];

window.CV_GAMES_CATALOG.forEach((game) => {
  if (/^https?:\/\//i.test(game.href || '')) {
    game.externalPortal = true;
    if (game.type !== 'Portal externo') game.type = 'Jogo externo';
  }
});

/* O catálogo visível também define quais favoritos entram nos contadores. */
window.CV_GAMES_GET_VISIBLE_CATALOG = function () {
  return window.CV_GAMES_CATALOG;
};

window.CV_GAMES_GET_VISIBLE_FAVORITE_IDS = function () {
  let saved = [];
  try {
    const parsed = JSON.parse(localStorage.getItem('cv-games-favorites') || '[]');
    if (Array.isArray(parsed)) saved = parsed;
  } catch { /* Favoritos indisponíveis contam como lista vazia. */ }
  const visibleIds = new Set(window.CV_GAMES_GET_VISIBLE_CATALOG().map((game) => game.id));
  return [...new Set(saved.filter((id) => typeof id === 'string' && visibleIds.has(id)))];
};

window.CV_GAMES_COUNT_VISIBLE_FAVORITES = function () {
  return window.CV_GAMES_GET_VISIBLE_FAVORITE_IDS().length;
};
