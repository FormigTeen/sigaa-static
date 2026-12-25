import type { APIRoute } from 'astro'
import { extendZodWithOpenApi, OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi'
import { z } from 'zod'

export const prerender = true

extendZodWithOpenApi(z)

const registry = new OpenAPIRegistry()
const link = z.url()
const courseReference = registry.register('CourseReference', z.looseObject({
  code: z.string(),
  id_ref: z.string().optional(),
  name: z.string().optional(),
  detail_url: link.optional(),
  code_url: link.optional(),
  sections_url: link.optional(),
}))
const courseFields = courseReference.extend({
  id_ref: z.string(),
  name: z.string(),
  mode: z.string().optional(),
  location: z.string().optional(),
  department: z.string().optional(),
  sections_count: z.number().int(),
})
const courseSummary = registry.register('CourseSummary', courseFields.extend({
  detail_url: link,
  code_url: link,
  sections_url: link,
}))
const courseDetail = registry.register('CourseDetail', courseFields.extend({
  prerequisites: z.array(z.array(courseReference)),
  corequisites: z.array(z.array(courseReference)),
  equivalences: z.array(z.array(courseReference)),
  list_url: link,
  sections_url: link,
}))
const program = z.looseObject({
  id_ref: z.string(),
  code: z.string().optional(),
  title: z.string(),
  location: z.string().optional(),
  program_type: z.string().optional(),
  mode: z.string().optional(),
  time_code: z.string().optional(),
})
const programSummary = registry.register('ProgramSummary', program.extend({ detail_url: link }))
const programDetail = registry.register('ProgramDetail', program.extend({
  courses: z.array(courseReference),
  list_url: link,
}))
const section = registry.register('Section', z.looseObject({
  id_ref: z.string(),
  course: courseReference,
  term: z.string().optional(),
  teachers: z.array(z.string()).optional(),
  time_codes: z.array(z.string()).optional(),
  location_table: z.string().optional(),
  seats_count: z.number().optional(),
  seats_accepted: z.number().optional(),
  seats_requested: z.number().optional(),
  seats_rerequested: z.number().optional(),
}))

const endpoints = [
  { path: '/api/v1/index.json', id: 'getApiIndex', summary: 'Consultar o índice da API',
    schema: z.object({ programs_url: link, courses_url: link, sections_url: link, metadata_url: link }) },
  { path: '/api/v1/metadata.json', id: 'getMetadata', summary: 'Consultar quando a base foi gerada pelo extrator',
    schema: z.object({
      last_execution_at: z.iso.datetime({ offset: true }).nullable(),
      semester: z.string().describe("Semestre da base publicada, como 2026.2").nullable(),
    }) },
  { path: '/api/v1/courses.json', id: 'listCourses', summary: 'Listar disciplinas',
    schema: z.array(courseSummary) },
  { path: '/api/v1/course/{id_ref}.json', id: 'getCourseById', summary: 'Consultar disciplina pelo ID interno',
    schema: courseDetail, params: z.object({ id_ref: z.string().describe('ID interno da disciplina, como 44714') }) },
  { path: '/api/v1/course/code/{code}.json', id: 'getCourseByCode', summary: 'Consultar disciplina pelo código',
    schema: courseDetail, params: z.object({ code: z.string().describe('Código da disciplina, como MATA47') }) },
  { path: '/api/v1/course/{code}/sections.json', id: 'listCourseSections', summary: 'Listar turmas de uma disciplina pelo código',
    schema: z.array(section), params: z.object({ code: z.string().describe('Código da disciplina, como MATA47') }) },
  { path: '/api/v1/programs.json', id: 'listPrograms', summary: 'Listar estruturas curriculares',
    schema: z.array(programSummary) },
  { path: '/api/v1/program/{id_ref}.json', id: 'getProgramById', summary: 'Consultar estrutura curricular pelo ID interno',
    schema: programDetail, params: z.object({ id_ref: z.string().describe('ID interno da estrutura, como 2453975') }) },
  { path: '/api/v1/sections.json', id: 'listSections', summary: 'Listar todas as turmas',
    schema: z.array(section) },
]

for (const { path, id, summary, schema, params } of endpoints) {
  registry.registerPath({
    method: 'get',
    path,
    operationId: id,
    summary,
    ...(params ? { request: { params } } : {}),
    responses: {
      200: { description: 'Consulta concluída', content: { 'application/json': { schema } } },
      ...(params ? { 404: { description: 'Recurso ausente na base publicada' } } : {}),
    },
  })
}

export const GET: APIRoute = ({ site, url }) => {
  const server = import.meta.env.PUBLIC_BASE_URL || site?.href || new URL(import.meta.env.BASE_URL, url).href
  const document = new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: { title: 'Static SIGAA UFBA', version: '1.0.0', description: 'API pública de leitura de disciplinas, estruturas curriculares e turmas da UFBA.' },
    servers: [{ url: server.replace(/\/$/, '') }],
  })

  return new Response(JSON.stringify(document, null, 2), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' },
  })
}
