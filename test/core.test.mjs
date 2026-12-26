import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  SKILLS, META, normalize, searchSkills, getSkills, listSkills, buildPlan,
  formatSkill, formatRecommendation, executeAction,
} from '../lib/core.mjs'
import { tool, apply, name, inject } from '../index.js'

const categories = ['版式排布', '镂空裁剪', '渐变光影', '图片轮播', '动画转场', '封面尾页', '人物团队', '表格效率']

test('catalog contains all 77 works exactly once', () => {
  assert.equal(SKILLS.length, 77)
  assert.equal(META.skillCount, 77)
  assert.equal(new Set(SKILLS.map((s) => s.id)).size, 77)
  assert.deepEqual(SKILLS.map((s) => s.number), Array.from({ length: 77 }, (_, i) => i + 1))
  assert.equal(SKILLS[0].id, 'GJL-001')
  assert.equal(SKILLS[76].id, 'GJL-077')
  const profiles = JSON.parse(readFileSync(new URL('../data/scenario-profiles.json', import.meta.url), 'utf8'))
  assert.equal(Object.keys(profiles).length, 77)
  assert.deepEqual(Object.keys(profiles).sort(), SKILLS.map((s) => s.id).sort())
  for (const s of SKILLS) {
    const p = profiles[s.id]
    assert.ok(Array.isArray(p.pages) && p.pages.length > 0, `${s.id} scenario pages`)
    assert.ok(Array.isArray(p.moods) && p.moods.length > 0, `${s.id} scenario moods`)
    assert.ok(['static', 'light', 'animated', 'interactive'].includes(p.motion), `${s.id} scenario motion`)
    assert.ok(Array.isArray(p.requires), `${s.id} scenario requires`)
  }
})

test('every knowledge card is complete and classifiable', () => {
  for (const s of SKILLS) {
    assert.ok(categories.includes(s.category), `${s.id} category`)
    assert.ok(['入门', '进阶', '高级'].includes(s.difficulty), `${s.id} difficulty`)
    assert.ok(s.heading && s.title && s.summary && s.result && s.evidence, `${s.id} text`)
    assert.ok(s.whenToUse.length >= 1 && s.tags.length >= 1 && s.searchTerms.length >= 1, `${s.id} lists`)
    assert.ok(s.steps.length >= 4, `${s.id} steps`)
    assert.ok(s.pitfalls.length >= 1 && s.verify.length >= 1 && Array.isArray(s.keyParams), `${s.id} checks`)
    assert.ok(Number.isFinite(s.number), `${s.id} number`)
  }
  assert.equal(SKILLS.filter((s) => s.evidence === '字幕步骤整理').length, META.stepTutorialCount)
  assert.equal(SKILLS.filter((s) => s.evidence.startsWith('混合证据')).length, META.mixedEvidenceCount)
  assert.equal(SKILLS.filter((s) => s.evidence === '演示观察（无逐步教程字幕）').length, META.demonstrationCaseCount)
  assert.equal(byMeta(), 77)
})

function byMeta() {
  return META.stepTutorialCount + META.mixedEvidenceCount + META.demonstrationCaseCount
}

test('normalization removes spacing and punctuation', () => {
  assert.equal(normalize(' 图片，太窄！ '), '图片太窄')
  assert.equal(normalize('ＧＪＬ－０４９'), 'gjl049')
})

test('searches the symptom “图片太窄” and returns a narrow-image recipe', () => {
  const result = searchSkills('图片太窄拉伸变形怎么办', { limit: 6 })
  assert.ok(result.total >= 3)
  assert.ok(result.hits.some((s) => ['GJL-006', 'GJL-045', 'GJL-026', 'GJL-062'].includes(s.id)))
  assert.ok(result.hits.some((s) => s.id === 'GJL-006' || s.id === 'GJL-045'))
})

