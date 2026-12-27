import { GameError } from './errors'

export const CHITS_PER_CATEGORY = 4
export const CATEGORY_COUNT = 4
export const LABEL_MAX_LENGTH = 22
// Categories in a theme are worth 100, 200, 300 and 400 points in order.
export const CATEGORY_POINTS = [100, 200, 300, 400]

export const PRESET_THEMES = [
  { key: 'food', name: 'Food', categories: ['Pizza', 'Burger', 'Pasta', 'Dosa'] },
  { key: 'bollywood', name: 'Bollywood Actors', categories: ['Shah Rukh Khan', 'Salman Khan', 'Aamir Khan', 'Akshay Kumar'] },
  { key: 'cricketers', name: 'Cricketers', categories: ['Virat Kohli', 'Rohit Sharma', 'MS Dhoni', 'Hardik Pandya'] },
  { key: 'animals', name: 'Animals', categories: ['Lion', 'Tiger', 'Elephant', 'Horse'] },
  { key: 'movies', name: 'Movies', categories: ['Sholay', 'Lagaan', '3 Idiots', 'DDLJ'] },
  { key: 'cities', name: 'Cities', categories: ['Mumbai', 'Delhi', 'Jaipur', 'Goa'] },
  { key: 'fruits', name: 'Fruits', categories: ['Mango', 'Apple', 'Banana', 'Grapes'] },
]

export const DEFAULT_THEME_KEY = 'food'

export function resolveTheme({ themeKey, customCategories } = {}) {
  if (themeKey === 'custom') {
    if (!Array.isArray(customCategories) || customCategories.length !== CATEGORY_COUNT) {
      throw new GameError('INVALID_THEME', 'Enter four category names for your custom theme.')
    }
    const labels = customCategories.map((label) => (typeof label === 'string' ? label.trim().replace(/\s+/g, ' ') : ''))
    if (labels.some((label) => label.length < 1 || label.length > LABEL_MAX_LENGTH)) {
      throw new GameError('INVALID_THEME', `Every category name must be between 1 and ${LABEL_MAX_LENGTH} characters.`)
    }
    if (new Set(labels.map((label) => label.toLowerCase())).size !== CATEGORY_COUNT) {
      throw new GameError('INVALID_THEME', 'Each custom category must have a different name.')
    }
    return { key: 'custom', name: 'Custom Theme', categories: labels, isCustom: true }
  }

  const key = themeKey || DEFAULT_THEME_KEY
  const preset = PRESET_THEMES.find((theme) => theme.key === key)
  if (!preset) throw new GameError('INVALID_THEME', 'Choose one of the available themes.')
  return { key: preset.key, name: preset.name, categories: [...preset.categories], isCustom: false }
}
