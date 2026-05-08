import { UiNode, generateId } from '../types/UiNode'

// ── Template types ─────────────────────────────────────────────────────────

export interface NodeTemplate {
  id: string
  tagName: string
  label: string
  category: string
  defaultAttrs: Record<string, string>
  defaultChildren?: ChildTemplate[]
}

interface ChildTemplate {
  tagName: string
  attrs: Record<string, string>
  children?: ChildTemplate[]
}

// ── Build UiNode from template ─────────────────────────────────────────────

function buildChildren(templates?: ChildTemplate[]): UiNode[] {
  if (!templates) return []
  return templates.map((c) => ({
    id: generateId(),
    tagName: c.tagName,
    attrs: c.attrs,
    children: buildChildren(c.children),
    commented: false,
  }))
}

export function buildNodeFromTemplate(t: NodeTemplate, x = 0, y = 0): UiNode {
  const hasPos = 'X' in t.defaultAttrs
  const nameHint = t.tagName.replace('KmUi', '').replace('Km', '')
  return {
    id: generateId(),
    tagName: t.tagName,
    attrs: {
      Name: 'New' + nameHint,
      ...t.defaultAttrs,
      ...(hasPos ? { X: String(x), Y: String(y) } : {}),
    },
    children: buildChildren(t.defaultChildren),
    commented: false,
  }
}

// ── Template catalog ───────────────────────────────────────────────────────