test('searches “文字放不下” and surfaces crowded-text recipes', () => {
  const result = searchSkills('画面太满，文字放不下怎么办', { limit: 8 })
  const ids = result.hits.map((s) => s.id)
  assert.ok(ids.some((id) => ['GJL-014', 'GJL-031', 'GJL-037', 'GJL-039', 'GJL-052'].includes(id)))
})

test('searches “电影感结尾” with relevant golden-border / cinematic recipes', () => {
  const result = searchSkills('电影感结尾页不要感谢观看', { limit: 8 })
  const ids = result.hits.map((s) => s.id)
  assert.ok(ids.some((id) => ['GJL-003', 'GJL-012', 'GJL-022', 'GJL-066', 'GJL-059', 'GJL-034'].includes(id)))
})

test('returns complete, actionable text and reports missing ids', () => {
  const result = getSkills(['49', 'GJL-059', 'bad'])
  assert.deepEqual(result.skills.map((s) => s.id), ['GJL-049', 'GJL-059'])
  assert.deepEqual(result.missing, ['GJL-BAD'])
  assert.match(formatSkill(result.skills[0]), /操作步骤：/)
  assert.match(formatSkill(result.skills[0]), /验收：/)
  assert.match(executeAction({ action: 'get', ids: ['49'] }).text, /GJL-049/)
  assert.throws(() => getSkills(['1', '2', '3', '4', '5', '6']), /最多读取 5 条/)
})

test('list paginates and filters by category', () => {
  const all = listSkills({ limit: 20 })
  assert.equal(all.total, 77)
  assert.equal(all.items.length, 20)
  assert.equal(all.nextCursor, 20)
  const last = listSkills({ cursor: 60, limit: 20 })
  assert.equal(last.items.length, 17)
  assert.equal(last.nextCursor, null)
  const category = listSkills({ category: '镂空裁剪', limit: 50 })
  assert.ok(category.total > 0)
  assert.ok(category.items.every((s) => s.category === '镂空裁剪'))
  assert.match(executeAction({ action: 'list', category: '表格效率' }).text, /当前筛选共 1 条，全库 77 条/)
})

test('plan returns full recipes relevant to the brief', () => {
  const plan = buildPlan('做一页高级感的电影感结尾页，不要感谢观看', { maxSkills: 3 })
  assert.equal(plan.status, 'ready')
  assert.ok(plan.recommendations.length > 0)
  assert.ok(['GJL-003', 'GJL-059', 'GJL-066', 'GJL-022', 'GJL-034'].includes(plan.recommendations[0].skill.id))
  assert.ok(plan.recommendations[0].reasons.some((x) => x.includes('页面任务吻合')))
  assert.ok(plan.recommendations[0].reasons.some((x) => x.includes('风格方向吻合')))
  const judgement = formatRecommendation(plan)
  assert.match(judgement, /情况判断：先看场景，再选特效/)
  assert.match(judgement, /为什么是它/)
  const text = executeAction({ action: 'plan', brief: '做一页电影感结尾页，不要感谢观看', maxSkills: 2 }).text
  assert.match(text, /完整制作配方（仅返回推荐项）/)
  assert.match(text, /操作步骤：/)
  assert.match(text, /落地方法：/)
})

test('generic or underspecified briefs ask first instead of returning random effects', () => {
  for (const brief of ['帮我做一页好看的PPT', '做一页封面', '想要一个炫酷特效', 'zzzzqqqqxxxx']) {
    const plan = buildPlan(brief)
    assert.equal(plan.status, 'needs_info', brief)
    assert.equal(plan.recommendations.length, 0, brief)
    assert.ok(plan.facts.questions.length > 0, brief)
  }
  const generic = executeAction({ action: 'plan', brief: '帮我做一页好看的PPT' })
  assert.equal(generic.status, 'needs_info')
  assert.deepEqual(generic.ids, [])
  assert.match(generic.text, /信息不足/)
  assert.match(generic.text, /不能负责任地直接挑一个特效/)
  assert.match(generic.text, /先不返回随机配方/)
  assert.doesNotMatch(generic.text, /操作步骤：/)
})

