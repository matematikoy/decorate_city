# Decorate City — 0 A.D. 28

Mod de decoração de cidades atualizado para o **0 A.D. 28 (0.28.0)**. Inclui estátuas decorativas e pintura de chão com uma paleta de 688 texturas.

## Instalação

1. No GitHub, escolha **Code → Download ZIP** e extraia o arquivo.
2. Copie a pasta **`decorate_city` que está dentro do download** para a pasta `binaries/data/mods` da instalação do jogo.
3. Confira a estrutura: `binaries/data/mods/decorate_city/mod.json`.
4. Abra o gerenciador de mods do 0 A.D., ative **Decorate City** e salve a configuração.

Use a versão **0.28.0** do jogo. Este repositório contém o Decorate City; o mod de território compartilhado é separado.

## Como usar a pintura

Selecione um aldeão ou uma aldeã e clique em **Pavimento** para abrir a paleta.

- Escolha uma textura, um pincel redondo ou quadrado e um dos cinco tamanhos predefinidos.
- Ajuste **Bordas** para escolher a suavidade do contorno.
- Clique e arraste no terreno para pintar. Pinceladas da mesma textura e direção se unem.
- Os atalhos de rotação de construções, normalmente **`[` e `]`**, giram o pincel e a textura em passos de 15 graus. A borracha quadrada também gira.
- **Borracha** remove somente a área sob o pincel.
- **Selecionar** permite clicar ou arrastar uma caixa sobre a pintura do jogador. Use **Delete** ou **Apagar seleção** para removê-la.
- **Desfazer** recupera até dez operações. Pinturas desfeitas devolvem o custo cobrado.
- Arraste a barra de título para mover a janela. Minimizar mantém a ferramenta ativa; fechar encerra a edição e preserva as opções para a próxima abertura durante a partida.

Somente aldeões e aldeãs podem iniciar a pintura. O custo acompanha a área nova, usando como referência 5 de pedra para 6,5 × 6,5 unidades de terreno. O motor verifica terreno, visibilidade, território e recursos.

Mais detalhes estão em [PAINTING.md](decorate_city/PAINTING.md).

## Mudanças para a versão 28

- Componentes, templates, fundações e interface adaptados ao motor 0.28.0.
- Catálogo de texturas e janela de pintura persistente.
- Cobertura compartilhada entre células, apagamento parcial e histórico de desfazer.
- Shaders OpenGL e Vulkan com contornos suaves e emendas contínuas.
- Captura de mouse corrigida para impedir que cliques na paleta pintem o terreno.
- Rotação aplicada ao formato quadrado do pincel, à borracha e à prévia.

## Arquivos de textura

As 914 imagens de textura estão em `decorate_city/art/textures/skins/pavement_terrain`, nos mesmos caminhos utilizados pelos atores. Elas contêm os mesmos DDS do pacote local `terrain_textures.zip`.

O ZIP de 642 MB não é versionado: cada imagem fica abaixo do limite de tamanho de arquivo do GitHub. **Não é necessário Git LFS nem baixar um pacote adicional** para instalar este repositório.

## Verificação

Com Node.js instalado, execute na raiz do repositório:

```sh
node --test
```

Os testes verificam cobertura e máscaras, rotação do pincel e o fluxo de eventos de mouse entre o terreno e a interface. A versão também foi conferida no motor 0 A.D. 28 em OpenGL e Vulkan.

Os recursos derivados do jogo e do mod original mantêm suas respectivas licenças e créditos.
