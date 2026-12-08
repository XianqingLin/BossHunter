export const CONFIG_SECTIONS = {
  profile: '个人信息',
  search: '搜索设置',
  scoring: '评分设置',
  ai: 'AI 设置',
  collection: '反监测设置',
  monitor: '监控设置',
  follow_up: '跟进设置',
  dedup: '去重设置',
} as const

export type ConfigSection = keyof typeof CONFIG_SECTIONS

export function configSectionUrl(section: ConfigSection) {
  return `/config?section=${section}`
}

export function getConfigSection(search: string): ConfigSection {
  const section = new URLSearchParams(search).get('section')
  if (section === 'throttle') return 'collection'
  return section && Object.prototype.hasOwnProperty.call(CONFIG_SECTIONS, section) ? section as ConfigSection : 'profile'
}
