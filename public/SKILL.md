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

## Confira o semestre e a data da base

Consulte a operação `getMetadata` do OpenAPI antes de responder sobre oferta, horários ou vagas.

```sh
base=$(jq -er '.servers[0].url' "$spec")
curl -fsSL --max-time 30 "${base%/}/api/v1/metadata.json" |
  jq '{semester, last_execution_at}'
```

A API publica **um semestre por vez**. Use `semester` para confirmar se a base cobre o período pedido. Se for outro, informe qual semestre está disponível. `last_execution_at` indica quando a base foi montada, no horário de Salvador (UTC−03:00), e ajuda a avaliar a atualidade de horários e vagas. Se o campo estiver vazio em uma base antiga, informe que a data está indisponível. Se `semester` estiver vazio, confira `term` nas turmas retornadas.

## Escolha a menor consulta

- Para um código como `MATA47`, consulte `/api/v1/course/code/{code}.json`. Para o identificador interno da disciplina, use `/api/v1/course/{id_ref}.json`.
- Para turmas de uma disciplina, consulte `/api/v1/course/{code}/sections.json` usando o **código**. Confira `term` em cada resultado. Use `sections.json` para buscas transversais, como disciplinas com turmas em um dia e horário.
- Para localizar disciplina só pelo nome, filtre `courses.json` localmente. Para localizar uma estrutura curricular, filtre `programs.json` pelo título, localização ou modalidade e use o `id_ref` em `/api/v1/program/{id_ref}.json` para obter os componentes vinculados.
- Os detalhes de disciplinas podem trazer pré-requisitos, correquisitos e equivalências em listas aninhadas. Preserve os grupos ao apresentá-los e use a estrutura curricular para conferir o contexto daquele curso.
- Se receber HTTP 404, confira a rota e o tipo de identificador. Uma lista vazia significa que o recorte consultado não tem registros na base publicada.

Exemplo de consulta de turmas do semestre publicado:

```sh
base=$(jq -er '.servers[0].url' "$spec")
codigo='MATA47'
segmento=$(jq -rn --arg codigo "$codigo" '$codigo | @uri')
turmas=$(mktemp)
curl -fsSL --max-time 30   "${base%/}/api/v1/course/$segmento/sections.json" -o "$turmas"
jq '
  [.[] | {id_ref, section_code, term, teachers, time_codes, location_table,
    seats_requested, seats_rerequested, seats_accepted, seats_count, spots_reserved}]
' "$turmas"
```

Mostre o código e o nome da disciplina, o período e, por turma, `section_code` quando disponível, recorrendo a `id_ref` como identificador interno. Inclua docentes, local e horários quando publicados. Use o semestre informado no metadata. Quando `term` estiver presente, confirme que a turma corresponde a esse semestre.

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

- `seats_count` é a capacidade publicada e `seats_accepted` é o número divulgado de aceitos. Com ambos disponíveis e capacidade positiva, calcule `livres = max(0, seats_count - seats_accepted)` e `ocupação = 100 × seats_accepted / seats_count`. Apresente os valores, por exemplo **44 de 50 preenchidas · 6 livres · 88%**.
- Se a capacidade for zero ou estiver ausente, informe **vagas não informadas**. Se houver capacidade positiva e `seats_accepted` estiver ausente, mostre só a capacidade.
- `spots_reserved` descreve reservas por programa. Mostre-as separadamente e só associe ao usuário se souber qual é a estrutura curricular dele. `seats_requested` e `seats_rerequested` são contagens de pedidos, não de pessoas aceitas.

## Interprete as três etapas da matrícula

1. **Matrícula Web.** Estudantes solicitam componentes curriculares. Após a etapa, `seats_requested` registra as solicitações. Depois do processamento, `seats_accepted` registra os aceites publicados.
2. **Rematrícula Web.** Estudantes podem incluir ou excluir componentes. Após a etapa, `seats_rerequested` registra os pedidos da rematrícula. Compare com `seats_requested` para descrever a diferença no volume de pedidos entre as duas etapas. Os totais não identificam estudantes nem medem quantas pessoas entraram ou saíram. Depois do processamento, `seats_accepted` pode mudar.
3. **Matrícula extraordinária.** As vagas remanescentes são ocupadas de imediato e `seats_accepted` pode mudar durante a etapa. Como a API é atualizada periodicamente, durante e após essa fase apresente o número como o retrato da última coleta indicada por `last_execution_at`.

Para identificar a etapa e os dias de processamento, abra a [página oficial do calendário acadêmico da SUPAC](https://supac.ufba.br/calendario-academico), encontre o PDF do semestre de `metadata.semester` e baixe esse PDF com `curl -fL` usando o endereço do documento vinculado na página. Confira as datas no PDF, inclusive eventuais retificações e calendários distintos por campus ou modalidade. Para interpretar a contagem, compare as datas da etapa com `last_execution_at`. Campos zerados podem refletir dados ainda não publicados. Quando o usuário quiser acompanhar prazos, inclua o link oficial na resposta.

## Informe a origem dos dados

Responda com o semestre, o horário da última execução quando disponível e a URL consultada. Apresente horários, salas e vagas como dados da **base estática publicada**. Pedidos de vaga em tempo real, status de matrícula individual, notas ou histórico exigem outra fonte.
