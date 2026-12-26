import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const PROFILES = JSON.parse(readFileSync(fileURLToPath(new URL('../data/scenario-profiles.json', import.meta.url)), 'utf8'))
const PUNCT = /[\s\u3000-\u303f\p{P}\p{S}]/gu

const PAGE_NAMES = {
  cover: '封面/开场', ending: '结尾页', transition: '过渡/目录', people: '人物介绍',
  team: '团队介绍', gallery: '多图展示', content: '正文图文', timeline: '时间轴',
  table: '表格数据',
}
const MOOD_NAMES = {
  cinematic: '电影感', premium: '高级质感', guofeng: '国风东方', glass: '清透玻璃',
  business: '商务专业', minimal: '简约现代', vivid: '活泼动感', creative: '创意破格',
  soft: '柔美优雅', dynamic: '动感节奏',
}
const PROBLEM_NAMES = {
  imageNarrow: '图片太窄/拉伸变形', crowdedText: '画面太满/文字不清或放不下',
  tooManyPeople: '人物太多/需要突出主角', manyPhotos: '图片太多/要让多图动起来',
  plain: '普通单调/想提升质感', tableReadability: '用表格做文字可读性蒙版',
}
const REQUIREMENT_NAMES = {
  'photo:single': '需要单张图片素材', 'photo:portrait': '需要人物照片',
  'photo:many': '需要多张图片/人物照', video: '需要视频素材',
  'extra:flower': '需要花朵/花环素材', 'extra:scroll': '需要卷轴素材',
  'extra:tornpaper': '需要撕纸素材', 'tool:iSlide': '需要安装 iSlide 插件/图标库',
  'tool:豆包抠图': '需要豆包等外部AI工具先抠人物（也可改用PPT删除背景）',
}

// Direct problem -> recipes that genuinely address that problem. This is a
// precision filter, not a random or popularity-based picker.
const PROBLEM_MEMBERS = {
  imageNarrow: ['GJL-006', 'GJL-045', 'GJL-062', 'GJL-026', 'GJL-001', 'GJL-049', 'GJL-046'],
  crowdedText: ['GJL-014', 'GJL-031', 'GJL-037', 'GJL-039', 'GJL-052'],
  tooManyPeople: ['GJL-055', 'GJL-076', 'GJL-060'],
  manyPhotos: ['GJL-054', 'GJL-019', 'GJL-030', 'GJL-069', 'GJL-074', 'GJL-050', 'GJL-047'],
  tableReadability: ['GJL-077'],
}

// Terms that name a concrete technique. A match may be cited as evidence only
// when the term occurs both in the brief and in that recipe's own content.
const TECH_TERMS = [
  '渐变蒙版', '渐变过渡', '渐变文字', '渐变字', '光线划破', '磨砂玻璃', '毛玻璃', '玻璃滑动',
  '仿真书页', '旋转人物', '旋转切换', '定位缩放', '数字拆', '双波形', '逐步展示', '依次展示',
  '分段出现', '一点点展示', '层层揭示', '聚光灯', '缩略图', '点击放大', '放大查看', '点击查看',
  '镂空', '笔刷', '圆环', '翻书', '仿书', '折扇', '扇形', '卷轴', '时间轴', '撕纸', '剪角', '泪滴',
  '六边形', '胶片', '花环', '悬浮', '胶卷', '多边形', '剪辑', '抽拉', '滑屏', '曲面屏', '逐条',
  '逐项', '逐个', '展开动画', '平滑切换',
]

export function normalizeScenario(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase().replace(PUNCT, '')
}

function list(value) {
  if (Array.isArray(value)) return value.filter((x) => typeof x === 'string' && x.trim())
  return typeof value === 'string' && value.trim() ? [value] : []
}

function uniq(values) {
  return [...new Set(values)]
}

/**
 * Turn a free-form brief (plus optional structured clues) into an explicit
 * situation: page task, pain point, desired mood and real-world constraints.
 * Only cues present in the input are returned; nothing is guessed as fact.
 */