const TEMPLATES: NodeTemplate[] = [
  // ── Container
  {
    id: 'node', tagName: 'KmUiNode', label: 'Node', category: 'Container',
    defaultAttrs: { X: '0', Y: '0', W: '100', H: '100' },
  },

  // ── Text
  {
    id: 'label', tagName: 'KmUiLabel', label: 'Label', category: 'Text',
    defaultAttrs: { X: '0', Y: '0', W: '100', H: '18', ALIGN: 'Left' },
    defaultChildren: [
      { tagName: 'Font', attrs: { Name: 'Font', COLOR: '#f8eca0', FONT_EFFECT: '0' } },
    ],
  },
  {
    id: 'richlabel', tagName: 'KmUiRichLabel', label: 'RichLabel', category: 'Text',
    defaultAttrs: { X: '0', Y: '0', W: '100', H: '80', LINE_INTERVAL: '2' },
    defaultChildren: [
      { tagName: 'Font', attrs: { Name: 'Font',      COLOR: '#f8eca0', FONT_EFFECT: '0' } },
      { tagName: 'Font', attrs: { Name: 'HoverFont', COLOR: '#f8f060', FONT_EFFECT: '0' } },
    ],
  },
  {
    id: 'scrolllabel', tagName: 'KmUiScrollLabel', label: 'ScrollLabel', category: 'Text',
    defaultAttrs: { X: '0', Y: '0', W: '200', H: '22', ALIGN: 'Left', SCROLL_TYPE: '1', MOVE_SPEED: '2', REPEAT_TIMES: '1' },
  },

  // ── Input
  {
    id: 'button', tagName: 'KmUiButton', label: 'Button', category: 'Input',
    defaultAttrs: { X: '0', Y: '0', W: '32', H: '32' },
  },
  {
    id: 'buttontext', tagName: 'KmUiButton', label: 'Btn+Text', category: 'Input',
    defaultAttrs: { X: '0', Y: '0', W: '80', H: '22', TEXT: '#label' },
    defaultChildren: [
      { tagName: 'Font', attrs: { Name: 'Font',      COLOR: '#f8f060', FONT_EFFECT: '0' } },
      { tagName: 'Font', attrs: { Name: 'HoverFont', FONT_EFFECT: '0' } },
    ],
  },
  {
    id: 'check', tagName: 'KmUiCheck', label: 'Check', category: 'Input',
    defaultAttrs: { X: '0', Y: '0', W: '120', H: '18', CHECK: 'FALSE' },
    defaultChildren: [
      { tagName: 'Font', attrs: { Name: 'Font', COLOR: '#f8eca0', FONT_EFFECT: '0' } },
    ],
  },
  {
    id: 'editbox', tagName: 'KmUiEditBox', label: 'EditBox', category: 'Input',
    defaultAttrs: { X: '0', Y: '0', W: '100', H: '18', EDITMODE: 'TRUE', MAX_LENGTH: '32', MULTILINE: 'FALSE' },
    defaultChildren: [
      { tagName: 'Font', attrs: { Name: 'Font',      COLOR: '#f8eca0', FONT_EFFECT: '0' } },
      { tagName: 'Font', attrs: { Name: 'HoverFont', COLOR: '#f8eca0', FONT_EFFECT: '0' } },
    ],
  },
  {
    id: 'richedit', tagName: 'KmUiRichEdit', label: 'RichEdit', category: 'Input',
    defaultAttrs: { X: '0', Y: '0', W: '100', H: '18' },
  },

  // ── Image
  {
    id: 'image', tagName: 'KmUiImage', label: 'Image', category: 'Image',
    defaultAttrs: { X: '0', Y: '0', W: '64', H: '64', SPEED: '0', BEGIN: 'FALSE' },
  },
  {
    id: 'blood', tagName: 'KmUiBlood', label: 'Blood', category: 'Image',
    defaultAttrs: { X: '0', Y: '0', W: '100', H: '10' },
  },
  {
    id: 'process', tagName: 'KmUiProcess', label: 'Process', category: 'Image',
    defaultAttrs: { X: '0', Y: '0', W: '100', H: '12', VALUE: '100' },
    defaultChildren: [
      { tagName: 'Font', attrs: { Name: 'Font', COLOR: '#b0b488', FONT_EFFECT: '0' } },
    ],
  },
  {
    id: 'hovereffect', tagName: 'KmUiHoverEffect', label: 'HoverFX', category: 'Image',
    defaultAttrs: { X: '0', Y: '0', W: '64', H: '64', PAUSE_FRAME: '0' },
  },
  {
    id: 'fleximg', tagName: 'KmUiFlexibleImage', label: 'FlexImg', category: 'Image',
    defaultAttrs: { X: '0', Y: '0', W: '100', H: '100', HAS_ARROW: 'FALSE' },
    defaultChildren: [
      {
        tagName: 'KmUiNode', attrs: { Name: 'ImgNode' }, children: [
          { tagName: 'FlexibleImageNode', attrs: { Name: 'TopLeft',     IMG_INDEX: '0', W: '12', H: '12', IMG_PATH: '' } },
          { tagName: 'FlexibleImageNode', attrs: { Name: 'Top',         IMG_INDEX: '1', W: '12', H: '12', IMG_PATH: '' } },
          { tagName: 'FlexibleImageNode', attrs: { Name: 'TopRight',    IMG_INDEX: '2', W: '12', H: '12', IMG_PATH: '' } },
          { tagName: 'FlexibleImageNode', attrs: { Name: 'Left',        IMG_INDEX: '3', W: '12', H: '12', IMG_PATH: '' } },
          { tagName: 'FlexibleImageNode', attrs: { Name: 'Middle',      IMG_INDEX: '4', W: '12', H: '12', IMG_PATH: '' } },
          { tagName: 'FlexibleImageNode', attrs: { Name: 'Right',       IMG_INDEX: '5', W: '12', H: '12', IMG_PATH: '' } },
          { tagName: 'FlexibleImageNode', attrs: { Name: 'BottomLeft',  IMG_INDEX: '6', W: '12', H: '12', IMG_PATH: '' } },
          { tagName: 'FlexibleImageNode', attrs: { Name: 'Bottom',      IMG_INDEX: '7', W: '12', H: '12', IMG_PATH: '' } },
          { tagName: 'FlexibleImageNode', attrs: { Name: 'BottomRight', IMG_INDEX: '8', W: '12', H: '12', IMG_PATH: '' } },
        ],
      },
    ],
  },

  // ── Compound
  {
    id: 'scrollbar', tagName: 'KmUiScrollBar', label: 'ScrollBar', category: 'Compound',
    defaultAttrs: { X: '0', Y: '0', W: '18', H: '100' },
    defaultChildren: [
      { tagName: 'KmUiButton', attrs: { Name: 'UpButton',    X: '1', Y: '0',  W: '16', H: '16' } },
      { tagName: 'KmUiButton', attrs: { Name: 'DownButton',  X: '1', Y: '66', W: '16', H: '16' } },
      { tagName: 'KmUiButton', attrs: { Name: 'SlideButton', X: '1', Y: '16', W: '14', H: '36' } },
    ],
  },
  {
    id: 'tab', tagName: 'KmUiTab', label: 'Tab', category: 'Compound',
    defaultAttrs: { X: '0', Y: '0', W: '200', H: '24', ALIGN: 'Left' },
    defaultChildren: [
      { tagName: 'Font', attrs: { Name: 'Font',      COLOR: '#f8eca0', FONT_EFFECT: '0' } },
      { tagName: 'Font', attrs: { Name: 'HoverFont', COLOR: '#f8f060', FONT_EFFECT: '0' } },
      { tagName: 'KmUiButton', attrs: { Name: 'TabButton', X: '0', Y: '0', W: '60', H: '24' } },
      { tagName: 'TabParameters', attrs: { Name: 'TabParameters', TAB_COUNT: '2', TAB_INDEX: '0', TABTEXT_0: '#tab0', TABTEXT_1: '#tab1' } },
    ],
  },
  {
    id: 'combobox', tagName: 'KmUiComboBox', label: 'ComboBox', category: 'Compound',
    defaultAttrs: { X: '0', Y: '0', W: '100', H: '21' },
    defaultChildren: [
      { tagName: 'KmUiButton', attrs: { Name: 'ComboBoxButton', X: '82', Y: '2', W: '16', H: '16' } },
      { tagName: 'KmUiLabel',  attrs: { Name: 'ComboBoxLabel',  X: '0',  Y: '3', W: '82', H: '16', ALIGN: 'Center' } },
      {
        tagName: 'KmUiMenu', attrs: { Name: 'ComboBoxMenu', X: '0', Y: '20', W: '100', H: '40', ITEM_COUNT: '2', ITEM_INDEX: '-1', ITEM_WIDTH: '100', ITEM_HEIGHT: '20' },
        children: [
          { tagName: 'KmMenuItemNode', attrs: { Name: 'MenuItemNode', ITEMTEXT: '#item0', ITEMVALUE: '0', MENUHINT: '' } },
          { tagName: 'KmMenuItemNode', attrs: { Name: 'MenuItemNode', ITEMTEXT: '#item1', ITEMVALUE: '1', MENUHINT: '' } },
        ],
      },
    ],
  },
  {
    id: 'menu', tagName: 'KmUiMenu', label: 'Menu', category: 'Compound',
    defaultAttrs: { X: '0', Y: '0', W: '100', H: '40', ITEM_COUNT: '2', ITEM_INDEX: '-1', ITEM_WIDTH: '100', ITEM_HEIGHT: '20' },
    defaultChildren: [
      { tagName: 'KmMenuItemNode', attrs: { Name: 'MenuItemNode', ITEMTEXT: '#item0', ITEMVALUE: '0', MENUHINT: '' } },
      { tagName: 'KmMenuItemNode', attrs: { Name: 'MenuItemNode', ITEMTEXT: '#item1', ITEMVALUE: '1', MENUHINT: '' } },
    ],
  },
  {
    id: 'listview', tagName: 'KmUiListView', label: 'ListView', category: 'Compound',
    defaultAttrs: { X: '0', Y: '0', W: '200', H: '200', COLUMN_COUNT: '1', ALIGN: 'Left' },
    defaultChildren: [
      { tagName: 'Font', attrs: { Name: 'Font',      COLOR: '#d0d0b0', FONT_EFFECT: '0' } },
      { tagName: 'Font', attrs: { Name: 'HoverFont', COLOR: '#d0d0b0', FONT_EFFECT: '0' } },
      { tagName: 'ListViewParameters', attrs: { Name: 'ListViewParameter_0', KEY_VALUE: '#key', LIST_WIDTH: '200', HEAD_TEXT: '', CHECK_BOX: 'FALSE', LIST_ALIGN: 'Left' } },
    ],
  },
  {
    id: 'treeview', tagName: 'KmUiTreeView', label: 'TreeView', category: 'Compound',
    defaultAttrs: { X: '0', Y: '0', W: '150', H: '200', SCROLL_STEP: '16' },
    defaultChildren: [
      { tagName: 'Font', attrs: { Name: 'Font', COLOR: '#d0d0b0', FONT_EFFECT: '0' } },
      { tagName: 'KmUiTreeNodeRes', attrs: { Name: 'Layer0', LAYER_INDEX: '0', W: '5', H: '22' } },
      { tagName: 'KmUiTreeNodeRes', attrs: { Name: 'Layer1', LAYER_INDEX: '1', W: '5', H: '18' } },
    ],
  },

  // ── Meta
  {
    id: 'font', tagName: 'Font', label: 'Font', category: 'Meta',
    defaultAttrs: { Name: 'Font', COLOR: '#f8eca0', FONT_EFFECT: '0' },
  },
  {
    id: 'string', tagName: 'String', label: 'String', category: 'Meta',
    defaultAttrs: { Name: 'MyString', STRING: '#key' },
  },
]