test('scenario judgement chooses different sensible recipes for different situations', () => {
  const narrow = buildPlan('只有一张人物照片，太窄，拉伸变形，想做高级人物介绍', { maxSkills: 3 })
  assert.equal(narrow.status, 'ready')
  assert.ok(narrow.recommendations.every((r) => ['GJL-001', 'GJL-006', 'GJL-046', 'GJL-049'].includes(r.skill.id)))
  assert.ok(narrow.recommendations[0].reasons.includes('直接针对痛点：图片太窄/拉伸变形'))

  const team = buildPlan('团队有6个人，要突出主讲人，可以加平滑切换', { maxSkills: 3 })
  assert.equal(team.status, 'ready')
  assert.deepEqual(team.recommendations.slice(0, 2).map((r) => r.skill.id), ['GJL-076', 'GJL-055'])
  assert.ok(team.recommendations[0].reasons.includes('直接针对痛点：人物太多/需要突出主角'))
  assert.ok(team.recommendations[0].warnings.some((x) => x.includes('多张图片')))
  assert.ok(!team.recommendations.some((r) => r.skill.id === 'GJL-001'))

  const glass = buildPlan('做一页毛玻璃效果的图文页')
  assert.equal(glass.recommendations[0].skill.id, 'GJL-056')

  const morphEnding = buildPlan('做一页高级感的电影感结尾页，不要感谢观看', { maxSkills: 2 })
  assert.ok(!morphEnding.recommendations.some((r) => r.skill.id === 'GJL-056'))
  assert.ok(['GJL-003', 'GJL-066', 'GJL-022', 'GJL-059', 'GJL-034'].includes(morphEnding.recommendations[0].skill.id))
})

test('hard constraints exclude incompatible recipes and explain why', () => {
  const staticPlan = buildPlan('画面太满，文字看不清，只要静态，不要动画', { maxSkills: 3 })
  assert.equal(staticPlan.status, 'ready')
  assert.ok(!staticPlan.recommendations.some((r) => ['GJL-037', 'GJL-052'].includes(r.skill.id)))
  assert.ok(staticPlan.recommendations.every((r) => r.compatible))

  const native = buildPlan('做一页电影感封面开场，只用PPT原生，不装插件')
  assert.equal(native.status, 'ready')
  assert.ok(!native.recommendations.some((r) => r.skill.id === 'GJL-064' || r.skill.id === 'GJL-075'))
  assert.ok(native.avoided.some((r) => r.skill.id === 'GJL-064' && r.blockers.some((x) => x.includes('iSlide'))))

  const impossible = buildPlan('想要电影感开场，但不要动画也不要插件，只用纯文字')
  assert.equal(impossible.status, 'no_safe_match')
  assert.equal(impossible.recommendations.length, 0)
  assert.ok(impossible.avoided.length > 0)
  const msg = executeAction({ action: 'recommend', brief: '想要电影感开场，但不要动画也不要插件，只用纯文字' }).text
  assert.match(msg, /不强行推荐/)
  assert.match(msg, /不要动画/)
})

test('structured situation fields work and beginner constraint lowers complex options', () => {
  const structured = buildPlan({ pageType: '结尾页', style: ['高级', '极简'], assets: ['单张照片'], constraints: ['不要感谢观看'], maxSkills: 2 })
  assert.equal(structured.status, 'ready')
  assert.ok(structured.recommendations.some((r) => ['GJL-003', 'GJL-059', 'GJL-066', 'GJL-034'].includes(r.skill.id)))
  assert.ok(!structured.recommendations.some((r) => r.skill.id === 'GJL-022' || r.skill.id === 'GJL-066')) // need video

  const expert = buildPlan('很多图片放不下，想做成轮播')
  const beginner = buildPlan('我是新手，想要简单一点，很多图片放不下，想做成轮播')
  assert.equal(expert.status, 'ready')
  assert.equal(beginner.status, 'ready')
  assert.ok(beginner.recommendations.some((r) => r.skill.id === 'GJL-054'))
  assert.ok(beginner.recommendations.some((r) => r.warnings.some((x) => x.includes('步骤') || x.includes('进阶'))))
})

