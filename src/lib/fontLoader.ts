// ── Font definitions loaded from conf/vnm/font.xml ───────────────────────────

export interface FontDef {
  name: string        // <Font Name="...">
  fileName: string    // File_Name attribute
  fontSize: number    // Font_Size attribute
}

export type FontDefMap = Record<string, FontDef>

export async function loadFontDefs(resourceBasePath: string): Promise<FontDefMap> {
  const absPath = resourceBasePath + '\\conf\\vnm\\font.xml'
  try {
    const content = await window.electronAPI.readTextFile(absPath)
    if (!content) return {}
    return parseFontXml(content)
  } catch {
    return {}
  }
}

function parseFontXml(xml: string): FontDefMap {
  const doc = new DOMParser().parseFromString(xml, 'text/xml')
  if (doc.documentElement.tagName === 'parsererror') return {}

  const map: FontDefMap = {}
  const fontNodes = doc.querySelectorAll('Font_Def > Font')
  fontNodes.forEach((el) => {
    const name = el.getAttribute('Name') ?? ''
    const fileName = el.getAttribute('File_Name') ?? ''
    const fontSize = parseInt(el.getAttribute('Font_Size') ?? '15', 10)
    if (name) {
      map[name] = { name, fileName, fontSize }
    }
  })
  return map
}
