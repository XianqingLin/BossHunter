import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Sidebar } from '@/components/layout/Sidebar'
import ConfigPage from './ConfigPage'

function renderConfig(entry = '/config') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Sidebar pendingReplies={0} />
      <Routes><Route path="/config" element={<ConfigPage />} /></Routes>
    </MemoryRouter>,
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('blocks invalid windows, saves multiple periods and reloads their exact times', async () => {
  let saved: Record<string, any> = { throttle: { send_windows: ['09:00-12:00'] } }
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    let body: unknown = {}
    if (String(input) === '/api/config') {
      if (init?.method === 'POST') { saved = JSON.parse(String(init.body)); body = { success: true } }
      else body = saved
    }
    if (String(input).startsWith('/api/cities')) body = { cities: [] }
    return new Response(JSON.stringify(body), { status: 200 })
  })
  vi.stubGlobal('fetch', fetchMock)
  const view = renderConfig('/config?section=throttle')
  await screen.findByRole('heading', { name: '反监测设置' })
  fireEvent.click(screen.getByRole('button', { name: '添加时间段' }))
  expect((screen.getByRole('button', { name: '保存' }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('时间段 2 开始时间'), { target: { value: '11:00' } })
  fireEvent.change(screen.getByLabelText('时间段 2 结束时间'), { target: { value: '16:00' } })
  expect(screen.getByRole('alert').textContent).toContain('重叠')
  expect((screen.getByRole('button', { name: '保存' }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('时间段 2 开始时间'), { target: { value: '14:00' } })
  fireEvent.change(screen.getByLabelText('时间段 1 结束时间'), { target: { value: '11:30' } })
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  await screen.findByText('配置已保存')
  expect(saved.throttle.send_windows).toEqual(['09:00-11:30', '14:00-16:00'])
  expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1)
  view.unmount()
  renderConfig('/config?section=collection')
  expect((await screen.findByLabelText('时间段 1 结束时间') as HTMLInputElement).value).toBe('11:30')
  expect((screen.getByLabelText('时间段 2 开始时间') as HTMLInputElement).value).toBe('14:00')
  fireEvent.click(screen.getByRole('button', { name: '删除时间段 2' }))
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  await screen.findByText('配置已保存')
  expect(saved.throttle.send_windows).toEqual(['09:00-11:30'])
})

it('saves fixed greeting mode and restores it when the settings page is reopened', async () => {
  let saved: Record<string, any> = { profile: { greeting_preference: '不要问问题' } }
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    let body: unknown = {}
    if (url === '/api/config') {
      if (init?.method === 'POST') {
        saved = JSON.parse(String(init.body))
        body = { success: true }
      } else body = saved
    }
    if (url.startsWith('/api/cities')) body = { cities: [] }
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
  vi.stubGlobal('fetch', fetchMock)
  const page = renderConfig('/config?section=search')
  const toggle = await screen.findByRole('switch', { name: 'AI 生成招呼语' })
  expect(toggle.getAttribute('aria-checked')).toBe('true')
  fireEvent.click(toggle)
  const fixed = '您好，我做过品牌内容，也独立运营过账号。想了解这个岗位。'
  fireEvent.change(screen.getByRole('textbox', { name: '固定招呼语' }), { target: { value: fixed } })
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  await waitFor(() => expect(saved.profile.ai_greeting_enabled).toBe(false))
  await screen.findByText('配置已保存')
  expect(saved.profile.fixed_greeting).toBe(fixed)
  expect(saved.profile.greeting_preference).toBe('不要问问题')
  page.unmount()
  renderConfig('/config?section=search')
  expect((await screen.findByRole('textbox', { name: '固定招呼语' }) as HTMLTextAreaElement).value).toBe(fixed)
  fireEvent.click(screen.getByRole('switch', { name: 'AI 生成招呼语' }))
  expect(screen.queryByRole('textbox', { name: '固定招呼语' })).toBeNull()
  fireEvent.click(screen.getByRole('switch', { name: 'AI 生成招呼语' }))
  expect((screen.getByRole('textbox', { name: '固定招呼语' }) as HTMLTextAreaElement).value).toBe(fixed)
})

it('places city yield at the bottom and saves the independent salary toggle', async () => {
  let saved: Record<string, any> = { profile: { filter_unparsed_salary: true } }
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    let body: unknown = {}
    if (url === '/api/config') {
      if (init?.method === 'POST') { saved = JSON.parse(String(init.body)); body = { success: true } }
      else body = saved
    }
    if (url.startsWith('/api/cities')) body = { cities: [] }
    return new Response(JSON.stringify(body), { status: 200 })
  }))
  renderConfig()
  expect(await screen.findByRole('heading', { name: '个人信息' })).toBeDefined()
  expect(screen.queryByText('最高学历')).toBeNull()
  expect(screen.queryByRole('combobox', { name: '求职招聘类型' })).toBeNull()
  expect(screen.queryByRole('switch', { name: 'AI 生成招呼语' })).toBeNull()
  expect(screen.queryByRole('switch', { name: '接受实习/管培岗位' })).toBeNull()
  fireEvent.click(screen.getByRole('link', { name: '搜索设置' }))
  expect(screen.getByRole('combobox', { name: '求职招聘类型' })).toBeDefined()
  expect(screen.queryByRole('switch', { name: '接受实习/管培岗位' })).toBeNull()
  const cityYieldSection = screen.getByRole('region', { name: '城市低产切换' })
  expect(cityYieldSection.parentElement?.lastElementChild).toBe(cityYieldSection)
  const cityYield = screen.getByRole('switch', { name: '城市低产切换' })
  expect(cityYield.closest('label')?.textContent).toBe('城市低产切换')
  fireEvent.click(cityYield)
  fireEvent.change(screen.getByRole('spinbutton', { name: '检查间隔（分钟）' }), { target: { value: '4' } })
  expect(cityYield.getAttribute('aria-checked')).toBe('false')
  const filter = screen.getByRole('switch', { name: '过滤面议/无法解析薪资' })
  expect(filter.getAttribute('aria-checked')).toBe('true')
  expect(filter.closest('label')?.textContent).toBe('过滤面议/无法解析薪资')
  fireEvent.click(filter)
  expect(filter.getAttribute('aria-checked')).toBe('false')
  fireEvent.click(screen.getByRole('link', { name: 'AI 设置' }))
  expect(screen.getByRole('link', { name: 'AI 设置' }).getAttribute('aria-current')).toBe('page')
  expect(screen.queryByRole('heading', { name: '搜索设置' })).toBeNull()
  expect(screen.getByRole('switch', { name: '招呼语质量提醒' }).getAttribute('aria-checked')).toBe('false')
  expect(screen.queryByText('自动采用优化版')).toBeNull()
  expect(screen.getByText('有未保存的更改')).toBeDefined()
  fireEvent.click(screen.getByRole('link', { name: '搜索设置' }))
  expect(screen.queryByRole('heading', { name: 'AI 设置' })).toBeNull()
  expect(screen.getByRole('switch', { name: '过滤面议/无法解析薪资' }).getAttribute('aria-checked')).toBe('false')
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  await screen.findByText('配置已保存')
  expect(saved.profile.filter_unparsed_salary).toBe(false)
  expect(saved.platforms.boss.search.city_yield_policy).toEqual({
    enabled: false, warmup_minutes: 10, window_minutes: 4, min_new_jobs: 5,
  })
})