test('asset words do not masquerade as page tasks; vague or table-data requests do not get random fits', () => {
  const crowded = buildPlan('画面太满，文字看不清，只要静态，不要动画，有一张人物照片')
  assert.equal(crowded.status, 'ready')
  assert.equal(crowded.recommendations[0].skill.id, 'GJL-039') // truly static, not merely light-motion
  assert.deepEqual(crowded.facts.pages, [])
  assert.equal(crowded.facts.labels.problems[0], '画面太满/文字不清或放不下')

  for (const brief of ['只有一张图片', '我有6张照片', '没有视频']) {
    const p = buildPlan(brief)
    assert.equal(p.status, 'needs_info', brief)
    assert.equal(p.recommendations.length, 0, brief)
  }
  const noVideo = buildPlan('没有视频')
  assert.deepEqual(noVideo.facts.assets, [])
  assert.equal(noVideo.facts.constraints.noVideo, true)

  const dataTable = buildPlan('做一页2026年销售数据表格，有一张背景图，商务简洁，只要静态')
  assert.equal(dataTable.status, 'no_safe_match')
  assert.equal(dataTable.recommendations.length, 0)
  assert.ok(dataTable.facts.unsupported.some((x) => x.includes('渐变蒙版')))
  const tableMask = buildPlan('做一页表格，文字太花看不清，想要文字更清楚，不要动画')
  assert.equal(tableMask.status, 'ready')
  assert.equal(tableMask.recommendations[0].skill.id, 'GJL-077')
})

test('natural Chinese negation and contradiction are handled without false exclusions', () => {
  const cannotAnimate = buildPlan('有10张活动照片，想做多图轮播，不能有动画')
  assert.equal(cannotAnimate.status, 'no_safe_match')
  assert.equal(cannotAnimate.facts.constraints.staticOnly, true)
  assert.ok(cannotAnimate.recommendations.length === 0)

  const explicitlyDynamic = buildPlan('不要静态，要动态的多图轮播，有10张照片')
  assert.equal(explicitlyDynamic.status, 'ready')
  assert.equal(explicitlyDynamic.facts.constraints.staticOnly, false)
  assert.ok(explicitlyDynamic.recommendations.length > 0)
  assert.notEqual(explicitlyDynamic.recommendations[0].skill.id, 'GJL-075')

  const contradiction = buildPlan('只要静态，但也要加旋转切换动画')
  assert.equal(contradiction.status, 'needs_info')
  assert.equal(contradiction.recommendations.length, 0)
  assert.ok(contradiction.facts.conflicts.some((x) => x.includes('冲突')))
  assert.match(formatRecommendation(contradiction), /互相冲突的条件/)

  const reveal = buildPlan('内页要点很多，想逐条展示，不要花哨')
  assert.equal(reveal.status, 'ready')
  assert.deepEqual(reveal.recommendations.map((r) => r.skill.id), ['GJL-073'])
})