export function diagnoseSituation(input = {}) {
  const brief = typeof input.brief === 'string' ? input.brief : ''
  const text = normalizeScenario([
    brief, ...list(input.pageType), ...list(input.style), ...list(input.assets), ...list(input.constraints),
  ].join(' '))

  const pages = new Set()
  // Exclude explicitly rejected page types ("不要封面，要做结尾页") before
  // detecting the page job. This is intentionally narrower than a general
  // negation parser: it removes only a negated page-type phrase.
  const pageText = text.replace(/(?:不要|别做|不想做|不做|不是|并非)(?:一页|一个|做)?(?:封面页?|开场页?|结尾页?|尾页|闭幕页?|过渡页?|转场|目录页?|人物介绍页?|人物页|团队介绍页?|团队页|多图页?|时间轴|时间线|表格页?|表格)/g, '')
  const addPage = (key, pattern) => { if (pattern.test(pageText)) pages.add(key) }
  addPage('ending', /结尾|尾页|闭幕|谢幕|片尾|致谢|结束页|感谢观看|不要感谢|ending|closing/)
  addPage('cover', /封面|开场|片头|首页|标题页|开头页|opening|cover/)
  addPage('transition', /过渡页|过渡|转场|目录|章节|衔接页|transitions?|toc/)
  addPage('timeline', /时间轴|时间节点|里程碑|发展历程|项目进度|流程节点|时间线|timeline/)
  addPage('table', /表格|数据表|表单|单元格|数据表格|table/)
  // Only counts of two or more are plural evidence. “一张/1张” is a single
  // still image and must not create a gallery task or a many-photos pain point.
  const multiPhotoCount = String.raw`(?:[2-9]|\d{2,}|[两三四五六七八九十十几数]+)张.{0,5}(?:照片|相片|图片|图像|图|照)`
  const photoBurst = new RegExp(`${multiPhotoCount}.{0,14}(?:展示|轮播|排版|放|页面)|(?:展示|轮播|排版|放).{0,14}${multiPhotoCount}`)
  if (photoBurst.test(text)) pages.add('gallery')
  addPage('gallery', /多图|很多图|很多照片|图片很多|照片很多|图片太多|照片太多|一堆图|一堆照片|相册|图集|作品集|活动照片|活动图片|活动图多|照片多|合影多|图片轮播|照片轮播|多图展示|图片墙|gallery|carousel/)
  addPage('team', /团队|成员|同事|多人介绍|多位人物|人物太多|人物很多|人物众多|群像|集体介绍|team/)
  addPage('people', /人物介绍|人物页|个人介绍|介绍人物|嘉宾|讲师|角色介绍|角色页|简历|员工介绍|老师介绍|主角页|team|bio/)
  addPage('content', /正文|内容页|图文|观点页|观点|概念页|排版|版面|普通页|一般页|内页|说明页|资料页|信息页|卡片页|文字页|content/)
  if (pages.has('team')) pages.delete('people')
  // "排版/图文" is a generic content cue. When the request already names a
  // concrete page job (ending, team, gallery, table...), do not let the
  // generic label admit unrelated content recipes as recommendations.
  if (pages.has('content') && [...pages].some((p) => p !== 'content')) pages.delete('content')
  if (pages.size === 0 && /(?:做|改|优化|排版|设计).{0,6}(?:一页|页面|ppt)/.test(text)) {
    // A generic page is not enough to choose an effect; leave pages empty.
  }

  const problems = new Set()
  if (/图片.{0,8}(?:窄|不够宽|太窄|宽度不够)|照片.{0,8}(?:窄|不够宽|太窄)|窄图|窄幅|图太窄|图不够宽|拉伸.{0,8}(?:变形|变胖|长胖|难看)|拉宽.{0,8}变形/.test(text)) problems.add('imageNarrow')
  if (/画面太满|内容太满|文字.{0,10}(?:看不清|不清晰|放不下|没(?:有)?地方|放哪|被背景|被底图)|字太多|文字太多|文字.{0,5}(?:很满|拥挤)|没(?:有)?(?:地方|位置)放.{0,3}(?:文字|字)|花背景.{0,8}(?:文字|字)|底色.{0,6}太花|文字透不出/.test(text)) problems.add('crowdedText')
  if (/人物太多|人物很多|人物众多|人太多|人很多|成员太多|成员很多|很多人要介绍|需要介绍的人太多|多人介绍|突出.{0,5}(?:主角|主讲人|核心人物|女一|男一)/.test(text)) problems.add('tooManyPeople')
  if (photoBurst.test(text) || /图片太多|照片太多|很多图|很多照片|图片很多|照片很多|多图展示|图放不下|照片放不下|好多图|做成轮播|图片轮播|照片轮播|很多张.{0,5}(?:照片|相片|图片|图像|图|照)/.test(text)) problems.add('manyPhotos')
  const plain = /太普通|很普通|普通|太单调|很单调|单调|太素|没有高级感|不够高级|模板感|千篇一律|没亮点/.test(text)
  if (plain) problems.add('plain')

  const moods = new Set()
  if (/电影|大片|史诗|震撼|大气|磅礴|壮阔|发布会|院线|银幕|影院|片头|片尾|叙事感|cinematic/.test(text)) moods.add('cinematic')
  if (/高级|质感|精致|杂志|轻奢|品牌感|premium/.test(text) || plain) moods.add('premium')
  if (/国风|中国风|中式|东方|古风|书法|非遗|水墨|古典|传统|guofeng/.test(text)) moods.add('guofeng')
  if (/玻璃|毛玻璃|磨砂|通透|清透|水晶|液态|glass/.test(text)) moods.add('glass')
  if (/商务|正式|汇报|述职|年终|企业|领导|公司|职业|规划|路演|融资|创业|严谨|business/.test(text)) moods.add('business')
  if (/极简|简约|简洁|留白|清爽|干净|minimal/.test(text)) moods.add('minimal')
  if (/活泼|青春|多彩|活动|趣味|儿童|校园|运动会|晚会|喜庆|vivid/.test(text)) moods.add('vivid')
  if (/创意|破格|个性|脑洞|二次元|动漫|游戏|艺术|蝴蝶忍|鲜花|creative/.test(text)) moods.add('creative')
  if (/唯美|优雅|柔和|浪漫|温柔|女性|花环|花瓣|柔美|soft/.test(text)) moods.add('soft')
  if (/炫酷|动感|活力|动效|旋转|轮播|跳切|节奏|丝滑|流畅|平滑|动态|科技感|未来感|赛博|animated|dynamic/.test(text)) moods.add('dynamic')

  const progressiveReveal = /逐条|逐项|逐个|逐步|依次|一点点|一条一条|分步|分段|慢慢出现|层层揭示|逐步显示|逐步展示|依次展示|逐步呈现/.test(text)
  if (progressiveReveal) moods.add('dynamic')

  // GJL-077 is specifically the table-as-text-mask trick, not general table
  // formatting. “表格文字要清楚” is usually a data-table request and must not
  // unlock that recipe unless the user asks for the mask trick or supplies no
  // real data-table cues (fields, headers, sales figures, etc.).
  const tableDataWork = /销售|财务|营收|业绩|报表|字段|表头|行列|数据列|数据行|数据表|指标|统计表|库存|报价|预算|台账|明细|对账|订单|客户名单|人员名单|排班|kpi/i.test(text)
  const tableMaskIntent = /表格蒙版|表格遮罩|渐变蒙版|渐变(?:文字|字)|渐隐(?:文字|字)|(?:用|拿|把|以|借)表格.{0,10}(?:做|当|作为|遮|垫|衬|显示)|表格.{0,8}(?:做|当|作为|遮罩|蒙版|垫底|垫文字|衬文字)/.test(text)
  const tableReadabilityCue = /可读性|文字.{0,8}(?:清楚|清晰|可读)|文字.{0,10}(?:看不清|不清晰)/.test(text)
  if (pages.has('table') && (tableMaskIntent || (!tableDataWork && tableReadabilityCue))) problems.add('tableReadability')

  const negativeStaticSource = String.raw`(?:不要|不想要?|不需要|不想|不能|不可以|不得|不可|不用|不使用|别|禁止|禁用|拒绝|不喜欢?|排斥|不考虑|避免|不是|并非|非)(?:做成|做|弄成|弄得?|搞成|搞得?|设置成|设置为|设为|用|使用|是|变成|采用|选择|要|走|看起来|显得|那么|这么|太|过于|任何|只要|仅要|只|仅|一点|纯|的)*静态(?:版|效果|方案|方向|路线)?`
  const negatedStatic = new RegExp(negativeStaticSource).test(text)
  const staticText = text.replace(new RegExp(negativeStaticSource, 'g'), ' ')
  const negativeAnimationSource = String.raw`(?:不要|不想要?|不需要|不想|不能|不可以|不得|不可|不用|不使用|不添加|不加入|不做|不带|不保留|不放|不开启|不启用|不允许|不配合|不设置|不玩|不加|不接受|别|禁止|禁用|拒绝|无需|避免|请勿|切勿|严禁)(?:再给我|给我|帮我|为我|再|都|也)?(?:使用|添加|加入|做|制作|弄|搞|整|带|有|保留|放|开启|启用|允许|要|用|加|出现|配合|设置|玩)?(?:任何|所有|一点|一些|太多|过多|额外的?|多余|太)?(?:花哨|复杂|明显)?(?:的)?(?:动画|动效|特效|动态|转场|切换)`
  const negativeAnimationTest = new RegExp(negativeAnimationSource)
  const staticRequested = /静态/.test(staticText) || negativeAnimationTest.test(text)
  const singlePhotoObject = String.raw`(?:一|1)(?:张|幅).{0,10}(?:照片|相片|图片|图像|人像|肖像|写真|海报|插画|剧照|图|照)`
  const exclusiveOnePhoto = new RegExp(String.raw`(?:只有|仅有|仅此|仅|就|只|只提供|只给|只用|只使用了?)(?:这|那)?(?:一|1)(?:张|幅)?`).test(text) || /单张/.test(text)
  const singlePhotoRaw = new RegExp(singlePhotoObject).test(text) || exclusiveOnePhoto
  const notOnlyOne = /不只有一张|不只一张|不止一张|并非只有一张|不是只有一张|不仅一张|不止这一张|不只是一张|不仅仅是|不只是|多于一张|超过一张|至少两张/.test(text)
  const onePhoto = !notOnlyOne && (exclusiveOnePhoto || (singlePhotoRaw && !new RegExp(multiPhotoCount).test(text)))
  const negativePhotos = new RegExp(String.raw`(?:(?:没有|没|缺少|缺乏)(?:任何|可用的?|现成的?)?(?:图片|照片|相片|图像|人像|图))|(?:(?:不要|不想要?|不需要|不想|不能|不可以|不得|不可|不用|不使用|不添加|不做|不带|别|禁止|禁用|拒绝|不允许|无需|不提供|避免|请勿|切勿|严禁)(?:再给我|给我|帮我|为我|再|都|也)?(?:使用|用|有|加|添加|放|带|出现|保留|提供)?(?:任何|一点|一些|额外的?|多余的?)?(?:图片|照片|相片|图像|人像|图))|纯文字|只有文字`)
  const noPhotosRaw = negativePhotos.test(text)
  const noPhotos = noPhotosRaw && !/不是纯文字|并非纯文字|不只是文字|不止文字|不只有文字|不仅有文字/.test(text)
  const videoNoun = String.raw`(?:视频素材|视频片段|背景视频|视频)`
  const noVideoRaw = new RegExp(String.raw`(?:(?:没有|没|无|缺少|缺乏)(?:任何|可用的?|合适的?|现成的?)?${videoNoun})|(?:(?:不要|不想要?|不需要|不想|不能|不可以|不得|不可|不用|不使用|不添加|不做|不带|别|禁止|禁用|拒绝|不允许|无需|不提供|避免|请勿|切勿|严禁)(?:再给我|给我|帮我|为我|再|都|也)?(?:使用|用|有|加|添加|放|带|播放|出现|保留)?(?:任何|一点|一些|额外的?|多余的?)?${videoNoun})`).test(text)
  const animationWishText = text.replace(new RegExp(negativeAnimationSource, 'g'), ' ')
  const positiveAnimation = /(?:要|想|需要|加入?|添加|做|使用|保留|带有|加上|还要|也要).{0,10}(?:动画|旋转|切换|动态|平滑|特效|逐条|逐项)/.test(animationWishText)
  const conflicts = []
  if (staticRequested && !negatedStatic && positiveAnimation) conflicts.push('同时要求“只要静态/不要动画”和“加入旋转、切换或动画”，两者冲突；请确认要静态版还是动态版。')
  const avoidMoods = new Set()
  if (/不要商务|别商务|不要商务风|不要太正式|不要那么正式/.test(text)) avoidMoods.add('business')
  if (/不要太花哨|不要花哨|别太花哨|不要过于花哨|不要太炫|不要炫酷/.test(text)) avoidMoods.add('vivid')
  if (/不要国风|别国风|不要中国风|不要古风/.test(text)) avoidMoods.add('guofeng')
  if (/不要电影感|别电影感|不要太电影/.test(text)) avoidMoods.add('cinematic')
  if (/不要活泼|别太活泼/.test(text)) avoidMoods.add('vivid')
  if (/不要玻璃|别玻璃/.test(text)) avoidMoods.add('glass')

  const constraints = {
    staticOnly: staticRequested && !negatedStatic,
    beginner: /小白|新手|零基础|简单一点|越简单越好|简单易学|尽量简单|简单些|简单点|别太难|不要太难|别太复杂|不要太复杂|不想太复杂|容易一点|几分钟|不太会|不太熟悉|少步骤|beginner|simple/.test(text),
    noPlugins: /不装插件|不用插件|不要插件|别用插件|不依赖插件|只用.{0,5}原生|原生功能|不安装插件|不要额外插件|不装任何插件|没有islide|无插件|no.?plugin/.test(text),
    noVideo: noVideoRaw,
    noPhotos,
    onePhoto,
  }
  const assets = new Set()
  if (!noVideoRaw && /视频素材|有(?:一个|一段|些|个)?视频|背景视频|配有视频|视频背景|视频片段/.test(text)) assets.add('video')
  if (/人物照|人像|肖像|写真|头像|全身照|半身照|个人照|角色立绘|团队照|员工照片/.test(text)) assets.add('portrait')
  if (new RegExp(`很多图|多张图|很多张|多张照片|很多张.{0,5}(?:照片|相片|图片|图像|图|照)|一堆图|一组图|好多图|${multiPhotoCount}`).test(text)) assets.add('manyPhotos')
  if (constraints.onePhoto) assets.add('singlePhoto')
  // “只有一张照片/单张照片” describes a single still asset, so recipes that
  // depend on video footage are not a safe recommendation here unless video
  // was also explicitly mentioned above.
  if (constraints.onePhoto && !assets.has('video')) constraints.noVideo = true
  if (constraints.noPhotos && !assets.has('video')) constraints.noVideo = true
  const avoidAssets = new Set()
  if (/没有花|不要花|无花材|不用花/.test(text)) avoidAssets.add('extra:flower')
  if (/没有卷轴|不要卷轴|不用卷轴/.test(text)) avoidAssets.add('extra:scroll')
  if (/没有撕纸|不要撕纸|不用撕纸/.test(text)) avoidAssets.add('extra:tornpaper')

  const techText = text.replace(/(?:不要|不用|没有|别用|不要用)(?:撕纸|卷轴|花环|花材|花瓣)(?:素材)?/g, '')
  const specificTech = /镂空|渐变蒙版|渐变过渡|毛玻璃|磨砂玻璃|玻璃滑动|光线划破|笔刷|聚光灯|圆环|翻书|仿书|仿真书页|折扇|扇形|卷轴|时间轴|撕纸|剪角|泪滴|双波形|六边形|胶片|花环|旋转人物|旋转切换|悬浮|胶卷|多边形|剪辑|数字拆|抽拉|展开动画|滑屏|曲面屏|定位缩放|缩放定位|点击放大|点击查看|放大查看|缩略图|逐条|逐项|逐个|逐步展示|依次展示|分段出现|一点点展示|层层揭示/.test(techText)
  const nichePage = pages.has('timeline')
  const wps = /wps/.test(text)
  const unsupported = []
  if (pages.has('table') && !problems.has('tableReadability')) {
    unsupported.push('普通数据表格设计：本库唯一涉及表格的 GJL-077 是把无边框表格当文字渐变蒙版，不涉及销售数据表、字段排版或图表设计。')
  }
  if (conflicts.length > 0) {
    // A contradiction needs user confirmation; do not choose either side.
  }
  const hasDirection = conflicts.length > 0 ? false : unsupported.length > 0 ? true : (problems.size > 0 && [...problems].some((x) => x !== 'plain')
    ? true
    : specificTech || nichePage || (pages.size > 0 && (moods.size > 0 || assets.size > 0 || constraints.staticOnly || constraints.beginner || constraints.noPlugins || constraints.noVideo || constraints.noPhotos || constraints.onePhoto)))

  const questions = []
  if (conflicts.length) questions.push(...conflicts)
  // A concrete pain point (crowded text, narrow image, too many people…) is
  // already enough direction for problem-driven recipes; in that case an
  // unnamed page type is not an unresolved blocker.
  const painPointDrivesChoice = [...problems].some((p) => p !== 'plain')
  if (!pages.size && !painPointDrivesChoice) questions.push('这是哪类页面：封面/开场、结尾页、过渡或目录、单人物介绍、团队介绍、多图轮播、正文图文、时间轴，还是表格？')
  if (!problems.size && !moods.size && !specificTech) questions.push('你更想要哪种效果或解决什么问题：电影感/国风/清透玻璃/高级商务/创意破格，或图片太窄、文字放不下、多图太多等具体痛点？')
  if (!constraints.staticOnly && moods.size === 0 && problems.size === 0) questions.push('可以加动画或平滑切换吗？大概需要几分钟能做完，是否只使用PPT原生功能？')

  return {
    brief, progressiveReveal, wps, conflicts, unsupported,
    pages: [...pages], problems: [...problems], moods: [...moods], constraints, assets: [...assets], avoidAssets: [...avoidAssets], avoidMoods: [...avoidMoods],
    specificTech, hasDirection, questions,
    labels: {
      pages: [...pages].map((x) => PAGE_NAMES[x]), problems: [...problems].map((x) => PROBLEM_NAMES[x]),
      moods: [...moods].map((x) => MOOD_NAMES[x]),
    },
  }
}