it('keeps only the BOSS search fields when other platforms are selected', async () => {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    const body = url === '/api/config'
      ? { platforms: { boss: { enabled: false }, zhilian: { enabled: true, search: {} } } }
      : url.startsWith('/api/cities') ? { cities: [] } : {}
    return new Response(JSON.stringify(body), { status: 200 })
  }))
  renderConfig('/config?section=search')

  expect(await screen.findByRole('checkbox', { name: '智联招聘', checked: true })).toBeDefined()
  fireEvent.click(screen.getByRole('checkbox', { name: '前程无忧' }))
  fireEvent.click(screen.getByRole('checkbox', { name: '猎聘' }))
  for (const name of ['智联招聘', '前程无忧', '猎聘']) {
    expect(screen.getByRole('checkbox', { name, checked: true })).toBeDefined()
    expect(screen.queryByRole('heading', { name })).toBeNull()
  }
  expect(screen.getAllByPlaceholderText('如：人力、产品运营')).toHaveLength(1)
})

it('keeps BOSS search controls mounted when its selection changes', async () => {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    const body = url === '/api/config'
      ? { platforms: Object.fromEntries(['boss', 'zhilian', '51job', 'liepin'].map(platform => [platform, { enabled: false }])) }
      : url.startsWith('/api/cities') ? { cities: [] } : {}
    return new Response(JSON.stringify(body), { status: 200 })
  }))
  renderConfig('/config?section=search')

  const bossSwitch = await screen.findByRole('checkbox', { name: 'BOSS 直聘', checked: false })
  const cityInput = screen.getByRole('searchbox', { name: '搜索城市' })
  fireEvent.click(bossSwitch)
  expect(screen.getByRole('searchbox', { name: '搜索城市' })).toBe(cityInput)
  fireEvent.click(bossSwitch)
  expect(screen.getByRole('checkbox', { name: 'BOSS 直聘', checked: false })).toBeDefined()
  expect(screen.getByRole('searchbox', { name: '搜索城市' })).toBe(cityInput)
})

