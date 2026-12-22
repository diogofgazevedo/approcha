#!/usr/bin/env bash
# Prepara a pasta publica/ com só os ficheiros do site (Cloudflare Pages: comando de build "bash publicar.sh", saída "publica").
# Ficam de fora sync/, docs/, testes/ e os ficheiros de configuração.
set -euo pipefail
rm -rf publica && mkdir publica
cp -r index.html sw.js manifest.webmanifest css js img orto dados _headers publica/
# O histórico do pomar (tratamentos, produções) não é público: fica no repositório e na base, não no site.
rm -f publica/dados/historico.json
# Fora do main (pré-visualizações) o site NUNCA aponta para o Supabase de produção: usa o projeto de ensaio escrito
# em wrangler.jsonc (previews.vars); enquanto estiver vazio, não há sessão nem escritas.
ramo="${WORKERS_CI_BRANCH:-$(git rev-parse --abbrev-ref HEAD 2>/dev/null || true)}"
if [ -n "$ramo" ] && [ "$ramo" != main ] && [ "$ramo" != HEAD ]; then
 node -e 'const fs=require("fs"),v=JSON.parse(fs.readFileSync("wrangler.jsonc","utf8").replace(/^\s*\/\/.*$/gm,"")).previews.vars;
  fs.writeFileSync("publica/js/config.js","// pré-visualização: nunca o Supabase de produção\nexport const SUPABASE_URL="+JSON.stringify(v.SUPABASE_URL)+";\nexport const SUPABASE_KEY="+JSON.stringify(v.SUPABASE_PUBLISHABLE)+";\n")'
 echo "ramo $ramo: Supabase de ensaio"
fi
echo "publica/: $(find publica -type f | wc -l) ficheiros"
