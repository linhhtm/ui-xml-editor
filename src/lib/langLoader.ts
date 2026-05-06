// ── Lang strings loaded from conf/lang/langui_vnm.xml ────────────────────────

export type LangMap = Record<string, string>

export async function loadLangMap(resourceBasePath: string): Promise<LangMap> {
  const absPath = resourceBasePath + '\\conf\\lang\\langui_vnm.xml'
  try {
    const content = await window.electronAPI.readTextFile(absPath)
    if (!content) return {}
    return parseLangXml(content)
  } catch {
    return {}
  }
}

function parseLangXml(xml: string): LangMap {
  const doc = new DOMParser().parseFromString(xml, 'text/xml')
  if (doc.documentElement.tagName === 'parsererror') return {}

  const map: LangMap = {}
  const textNodes = doc.querySelectorAll('text')
  textNodes.forEach((el) => {
    const id = el.getAttribute('id') ?? ''
    const value = el.getAttribute('value') ?? ''
    if (id) map[id] = value
  })
  return map
}

/** Resolve a TEXT attribute value.
 *  - If it starts with '#', strip the '#' and look up in langMap.
 *    Falls back to the key (without '#') if not found.
 *  - Otherwise return the raw value.
 */
export function resolveText(raw: string, langMap: LangMap): string {
  if (!raw.startsWith('#')) return raw
  const key = raw.slice(1)
  return langMap[key] ?? key
}
