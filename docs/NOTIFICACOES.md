# Notificações da própria app (Web Push)

Grátis, sem outra app. Cada telemóvel ativa-as em Definições › Notificações neste aparelho.

## Como funciona

1. `js/avisos.js` pede autorização, regista o aparelho no serviço do navegador e grava `config/push_<id>` (endereço, chaves do aparelho e chave pública usada). O id nasce do endereço: endereço novo, aparelho novo.
2. `sync/push.mjs` corre no fim de cada `hora.yml`, depois da vigia. Lê `config/alertas` e `config/vigia`, decide o que é novo para cada aparelho, cifra e envia. O que já enviou, e se foi aceite, fica em `config/push`.
3. `sw.js` mostra a notificação e abre o ecrã certo (`#painel` ou `#estado`).

A app só escreve `push_<id>` e a tarefa só escreve `push`: nenhum apaga o que o outro gravou.

## O que se envia

- Alertas de tratamento novos, juntos numa mensagem, das 7h às 22h (Lisboa). Um alerta que continua não se repete; volta a avisar se tiver desaparecido mais de 5 dias.
- Falhas registadas pela vigia em duas passagens ou mais, com uma hora ou mais; e um aviso quando voltam.
- Teste pedido na app, a qualquer hora, na sincronização seguinte.

Um envio recusado repete-se na passagem seguinte. Com 404 ou 410 o aparelho acabou: deixa de se tentar, e a app renova o registo quando for aberta.

## Preparar (uma vez, o dono)

1. Criar um texto aleatório com 32 caracteres ou mais, por exemplo no gerador de palavras-passe do telemóvel ou do navegador. Nunca o pôr no chat nem num ficheiro.
2. GitHub › Settings › Secrets and variables › Actions › New repository secret: nome `PUSH_SEGREDO`, valor esse texto.
3. Depois da sincronização seguinte, a app mostra o botão «Ativar notificações».

Mudar o segredo muda a chave: cada aparelho renova o registo ao abrir a app. Apagar o segredo desliga os envios.

## Limites

- Se o GitHub se atrasar, os avisos atrasam-se; se parar, param.
- «Aceite» quer dizer entregue à Google, à Apple, à Mozilla ou à Microsoft, não visto no telemóvel.
- iPhone: só com a app no ecrã principal e iOS 16.4 ou mais recente.

Testes: `node --test testes/push.mjs` e `node testes/push-app.cjs`.
