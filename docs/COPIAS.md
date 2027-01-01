# Cópias de segurança

`copia.yml` lê a tabela `docs` inteira (todas as coleções, incluindo o catálogo, que a exportação manual da app não traz), cifra-a (AES-256, GnuPG), **repõe o ficheiro cifrado** num Postgres vazio, compara cada documento (conteúdo, versão, data), confirma as regras de acesso e abre a app com os dados. Só depois guarda.

- **Neste repositório (público)** corre só como ensaio: chave ao acaso, nada guardado, nada escrito na base. Os ficheiros das tarefas de um repositório público podem ser descarregados por qualquer pessoa com conta no GitHub.
- **A cópia diária** corre no repositório privado `approcha-copias`, que só tem o ficheiro abaixo. Fica 90 dias em Actions › execução › Artifacts › `copia-approcha`, e o `config/copia` (só com `anotar: true`; desligado até a renovação ser publicada, e assim a cópia não escreve nada na base) diz ao painel Estado do sistema e ao `hora.py` quando foi (aviso em Estado do sistema se passar de 50 horas). Recusa-se se o GitHub não confirmar que o repositório é privado.

```yaml
name: Cópia diária
on:
  schedule: [{ cron: '17 3 * * *' }]
  workflow_dispatch:
permissions: { contents: read }
jobs:
  copia:
    uses: diogofgazevedo/approcha/.github/workflows/copia.yml@main
    with: { guardar: true, anotar: true }
    secrets:
      SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
      SUPABASE_SERVICE_KEY: ${{ secrets.SUPABASE_SERVICE_KEY }}
      COPIA_CHAVE: ${{ secrets.COPIA_CHAVE }}
```

Segredos do `approcha-copias`: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` e `COPIA_CHAVE` (palavra-passe com 16 ou mais caracteres, criada pelo dono e guardada também fora do GitHub). **Sem ela a cópia não se abre.** Uma vez por mês convém descarregar uma para o computador.

**Primeira cópia: 30-12-2026, 23h41** — 1621 documentos, reposta e comparada; depois descarregada do armazenamento e reposta outra vez pelo «Ensaio de recuperação» (`recuperar.yml` do `approcha-copias`, à mão, sem acesso ao Supabase). Guardada até 30-03-2027.

## Cópia manual na app (`js/copia.js`)
Definições › Exportar cópia de segurança: todos os documentos da base tal como lá estão, incluindo o catálogo DGAV, com contagens e soma de controlo (`_formato: approcha-docs`, v2). Sem rede, exporta o que está no aparelho e diz isso no ficheiro.
Restaurar lê esse formato e o antigo (`{coleção:[registos]}`), mostra primeiro o que falta, **nunca apaga** e só troca o que mudou depois da cópia se o dono o pedir. Na meteorologia só acrescenta dias em falta; `config/*` automático e catálogo existente ficam. Um registo igual com outro id não se repete. No fim relê a base e compara.
Se algo mudar entre o resumo e a confirmação, não escreve e pergunta outra vez. A escrita também é condicionada na base (`restaurar` em `js/bd.js`): cria só o que continua a faltar e muda só a versão que foi revista (`versao` e `atualizado`). O catálogo DGAV vai num só pedido, inteiro ou nada; um catálogo por metade só se completa com a mesma edição (`testes/restauro-app.mjs`).
Sem conta («só neste navegador») o limite é o do navegador, cerca de 5 MB: a cópia completa (12 MB) não cabe e a app diz isso. A recuperação a sério faz-se com a conta aberta.
Até 23-12-2026 a exportação desfazia os meses em dias e o restauro gravava-os soltos, a tapar os da sincronização: não usar «Restaurar cópia» na versão publicada antes desta.

Não estão na cópia diária: a conta de entrada na app, os segredos (GitHub, Cloudflare) e registos ainda por enviar num telemóvel sem rede.

## Recuperar
1. Descarregar o artifact, extrair o `.gpg` e decifrar: Gpg4win/Kleopatra no Windows, ou `gpg -o copia.jsonl.gz -d approcha-….gpg`.
2. Projeto Supabase novo ou tabela vazia: correr `docs/supabase_esquema.sql` e criar o utilizador.
3. `DATABASE_URL=… python3 sync/copia.py repor copia.jsonl.gz --dono ID_DO_UTILIZADOR` (recusa-se se a tabela tiver dados).
4. Com projeto novo: trocar o endereço e a chave publicável em `js/config.js` e os segredos no GitHub e na Cloudflare.

Repor em produção é sempre decisão do dono.
Testes: `python3 testes/test_copia.py` (com `DATABASE_URL` de um Postgres vazio, também a reposição).
