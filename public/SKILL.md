---
name: static-sigaa-ufba
description: Consulta a API estática pública da UFBA com curl para responder sobre disciplinas, estruturas curriculares, turmas, horários, choques e vagas na base publicada.
---

# Consultar o Static SIGAA UFBA

## Comece pelo OpenAPI

Use `curl` para baixar o [OpenAPI da API estática](https://formigteen.github.io/sigaa-static/openapi.json). Use `jq` para descobrir o servidor, as operações GET e os parâmetros de caminho antes de montar a URL. A API é somente leitura e as consultas são públicas.

```sh
spec=$(mktemp)
curl -fsSL --max-time 30   'https://formigteen.github.io/sigaa-static/openapi.json' -o "$spec"
jq -r '.servers[].url' "$spec"
jq -r '.paths | to_entries[] | select(.value.get) |
  [.key, .value.get.operationId,
   ([.value.get.parameters[]? | select(.in == "path") | .name] | join(", "))] |
  @tsv' "$spec"
```

Confira `parameters` da operação escolhida para saber quais valores são obrigatórios e o significado de cada um. Use `servers[0].url` como base, incluindo o prefixo `/sigaa-static`. Codifique valores de caminho com `jq -rn --arg value "$valor" '$value | @uri'`. Se o OpenAPI estiver indisponível, informe isso. Para descobrir as listas publicadas, consulte `https://formigteen.github.io/sigaa-static/api/v1/index.json`.

## Escolha a menor consulta

- Para um código como `MATA47`, consulte `/api/v1/course/code/{code}.json`. Para o identificador interno da disciplina, use `/api/v1/course/{id_ref}.json`.
- Para turmas de uma disciplina, consulte `/api/v1/course/{code}/sections.json` usando o **código**. Confira `term` em cada resultado. Use `sections.json` para buscas transversais, como disciplinas com turmas em um dia e horário.
- Para localizar disciplina só pelo nome, filtre `courses.json` localmente. Para localizar uma estrutura curricular, filtre `programs.json` pelo título, localização ou modalidade e use o `id_ref` em `/api/v1/program/{id_ref}.json` para obter os componentes vinculados.
- Os detalhes de disciplinas podem trazer pré-requisitos, correquisitos e equivalências em listas aninhadas. Preserve os grupos ao apresentá-los e use a estrutura curricular para conferir o contexto daquele curso.
- Se receber HTTP 404, confira a rota e o tipo de identificador. Uma lista vazia significa que o recorte consultado não tem registros na base publicada.

Exemplo de consulta de turmas para um período específico:

```sh
base=$(jq -er '.servers[0].url' "$spec")
codigo='MATA47'
periodo='2026.2'
segmento=$(jq -rn --arg codigo "$codigo" '$codigo | @uri')
turmas=$(mktemp)
curl -fsSL --max-time 30   "${base%/}/api/v1/course/$segmento/sections.json" -o "$turmas"
jq --arg periodo "$periodo" '
  [.[] | select(.term == $periodo) |
   {id_ref, section_code, term, teachers, time_codes, location_table,
    seats_accepted, seats_count, spots_reserved}]
' "$turmas"
```

Mostre o código e o nome da disciplina, o período e, por turma, `section_code` quando disponível, recorrendo a `id_ref` como identificador interno. Inclua docentes, local e horários quando publicados. Dê preferência ao período pedido. Quando ele estiver ausente, informe os períodos encontrados ou indique explicitamente o período selecionado.

## Interprete os horários

Cada código de `time_codes` combina dias, turnos e posições de 55 minutos. Um item pode trazer mais de um código, como `"2T12 4T56"`. Separe os códigos por espaços, vírgulas, ponto e vírgula ou barras antes de expandir cada combinação de dia, turno e posição. Os dias são `2` segunda, `3` terça, `4` quarta, `5` quinta, `6` sexta e `7` sábado. Os limites de cada faixa, em horário local, são:

| Turno | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | --- | --- | --- | --- | --- | --- |
| M | 07:00–07:55 | 07:55–08:50 | 08:50–09:45 | 09:45–10:40 | 10:40–11:35 | 11:35–12:30 |
| T | 13:00–13:55 | 13:55–14:50 | 14:50–15:45 | 15:45–16:40 | 16:40–17:35 | 17:35–18:30 |
| N | 18:30–19:25 | 19:25–20:20 | 20:20–21:15 | 21:15–22:10 | — | — |

- `35N12` vira terça e quinta, 18:30–20:20. `24M12` vira segunda e quarta, 07:00–08:50. Já `2T12 4T56` vira segunda, 13:00–14:50, e quarta, 16:40–18:30.
- Junte posições consecutivas no mesmo dia. Mantenha os intervalos separados quando houver folga. Para choques de grade, compare a interseção entre posições unitárias das turmas do mesmo período. Considere horários ausentes ou inválidos como indeterminados.
- `time_code` de um programa representa seu turno geral. Para montar a grade, use `time_codes` das turmas.

## Interprete ocupação e reservas

- `seats_count` é a capacidade publicada e `seats_accepted` é o número divulgado de aceitos. Com ambos disponíveis e capacidade positiva, calcule `livres = max(0, seats_count - seats_accepted)` e `ocupação = 100 × seats_accepted / seats_count`. Mostre os números junto do status, por exemplo **44 de 50 preenchidas · 6 livres · 88%**.
- Capacidade zero ou ausente significa **vagas não informadas**. Se a capacidade for positiva, mas a ocupação estiver ausente, mostre só a capacidade. Quando todas as turmas retornarem zero aceitos, trate isso como possível ocupação ainda não publicada e evite prometer que todas as vagas estão livres. Esse é o critério de apresentação usado pelo Cadê Sistema.
- No planejador atual, **lotada** significa capacidade positiva e zero livres, **poucas vagas** significa de 1 a 10 livres, e **vagas disponíveis** significa mais de 10 livres. O selo histórico introduzido em `9ff2ea7` usava ocupação de 75% ou mais para **poucas vagas**. Use o limite atual ao reproduzir o planejador. O commit `7498212` corrigiu o caso de capacidade zero.
- `spots_reserved` descreve reservas por programa. Mostre-as separadamente e só associe ao usuário se souber qual é a estrutura curricular dele. `seats_requested` e `seats_rerequested` são contagens de pedidos, não de pessoas aceitas.

## Informe a origem dos dados

Responda com o período `term` e a URL consultada. Apresente horários, salas e vagas como dados da **base estática publicada**. O Cadê Sistema também usa outra API do SIGAA para ofertas ao vivo e funções autenticadas, com a estática como reserva ou complemento. Esta skill consulta somente o Static SIGAA. Pedidos de vaga em tempo real, status de matrícula individual, notas ou histórico exigem outra fonte.
