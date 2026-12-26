import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chooseRecommendations } from './scenario.mjs'

const DATA_URL = new URL('../data/skills.json', import.meta.url)
const DATA = JSON.parse(readFileSync(fileURLToPath(DATA_URL), 'utf8'))

export const SKILLS = Object.freeze(DATA.skills)
export const META = Object.freeze(DATA.meta)

const PUNCT = /[\s\u3000-\u303f\p{P}\p{S}]/gu

/** Normalize Chinese/Latin text for forgiving local retrieval. */
export function normalize(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase().replace(PUNCT, '')
}

function grams(normalized) {
  const out = new Set()
  for (let i = 0; i + 1 < normalized.length; i++) out.add(normalized.slice(i, i + 2))
  return [...out]
}

function terms(query) {
  return String(query ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .split(/[\s\u3000-\u303f\p{P}\p{S}]+/u)
    .map((x) => normalize(x))
    .filter((x) => x.length >= 2)
}

function fieldText(value) {
  if (Array.isArray(value)) return value.join(' ')
  return String(value ?? '')
}

export function scoreSkill(skill, query) {
  const raw = normalize(query)
  // Generic presentation words alone do not identify a technique. Keep the
  // design/problem words so a brief like “帮我做一页好看的PPT” falls back to
  // the curated toolkit instead of matching every card that happens to say PPT.
  const q = raw.replace(/powerpoint|pptx?|幻灯片|演示文稿|帮我|做一页|一页|好看的?|怎么(?:做|办)?|如何/g, '')
  if (q.length < 2) return 0
  const queryGrams = grams(q).filter((g) => !['pp', 'pt', '一页', '好看', '怎么', '帮我', '做一'].includes(g))
  const queryTerms = terms(q)
  const fields = [
    [skill.heading, 8],
    [skill.title, 6],
    [skill.searchTerms, 6],
    [skill.tags, 5],
    [skill.whenToUse, 4],
    [skill.summary, 4],
    [skill.steps, 2],
    [skill.keyParams, 2],
    [skill.pitfalls, 1],
    [skill.category, 2],
  ]
  let score = 0
  for (const [value, weight] of fields) {
    const haystack = normalize(fieldText(value))
    if (!haystack) continue
    if (haystack.includes(q)) score += weight * 8
    for (const term of queryTerms) if (haystack.includes(term)) score += weight * 3
    for (const gram of queryGrams) if (haystack.includes(gram)) score += weight
  }
  // Exact names and uses should outrank incidental overlap in long steps.
  if (normalize(skill.heading).includes(q) || normalize(skill.title).includes(q)) score += 30
  return score
}

export function searchSkills(query, { limit = 5, category } = {}) {
  const n = Math.max(1, Math.min(10, Number.isFinite(Number(limit)) ? Math.trunc(Number(limit)) : 5))
  const pool = category ? SKILLS.filter((s) => s.category === category) : SKILLS
  const scored = pool
    .map((skill) => ({ skill, score: scoreSkill(skill, query) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.skill.id.localeCompare(b.skill.id))
  const top = scored.slice(0, n).map((x) => ({ ...x.skill, _score: x.score }))
  if (!top.length) return { query, total: 0, hits: [] }
  const floor = top[0]._score * 0.22
  return { query, total: scored.length, hits: top.filter((x) => x._score >= floor) }
}

export function canonicalId(value) {
  const raw = String(value ?? '').trim().toUpperCase().replace(/^GJL[-_]?/, '')
  return `GJL-${raw.padStart(3, '0')}`
}

export function getSkills(ids) {
  const input = Array.isArray(ids) ? ids : typeof ids === 'string' ? [ids] : []
  if (input.length > 5) throw new Error('get 一次最多读取 5 条技巧')
  const wanted = input.map(canonicalId)
  const found = []
  const missing = []
  for (const id of wanted) {
    const skill = SKILLS.find((s) => s.id === id)
    if (skill) found.push(skill)
    else missing.push(id)
  }
  return { skills: found, missing }
}

export function listSkills({ category, cursor = 0, limit = 20 } = {}) {
  const pool = category ? SKILLS.filter((s) => s.category === category) : SKILLS
  const start = Math.max(0, Math.trunc(Number(cursor) || 0))
  const size = Math.max(1, Math.min(50, Math.trunc(Number(limit) || 20)))
  return {
    total: pool.length,
    cursor: start,
    nextCursor: start + size < pool.length ? start + size : null,
    items: pool.slice(start, start + size),
  }
}

function inputText(input) {
  return [
    input.brief ?? '', ...(Array.isArray(input.pageType) ? input.pageType : [input.pageType]),
    ...(Array.isArray(input.style) ? input.style : [input.style]),
    ...(Array.isArray(input.assets) ? input.assets : [input.assets]),
    ...(Array.isArray(input.constraints) ? input.constraints : [input.constraints]),
  ].filter(Boolean).join(' ')
}

function normalizeScenarioInput(briefOrInput) {
  if (typeof briefOrInput === 'string') return { brief: briefOrInput }
  if (briefOrInput == null) return { brief: '' }
  if (!briefOrInput || typeof briefOrInput !== 'object') throw new Error('需要提供制作需求 brief，或结构化的 pageType/style/assets/constraints')
  const input = { ...briefOrInput }
  // {action:"recommend"} / {action:"plan"} are valid public-schema calls.
  // With no requirement fields, let diagnoseSituation return needs_info and
  // concrete follow-up questions instead of throwing an unstructured error.
  if (!inputText(input).trim()) return { brief: '' }
  return input
}

/**
 * Situation-first recommendation. Never returns a random fallback: when the
 * direction is underspecified it returns follow-up questions; when constraints
 * exclude every fit it returns an explicit no-safe-match judgement.
 */
export function buildPlan(briefOrInput, { maxSkills = 3 } = {}) {
  const input = normalizeScenarioInput(briefOrInput)
  const text = inputText(input)
  return chooseRecommendations(input, SKILLS, (skill) => scoreSkill(skill, text), { maxSkills })
}

export function formatSkill(skill) {
  const tags = skill.tags?.length ? skill.tags.join('、') : '—'
  return [
    `【${skill.id}｜${skill.heading}】`,
    `定位：${skill.summary}`,
    `适用：${skill.whenToUse.join('；')}`,
    `做成什么样：${skill.result}`,
    `标签：${tags}`,
    '操作步骤：',
    ...skill.steps.map((step, index) => `${index + 1}. ${step}`),
    '关键参数 / 操作值：',
    ...(skill.keyParams?.length ? skill.keyParams.map((x) => `- ${x}`) : ['- 无明确数值；按画面效果微调。']),
    '避坑：',
    ...skill.pitfalls.map((x) => `- ${x}`),
    '验收：',
    ...skill.verify.map((x) => `- ${x}`),
    `依据：${skill.evidence}。视频原标题：${skill.title}`,
  ].join('\n')
}

export function formatSearch(query, hits) {
  if (!hits.length) {
    return `没有找到与「${query}」直接匹配的技巧。请改用更短的设计关键词（如：结尾页、图片太窄、文字放不下、镂空、轮播、平滑切换），或先用 action=list 浏览目录。`
  }
  return [
    `与「${query}」字面最相关的技巧（这是检索，不是场景适配判断；把下方 GJL 编号传给 action=get 可读全文）：`,
    ...hits.map((s) => `${s.id}｜${s.heading}｜${s.summary}｜标签：${s.tags.join('、')}`),
  ].join('\n')
}

export function formatList(result) {
  if (!result.items.length) return '该分类下没有匹配的技巧。'
  const lines = result.items.map((s) => `${s.id}｜${s.category}｜${s.heading}｜${s.tags.slice(0, 4).join('、')}`)
  const scope = result.total === META.skillCount ? '全库' : '当前筛选'
  return [
    `技巧目录（${scope}共 ${result.total} 条，全库 ${META.skillCount} 条；本页 ${result.items.length} 条，cursor=${result.cursor}，nextCursor=${result.nextCursor ?? '无'}）`,
    ...lines,
  ].join('\n')
}

export function formatPlan(plan) {
  const judgement = formatRecommendation(plan)
  if (plan.status !== 'ready') return judgement
  const lines = [judgement, '', '━━━━ 完整制作配方（仅返回推荐项）━━━━', '']
  plan.recommendations.forEach((rec, index) => {
    lines.push(`【优先序 ${index + 1}｜适配理由】${rec.reasons.join('；')}`)
    if (rec.warnings.length) lines.push(`【使用前注意】${rec.warnings.join('；')}`)
    lines.push(formatSkill(rec.skill), '')
  })
  lines.push('落地方法：优先执行优先序1，可选1条备选作风格替换；先完成静态版，再加动画/切换，最后逐项按“验收”检查。未明示的数值不要虚构。')
  return lines.join('\n')
}

function constraintLabels(c) {
  const x = []
  if (c.staticOnly) x.push('只要静态/不要动画')
  if (c.beginner) x.push('新手/步骤越少越好')
  if (c.noPlugins) x.push('只用原生/不装插件')
  if (c.noVideo) x.push('无可用视频素材')
  if (c.noPhotos) x.push('没有图片/纯文字')
  if (c.onePhoto) x.push('只有一张图片')
  return x
}

/** Explain the diagnosis and ranking in plain language for the agent. */
export function formatRecommendation(plan) {
  const f = plan.facts
  const pages = f.labels.pages.join('、') || '未说明'
  const problems = f.labels.problems.join('、') || '未说明'
  const moods = f.labels.moods.join('、') || '未说明'
  const cons = constraintLabels(f.constraints).join('、') || '未声明'
  const lines = [
    '【情况判断：先看场景，再选特效】',
    `需求原话：${f.brief || plan.input.brief || (Object.keys(plan.input).length > 1 ? '（由结构化条件给出）' : '（未提供）')}`,
    `已识别 → 页面任务：${pages}；具体痛点：${problems}；风格期待：${moods}；约束与偏好：${cons}`,
  ]
  if (plan.status === 'needs_info') {
    lines.push(f.conflicts.length
      ? '判断：需求里有互相冲突的条件，先不选边、不返回配方，请先向用户确认。'
      : '判断：目前信息不足，不能负责任地直接挑一个特效。先不返回随机配方。')
    lines.push('请 Agent 向用户确认（可一次问完）：')
    for (const q of f.questions) lines.push(`- ${q}`)
    lines.push('拿到答案后再次调用 action=recommend 或 action=plan；把 brief 写具体，或分别填写 pageType、style、assets、constraints。')
    return lines.join('\n')
  }
  if (plan.status === 'no_safe_match') {
    lines.push(f.unsupported.length
      ? '判断：需求超出本库的能力边界，不把“表格”等关键词硬套到不相干的技巧上。'
      : '判断：识别到了方向，但现有配方都被硬约束排除或适配不足；不强行推荐。')
    for (const u of f.unsupported) lines.push(`能力边界：${u}`)
    if (plan.avoided.length) {
      lines.push('被排除的相近候选：')
      for (const a of plan.avoided) lines.push(`- ${a.skill.id}｜${a.skill.heading}：${a.blockers.join('；')}`)
    }
    lines.push(f.unsupported.length
      ? '建议：先用 action=list 浏览本库覆盖的其他方向。这类能力边界不能靠放宽动画、素材或插件限制解决。'
      : '建议：放宽一条硬约束（如允许轻微动画、提供照片、不用纯原生），或先用 action=list 浏览其他方向。')
    return lines.join('\n')
  }
  lines.push(`判断：方向明确，共给出 ${plan.recommendations.length} 条按适配度排序的候选；优先序1最贴合当前场景，不是随机抽取。`)
  lines.push('推荐结果：')
  plan.recommendations.forEach((r, i) => {
    lines.push(`${i + 1}. ${r.skill.id}｜${r.skill.heading}｜${r.skill.category}·${r.skill.difficulty}`)
    lines.push(`   为什么是它：${r.reasons.join('；')}`)
    lines.push(`   注意事项：${r.warnings.length ? r.warnings.join('；') : '无额外硬性要求，按配方验收即可。'}`)
  })
  if (f.constraints.beginner && !plan.recommendations.some((r) => r.skill.difficulty === '入门')) {
    lines.push('难度缺口：库内没有同时满足当前场景的「入门」级配方；以上是较接近的选项，均需基础操作，建议预留时间按步骤做并验收。')
  }
  if (plan.avoided.length) {
    lines.push('暂不推荐：')
    for (const a of plan.avoided) lines.push(`- ${a.skill.id}｜${a.skill.heading}：${a.blockers.join('；')}`)
  }
  lines.push('下一步：可直接执行 action=plan 获取完整步骤，或 action=get ids=[优先编号] 读取单条全文。')
  return lines.join('\n')
}

export function executeAction(args = {}) {
  const action = args.action
  if (action === 'search') {
    if (typeof args.query !== 'string' || !args.query.trim()) throw new Error('search 需要非空的 query 参数')
    const result = searchSkills(args.query, { limit: args.limit, category: args.category })
    return { action, text: formatSearch(args.query, result.hits), hits: result.hits.map((s) => ({ id: s.id, heading: s.heading })) }
  }
  if (action === 'get') {
    if (!Array.isArray(args.ids) || !args.ids.length) throw new Error('get 需要 ids 数组，例如 ["GJL-049"]')
    const result = getSkills(args.ids)
    if (!result.skills.length) throw new Error(`未找到技巧：${result.missing.join('、')}。可用 action=list 查看编号。`)
    const suffix = result.missing.length ? `\n未找到：${result.missing.join('、')}` : ''
    return { action, text: result.skills.map(formatSkill).join('\n\n') + suffix, ids: result.skills.map((s) => s.id) }
  }
  if (action === 'list') {
    const result = listSkills({ category: args.category, cursor: args.cursor, limit: args.limit })
    return { action, text: formatList(result), nextCursor: result.nextCursor }
  }
  if (action === 'plan') {
    const plan = buildPlan(args, { maxSkills: args.maxSkills })
    return { action, text: formatPlan(plan), ids: plan.recommendations.map((r) => r.skill.id), status: plan.status }
  }
  if (action === 'recommend') {
    const plan = buildPlan(args, { maxSkills: args.maxSkills })
    return { action, text: formatRecommendation(plan), ids: plan.recommendations.map((r) => r.skill.id), status: plan.status }
  }
  throw new Error('action 必须是 recommend、plan、search、get 或 list')
}
