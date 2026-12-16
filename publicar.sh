#!/usr/bin/env bash
# Prepara a pasta publica/ com só os ficheiros do site (Cloudflare Pages: comando de build "bash publicar.sh", saída "publica").
# Ficam de fora sync/, docs/, testes/ e os ficheiros de configuração.
set -euo pipefail
rm -rf publica && mkdir publica
cp -r index.html sw.js manifest.webmanifest css js img orto dados _headers publica/
echo "publica/: $(find publica -type f | wc -l) ficheiros"
