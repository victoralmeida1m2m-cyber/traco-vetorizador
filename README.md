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