function intersection(a = [], b = []) {
  return a.filter((x) => b.includes(x))
}

/**
 * Score each skill against explicit situation facts and real constraints.
 * Returns separate reasons, cautions and hard exclusions so the caller can
 * explain WHY a recipe is recommended — and why another one is not.
 */
export function rankScenarios(input, skills, lexicalScore) {
  const facts = diagnoseSituation(input)
  const requestText = normalizeScenario([
    facts.brief, ...list(input.pageType), ...list(input.style), ...list(input.assets), ...list(input.constraints),
  ].join(' '))
  const scored = skills.map((skill) => {
    const profile = PROFILES[skill.id] ?? { pages: [], moods: [], motion: 'animated', requires: [] }
    const reasons = []
    const warnings = []
    const blockers = []
    const pageHits = intersection(facts.pages, profile.pages)
    const moodHits = intersection(facts.moods, profile.moods)
    // "动感/平滑/动画" is a request for motion, which any animated or
    // interactive recipe can satisfy even if its editorial mood is e.g. guofeng.
    if (facts.moods.includes('dynamic') && ['animated', 'interactive'].includes(profile.motion) && !moodHits.includes('dynamic')) moodHits.push('dynamic')
    const reqs = profile.requires ?? []
    // Keep enough of the proven lexical signal to separate e.g. 毛玻璃 from
    // the broader glass family, without allowing keyword overlap alone to
    // overpower the situation and hard-constraint checks below.
    const rawLex = lexicalScore(skill)
    let score = Math.min(140, Math.max(0, rawLex * 0.8))
    const activeProblems = Object.keys(PROBLEM_MEMBERS).filter((p) => facts.problems.includes(p))
    const directProblemSolution = activeProblems.some((p) => PROBLEM_MEMBERS[p].includes(skill.id))
      || (facts.progressiveReveal && skill.id === 'GJL-073')

    if (pageHits.length) {
      score += 32 + Math.min(8, (pageHits.length - 1) * 8)
      reasons.push(`页面任务吻合：${pageHits.map((x) => PAGE_NAMES[x]).join('、')}`)
    }
    if (moodHits.length) {
      score += Math.min(36, moodHits.length * 18)
      reasons.push(`风格方向吻合：${moodHits.map((x) => MOOD_NAMES[x]).join('、')}`)
    }
    for (const p of facts.problems) {
      if (p === 'plain') continue
      if ((PROBLEM_MEMBERS[p] ?? []).includes(skill.id)) {
        score += 68
        reasons.push(`直接针对痛点：${PROBLEM_NAMES[p]}`)
      } else if (p === 'crowdedText' && ['GJL-017', 'GJL-014', 'GJL-052'].includes(skill.id)) {
        score += 22
        reasons.push('用渐变/遮罩为文字让出清晰区域')
      }
    }
    if (facts.problems.includes('plain') && ['premium', 'creative', 'cinematic'].some((m) => profile.moods.includes(m))) score += 8
    if (facts.progressiveReveal && skill.id === 'GJL-073') {
      score += 120
      reasons.push('明确要求逐条/分段揭示：本条用斜切蒙版逐页露出要点')
    }
    const ownContent = normalizeScenario([
      skill.heading, skill.title, skill.tags, skill.searchTerms, skill.summary,
      skill.result, skill.whenToUse, skill.steps, skill.keyParams,
    ].filter(Boolean).flat().join(' '))
    const matchedTech = TECH_TERMS.filter((term) => requestText.includes(term) && ownContent.includes(term))
    if (facts.specificTech && matchedTech.length) reasons.push(`具体技法/效果词命中本条内容（${matchedTech.slice(0, 3).join('、')}）`)
    if (facts.assets.includes('video') && reqs.includes('video')) { score += 12; reasons.push('已有视频素材，可直接发挥配方特长') }
    if (facts.assets.includes('portrait') && reqs.includes('photo:portrait')) score += 8

    const reqWarnings = reqs.filter((r) => REQUIREMENT_NAMES[r])
    for (const r of reqWarnings) {
      if ((r === 'tool:iSlide' || r === 'tool:豆包抠图') && facts.constraints.noPlugins) {
        blockers.push(`${REQUIREMENT_NAMES[r]}，与“不用插件、只用PPT原生功能”的约束冲突`)
      } else if (r === 'video' && facts.constraints.noVideo) {
        blockers.push('依赖视频素材，与“没有视频”的约束冲突')
      } else if (r === 'photo:many' && facts.constraints.onePhoto) {
        blockers.push('需要多张成套图片，但当前只有一张')
      } else if ((r.startsWith('photo:') || r.startsWith('extra:')) && facts.constraints.noPhotos) {
        blockers.push('配方依赖图片素材，与“纯文字/无图片”的约束冲突')
      } else if (r === 'tool:iSlide' || r === 'tool:豆包抠图') {
        warnings.push(REQUIREMENT_NAMES[r])
      }
    }
    for (const r of facts.avoidAssets) if (reqs.includes(r)) blockers.push(`需要${REQUIREMENT_NAMES[r]?.replace('需要', '') ?? r}，但用户表示没有`)
    if (facts.constraints.onePhoto && reqs.includes('photo:many') && !blockers.some((x) => x.includes('多张'))) blockers.push('需要多张成套图片，但当前只有一张')
    if (facts.constraints.noPhotos && reqs.some((r) => r.startsWith('photo:'))) {
      if (!blockers.some((x) => x.includes('图片素材'))) blockers.push('配方依赖图片素材，与“纯文字/无图片”的约束冲突')
    }
    if (facts.constraints.noPhotos && reqs.some((r) => r.startsWith('extra:')) && !blockers.some((x) => x.includes('图片素材'))) {
      blockers.push('配方依赖花材/卷轴/撕纸等图片素材，与“纯文字/无图片”的约束冲突')
    }
    if (facts.pages.length > 0 && pageHits.length === 0) {
      blockers.push(`页面任务不匹配：这条面向${profile.pages.map((p) => PAGE_NAMES[p]).join('、')}，当前要的是${facts.labels.pages.join('、')}`)
    }
    const distinctiveMoodHits = intersection(facts.moods.filter((m) => !['premium', 'business'].includes(m)), moodHits)
    const missingDistinctiveMood = facts.moods.some((m) => !['premium', 'business'].includes(m)) && distinctiveMoodHits.length === 0
    if (facts.moods.length > 0 && (moodHits.length === 0 || missingDistinctiveMood)) {
      const missingMoods = missingDistinctiveMood
        ? facts.moods.filter((m) => !['premium', 'business'].includes(m))
        : facts.moods
      blockers.push(`风格方向不符：未命中核心风格「${missingMoods.map((x) => MOOD_NAMES[x]).join('、')}」`)
    }
    const dislikedMoods = intersection(facts.avoidMoods, profile.moods)
    if (dislikedMoods.length > 0) {
      blockers.push(`与用户明确排除的风格冲突：${dislikedMoods.map((x) => MOOD_NAMES[x]).join('、')}`)
    }
    if (activeProblems.length > 0 && !directProblemSolution) {
      blockers.push(`没有针对当前核心痛点：${activeProblems.map((p) => PROBLEM_NAMES[p]).join('、')}`)
    }
    if (facts.progressiveReveal && skill.id !== 'GJL-073') {
      blockers.push('需求明确要“逐条/分段揭示”，本条不是分步揭示结构，作为备选会偏离指定动效')
    }
    if (facts.unsupported.length > 0) {
      blockers.push('本库没有针对该类任务的配方（详见能力边界说明）')
    }

    if (facts.constraints.staticOnly) {
      if (profile.motion === 'animated' || profile.motion === 'interactive') blockers.push('核心效果依赖动画/切换/点击交互，与“静态、不要动画”的约束冲突')
      else if (profile.motion === 'light') {
        score -= 45
        warnings.push('视频末尾含轻微动画；静态交付时可以省略动画步骤')
      }
    }
    if (facts.constraints.beginner && skill.difficulty === '高级') {
      score -= 28
      warnings.push('属于高级技巧，步骤/参数较多，新手建议预留练习时间或换更简单的同类方案')
    } else if (facts.constraints.beginner && skill.difficulty === '进阶') {
      score -= 8
      warnings.push('属于进阶技巧，需要基础形状/动画操作')
    }
    if (skill.difficulty === '高级' && !facts.constraints.beginner) warnings.push('高级技巧：先核对所需功能/素材是否具备')
    if (facts.wps) warnings.push('你提到 WPS：原视频基于 PowerPoint 演示，形状布尔/平滑切换/动画窗格等入口可能不同，请先确认对应功能')
    if (reqs.includes('extra:flower')) warnings.push('需要透明底花朵/花环素材')
    if (reqs.includes('extra:scroll')) warnings.push('需要卷轴素材')
    if (reqs.includes('extra:tornpaper')) warnings.push('需要撕纸素材')
    if (reqs.includes('photo:many')) warnings.push('需准备多张图片并统一尺寸/比例')
    if (reqs.includes('video')) warnings.push('需要合适的视频素材，背景视频应先在PPT中自动播放')
    if (skill.evidence.startsWith('混合证据')) warnings.push('混合证据项：部分步骤为字幕缺失段，依据成品演示画面复原，需按验收核对')
    else if (skill.evidence !== '字幕步骤整理') warnings.push('演示观察项：原片无逐步教程字幕，参数需按验收试配')

    return {
      skill, score: Math.round(score), reasons: uniq(reasons), warnings: uniq(warnings), blockers: uniq(blockers),
      compatible: blockers.length === 0,
    }
  }).sort((a, b) => Number(b.compatible) - Number(a.compatible) || b.score - a.score || a.skill.id.localeCompare(b.skill.id))

  return { facts, scored }
}

