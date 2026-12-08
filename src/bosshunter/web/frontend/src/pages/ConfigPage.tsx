import { useConfig } from '@/hooks/useConfig'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Slider } from '@/components/ui/slider'
import { TagsInput } from '@/components/ui/tags-input'
import { CityMultiSelect, type CityOption } from '@/components/config/CityMultiSelect'
import { ResumeUploadSection } from '@/components/config/ResumeUploadSection'
import { SendWindowsInput, sendWindowsError } from '@/components/config/SendWindowsInput'
import { Card } from '@/components/ui/card'
import { Save, RotateCcw, Loader2 } from 'lucide-react'
import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CONFIG_SECTIONS, configSectionUrl, getConfigSection, type ConfigSection } from '@/lib/configSections'
import { PLATFORM_LABELS } from '@/lib/platforms'

const AI_SERVICES = {
  anthropic: {
    label: 'Claude / Anthropic',
    provider: 'anthropic',
    baseUrl: '',
    defaultModel: 'claude-sonnet-4-6',
    keyEnv: 'ANTHROPIC_API_KEY',
  },
  deepseek: {
    label: 'DeepSeek',
    provider: 'openai_compatible',
    baseUrl: 'https://api.deepseek.com',
    defaultModel: '',
    keyEnv: 'DEEPSEEK_API_KEY',
  },
  doubao: {
    label: '豆包 / 火山方舟',
    provider: 'openai_compatible',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    defaultModel: '',
    keyEnv: 'ARK_API_KEY',
  },
  custom: {
    label: '其他 OpenAI 兼容接口',
    provider: 'openai_compatible',
    baseUrl: '',
    defaultModel: '',
    keyEnv: 'OPENAI_API_KEY',
  },
} as const

type AiService = keyof typeof AI_SERVICES
const PLATFORM_IDS = ['boss', 'zhilian', '51job', 'liepin'] as const
type PlatformId = typeof PLATFORM_IDS[number]

const BOSS_FILTER_OPTIONS = {
  job_type: ['全职', '兼职', '实习'],
  experience: ['经验不限', '应届生', '1年以内', '1-3年', '3-5年', '5-10年', '10年以上', '在校生'],
  degree: ['学历不限', '大专', '本科', '硕士', '博士', '高中', '中专/中技', '初中及以下'],
  scale: ['0-20人', '20-99人', '100-499人', '500-999人', '1000-9999人', '10000人以上'],
} as const

