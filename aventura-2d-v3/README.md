# Nossos Universos — Três Aventuras (v3)

Nova versão do jogo com três minigames **diferentes**, efeitos visuais, efeitos sonoros, personagens em spritesheets, cenários próprios, inimigos e pontuação.

## Abrir
Basta abrir `index.html` no Chrome ou Edge. Não precisa instalar nada nem iniciar servidor. A pasta `assets/` contém todos os 12 PNG utilizados.

## Visual retrô (v3.1)
O jogo usa o mesmo estilo do site principal: paleta noite/ameixa/magenta/dourado, fontes Press Start 2P + VT323, molduras pixeladas e scanlines. O mundo é desenhado num buffer de meia resolução e ampliado sem suavização, então tudo vira pixel art. Trilha chiptune original e efeitos sonoros feitos com Web Audio (botões ♫ e ♪).

## Mapa
Use **←/→ + ENTER** ou clique/toque numa ilha. A próxima ilha desbloqueia quando você conclui a anterior. Resultados, estrelas e recordes ficam salvos no navegador. **P** ou **ESC** pausa.

## Capítulo 1 — One Piece | Plataforma pirata
**A/D** ou **←/→** andar, **Espaço** pular (segure para pular mais alto), **J/K** atacar. Cair em cima de um pirata também acerta. Derrote **5 de 9 piratas**, pegue moedas e o coração extra e embarque no navio.

## Capítulo 2 — Fullmetal Alchemist | Ritual de memória
Os quatro símbolos acendem e tocam uma nota. Repita a ordem com **1–4** ou clicando. **5 rituais**, cada vez mais rápidos; 3 tentativas.

## Capítulo 3 — Naruto | Arena ninja
**WASD/setas** mover, **J/K** atacar, **Espaço** esquiva. Ninjas cinza lançam shurikens (esquive ou corte). Mantenha o combo para pontuar mais. Derrote **12 ninjas**.

Ao zerar as três ilhas, o jogo leva para o final do site.

## Implementação
- HTML, CSS e JavaScript Canvas.
- 12 PNG de arte pixelada autoral gerados especificamente para o projeto.
- Camadas de cenário, sombras, texturas, partículas, golpes animados, som via Web Audio, elementos interativos.
- Três códigos de mecânica separados: plataforma + combate, puzzle de sequência e arena top-down.
- Teclado e controles para telas de toque.
- Armazenamento em `localStorage` com desbloqueio das fases.

## Pesquisa técnica
- https://github.com/phaserjs/examples — ideias para colisão, plataforma e física arcade.
- https://github.com/kittykatattack/learningPixi — sprites e animação.
- https://github.com/abagames/crisp-game-lib-games — minigames de formatos diferentes.
- https://github.com/fkucukkara/mario — combate de plataforma e progressão.

Nenhum código ou asset foi copiado desses projetos; os links são referências de design/implementação. Fan game independente, sem vínculo com titulares das franquias.

## Testes
As três fases foram abertas em teste automatizado de navegador sem erros de execução no primeiro acesso. Recomenda-se uma partida manual completa, pois testes básicos não garantem balanceamento ou ausência de bugs em todos os percursos.