export function chooseRecommendations(input, skills, lexicalScore, { maxSkills = 3 } = {}) {
  const count = Math.max(1, Math.min(5, Math.trunc(Number(maxSkills) || 3)))
  const { facts, scored } = rankScenarios(input, skills, lexicalScore)
  const compatible = scored.filter((x) => x.compatible && x.score >= 48 && x.reasons.length > 0)
  const avoided = scored.filter((x) => !x.compatible && x.score >= 38).slice(0, 3)
  let status = 'ready'
  let recommendations = []
  if (facts.conflicts.length > 0) status = 'needs_info'
  else if (facts.unsupported.length > 0) status = 'no_safe_match'
  else if (facts.questions.length > 0 || !facts.hasDirection) status = 'needs_info'
  else if (!compatible.length) status = avoided.length > 0 ? 'no_safe_match' : 'needs_info'
  else {
    const topScore = compatible[0].score
    recommendations = compatible.filter((x) => x.score >= Math.max(48, topScore * 0.52)).slice(0, count)
  }
  return {
    status, input: {
      brief: facts.brief ?? '',
      ...(list(input.pageType).length ? { pageType: list(input.pageType) } : {}),
      ...(list(input.style).length ? { style: list(input.style) } : {}),
      ...(list(input.assets).length ? { assets: list(input.assets) } : {}),
      ...(list(input.constraints).length ? { constraints: list(input.constraints) } : {}),
    },
    facts, recommendations, avoided,
  }
}
