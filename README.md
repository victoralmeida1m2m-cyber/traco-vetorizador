# Traço

[Vetorizador de logos, letras e ilustrações](https://traco-vetorizador.vercel.app)

Importe uma imagem PNG, JPEG, BMP ou WebP, compare o resultado e exporte um SVG editável. O processamento ocorre no navegador.

## Execução local

Execute `npm ci --ignore-scripts`, `npm run build` e `python -m http.server 8000 --directory dist`. Abra http://localhost:8000.

## Arquivos

- `app.js` gerencia a prévia, os controles e a exportação.
- `fine.js` processa logos e letras.
- `worker.js` processa ilustrações e fornece funções de cor.
- `trace.mjs` inclui o [esm-potrace-wasm](https://github.com/tomayac/esm-potrace-wasm), sob GPL v2. Consulte GPL.txt.
- Os arquivos inter.txt e lucide.txt contêm as licenças da fonte e dos ícones.

## Traço 2.1

A correção geométrica roda nos dois perfis. Em Logos e letras, um filtro reduz oscilações antes do traçado quando há ruído suficiente. Se o número de componentes ou a distribuição dos vazados mudar, o programa recupera o traçado inicial. A etapa geométrica compara área e distância das bordas e verifica interseções em amostras. Reconstruir texto substitui formas com base em fontes semelhantes e é opcional. A ferramenta não recupera com certeza traços ausentes ou caracteres colados.

## Teste de regressão

Use Node 22.12 ou superior e instale a dependência de teste com `npm install --no-save @resvg/resvg-js`. Execute `node regression.mjs` ou `node regression.mjs ../versao-anterior` para comparar com outra pasta do projeto. Use as mesmas fontes disponíveis no sistema nas duas execuções. O teste rasteriza oito desenhos em três escalas com deslocamento horizontal periódico, verifica a contagem de contornos em ambos os perfis e mede a interseção sobre união das coberturas alfa em Logos e letras com a reconstrução por fonte desligada. A última coluna do teste de retas mostra o erro quadrático médio (raiz) da posição da borda em pixels.

## Camadas mágicas • Traço 3.0

Abra Camadas mágicas após vetorizar. O editor separa caminhos compostos, agrupa formas próximas na mesma linha por cor e mantém o fundo de tela inteira bloqueado quando detectado. Use Shift + clique para selecionar várias partes. Agrupar e Separar permitem ajustar os blocos. Use as setas para mover, Shift + Page Up ou Page Down para ordenar e Ctrl + Z para desfazer. A alça inferior direita redimensiona a seleção. A lista mostra primeiro as camadas da frente.

A conversão para texto sugere caracteres por semelhança de contorno. Revise a sugestão e escolha uma fonte antes de aplicar. O SVG mantém grupos nomeados, transformações e textos editáveis, sem as camadas ocultas. A fonte precisa estar instalada no leitor para manter a aparência. A separação atua sobre caminhos vetoriais visíveis, sem reconstruir partes encobertas ou reconhecer semanticamente objetos em fotos. Limite de 4.000 caminhos. As edições ficam na memória da aba até a nova vetorização, importação ou recarga.

## Traço 4.0 • Camadas mágicas da imagem original

O botão Camadas mágicas analisa o original no navegador, com OCR em português (Tesseract), recorte por transparência, contraste e fundo estimado ou U²-NetP para primeiro plano em imagens complexas. As regiões adjacentes podem permanecer juntas. O preenchimento usa interpolação de cores e pode deixar marcas em texturas e sombras. Não é possível recuperar o conteúdo real de áreas encobertas.

O reconhecimento mantém os recortes originais até editar com dois cliques ou escolher Ativar textos. Revise leitura, fonte e posicionamento antes da impressão. Este modo exporta PNG ou SVG híbrido com imagens PNG incorporadas e textos ativados. Para SVG vetorial continue usando Editar camadas vetoriais. Não há upload de imagens do usuário para processamento. Modelos e bibliotecas estão listados em NOTICE.txt.