test('photo/video counts and negative page phrases are interpreted correctly', () => {
  const oneGroup = buildPlan('团队6人，仅有一张团队合影，想突出主讲人，可以加动画')
  assert.equal(oneGroup.status, 'no_safe_match')
  assert.equal(oneGroup.facts.constraints.onePhoto, true)
  assert.ok(!oneGroup.recommendations.some((r) => ['GJL-076', 'GJL-055', 'GJL-060'].includes(r.skill.id)))

  const notOnlyOne = buildPlan('不只有一张图，有12张活动照片，想多图轮播')
  assert.equal(notOnlyOne.status, 'ready')
  assert.equal(notOnlyOne.facts.constraints.onePhoto, false)
  assert.ok(notOnlyOne.facts.assets.includes('manyPhotos'))
  assert.ok(notOnlyOne.facts.problems.includes('manyPhotos'))

  const noVideo = buildPlan('有两张照片，别用视频，想做电影感结尾')
  assert.equal(noVideo.status, 'ready')
  assert.equal(noVideo.facts.constraints.noVideo, true)
  assert.ok(!noVideo.recommendations.some((r) => r.skill.id === 'GJL-066' || r.skill.id === 'GJL-022'))

  const withVideo = buildPlan('只有一张图片，另外有一个视频，想做电影感结尾')
  assert.equal(withVideo.status, 'ready')
  assert.equal(withVideo.facts.constraints.noVideo, false)
  assert.ok(withVideo.facts.assets.includes('video'))
  assert.ok(['GJL-066', 'GJL-022', 'GJL-003'].includes(withVideo.recommendations[0].skill.id))
  assert.ok(!withVideo.avoided.some((a) => a.skill.id === 'GJL-066' && a.blockers.some((b) => b.includes('没有视频'))))

  const notCover = buildPlan('不要封面，要做电影感结尾页，有一张照片')
  assert.deepEqual(notCover.facts.pages, ['ending'])
  assert.ok(['GJL-003', 'GJL-034', 'GJL-066', 'GJL-022', 'GJL-059'].includes(notCover.recommendations[0].skill.id))

  const notPlain = buildPlan('不是纯文字，有很多张活动照片，想多图轮播')
  assert.equal(notPlain.facts.constraints.noPhotos, false)
  assert.equal(notPlain.status, 'ready')
  assert.ok(notPlain.facts.assets.includes('manyPhotos'))
})

test('dependencies, skill-level gaps, and style exclusions are surfaced honestly', () => {
  const nativeOnly = buildPlan('高级人物介绍，只用PPT原生，不装插件，想做立体人物排版')
  assert.equal(nativeOnly.status, 'ready')
  assert.ok(!nativeOnly.recommendations.some((r) => r.skill.id === 'GJL-058'))
  assert.ok(nativeOnly.avoided.some((a) => a.skill.id === 'GJL-058' && a.blockers.some((x) => x.includes('豆包'))))

  const beginner = buildPlan('我是新手，越简单越好，做一页电影感结尾页，有一张照片')
  assert.equal(beginner.status, 'ready')
  assert.ok(!beginner.recommendations.some((r) => r.skill.difficulty === '入门'))
  assert.match(formatRecommendation(beginner), /难度缺口/)

  const glass = buildPlan('想做毛玻璃质感的段落过渡，不要花哨')
  assert.equal(glass.status, 'ready')
  assert.deepEqual(glass.recommendations.map((r) => r.skill.id), ['GJL-056'])
  assert.ok(glass.avoided.some((a) => a.skill.id === 'GJL-020' && a.blockers.some((x) => x.includes('页面任务不匹配'))))
  assert.ok(glass.avoided.some((a) => a.skill.id === 'GJL-015' && a.blockers.some((x) => x.includes('清透玻璃'))))

  const noTorn = buildPlan('想做国风排版，但不要撕纸素材')
  assert.equal(noTorn.status, 'ready')
  assert.ok(noTorn.facts.avoidAssets.includes('extra:tornpaper'))
  assert.ok(!noTorn.recommendations.some((r) => r.skill.id === 'GJL-035'))
  assert.ok(noTorn.recommendations.some((r) => r.skill.id === 'GJL-007' || r.skill.id === 'GJL-043'))
})

