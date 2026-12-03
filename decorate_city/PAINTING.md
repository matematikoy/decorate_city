# Pintura de chão — 0 A.D. 28

Selecione um aldeão ou uma aldeã e clique no botão de pavimento. A paleta oferece as 688 texturas do catálogo, busca e filtros. Todas usam o mesmo sistema de pintura.

- As duas fileiras de ícones escolhem o formato redondo ou quadrado e um dos cinco tamanhos.
- O controle **Bordas** ajusta a suavidade. Ao aplicar um traço, ela é compartilhada entre as áreas da mesma textura e direção, evitando emendas entre pinceladas.
- Arraste no terreno para pintar. As teclas de rotação de construções giram o pincel e a textura em passos de 15 graus. O pincel quadrado e a borracha quadrada acompanham essa direção; o pincel redondo mantém seu contorno circular.
- **Borracha** apaga somente a região coberta pelo pincel, inclusive parte de uma área anteriormente pintada.
- **Selecionar** permite clicar ou arrastar uma caixa sobre a pintura que pertence ao jogador. **Delete** ou **Apagar seleção** remove essas áreas. Unidades e construções comuns ficam fora dessa seleção.
- **Desfazer** recupera até as dez últimas operações de pintura, borracha ou exclusão. A pintura desfeita devolve seu custo.
- Arraste a barra de título para mover a janela. Minimizar mantém a ferramenta ativa; fechar ou pressionar Esc sem um traço em andamento encerra a edição. A seleção de textura e as opções permanecem ao reabrir durante a partida.

A pintura é aplicada ao soltar o mouse e exige um aldeão válido. O custo é proporcional à área nova: a referência continua sendo 5 de pedra para 6,5 × 6,5 unidades de terreno, arredondado por traço. Repintar a mesma cobertura com a mesma textura e direção não cobra novamente. As restrições de terreno, visibilidade e território continuam sendo verificadas pelo motor.

Pavimentos antigos são incorporados ao sistema ao abrir a paleta, preservando textura e direção. Uma fundação antiga ainda em construção será incorporada quando a paleta for reaberta após sua conclusão. A cobertura, o histórico de desfazer e a propriedade fazem parte do estado salvo da simulação.

## Implementação

A cobertura usa células de 3,25 unidades com 25 pixels cada, e um halo compartilhado de um pixel. Os shaders OpenGL e Vulkan usam coordenadas de textura mundiais e a cobertura dos vizinhos para evitar divisões visuais nas células. O transporte da máscara respeita a conversão fixed/float do `VisualActor`; o canal alfa dessa API não é usado pelo motor. As células não têm `Selectable`, evitando interferência com os cliques normais da partida.

O sampler difuso se chama `canvasTex` para usar `CLAMP_TO_EDGE`: o motor força `baseTex` dos decals a usar uma borda preta. Esse nome também está nos metadados Vulkan, inclusive nos índices de textura dos push constants. As texturas em `art/textures/skins/pavement_terrain` contêm os DDS originais, sem a borda transparente criada para o sistema anterior. A instalação local também pode usar o pacote equivalente `terrain_textures.zip`.

Os comandos `pavement-prepare`, `pavement-stroke`, `pavement-delete` e `pavement-undo` passam pela simulação. A interface produz apenas entidades locais de prévia e consultas de seleção.
