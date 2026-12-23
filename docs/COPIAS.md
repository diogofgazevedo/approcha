# Cópias de segurança

`copia.yml` lê a tabela `docs` inteira (todas as coleções, incluindo o catálogo, que a exportação manual da app não traz), cifra-a (AES-256, GnuPG), **repõe o ficheiro cifrado** num Postgres vazio, compara cada documento (conteúdo, versão, data), confirma as regras de acesso e abre a app com os dados. Só depois guarda.

- **Neste repositório (público)** corre só como ensaio: chave ao acaso, nada guardado, nada escrito na base. Os ficheiros das tarefas de um repositório público podem ser descarregados por qualquer pessoa com conta no GitHub.
- **A cópia diária** corre no repositório privado `approcha-copias`, que só tem o ficheiro abaixo. Fica 90 dias em Actions › execução › Artifacts › `copia-approcha`, e o `config/copia` diz ao painel Estado do sistema e ao `hora.py` quando foi (aviso no telemóvel se passar de 50 horas). Recusa-se se o GitHub não confirmar que o repositório é privado.

```yaml
name: Cópia diária
on:
  schedule: [{ cron: '17 3 * * *' }]
  workflow_dispatch:
permissions: { contents: read }
jobs:
  copia:
    uses: diogofgazevedo/approcha/.github/workflows/copia.yml@main
    with: { guardar: true }
    secrets:
      SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
      SUPABASE_SERVICE_KEY: ${{ secrets.SUPABASE_SERVICE_KEY }}
      COPIA_CHAVE: ${{ secrets.COPIA_CHAVE }}
```

Segredos do `approcha-copias`: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` e `COPIA_CHAVE` (palavra-passe com 16 ou mais caracteres, criada pelo dono e guardada também fora do GitHub). **Sem ela a cópia não se abre.** Uma vez por mês convém descarregar uma para o computador.

Não estão na cópia: a conta de entrada na app, os segredos (GitHub, Cloudflare) e registos ainda por enviar num telemóvel sem rede.

## Recuperar
1. Descarregar o artifact, extrair o `.gpg` e decifrar: Gpg4win/Kleopatra no Windows, ou `gpg -o copia.jsonl.gz -d approcha-….gpg`.
2. Projeto Supabase novo ou tabela vazia: correr `docs/supabase_esquema.sql` e criar o utilizador.
3. `DATABASE_URL=… python3 sync/copia.py repor copia.jsonl.gz --dono ID_DO_UTILIZADOR` (recusa-se se a tabela tiver dados).
4. Com projeto novo: trocar o endereço e a chave publicável em `js/config.js` e os segredos no GitHub e na Cloudflare.

Repor em produção é sempre decisão do dono.
Testes: `python3 testes/test_copia.py` (com `DATABASE_URL` de um Postgres vazio, também a reposição).
