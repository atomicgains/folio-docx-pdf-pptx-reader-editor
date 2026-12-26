// Adapter for @docx-editor.dev/core 2.45.1 (Apache-2.0). The public API only
// inserts inline pictures. It won't group insertImage with later formatting,
// and a second command needs a *selected* drawing. Use the existing drawing
// operations inside the editor's insertion transaction instead. A failed
// operation rolls back the whole gesture, including its media relationship.
// Transform the two bundled modules in memory. Never edit node_modules.
const fs = require('node:fs')
const path = require('node:path')

function placePicture(transaction, insert, placement, paragraph) {
  if (!placement) return transaction.apply(insert)
  // insertDrawing mints fresh ids in the target story. The input drawing
  // still has its template id. Compare only this paragraph, even on long files.
  function drawings() {
    const ids = new Set()
    transaction.applyPackage((pkg) => {
      const stack = [paragraph(pkg)]
      while (stack.length) {
        const node = stack.pop()
        if (node?.kind === 'drawing') ids.add(node.id)
        else if (node?.children) for (const child of node.children) stack.push(child)
      }
      return pkg
    })
    return ids
  }
  const before = drawings()
  if (!transaction.apply(insert)) return false
  const added = [...drawings()].filter((id) => !before.has(id))
  if (added.length !== 1) return false
  const drawingNodeId = added[0]
  const { wrap, extentEmu, position, crop } = placement
  const apply = (op, fields) => transaction.apply({ op, drawingNodeId, ...fields })
  return (
    apply('setDrawingWrap', { wrap }) &&
    (!extentEmu || apply('resizeDrawing', { extentEmu })) &&
    (!crop || apply('cropDrawing', { crop })) &&
    (!position || apply('positionDrawing', { position }))
  )
}

// The pinned version ships only compiled modules. Fail the build on drift
// instead of silently shipping an inline-only editor after a dependency update.
const edits = new Map([
  [
    'chunk-3KEHKWY3.js',
    [
      'v=await n.insertImage({paragraphId:g.paragraphId,',
      'v=await n.insertImage({folioPlacement:t.folioPlacement,paragraphId:g.paragraphId,',
    ],
  ],
  [
    'chunk-NLFN5FBS.js',
    [
      'return k.\napply({op:"insertDrawing",...n.bias?{bias:n.bias}:{},paragraphId:n.paragraphId,offset:P?.offset??n.offset,drawing:N,...n.revision?{revision:n.revision}:{}})?(P?.cleanup(),N.id)',
      'return (' +
        placePicture.toString() +
        ')(k,{op:"insertDrawing",...n.bias?{bias:n.bias}:{},paragraphId:n.paragraphId,offset:P?.offset??n.offset,drawing:N,...n.revision?{revision:n.revision}:{}},n.folioPlacement,pkg=>cd$1(pkg.parts.get(y),n.paragraphId))?(P?.cleanup(),N.id)',
    ],
  ],
])
module.exports = {
  name: 'folio-picture-layout',
  setup(build) {
    const pending = new Set(edits.keys())
    build.onLoad(
      { filter: /[\\/]@docx-editor\.dev[\\/]core[\\/]dist[\\/]chunk-.*\.js$/ },
      ({ path: file }) => {
        const name = path.basename(file)
        if (!edits.has(name)) return
        const [find, replacement] = edits.get(name)
        const source = fs.readFileSync(file, 'utf8')
        if (source.split(find).length !== 2) throw Error('Review picture adapter for ' + name)
        pending.delete(name)
        return { contents: source.replace(find, () => replacement), loader: 'js' }
      }
    )
    build.onEnd(({ errors }) => {
      if (!errors.length && pending.size)
        throw Error('Review DOCX picture adapter. Missing ' + [...pending].join(', '))
    })
  },
}
