import { UiNode, generateId } from '../types/UiNode'

// ── DOM → UiNode ──────────────────────────────────────────────────────────────

function domToNode(el: Element, commented: boolean): UiNode {
  const attrs: Record<string, string> = {}
  for (let i = 0; i < el.attributes.length; i++) {
    const a = el.attributes[i]
    attrs[a.name] = a.value
  }

  const children: UiNode[] = []
  el.childNodes.forEach((child) => {
    if (child.nodeType === Node.ELEMENT_NODE) {
      children.push(domToNode(child as Element, commented))
    } else if (child.nodeType === Node.COMMENT_NODE) {
      const text = (child as Comment).data
      children.push(...parseCommentBlock(text))
    }
  })

  return { id: generateId(), tagName: el.tagName, attrs, children, commented }
}

/** Parse the text content of a <!-- --> block into UiNode(s). */
function parseCommentBlock(text: string): UiNode[] {
  const trimmed = text.trim()
  if (!trimmed) return []
  try {
    const doc = new DOMParser().parseFromString(`<root>${trimmed}</root>`, 'text/xml')
    if (doc.documentElement.tagName === 'parsererror') return []
    const nodes: UiNode[] = []
    doc.documentElement.childNodes.forEach((child) => {
      if (child.nodeType === Node.ELEMENT_NODE) {
        nodes.push(domToNode(child as Element, true))
      }
    })
    return nodes
  } catch {
    return []
  }
}

// ── Public parse ──────────────────────────────────────────────────────────────

export interface ParseResult {
  rootNode: UiNode
  confAttrs: Record<string, string>
}

export function parseXml(xmlText: string): ParseResult {
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml')
  const conf = doc.documentElement

  if (conf.tagName === 'parsererror') {
    throw new Error('Invalid XML: ' + conf.textContent?.slice(0, 200))
  }

  const confAttrs: Record<string, string> = {}
  for (let i = 0; i < conf.attributes.length; i++) {
    const a = conf.attributes[i]
    confAttrs[a.name] = a.value
  }

  let rootNode: UiNode | null = null
  conf.childNodes.forEach((child) => {
    if (!rootNode && child.nodeType === Node.ELEMENT_NODE) {
      rootNode = domToNode(child as Element, false)
    }
  })

  if (!rootNode) throw new Error('No root KmUiNode found in XML')
  return { rootNode, confAttrs }
}

// ── Serialize back to XML ─────────────────────────────────────────────────────

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Serialize a node and its children as plain XML (no comment wrapping). */
function serializeInner(node: UiNode, indent: string): string {
  const attrStr = Object.entries(node.attrs)
    .map(([k, v]) => `${k}="${esc(v)}"`)
    .join(' ')
  const tag = node.tagName
  const prefix = attrStr ? ` ${attrStr}` : ''

  if (node.children.length === 0) {
    return `${indent}<${tag}${prefix} />`
  }

  const ci = indent + '    '
  const childXml = node.children.map((c) => serializeInner(c, ci)).join('\n')
  return `${indent}<${tag}${prefix}>\n${childXml}\n${indent}</${tag}>`
}

/** Serialize a node, wrapping commented children in <!-- -->. */
function serializeNode(node: UiNode, indent: string): string {
  if (node.commented) {
    const attrStr = Object.entries(node.attrs)
      .map(([k, v]) => `${k}="${esc(v)}"`)
      .join(' ')
    const tag = node.tagName
    const prefix = attrStr ? ` ${attrStr}` : ''
    const ci = indent + '    '

    if (node.children.length === 0) {
      return `${indent}<!-- <${tag}${prefix} /> -->`
    }
    const childXml = node.children.map((c) => serializeInner(c, ci)).join('\n')
    return `${indent}<!-- <${tag}${prefix}>\n${childXml}\n${indent}</${tag}> -->`
  }

  const attrStr = Object.entries(node.attrs)
    .map(([k, v]) => `${k}="${esc(v)}"`)
    .join(' ')
  const tag = node.tagName
  const prefix = attrStr ? ` ${attrStr}` : ''

  if (node.children.length === 0) {
    return `${indent}<${tag}${prefix} />`
  }

  const ci = indent + '    '
  const childXml = node.children.map((c) => serializeNode(c, ci)).join('\n')
  return `${indent}<${tag}${prefix}>\n${childXml}\n${indent}</${tag}>`
}

export function serializeXml(
  rootNode: UiNode,
  confAttrs: Record<string, string>
): string {
  const confAttrStr = Object.entries(confAttrs)
    .map(([k, v]) => `${k}="${esc(v)}"`)
    .join(' ')
  const nodeXml = serializeNode(rootNode, '    ')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>\n<UiInfoConf ${confAttrStr}>\n${nodeXml}\n</UiInfoConf>`
}
