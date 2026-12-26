import { executeAction, META, SKILLS } from './lib/core.mjs'

export const name = 'dsh-w-ppt'
export const inject = ['tools']

const CATEGORIES = [...new Set(SKILLS.map((s) => s.category))]
const TOOL_NAME = 'dsh_w_ppt'

const parameters = {
  type: 'object',
  additionalProperties: false,
  properties: {
    action: {
      type: 'string',
      enum: ['recommend', 'plan', 'search', 'get', 'list'],
      description: '选择特效/做或改PPT时先 recommend 做场景诊断与适配排序；plan=对明确场景直接返回推荐项的完整步骤；search=仅字面检索；get=读取编号全文；list=分页浏览。',
    },
    query: {
      type: 'string',
      description: 'search 的检索词。用设计问题或效果描述，如“图片太窄”“人物介绍”“文字放不下”“高级结尾页”“毛玻璃”。',
    },
    ids: {
      type: 'array',
      items: { type: 'string' },
      minItems: 1,
      maxItems: 5,
      description: 'get 的技巧编号数组（1–5 个），如 ["GJL-049"]。支持短写 49 或 GJL-049。',
    },
    category: {
      type: 'string',
      enum: CATEGORIES,
      description: 'list 或 search 可选分类筛选。',
    },
    cursor: {
      type: 'integer',
      minimum: 0,
      description: 'list 的起始偏移量，默认 0；用上次返回的 nextCursor 翻页。',
    },
    limit: {
      type: 'integer',
      minimum: 1,
      maximum: 50,
      description: 'list 每页条数（默认 20，最大 50）；search 时默认 5、最大 10。',
    },
    brief: {
      type: 'string',
      description: '具体场景/制作需求，越具体越准。请包含页面类型、主要素材、想解决的问题或风格、硬约束，如“只有一张窄幅人物照，想做高级感人物介绍，不想拉伸变形”“团队6人，想突出主讲人，可以加平滑切换”“画面太满，文字看不清，只要静态”。',
    },
    pageType: {
      type: 'string',
      description: '可选的结构化条件：页面类型，如 封面/开场、结尾页、过渡/目录、人物介绍、团队介绍、多图展示、正文图文、时间轴、表格。',
    },
    style: {
      type: 'array',
      items: { type: 'string' },
      description: '可选的结构化条件：风格期待，如 ["电影感","高级质感"]、["国风东方","柔美优雅"]、["清透玻璃","简约现代"]。',
    },
    assets: {
      type: 'array',
      items: { type: 'string' },
      description: '可选的结构化条件：可用素材，如 ["单张照片"]、["人物照","很多张团队照"]、["视频素材"]、["纯文字，没有图片"]。',
    },
    constraints: {
      type: 'array',
      items: { type: 'string' },
      description: '可选的结构化条件：硬约束或偏好，如 ["只要静态，不要动画"]、["新手，越简单越好"]（难度偏好，会明示难度缺口）、["只用PPT原生，不装插件"]、["只有一张图片"]。',
    },
    maxSkills: {
      type: 'integer',
      minimum: 1,
      maximum: 5,
      description: 'recommend 最多列出的候选数 / plan 最多返回的完整配方数，默认 3、最大 5。',
    },
  },
  required: ['action'],
}

const description = [
  `dsh-W-ppt：从微信视频号“感觉鹿PPT”的 ${META.skillCount} 条作品中提炼的 PPT 设计/动画配方库，重点是按具体场景合理选特效，不随机抽卡。`,
  '当用户要做/改 PPT、选封面/结尾/人物/多图/过渡页或决定该用什么特效，或指定使用 dsh-W-ppt 时：优先调用 action=recommend（或直接给出明确场景时用 action=plan）。先判断页面任务、痛点、风格、素材、约束与偏好；如果返回 needs_info/questions，先把问题转述给用户确认，或从当前上下文补齐 pageType/style/assets/constraints，再调用一次，不要自行随机选一条。',
  'recommend 返回识别到的情况、为什么推荐/为什么不推荐；plan 只给适配候选的完整配方；需要精确查某条时再用 get，search 仅作字面检索。',
  '本工具只解析中文需求与中文结构化条件；英文需求请先翻译成中文关键词再调用。',
  '返回的是制作指导，不直接生成或修改 PPT 文件；Agent 应按配方的适用条件、关键参数、避坑和验收执行，缺少素材或数值不明时如实说明，不虚构。配方来自字幕/画面整理，演示观察项无逐步教程。',
].join('')

export const tool = {
  name: TOOL_NAME,
  description,
  parameters,
  host: 'independent',
  isConcurrencySafe: () => true,
  output: {
    schema: {
      type: 'object',
      additionalProperties: false,
      properties: { text: { type: 'string' } },
      required: ['text'],
    },
    render(_args, value) {
      return [{ type: 'text', text: value.text }]
    },
  },
  async execute(args) {
    const result = executeAction(args ?? {})
    return { text: result.text }
  },
}

export function apply(ctx) {
  ctx.effect(() => ctx.tools.register(tool))
}
