import { useState } from 'react'
import { UiNode, isVisual, nodeColor } from '../types/UiNode'
import { NodeTemplate, buildNodeFromTemplate } from './ComponentPalette'

interface NodeTreeProps {
  rootNode: UiNode | null
  selectedId: string | null
  onSelect: (id: string) => void
  onAddChild?: (parentId: string, node: UiNode) => void
}

export default function NodeTree({ rootNode, selectedId, onSelect, onAddChild }: NodeTreeProps) {
  if (!rootNode) {
    return <div className="node-tree"><div className="tree-empty">No file open</div></div>
  }
  return (
    <div className="node-tree">
      <TreeNode node={rootNode} depth={0} selectedId={selectedId} onSelect={onSelect} onAddChild={onAddChild} />
    </div>
  )
}

function TreeNode({
  node, depth, selectedId, onSelect, onAddChild,
}: {
  node: UiNode
  depth: number
  selectedId: string | null
  onSelect: (id: string) => void
  onAddChild?: (parentId: string, node: UiNode) => void
}) {
  const hasVisualChildren = node.children.some((c) => isVisual(c))
  const [expanded, setExpanded] = useState(depth < 2)
  const [isDragOver, setIsDragOver] = useState(false)

  const visual = isVisual(node)
  const color = nodeColor(node.tagName)
  const name = node.attrs.Name ?? '(unnamed)'
  const shortTag = node.tagName.replace('KmUi', '')

  return (
    <>
      <div
        className={[
          'tree-item',
          selectedId === node.id ? 'selected' : '',
          node.commented ? 'commented' : '',
          isDragOver ? 'drop-over' : '',
        ].join(' ')}
        style={{ paddingLeft: 8 + depth * 14 }}
        onClick={() => onSelect(node.id)}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('application/x-ui-node-template')) {
            e.preventDefault()
            e.stopPropagation()
            setIsDragOver(true)
          }
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          const raw = e.dataTransfer.getData('application/x-ui-node-template')
          if (!raw || !onAddChild) return
          e.preventDefault()
          e.stopPropagation()
          setIsDragOver(false)
          const template: NodeTemplate = JSON.parse(raw)
          onAddChild(node.id, buildNodeFromTemplate(template))
        }}
      >
        <span
          className="tree-toggle"
          onClick={(e) => { e.stopPropagation(); setExpanded((v) => !v) }}
        >
          {node.children.length > 0 ? (expanded ? '▾' : '▸') : ' '}
        </span>
        <span className="tree-tag" style={{ color }}>
          {shortTag}
        </span>
        <span className="tree-name">{name}</span>
        {node.commented && <span style={{ fontSize: 9, color: 'var(--warn)', marginLeft: 2 }}>{'<!--'}</span>}
        {isDragOver && <span style={{ fontSize: 9, color: 'var(--accent)', marginLeft: 'auto' }}>+ drop</span>}
      </div>
      {expanded &&
        node.children
          .filter((c) => c.tagName !== 'Font' || depth < 3)
          .map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              depth={depth + 1}
              selectedId={selectedId}
              onSelect={onSelect}
              onAddChild={onAddChild}
            />
          ))}
    </>
  )
}

