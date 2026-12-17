# Traço

[Vetorizador de logos, letras e ilustrações](https://traco-vetorizador.vercel.app)

Importe uma imagem PNG, JPEG, BMP ou WebP, compare o resultado e exporte um SVG editável. O processamento ocorre no navegador.

## Execução local

Na raiz do repositório, execute `python -m http.server 8000` e abra http://localhost:8000. O app utiliza módulos e Web Workers e precisa de um servidor HTTP. Não há etapa de compilação.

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
