# Cópias de segurança

`copia.yml` lê a tabela `docs` inteira (todas as coleções, incluindo o catálogo, que a exportação manual da app não traz), cifra-a (AES-256, GnuPG) e **só guarda o ficheiro depois de o repor** num Postgres vazio, comparar cada documento (conteúdo, versão, data), confirmar as regras de acesso e abrir a app com os dados. Fica 90 dias em Actions › execução › Artifacts › `copia-approcha`. Só lê a produção; não corre com o repositório público.

Segredo `COPIA_CHAVE`: palavra-passe com 16 ou mais caracteres, criada pelo dono e guardada também fora do GitHub. **Sem ela a cópia não se abre.**

Não estão na cópia: a conta de entrada na app, os segredos (GitHub, Cloudflare) e registos ainda por enviar num telemóvel sem rede.

## Recuperar
1. Descarregar o artifact, extrair o `.gpg` e decifrar: Gpg4win/Kleopatra no Windows, ou `gpg -o copia.jsonl.gz -d approcha-….gpg`.
2. Projeto Supabase novo ou tabela vazia: correr `docs/supabase_esquema.sql` e criar o utilizador.
3. `DATABASE_URL=… python3 sync/copia.py repor copia.jsonl.gz --dono ID_DO_UTILIZADOR` (recusa-se se a tabela tiver dados).
4. Com projeto novo: trocar o endereço e a chave publicável em `js/config.js` e os segredos no GitHub e na Cloudflare.

Repor em produção é sempre decisão do dono.
Testes: `python3 testes/test_copia.py` (com `DATABASE_URL` de um Postgres vazio, também a reposição).