test('single-image wording never creates plural photo facts or blocks single-image recipes', () => {
  const cases = [
    ['做一页封面，有一张照片，想高级商务，可以加动画', ['GJL-065', 'GJL-053', 'GJL-012', 'GJL-048', 'GJL-044', 'GJL-043']],
    ['内页要点很多，想逐条展示，有一张背景图，高级简约，可以加动画', ['GJL-073']],
    ['做一页国风时间轴，有一张照片，不要静态，要动态', ['GJL-032']],
    ['做一页电影感结尾页，不要只写感谢观看，有一张照片，可以加动画', ['GJL-003']],
  ]
  for (const [brief, expected] of cases) {
    const plan = buildPlan(brief)
    assert.equal(plan.status, 'ready', brief)
    assert.ok(!plan.facts.pages.includes('gallery'), brief)
    assert.ok(!plan.facts.problems.includes('manyPhotos'), brief)
    assert.ok(!plan.facts.assets.includes('manyPhotos'), brief)
    assert.ok(plan.facts.assets.includes('singlePhoto'), brief)
    assert.ok(expected.some((id) => plan.recommendations.some((r) => r.skill.id === id)), brief)
  }
  const structured = buildPlan({ pageType: '正文图文', style: ['高级', '简约', '动感'], assets: ['一张背景图'], constraints: ['逐条展示', '可以加动画'] })
  assert.equal(structured.status, 'ready')
  assert.deepEqual(structured.recommendations.map((r) => r.skill.id), ['GJL-073'])
  assert.ok(!structured.facts.assets.includes('manyPhotos'))
})

test('the table boundary and common hard-constraint phrasings hold', () => {
  const sales = buildPlan('做一页销售数据表格，字段很多，要让文字清晰可读，有一张背景图，商务简洁，只要静态')
  assert.equal(sales.status, 'no_safe_match')
  assert.equal(sales.recommendations.length, 0)
  assert.ok(sales.facts.unsupported.some((x) => x.includes('渐变蒙版')))
  const mask = buildPlan('做一页表格蒙版，背景照片太花、文字看不清，要高级商务，有一张背景照片，可以加动画')
  assert.equal(mask.status, 'ready')
  assert.deepEqual(mask.recommendations.map((r) => r.skill.id), ['GJL-077'])
  assert.ok(!mask.facts.pages.includes('gallery') && !mask.facts.problems.includes('manyPhotos'))

  const noVideo = buildPlan('做一页电影感结尾页，有两张照片，不能使用视频，可以加动画')
  assert.equal(noVideo.status, 'ready')
  assert.equal(noVideo.facts.constraints.noVideo, true)
  assert.ok(!noVideo.facts.assets.includes('video'))
  assert.ok(noVideo.recommendations.some((r) => r.skill.id === 'GJL-003'))
  assert.ok(!noVideo.recommendations.some((r) => r.skill.id === 'GJL-066' || r.skill.id === 'GJL-022'))

  const noAnimation = buildPlan('有10张活动照片，想做多图轮播，不能用任何动画')
  assert.equal(noAnimation.status, 'no_safe_match')
  assert.equal(noAnimation.facts.constraints.staticOnly, true)
  assert.equal(noAnimation.recommendations.length, 0)

  const antiStatic = buildPlan('我不想要静态，要动态，做一页国风时间轴，有一张老照片')
  assert.equal(antiStatic.status, 'ready')
  assert.equal(antiStatic.facts.constraints.staticOnly, false)
  assert.deepEqual(antiStatic.facts.conflicts, [])
  assert.ok(antiStatic.recommendations.some((r) => r.skill.id === 'GJL-032'))
})

test('unresolved questions block ready, and technical reasons cite only that recipe', () => {
  for (const brief of ['我是新手，做一页封面', '做一页时间轴']) {
    const plan = buildPlan(brief)
    assert.equal(plan.status, 'needs_info', brief)
    assert.equal(plan.recommendations.length, 0, brief)
    assert.ok(plan.facts.questions.length > 0, brief)
    assert.match(formatRecommendation(plan), /信息不足/)
  }
  const scroll = buildPlan('做一页国风卷轴开场，有一张山景照片，想用卷轴展开效果')
  assert.equal(scroll.status, 'ready')
  const scroll127 = scroll.recommendations.find((r) => r.skill.id === 'GJL-027')
  assert.ok(scroll127.reasons.some((x) => x.includes('具体技法') && x.includes('卷轴')))
  const others = scroll.recommendations.filter((r) => r.skill.id !== 'GJL-027')
  assert.ok(others.every((r) => !r.reasons.some((x) => x.includes('具体技法/效果词命中本条内容'))))
})