export default function ConfigPage() {
  const { config, schema, loading, saving, dirty, error, message, updateConfig, saveConfig, resetConfig } = useConfig()
  const windowError = config ? sendWindowsError(config.throttle?.send_windows ?? ['09:00-16:00']) : null
  const { search } = useLocation()
  const activeSection = getConfigSection(search)
  const scrollContainer = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (scrollContainer.current) scrollContainer.current.scrollTop = 0
  }, [activeSection])
  const [aiTest, setAiTest] = useState<{ testing: boolean; ok?: boolean; message?: string }>({ testing: false })
  const [modelList, setModelList] = useState<{ loading: boolean; models: string[]; message?: string; error?: boolean }>({ loading: false, models: [] })
  const modelRequest = useRef<AbortController | null>(null)
  const [cityOptions, setCityOptions] = useState<CityOption[]>([])
  const [cityMessage, setCityMessage] = useState('')

  useEffect(() => {
    setModelList({ loading: false, models: [] })
    return () => modelRequest.current?.abort()
  }, [config?.ai?.service, config?.ai?.provider, config?.ai?.base_url, config?.ai?.api_key, config?.ai?.api_key_masked, config?.ai?.auth_token_masked, config?.ai?.clear_credentials])

  const handleFetchModels = async () => {
    modelRequest.current?.abort()
    const controller = new AbortController()
    modelRequest.current = controller
    setModelList({ loading: true, models: [] })
    try {
      const res = await fetch('/api/config/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ai: config?.ai || {} }),
        signal: controller.signal,
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || '获取模型列表失败')
      if (!Array.isArray(data.models) || !data.models.every((model: unknown) => typeof model === 'string')) {
        throw new Error('模型列表格式不正确，可手动填写模型 ID')
      }
      if (!controller.signal.aborted) setModelList({
        loading: false,
        models: data.models,
        message: data.models.length ? `已获取 ${data.models.length} 个模型，请选择或继续手动填写。` : '服务商未返回可用模型，可手动填写模型 ID。',
      })
    } catch (error) {
      if (!controller.signal.aborted) setModelList({ loading: false, models: [], error: true, message: error instanceof Error ? error.message : '获取模型列表失败，请重试' })
    }
  }

  useEffect(() => {
    fetch('/api/cities', { cache: 'no-store' })
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data.cities)) setCityOptions(data.cities)
        if (!data.ok) setCityMessage(data.error || '本地城市列表读取失败')
      })
      .catch(() => setCityMessage('本地城市列表读取失败'))
  }, [])

  const handleAiTest = async () => {
    if (dirty) {
      setAiTest({ testing: false, ok: false, message: '请先保存当前配置，再测试 AI 连接。' })
      return
    }
    setAiTest({ testing: true })
    try {
      const res = await fetch('/api/diagnostics/ai', { cache: 'no-store' })
      const data = await res.json()
      const check = Array.isArray(data.checks) ? data.checks[0] : null
      setAiTest({
        testing: false,
        ok: Boolean(res.ok && data.ok),
        message: check ? `${check.message}：${check.detail}` : (data.messages?.[0] || 'AI 接口未返回检测结果'),
      })
    } catch {
      setAiTest({ testing: false, ok: false, message: '无法连接本地检测接口，请确认 BossHunter 后端正在运行。' })
    }
  }

  const handleAiServiceChange = (service: AiService) => {
    const currentService = (config?.ai?.service || (config?.ai?.provider === 'openai_compatible' ? 'custom' : 'anthropic')) as AiService
    if (service === currentService) return
    if (
      (config?.ai?.api_key || config?.ai?.api_key_masked || config?.ai?.auth_token_masked)
      && !window.confirm('切换 AI 服务商会清除当前保存的 AI 凭证，是否继续？')
    ) {
      return
    }
    const preset = AI_SERVICES[service]
    updateConfig('ai.service', service)
    updateConfig('ai.provider', preset.provider)
    updateConfig('ai.base_url', preset.baseUrl)
    updateConfig('ai.model', preset.defaultModel)
    updateConfig('ai.api_key', '')
    updateConfig('ai.api_key_masked', '')
    updateConfig('ai.auth_token_masked', '')
    updateConfig('ai.clear_credentials', true)
    setAiTest({ testing: false })
  }

  const getBossSearch = () => {
    const legacy = config?.search && typeof config.search === 'object' ? config.search : {}
    const specific = config?.platforms?.boss?.search && typeof config.platforms.boss.search === 'object'
      ? config.platforms.boss.search
      : {}
    return {
      ...legacy,
      ...specific,
      filters: { ...(legacy.filters || {}), ...(specific.filters || {}) },
      keywords: specific.keywords?.length ? specific.keywords : legacy.keywords,
      cities: specific.cities?.length ? specific.cities : legacy.cities,
      max_pages: specific.max_pages || legacy.max_pages || 3,
      sort: specific.sort || legacy.sort || 'default',
    }
  }

  const updateBossSearch = (key: string, value: unknown) => {
    updateConfig(`platforms.boss.search.${key}`, value)
    updateConfig(`search.${key}`, value)
  }

  const updateBossFilter = (search: any, key: keyof typeof BOSS_FILTER_OPTIONS, value: string, multiple = true) => {
    const current = Array.isArray(search.filters?.[key]) ? search.filters[key] : []
    const next = multiple
      ? (current.includes(value) ? current.filter((item: string) => item !== value) : [...current, value])
      : (value ? [value] : [])
    updateBossSearch(`filters.${key}`, next)
  }

  const updateBossCities = (cities: string[]) => {
    const cityCodes = Object.fromEntries(cityOptions.filter(city => cities.includes(city.name)).map(city => [city.name, city.code]))
    updateBossSearch('cities', cities)
    updateBossSearch('city_codes', cityCodes)
    updateConfig('profile.target_cities', cities)
  }

  if (loading) {
    return <div className="flex items-center justify-center h-full text-muted text-sm">加载中...</div>
  }

  if (error || !config) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="max-w-md rounded-2xl border border-card-border bg-surface p-6 text-center">
          <div className="text-sm font-black text-foreground">配置加载失败</div>
          <p className="mt-2 text-xs leading-6 text-muted">
            请确认后端服务已启动：在项目根目录运行 bosshunter web，或启动 127.0.0.1:8686 后刷新页面。
          </p>
          {error && <p className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">{error}</p>}
          <Button className="mt-4" size="sm" onClick={resetConfig}>重试</Button>
        </div>
      </div>
    )
  }

  const bossSearch = getBossSearch()
  const cityYieldPolicy = { enabled: true, warmup_minutes: 10, window_minutes: 5, min_new_jobs: 5, ...bossSearch.city_yield_policy }
  const bossEstimateKeywords = Array.isArray(bossSearch.keywords) ? bossSearch.keywords : []
  const bossEstimateCities = Array.isArray(bossSearch.cities) && bossSearch.cities.length
    ? bossSearch.cities
    : (config.profile?.target_cities || [])
  const bossEstimateMaxPages = Math.max(Number(bossSearch.max_pages) || 1, 1)
  const bossTheoreticalPages = bossEstimateKeywords.length * bossEstimateCities.length * bossEstimateMaxPages
  const bossDailySearchLimit = Math.max(Number(config.collection?.daily_search_page_limit) || 60, 1)
  const bossTheoreticalExceedsLimit = bossTheoreticalPages > bossDailySearchLimit
  const enabledPlatforms = PLATFORM_IDS.filter(platform => config.platforms?.[platform]?.enabled ?? platform === 'boss')
  const savedOrder: unknown[] = Array.isArray(config.collection?.default_order) ? config.collection.default_order : []
  const platformOrder = [...new Set([...savedOrder, ...enabledPlatforms])]
    .filter((item): item is PlatformId => enabledPlatforms.some(platform => platform === item))

  const setPlatformEnabled = (platform: PlatformId, enabled: boolean) => {
    updateConfig(`platforms.${platform}.enabled`, enabled)
    updateConfig('collection.default_order', enabled
      ? [...platformOrder, platform]
      : platformOrder.filter(item => item !== platform))
  }

  const renderBossSearchFields = () => {
    const search = bossSearch
    const bossFilters = search.filters && typeof search.filters === 'object' ? search.filters : {}

    return (
      <div className="space-y-3">
        <Field label="职位关键词" hint='输入岗位后请按回车键确认，多岗位用","隔开，否则配置无法保存。'>
          <TagsInput value={bossEstimateKeywords} onChange={value => updateBossSearch('keywords', value)} placeholder="如：人力、产品运营" />
        </Field>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="职位类型">
            <Select value={Array.isArray(bossFilters.job_type) ? bossFilters.job_type[0] || '' : ''} onChange={event => updateBossFilter(search, 'job_type', event.target.value, false)}>
              <option value="">不限</option>
              {BOSS_FILTER_OPTIONS.job_type.map(option => <option key={option} value={option}>{option}</option>)}
            </Select>
          </Field>
          <Field label="求职招聘类型">
            <Select aria-label="求职招聘类型" value={config.profile?.recruitment_type || ''} onChange={e => updateConfig('profile.recruitment_type', e.target.value)}>
              <option value="">未设置</option>
              <option value="campus">校招</option>
              <option value="experienced">社招</option>
              <option value="both">校招、社招均可</option>
            </Select>
          </Field>
        </div>
        {(['experience', 'degree', 'scale'] as const).map(key => {
          const labels = { experience: '工作经验', degree: '学历要求', scale: '公司规模' }
          const selected: string[] = Array.isArray(bossFilters[key]) ? bossFilters[key] : []
          return <Field key={key} label={labels[key]}>
            <div className="flex flex-wrap gap-1.5">
              {BOSS_FILTER_OPTIONS[key].map(option => <button
                key={option}
                type="button"
                onClick={() => updateBossFilter(search, key, option)}
                className={`rounded-full border px-2.5 py-1 text-xs font-bold ${selected.includes(option) ? 'border-primary bg-secondary text-primary' : 'border-card-border bg-card text-muted hover:border-primary/40'}`}
              >{option}</button>)}
            </div>
          </Field>
        })}
        <Field label="搜索城市">
          <CityMultiSelect
            options={cityOptions}
            value={bossEstimateCities}
            onChange={updateBossCities}
            message={cityMessage}
          />
        </Field>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="最大页数">
            <Input type="number" value={search.max_pages} onChange={event => updateBossSearch('max_pages', Number(event.target.value))} min={1} max={10} />
            {bossTheoreticalPages > 0 && (
              <p className={`mt-1 rounded-lg px-3 py-2 text-xs ${bossTheoreticalExceedsLimit ? 'bg-warning-soft font-bold text-warning' : 'bg-success-soft text-success'}`}>
                理论最多 {bossTheoreticalPages} 页（{bossEstimateKeywords.length} 个关键词 × {bossEstimateCities.length} 个城市 × {bossEstimateMaxPages} 页）。
                {bossTheoreticalExceedsLimit
                  ? ` 已超过每日 ${bossDailySearchLimit} 页上限，到达上限后会提示并停止 BOSS 当前轮。`
                  : ` 未超过每日 ${bossDailySearchLimit} 页上限。`}
              </p>
            )}
          </Field>
          <Field label="排序">
            <Select value={search.sort} onChange={event => updateBossSearch('sort', event.target.value)}>
              <option value="default">默认</option>
              <option value="newest">最新</option>
            </Select>
          </Field>
        </div>
      </div>
    )
  }

  return (
    <Card className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-card-border px-4 py-3">
        <div className="min-w-0 space-y-1">
          <h2 className="text-sm font-black text-foreground">{CONFIG_SECTIONS[activeSection]}</h2>
          {dirty && <p className="text-xs text-warning">有未保存的更改</p>}
          {message && (
            <p className={`break-words text-xs ${message.type === 'success' ? 'text-success' : 'text-danger'}`}>
              {message.text}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="ghost" size="sm" onClick={resetConfig}><RotateCcw className="w-3 h-3 mr-1" />重置</Button>
          <Button size="sm" onClick={saveConfig} disabled={saving || !dirty || !!windowError}><Save className="w-3 h-3 mr-1" />{saving ? '保存中...' : '保存'}</Button>
        </div>
      </div>
      <div ref={scrollContainer} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {windowError && (
          <p className="text-xs text-danger">
            发送时间窗口有误。请在<Link to={configSectionUrl('collection')} className="font-bold underline">反监测设置</Link>中修正后保存。
            {windowError}
          </p>
        )}

        {activeSection === 'profile' && (
          <div className="space-y-4">
            <ResumeUploadSection
              currentResumePath={config.profile?.resume_path || ''}
              updateConfig={updateConfig}
            />
          </div>
        )}

        {activeSection === 'search' && (
          <div className="space-y-6">
            <fieldset className="space-y-2">
              <legend className="text-sm font-bold text-foreground">采集平台</legend>
              <p className="text-xs text-muted">按勾选顺序采集，取消勾选后自动重新编号。</p>
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                {PLATFORM_IDS.map(platform => {
                  const rank = platformOrder.indexOf(platform) + 1
                  return (
                    <label key={platform} className="flex cursor-pointer items-center gap-2 rounded-xl border border-card-border bg-card px-3 py-2.5 text-xs font-semibold text-foreground hover:border-primary/40">
                      <input
                        type="checkbox"
                        checked={rank > 0}
                        onChange={event => setPlatformEnabled(platform, event.target.checked)}
                        aria-describedby={rank > 0 ? `platform-rank-${platform}` : undefined}
                        className="peer sr-only"
                      />
                      <span aria-hidden="true" className="grid h-5 w-5 shrink-0 place-items-center rounded border border-card-border bg-surface text-xs tabular-nums peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-primary/50">
                        {rank > 0 ? rank : ''}
                      </span>
                      {PLATFORM_LABELS[platform]}
                      {rank > 0 && <span id={`platform-rank-${platform}`} hidden>第 {rank} 个采集</span>}
                    </label>
                  )
                })}
              </div>
              <SwitchField label="采集后自动评分" checked={config.collection?.auto_score_default ?? false} onChange={value => updateConfig('collection.auto_score_default', value)} />
            </fieldset>

            <section aria-labelledby="boss-search-heading" className="space-y-4 rounded-2xl border border-card-border bg-surface p-4">
              <h3 id="boss-search-heading" className="text-sm font-bold text-foreground">岗位筛选</h3>
              {renderBossSearchFields()}
            </section>

            <section aria-labelledby="salary-settings-heading" className="space-y-4 rounded-2xl border border-card-border bg-surface p-4">
              <h3 id="salary-settings-heading" className="text-sm font-bold text-foreground">期望薪资范围（K）</h3>
              <div className="max-w-md space-y-2">
                <div className="grid grid-cols-2 gap-3">
                  {(['min', 'max'] as const).map(bound => (
                    <label key={bound} className="block min-w-0 space-y-1">
                      <span className="text-xs text-muted">{bound === 'min' ? '最低月薪' : '最高月薪'}</span>
                      <div className="relative">
                        <Input
                          type="number"
                          min={0}
                          max={200}
                          value={config.profile?.[`salary_${bound}`] ?? 0}
                          onChange={event => updateConfig(`profile.salary_${bound}`, Number(event.target.value))}
                          className="h-10 rounded-lg pr-9 font-semibold tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-xs text-muted">K</span>
                      </div>
                    </label>
                  ))}
                </div>
                <p className="text-xs text-muted">填 0 表示该边界不限。</p>
              </div>
              <SwitchField
                label="过滤面议/无法解析薪资"
                description="关闭后这类岗位会保留给 AI 综合判断。"
                checked={config.profile?.filter_unparsed_salary ?? true}
                onChange={value => updateConfig('profile.filter_unparsed_salary', value)}
              />
            </section>

            <section aria-labelledby="exclusion-settings-heading" className="space-y-4 rounded-2xl border border-card-border bg-surface p-4">
              <h3 id="exclusion-settings-heading" className="text-sm font-bold text-foreground">排除规则</h3>
              <Field label="排除关键词">
                <TagsInput value={config.profile?.deal_breakers || []} onChange={v => updateConfig('profile.deal_breakers', v)} placeholder="如：外包、996" />
              </Field>
              <Field label="JD 排除关键词">
                <TagsInput value={config.profile?.jd_deal_breakers || []} onChange={v => updateConfig('profile.jd_deal_breakers', v)} placeholder="如：需频繁出差、纯销售" />
                <p className="mt-1 text-xs text-muted">完整 JD 含这些词时会在 AI 评分前跳过。</p>
              </Field>
              <Field label="屏蔽公司">
                <TagsInput value={config.profile?.blocked_companies || []} onChange={v => updateConfig('profile.blocked_companies', v)} placeholder="输入公司名称或关键词" />
                <p className="mt-1 text-xs text-muted">公司名包含这些词时不采集，也不会进入 AI 评分。</p>
              </Field>
            </section>

            <section aria-labelledby="greeting-settings-heading" className="space-y-4 rounded-2xl border border-card-border bg-surface p-4">
              <h3 id="greeting-settings-heading" className="text-sm font-bold text-foreground">招呼语</h3>
              <SwitchField
                label="AI 生成招呼语"
                description="关闭后使用你填写的固定文案，发送仍需确认。"
                checked={config.profile?.ai_greeting_enabled ?? true}
                onChange={value => updateConfig('profile.ai_greeting_enabled', value)}
              />
              {(config.profile?.ai_greeting_enabled ?? true) === false && (
                <Field label="固定招呼语">
                  <textarea
                    aria-label="固定招呼语"
                    value={config.profile?.fixed_greeting || ''}
                    onChange={e => updateConfig('profile.fixed_greeting', e.target.value)}
                    placeholder="填写你希望使用的招呼语"
                    rows={3}
                    maxLength={300}
                    className="w-full resize-y rounded-md border border-card-border bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
                  />
                  <p className="mt-1 text-xs text-muted">保存后，新生成时原样使用，不调用 AI。已有文案保留，可逐条编辑。</p>
                </Field>
              )}
              {(config.profile?.ai_greeting_enabled ?? true) && <Field label="招呼语偏好">
                <textarea
                  value={config.profile?.greeting_preference || ''}
                  onChange={e => updateConfig('profile.greeting_preference', e.target.value)}
                  placeholder="例如：语气简洁；不要主动询问薪资；不要提能否出差"
                  rows={3}
                  maxLength={500}
                  className="w-full resize-y rounded-md border border-card-border bg-surface px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted focus:border-primary"
                />
                <p className="mt-1 text-xs text-muted">仅补充语气和内容偏好，不能覆盖真实简历与安全规则。</p>
              </Field>}
            </section>

            <section aria-label="城市低产切换" className="space-y-3 rounded-2xl border border-card-border bg-surface p-4">
              <SwitchField
                label="城市低产切换"
                checked={cityYieldPolicy.enabled}
                onChange={enabled => updateBossSearch('city_yield_policy', { ...cityYieldPolicy, enabled })}
              />
              <div className="grid gap-3 sm:grid-cols-3">
                {([
                  { key: 'warmup_minutes', label: '首次检查（分钟）', max: 60 },
                  { key: 'window_minutes', label: '检查间隔（分钟）', max: 30 },
                  { key: 'min_new_jobs', label: '窗口最低新增', max: 1000 },
                ] as const).map(({ key, label, max }) => (
                  <Field key={key} label={label}>
                    <Input
                      aria-label={label}
                      type="number"
                      min={1}
                      max={max}
                      value={cityYieldPolicy[key]}
                      onChange={event => updateBossSearch('city_yield_policy', { ...cityYieldPolicy, [key]: Number(event.target.value) })}
                    />
                  </Field>
                ))}
              </div>
            </section>
          </div>
        )}

        {activeSection === 'scoring' && (
          <div className="space-y-4">
            <Field label={`通过阈值: ${config.scoring?.threshold || 60}`}>
              <Slider value={config.scoring?.threshold || 60} onChange={v => updateConfig('scoring.threshold', v)} min={0} max={100} />
            </Field>
            <Field label="每轮最大候选数">
              <Input type="number" value={config.scoring?.max_candidates || 20} onChange={e => updateConfig('scoring.max_candidates', Number(e.target.value))} min={1} max={100} />
            </Field>
          </div>
        )}

        {activeSection === 'ai' && (
          <div className="space-y-4">
            <Field label="提供商">
              <Select
                value={config.ai?.service || (config.ai?.provider === 'openai_compatible' ? 'custom' : 'anthropic')}
                onChange={e => handleAiServiceChange(e.target.value as AiService)}
              >
                {Object.entries(AI_SERVICES).map(([value, preset]) => (
                  <option key={value} value={value}>{preset.label}</option>
                ))}
              </Select>
              <p className="mt-1 text-xs text-muted">
                BossHunter 会自动配置协议和服务地址；也可安全复用环境变量 {
                  AI_SERVICES[(config.ai?.service || (config.ai?.provider === 'openai_compatible' ? 'custom' : 'anthropic')) as AiService].keyEnv
                }，不会在前端显示其内容。
              </p>
            </Field>
            <Field label="模型名称">
              <div className="flex flex-wrap gap-2">
                <Input aria-label="模型名称" className="min-w-0 flex-1 basis-40" value={config.ai?.model || ''} onChange={e => {
                  updateConfig('ai.model', e.target.value)
                  setAiTest({ testing: false })
                }} placeholder="填写服务商当前支持的模型 ID" />
                <Button type="button" variant="secondary" disabled={modelList.loading} onClick={handleFetchModels}>
                  {modelList.loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                  {modelList.loading ? '获取中…' : '获取模型列表'}
                </Button>
              </div>
              {modelList.models.length > 0 && (
                <Select aria-label="可用模型" className="mt-2 pr-8 appearance-auto" value={modelList.models.includes(config.ai?.model) ? config.ai.model : ''} onChange={e => {
                  updateConfig('ai.model', e.target.value)
                  setAiTest({ testing: false })
                }}>
                  <option value="" disabled>请选择模型</option>
                  {modelList.models.map(model => <option key={model} value={model}>{model}</option>)}
                </Select>
              )}
              <p role="status" className={`mt-1 text-xs ${modelList.error ? 'text-danger' : 'text-muted'}`}>
                {modelList.message || '按当前 Base URL 和 API Key 获取，无需先保存配置。'}
              </p>
            </Field>
            <Field label="API Key">
              <Input type="password" value={config.ai?.api_key || ''} onChange={e => {
                updateConfig('ai.api_key', e.target.value)
                setAiTest({ testing: false })
              }} placeholder={config.ai?.api_key_masked || '也可通过环境变量设置'} />
              <p className="mt-1 text-xs text-muted">填写后优先生效；留空时才读取环境变量。</p>
            </Field>
            <Field label="Base URL">
              <Input value={config.ai?.base_url || ''} onChange={e => {
                updateConfig('ai.base_url', e.target.value)
                setAiTest({ testing: false })
              }} placeholder="留空使用默认" />
              <p className="mt-1 text-xs text-muted">填写后优先生效；留空时使用环境变量或服务商默认地址。</p>
            </Field>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Thinking 模式">
                <Select
                  value={config.ai?.thinking || 'auto'}
                  onChange={e => updateConfig('ai.thinking', e.target.value)}
                >
                  <option value="auto">自动兼容（推荐）</option>
                  <option value="disabled">强制关闭</option>
                  <option value="enabled">强制开启</option>
                  <option value="off">不发送参数</option>
                </Select>
                <p className="mt-1 text-xs text-muted">自动模式优先获取纯文本；接口不支持 thinking 参数时会安全回退。</p>
              </Field>
              <Field label="Thinking 预算 Token">
                <Input
                  type="number"
                  value={config.ai?.thinking_budget || 2048}
                  onChange={e => updateConfig('ai.thinking_budget', Number(e.target.value))}
                  min={1024}
                  max={32768}
                  disabled={(config.ai?.thinking || 'auto') !== 'enabled'}
                />
              </Field>
            </div>
            <Field label="AI 请求超时 (秒)">
              <Input
                type="number"
                value={config.ai?.timeout_seconds || 180}
                onChange={e => updateConfig('ai.timeout_seconds', Number(e.target.value))}
                min={5}
                max={600}
              />
            </Field>
            <Field label="AI 评分并发数">
              <Select
                value={String(config.ai?.scoring_concurrency || 1)}
                onChange={e => updateConfig('ai.scoring_concurrency', Number(e.target.value))}
              >
                {[1, 2, 3].map(value => <option key={value} value={value}>{value}</option>)}
              </Select>
              <p className="mt-1 text-xs text-muted">默认 1；提高并发会增加 API 限流风险。</p>
            </Field>
            <div className="rounded-lg border border-card-border bg-surface p-3">
              <SwitchField
                label="临界评分二次复核"
                description="默认关闭。开启后会增加 AI 调用次数。"
                checked={config.ai?.scoring_second_review ?? false}
                onChange={value => updateConfig('ai.scoring_second_review', value)}
              />
            </div>
            {(config.profile?.ai_greeting_enabled ?? true) && <div className="rounded-2xl border border-primary/20 bg-surface-muted p-4">
              <SwitchField
                label="招呼语质量提醒"
                description="可选检查一次，只提供建议，不拒绝或自动改写文案。默认关闭。"
                checked={config.ai?.greeting_style_suggestions ?? false}
                onChange={value => updateConfig('ai.greeting_style_suggestions', value)}
              />
            </div>}
            <div className="rounded-2xl border border-card-border bg-surface p-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-black text-foreground">AI 连接检测</div>
                  <p className="mt-1 text-xs text-muted">不会消耗对话 Token；检测已保存的 Key、Base URL 和服务可用性。</p>
                </div>
                <Button variant="secondary" size="sm" onClick={handleAiTest} disabled={aiTest.testing}>
                  {aiTest.testing ? '检测中...' : '测试连接'}
                </Button>
              </div>
              {aiTest.message && (
                <p className={`mt-2 rounded-lg px-3 py-2 text-xs ${
                  aiTest.ok ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'
                }`}>
                  {aiTest.message}
                </p>
              )}
            </div>
          </div>
        )}

        {activeSection === 'collection' && (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="BOSS 单日搜索页上限">
                <Input type="number" value={config.collection?.daily_search_page_limit ?? 60} onChange={e => updateConfig('collection.daily_search_page_limit', Number(e.target.value))} min={1} max={200} />
                {bossTheoreticalPages > 0 && (
                  <p className={`mt-1 text-xs ${bossTheoreticalExceedsLimit ? 'font-bold text-warning' : 'text-muted'}`}>
                    当前搜索组合理论最多 {bossTheoreticalPages} 页；{bossTheoreticalExceedsLimit ? `超过本上限 ${bossDailySearchLimit} 页，会在设置处和执行时提示。` : '未超过本上限。'}
                  </p>
                )}
              </Field>
              <Field label="BOSS 单日详情页尝试上限">
                <Input type="number" value={config.collection?.daily_detail_page_limit ?? 900} onChange={e => updateConfig('collection.daily_detail_page_limit', Number(e.target.value))} min={1} max={1000} />
                <p className="mt-1 text-xs text-muted">只计算打开岗位详情的尝试；列表中跳过的重复、过滤岗位不占用详情额度。详情访问也计入下方总上限。</p>
              </Field>
              <Field label="BOSS 连续页面失败停止阈值">
                <Input type="number" value={config.collection?.max_consecutive_page_failures ?? 3} onChange={e => updateConfig('collection.max_consecutive_page_failures', Number(e.target.value))} min={1} max={10} />
              </Field>
              <NumberRangeField
                label="BOSS 风险暂停范围（分钟）"
                minValue={config.collection?.risk_pause_min_minutes ?? 5}
                maxValue={config.collection?.risk_pause_max_minutes ?? 10}
                onMinChange={value => updateConfig('collection.risk_pause_min_minutes', value)}
                onMaxChange={value => updateConfig('collection.risk_pause_max_minutes', value)}
                min={1}
                max={60}
              />
              <Field label="BOSS 操作间隔倍率">
                <Input type="number" value={config.collection?.collection_delay_multiplier ?? 1.5} onChange={e => updateConfig('collection.collection_delay_multiplier', Number(e.target.value))} min={1} max={5} step={0.1} />
                <p className="mt-1 text-xs text-muted">同时作用于 BOSS 采集和监测的页面操作与每轮等待；数值越大，间隔越长。</p>
              </Field>
              <NumberRangeField
                label="BOSS 采集后投递冷却范围（分钟）"
                minValue={config.collection?.delivery_cooldown_min_minutes ?? 5}
                maxValue={config.collection?.delivery_cooldown_max_minutes ?? 15}
                onMinChange={value => updateConfig('collection.delivery_cooldown_min_minutes', value)}
                onMaxChange={value => updateConfig('collection.delivery_cooldown_max_minutes', value)}
                min={0}
                max={240}
              />
            </div>
            <p className="text-xs text-muted">完成 BOSS 采集后，每次会在设定区间内随机等待一次再投递；默认为 5–15 分钟，单独采集不受影响。</p>
            <Field label="BOSS 单日页面访问总上限">
              <Input type="number" value={config.safety?.daily_platform_page_limit ?? 1100} onChange={e => updateConfig('safety.daily_platform_page_limit', Number(e.target.value))} min={1} max={2000} />
              <p className="mt-1 text-xs text-muted">合计 BOSS 搜索页、详情页、自动投递和监测打开的页面；默认 1100 次，可容纳 60 次搜索与 900 次详情，另余 140 次供其他操作使用。其他平台不占用。</p>
            </Field>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="每日发送上限">
                <Input type="number" value={config.throttle?.daily_limit || 30} onChange={e => updateConfig('throttle.daily_limit', Number(e.target.value))} />
              </Field>
              <NumberRangeField
                label="发送间隔范围（秒）"
                minValue={config.throttle?.interval_min ?? 60}
                maxValue={config.throttle?.interval_max ?? 180}
                onMinChange={value => updateConfig('throttle.interval_min', value)}
                onMaxChange={value => updateConfig('throttle.interval_max', value)}
                min={10}
                max={600}
              />
            </div>
            <div className="grid items-end gap-4 md:grid-cols-2">
              <div className="flex h-9 items-center rounded-md border border-card-border bg-surface px-3">
                <SwitchField label="发送前模拟浏览" checked={config.throttle?.browse_before_greet ?? true} onChange={value => updateConfig('throttle.browse_before_greet', value)} />
              </div>
              <NumberRangeField
                label="模拟浏览时长范围（秒）"
                minValue={config.throttle?.browse_duration_min ?? 15}
                maxValue={config.throttle?.browse_duration_max ?? 30}
                onMinChange={value => updateConfig('throttle.browse_duration_min', value)}
                onMaxChange={value => updateConfig('throttle.browse_duration_max', value)}
                min={5}
                max={120}
                disabled={!(config.throttle?.browse_before_greet ?? true)}
              />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="发送时间窗口">
                <SendWindowsInput value={config.throttle?.send_windows ?? ['09:00-16:00']} onChange={v => updateConfig('throttle.send_windows', v)} />
                <p className="mt-1 text-xs text-muted">当天最后一个窗口结束时自动停止。</p>
              </Field>
              <Field label="随机休息概率">
                <Input type="number" value={config.throttle?.day_off_probability || 0.05} onChange={e => updateConfig('throttle.day_off_probability', Number(e.target.value))} step={0.01} min={0} max={1} />
              </Field>
            </div>
          </div>
        )}

        {activeSection === 'monitor' && (
          <div className="space-y-4">
            <Field label="检查间隔 (分钟)">
              <Input type="number" value={config.monitor?.interval || 30} onChange={e => updateConfig('monitor.interval', Number(e.target.value))} min={1} max={120} />
              <p className="mt-1 text-xs text-muted">单独监测会立即检查一次；后续轮询还会乘以 BOSS 操作间隔倍率。</p>
            </Field>
            <Field label="全流程首次监测冷却 (分钟)">
              <Input type="number" value={config.monitor?.initial_cooldown_minutes ?? 10} onChange={e => updateConfig('monitor.initial_cooldown_minutes', Number(e.target.value))} min={0} max={120} />
              <p className="mt-1 text-xs text-muted">仅运行全流程发送结束后生效；单独监测立即检查，停止任务可取消等待。</p>
            </Field>
            <Field label="聊天页 URL">
              <Input value={config.monitor?.chat_url || ''} onChange={e => updateConfig('monitor.chat_url', e.target.value)} />
            </Field>
            <Field label="每轮最多处理对话数">
              <Input type="number" value={config.monitor?.max_conversations_per_cycle ?? 5} onChange={e => updateConfig('monitor.max_conversations_per_cycle', Number(e.target.value))} min={1} max={20} />
            </Field>
            <Field label="连续页面失败停止阈值">
              <Input type="number" value={config.monitor?.max_consecutive_page_failures ?? 3} onChange={e => updateConfig('monitor.max_consecutive_page_failures', Number(e.target.value))} min={1} max={10} />
            </Field>
            <Field label="每轮最多发简历数">
              <Input type="number" value={config.monitor?.max_resume_sends_per_cycle || 5} onChange={e => updateConfig('monitor.max_resume_sends_per_cycle', Number(e.target.value))} min={1} />
            </Field>
            <div className="rounded-2xl border border-card-border bg-surface p-4">
              <SwitchField
                label="检测到 HR 问题时自动回复"
                description="默认关闭。关闭时只生成回复建议，需要你在“监测执行”中确认后发送。"
                checked={config.monitor?.auto_reply_hr_questions ?? false}
                onChange={value => updateConfig('monitor.auto_reply_hr_questions', value)}
              />
            </div>
          </div>
        )}

        {activeSection === 'follow_up' && (
          <div className="space-y-4">
            <SwitchField label="启用自动跟进" checked={config.follow_up?.enabled ?? false} onChange={value => updateConfig('follow_up.enabled', value)} />
            <Field label="跟进间隔 (小时)">
              <Input type="number" value={config.follow_up?.interval_hours || 48} onChange={e => updateConfig('follow_up.interval_hours', Number(e.target.value))} min={12} max={168} />
            </Field>
            <SwitchField label="跳过周末节假日" checked={config.follow_up?.skip_weekends ?? true} onChange={value => updateConfig('follow_up.skip_weekends', value)} />
          </div>
        )}

        {activeSection === 'dedup' && (
          <div className="space-y-4">
            <Field label="历史记录文件路径">
              <Input value={config.dedup?.history_file || ''} onChange={e => updateConfig('dedup.history_file', e.target.value)} />
            </Field>
          </div>
        )}
      </div>
    </Card>
  )
}

// Helper components
function SwitchField({ label, description, checked, onChange }: {
  label: string
  description?: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <div>
      <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
        {label}
        <Switch aria-label={label} checked={checked} onChange={onChange} />
      </label>
      {description && <p className="mt-1 text-xs leading-5 text-muted">{description}</p>}
    </div>
  )
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label className="block text-xs text-foreground">{label}</label>
        {hint && <span className="text-[11px] leading-4 text-muted">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

function NumberRangeField({
  label,
  minValue,
  maxValue,
  onMinChange,
  onMaxChange,
  min,
  max,
  step,
  disabled = false,
}: {
  label: string
  minValue: number
  maxValue: number
  onMinChange: (value: number) => void
  onMaxChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  disabled?: boolean
}) {
  const inputClassName = 'h-9 min-w-0 flex-1 bg-transparent px-2 text-center text-sm text-foreground outline-none disabled:cursor-not-allowed disabled:text-muted'

  return (
    <Field label={label}>
      <div className="flex h-9 items-center overflow-hidden rounded-md border border-card-border bg-card focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30">
        <span className="shrink-0 pl-3 text-[11px] text-muted">最少</span>
        <input
          aria-label={`${label}最少`}
          className={inputClassName}
          type="number"
          value={minValue}
          onChange={event => onMinChange(Number(event.target.value))}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
        />
        <span className="flex h-full shrink-0 items-center border-x border-card-border bg-surface px-3 text-xs font-bold text-muted">至</span>
        <span className="shrink-0 pl-3 text-[11px] text-muted">最多</span>
        <input
          aria-label={`${label}最多`}
          className={inputClassName}
          type="number"
          value={maxValue}
          onChange={event => onMaxChange(Number(event.target.value))}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
        />
      </div>
    </Field>
  )
}
