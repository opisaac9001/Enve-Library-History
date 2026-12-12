import { AUDIO_FORMAT_LIST, type GroupRule, type SortSpec } from '@bookorbit/types'

export type MagicShelfPreset = {
  key: string
  name: string
  description: string
  icon: string
  filter: GroupRule
  defaultSort: SortSpec[]
}

export const MAGIC_SHELF_PRESETS: readonly MagicShelfPreset[] = [
  {
    key: 'up-next',
    name: 'Up next in series',
    description: 'The next unread book of every series you are working through.',
    icon: 'Sparkles',
    filter: { type: 'group', join: 'AND', rules: [{ type: 'rule', field: 'seriesStatus', operator: 'isUpNext' }] },
    defaultSort: [
      { field: 'series', dir: 'asc' },
      { field: 'seriesIndex', dir: 'asc' },
    ],
  },
  {
    key: 'in-progress',
    name: 'In progress',
    description: 'Everything you have started but not finished, freshest first.',
    icon: 'BookOpen',
    filter: { type: 'group', join: 'AND', rules: [{ type: 'rule', field: 'readProgress', operator: 'isInProgress' }] },
    defaultSort: [{ field: 'lastReadAt', dir: 'desc' }],
  },
  {
    key: 'unread-audiobooks',
    name: 'Unread audiobooks',
    description: 'Audiobooks you have not started yet.',
    icon: 'Headphones',
    filter: {
      type: 'group',
      join: 'AND',
      rules: [
        { type: 'rule', field: 'format', operator: 'includesAny', value: [...AUDIO_FORMAT_LIST] },
        { type: 'rule', field: 'readProgress', operator: 'isUnread' },
      ],
    },
    defaultSort: [{ field: 'addedAt', dir: 'desc' }],
  },
  {
    key: 'new-unread',
    name: 'New and unread',
    description: 'Unread books added in the last 30 days.',
    icon: 'Clock',
    filter: {
      type: 'group',
      join: 'AND',
      rules: [
        { type: 'rule', field: 'addedAt', operator: 'withinLast', value: 30 },
        { type: 'rule', field: 'readProgress', operator: 'isUnread' },
      ],
    },
    defaultSort: [{ field: 'addedAt', dir: 'desc' }],
  },
]