test('invalid arguments explain themselves', () => {
  assert.throws(() => executeAction({ action: 'get', ids: [] }), /ids 数组/)
  assert.throws(() => executeAction({ action: 'search', query: ' ' }), /query/)
  assert.throws(() => buildPlan(42), /需要提供制作需求/)
  const empty = executeAction({ action: 'recommend' })
  assert.equal(empty.status, 'needs_info')
  assert.deepEqual(empty.ids, [])
  assert.match(empty.text, /信息不足/)
  const emptyPlan = executeAction({ action: 'plan' })
  assert.equal(emptyPlan.status, 'needs_info')
  assert.deepEqual(emptyPlan.ids, [])
  assert.doesNotMatch(emptyPlan.text, /操作步骤：/)
  assert.throws(() => executeAction({ action: 'wat' }), /recommend/)
})

test('host tool shape is usable by DSH and has an idempotent cleanup path', async () => {
  assert.equal(name, 'dsh-w-ppt')
  assert.deepEqual(inject, ['tools'])
  assert.equal(tool.name, 'dsh_w_ppt')
  assert.ok(tool.description.includes(String(META.skillCount)))
  assert.ok(tool.description.includes('dsh-W-ppt'))
  assert.equal(tool.parameters.type, 'object')
  assert.deepEqual(tool.parameters.required, ['action'])
  assert.deepEqual(tool.parameters.properties.action.enum, ['recommend', 'plan', 'search', 'get', 'list'])
  assert.equal(tool.parameters.additionalProperties, false)
  assert.ok(tool.parameters.properties.pageType && tool.parameters.properties.style && tool.parameters.properties.assets && tool.parameters.properties.constraints)
  assert.equal(tool.output.schema.type, 'object')
  assert.equal(tool.output.schema.additionalProperties, false)
  const direct = await tool.execute({ action: 'search', query: '毛玻璃' })
  assert.equal(typeof direct.text, 'string')
  assert.match(direct.text, /GJL-/)
  const blocks = tool.output.render({}, direct)
  assert.deepEqual(blocks, [{ type: 'text', text: direct.text }])
  let registered = null
  let disposed = false
  const ctx = {
    effect(fn) { return fn() },
    tools: { register(definition) { registered = definition; return () => { disposed = true } } },
  }
  apply(ctx)
  assert.equal(registered, tool)
  assert.equal(disposed, false)
})

test('package metadata and data are valid local bundle resources', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.exports['.'], './index.js')
  assert.ok(pkg.exports['./locale/*.json'])
  assert.equal(pkg.exports['./icon'], './icon.svg')
  assert.equal(typeof pkg.engines.dsh, 'string')
  assert.ok(readFileSync(new URL('../icon.svg', import.meta.url), 'utf8').includes('<svg'))
  const zh = JSON.parse(readFileSync(new URL('../locale/zh.json', import.meta.url), 'utf8'))
  const en = JSON.parse(readFileSync(new URL('../locale/en.json', import.meta.url), 'utf8'))
  assert.ok(zh.meta.title && en.meta.title)
  assert.equal(zh.meta.title, 'dsh-W-ppt')
  assert.equal(en.meta.title, 'dsh-W-ppt')
  assert.ok(zh.meta.description.includes('77') && en.meta.description.includes('77'))
  assert.equal(pkg.name, 'dsh-w-ppt')
  assert.equal(pkg.version, '1.1.1')
})