it('shows all cities in letter groups and only searches city names', async () => {
  const cities = [
    { name: '深圳', code: '101280600', first_char: 's' },
    ...Array.from({ length: 80 }, (_, index) => ({ name: `测试城市${index}`, code: String(index), first_char: 'C' })),
    { name: '北京', code: '101010100', first_char: 'B' },
    { name: '安庆', code: '101220601', first_char: 'A' },
  ]
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    const body = url === '/api/config' ? { search: { cities: ['北京'] } } : url === '/api/cities' ? { ok: true, cities } : {}
    return new Response(JSON.stringify(body), { status: 200 })
  }))
  renderConfig('/config?section=search')
  const searchbox = await screen.findByRole('searchbox', { name: '搜索城市' })
  const wrapper = searchbox.parentElement
  expect(screen.getByRole('button', { name: '移除北京' }).parentElement).toBe(wrapper)
  expect(screen.queryByRole('checkbox', { name: '深圳' })).toBeNull()

  fireEvent.click(searchbox)
  const dropdown = document.getElementById(searchbox.getAttribute('aria-controls') ?? '')
  expect(Array.from(dropdown?.querySelectorAll('h4') ?? [], heading => heading.textContent)).toEqual(['A', 'B', 'C', 'S'])
  expect(dropdown?.querySelectorAll('input[type="checkbox"]')).toHaveLength(cities.length)
  expect(screen.queryByText('101280600')).toBeNull()
  fireEvent.change(searchbox, { target: { value: '101280600' } })
  expect(screen.queryByRole('checkbox', { name: '深圳' })).toBeNull()

  fireEvent.change(searchbox, { target: { value: '深' } })
  fireEvent.click(screen.getByRole('checkbox', { name: '深圳' }))
  expect(screen.getByRole('button', { name: '移除深圳' }).parentElement).toBe(wrapper)
  fireEvent.keyDown(searchbox, { key: 'Escape' })
  expect(screen.queryByRole('checkbox', { name: '深圳' })).toBeNull()
})

it('numbers platforms in selection order and restores the saved order and salary bounds', async () => {
  let saved: Record<string, any> = {
    collection: { default_order: ['51job', 'boss'] },
    platforms: { '51job': { enabled: true }, boss: { enabled: true } },
    profile: { salary_min: 10, salary_max: 20, salary_ceil_ratio: 1.8 },
  }
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    let body: unknown = url.startsWith('/api/cities') ? { cities: [] } : {}
    if (url === '/api/config') {
      if (init?.method === 'POST') {
        saved = JSON.parse(String(init.body))
        body = { success: true }
      } else body = saved
    }
    return new Response(JSON.stringify(body), { status: 200 })
  }))

  const page = renderConfig('/config?section=search')
  expect(await screen.findByRole('checkbox', { name: '前程无忧', description: '第 1 个采集' })).toBeDefined()
  expect(screen.getByRole('checkbox', { name: 'BOSS 直聘', description: '第 2 个采集' })).toBeDefined()
  expect(screen.queryByText('默认执行顺序')).toBeNull()
  expect(screen.queryByText(/薪资上限放宽倍数/)).toBeNull()
  fireEvent.click(screen.getByRole('checkbox', { name: '猎聘' }))
  expect(screen.getByRole('checkbox', { name: '猎聘', description: '第 3 个采集' })).toBeDefined()
  fireEvent.click(screen.getByRole('checkbox', { name: '前程无忧' }))
  expect(screen.getByRole('checkbox', { name: 'BOSS 直聘', description: '第 1 个采集' })).toBeDefined()
  fireEvent.click(screen.getByRole('checkbox', { name: '前程无忧' }))
  expect(screen.getByRole('checkbox', { name: '前程无忧', description: '第 3 个采集' })).toBeDefined()
  fireEvent.change(screen.getByRole('spinbutton', { name: '最低月薪' }), { target: { value: '12' } })
  fireEvent.change(screen.getByRole('spinbutton', { name: '最高月薪' }), { target: { value: '30' } })
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  await screen.findByText('配置已保存')
  expect(saved.collection.default_order).toEqual(['boss', 'liepin', '51job'])
  expect(saved.profile).toMatchObject({ salary_min: 12, salary_max: 30, salary_ceil_ratio: 1.8 })
  page.unmount()

  renderConfig('/config?section=search')
  expect(await screen.findByRole('checkbox', { name: '猎聘', description: '第 2 个采集' })).toBeDefined()
  expect((screen.getByRole('spinbutton', { name: '最高月薪' }) as HTMLInputElement).value).toBe('30')
  for (const name of ['BOSS 直聘', '猎聘', '前程无忧']) {
    fireEvent.click(screen.getByRole('checkbox', { name }))
  }
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  await screen.findByText('配置已保存')
  expect(saved.collection.default_order).toEqual([])
})
