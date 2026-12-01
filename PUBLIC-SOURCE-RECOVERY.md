# Fonte pública recuperável do GEOAMAGAI

O arquivo geo-amagai-pages-source.bundle recupera o commit 4736fda5d8adafcb9badc3802cdbde83f433bd5d, incluindo código, automação GitHub Pages e todas as 17.332 respostas públicas de 09/10/2026. A restauração foi conferida contra os hashes das respostas, os hashes dos 64 pacotes e a árvore Git da origem.

Em uma pasta vazia, execute no PowerShell:

    gh release download pages-source-2026-12-01 --repo augustoamagai-dev/geo-amagai-pages --pattern geo-amagai-pages-source.bundle --pattern SHA256SUMS.txt
    Get-FileHash -Algorithm SHA256 geo-amagai-pages-source.bundle
    git clone -b main geo-amagai-pages-source.bundle geo-amagai-pages-restaurado
    Set-Location geo-amagai-pages-restaurado
    npm.cmd run build
    npm.cmd test

Compare o hash com SHA256SUMS.txt. A compilação usa os dados do bundle e a saída para GitHub Pages está em dist/.