const CATEGORIES = ['Container', 'Text', 'Input', 'Image', 'Compound', 'Meta'] as const

const CATEGORY_COLORS: Record<string, string> = {
  Container: '#4fc3f7',
  Text:      '#ffb74d',
  Input:     '#81c784',
  Image:     '#ba68c8',
  Compound:  '#f06292',
  Meta:      '#90a4ae',
}

// ── Component ──────────────────────────────────────────────────────────────

interface Props {
  readonly open: boolean
  readonly onToggle: () => void
}

export default function ComponentPalette({ open, onToggle }: Props) {
  return (
    <div className="component-palette">
      <div className="palette-header" onClick={onToggle}>
        <span className="palette-toggle">{open ? '▾' : '▸'}</span>
        <span>Components</span>
      </div>
      {open && (
        <div className="palette-body">
          {CATEGORIES.map((cat) => {
            const items = TEMPLATES.filter((t) => t.category === cat)
            if (!items.length) return null
            return (
              <div key={cat} className="palette-category">
                <div className="palette-cat-label" style={{ color: CATEGORY_COLORS[cat] }}>{cat}</div>
                <div className="palette-chips">
                  {items.map((t) => (
                    <div
                      key={t.id}
                      className="palette-chip"
                      draggable
                      title={`${t.tagName}\nDrag onto the node tree or canvas to insert`}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/x-ui-node-template', JSON.stringify(t))
                        e.dataTransfer.effectAllowed = 'copy'
                      }}
                    >
                      <span className="palette-dot" style={{ background: CATEGORY_COLORS[cat] }} />
                      {t.label}
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
