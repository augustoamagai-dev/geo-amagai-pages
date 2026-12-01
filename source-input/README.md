# GEOAMAGAI no GitHub Pages

Mapa de consulta imobiliária de Jacareí, com busca de imóveis, fichas de lotes e unidades e camadas territoriais. A data da fotografia cadastral é **09/10/2026**. A interface foi atualizada em **22/10/2026**.

Este repositório foi preparado a partir do pacote da [edição pública do GEOAMAGAI](https://geoamagai-publico.augustoamagai.chatgpt.site), no commit de origem `873d8546` do checkout de publicação. O manifesto `release-validation.json` registra os hashes das 17.332 respostas da edição pública. A compilação verifica cada resposta e agrupa a fotografia em arquivos de até 4 MiB para leitura no navegador.

## Compilar e testar

Use Node.js 24. A compilação usa apenas módulos nativos do Node.js.

```powershell
npm.cmd run build
npm.cmd test
```

A saída fica em `dist/`. Sirva esse diretório por HTTP para abrir o mapa localmente. Se Python estiver disponível, execute `python -m http.server 8241 --bind 127.0.0.1 --directory dist` e abra `http://127.0.0.1:8241/`.

## Publicar

Em **Settings → Pages → Build and deployment**, selecione **GitHub Actions**. O workflow **Publicar GEOAMAGAI** executa a compilação e os testes antes de enviar `dist/`. Rode pelo botão **Run workflow** ou envie um commit à branch `main`. A URL é informada no ambiente `github-pages` após a implantação.

Os caminhos de recursos são relativos, permitindo abrir a aplicação tanto na raiz de um domínio quanto no caminho do repositório. A ficha do lote 16446, por exemplo, abre acrescentando `?lote=16446` à URL do mapa.

## Dados e recuperação

`source-assets/` contém a edição estática e a fotografia necessárias para reproduzir a publicação. Para recuperar também a edição local, que usa Node.js e SQLite, preserve o repositório canônico do GEOAMAGAI e o backup privado do SQLite, das respostas coletadas e dos arquivos de descoberta.

O mapa carregado no navegador consulta a fotografia de 09/10/2026. Fundos cartográficos e panoramas usam serviços externos. Fotos municipais que dependem de sessão estão fora da edição pública. A opção Google Satélite usa uma chave individual mantida em memória durante a sessão.
