# Catálogo DGAV a 1 de janeiro de 2027

O `dgav.yml` corre a 1 de janeiro às 04:17 (hora de Lisboa e UTC). Se a renovação ainda não estiver na `main`, corre a versão antiga: grava por blocos,
em vários pedidos, sem verificar se a resposta da DGAV veio completa. A app publicada também troca a autorização de um tratamento antigo quando há
outro produto com o mesmo nome. **Nada disto se aplica sem autorização do utilizador.**

## A. Publicar só a correção da DGAV (recomendado)

`docs/dgav-janeiro.patch` aplica-se sobre a `main` em 260a729. Leva a leitura verificada (páginas repetidas, sobrepostas ou total a mudar são recusadas), a gravação de uma só vez, os retirados à parte e o
identificador que manda sobre o nome, com os respetivos testes. O `testes.yml` passa a usar só dados inventados, sem segredos, logo no primeiro envio. Não leva nada do aspeto novo, das fotografias nem do Worker.

    git fetch origin main && git switch -c dgav-janeiro origin/main
    git am docs/dgav-janeiro.patch        # copiar o ficheiro antes de mudar de ramo
    node --test testes/catalogo-app.mjs testes/revisao-apv.mjs && python3 testes/test_catalogo.py && python3 testes/teste_paginas.py && python3 testes/test_dgav_leitura.py
    git push origin HEAD:main

Confirmar antes de dia 1: `testes.yml` verde e o site a servir o `js/tratamentos.js` novo. No dia 1: ver no registo do `dgav.yml` a linha
`catálogo DGAV: edição de …`. A leitura demora cerca de 10 minutos (cada consulta é lida duas vezes). Se falhar, a base fica com a edição anterior e o workflow acaba com erro.

Ao publicar depois a renovação, os dois lados mexeram nas mesmas linhas. A renovação já tem tudo o que está na correção: se a `main` só tiver
mais esse commit, juntar com `git merge -s ours origin/main` no ramo da renovação.

## B. Suspender a atualização de janeiro

    gh api -X PUT repos/diogofgazevedo/approcha/actions/workflows/dgav.yml/disable

O catálogo fica na edição de 16 de dezembro. Depois de publicada a renovação: `…/dgav.yml/enable` e disparar à mão.

## C. Renovação publicada antes de dia 1

Não é preciso nada. Apagar este ficheiro e o `dgav-janeiro.patch`.
