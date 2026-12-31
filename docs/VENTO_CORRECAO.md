# Correção de medições por estação e por datas: proposta técnica (31-12-2026)

**Só proposta. Nada está feito nem ligado.** Usa-se apenas se se confirmar, na consola, um erro de medição. O fator 2,2 não se aplica por defeito. Uma mudança real do local (o corte do eucaliptal) **não** se corrige: o vento passou mesmo a ser outro.

## Princípio
O valor original nunca se altera. A correção é uma conta feita à leitura, a partir de uma lista curta de regras.

## Regras: um documento novo, `config/correcoes`
```json
{"id":"correcoes","ativo":false,"regras":[
 {"id":"r1","est":"ILAMAS22","campos":["v","g","raj","rajMax"],"de":"2026-07-28T00:00","ate":null,
  "fator":1,"soma":0,"motivo":"…","prova":"fotografia da consola","estado":"proposta"}]}
```
- `de` e `ate` são horas de Lisboa; `ate` exclusivo e vazio = até hoje. Duas regras para a mesma estação, campo e hora recusam-se.
- Só contam regras `aprovada` e com `ativo: true`. Sem o documento, tudo fica como hoje.
- Valor usado = original × fator + soma, nunca abaixo de zero. Zero continua zero e vazio continua vazio.

## Onde se aplica
- Uma função só, `corrigir(est, hora, registo)`, chamada onde a app lê a meteorologia (`days`/`horas` e tempo atual). Em Python, a mesma conta só se for precisa, comparada em casos ao acaso como `leituras`.
- `sync.py`, `agora.py` e o Worker continuam a gravar o que a estação publica.
- As horas emprestadas pela vizinha (`viz`) levam a regra da estação que as mediu.
- As fichas de tratamento guardam o vento que lá foi escrito: não se recalculam.

## Comparar antes e depois
Relatório só de leitura, por estação e por mês, com três colunas (original, corrigido, diferença): velocidade média e máxima, rajada máxima, dias com «feridas por vento», Fire4CAST e horas acima de 19 km/h. Só depois de visto se aprova uma regra.

## Passos, cada um com autorização própria
1. Confirmar na consola o ganho do vento e a data em que mudou.
2. Se houver erro, acertar a consola e fechar a regra (`ate`) nessa hora.
3. Programar a função, desligada, com testes: limites das datas, mudança da hora, zero, vazio, regras sobrepostas, originais intactos.
4. Correr o relatório. 5. Ligar. Desligar = `ativo: false`, sem mexer em dados.
