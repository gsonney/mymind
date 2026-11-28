import { test } from '@japa/runner'
import {
  MapValidationError,
  newMapDocument,
  newNodeId,
  serializeMapDocument,
  validateMapDocument,
  type MapDocument,
} from '#shared/map_document'

const base = (root: unknown): unknown => ({
  format: 1,
  title: 'T',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  root,
})

test.group('map_document | création', () => {
  test('newMapDocument crée une carte vide', ({ assert }) => {
    const doc = newMapDocument('Projet', new Date('2026-03-04T05:06:07.000Z'))
    assert.equal(doc.format, 1)
    assert.equal(doc.title, 'Projet')
    assert.equal(doc.root.text, 'Projet')
    assert.deepEqual(doc.root.children, [])
    assert.equal(doc.createdAt, '2026-03-04T05:06:07.000Z')
    assert.equal(doc.updatedAt, '2026-03-04T05:06:07.000Z')
  })

  test('newNodeId produit n_ + 8 caractères base36', ({ assert }) => {
    assert.match(newNodeId(), /^n_[0-9a-z]{8}$/)
  })
})

test.group('map_document | sérialisation', () => {
  test('ordre des clés, indentation 2 et saut de ligne final', ({ assert }) => {
    const doc: MapDocument = {
      updatedAt: 'u',
      createdAt: 'c',
      title: 't',
      format: 1,
      root: {
        children: [{ children: [], collapsed: true, side: 'left', text: 'a', id: 'n_a' }],
        text: 'r',
        id: 'n_r',
      },
    }
    const out = serializeMapDocument(doc)
    assert.isTrue(out.endsWith('}\n'))
    const parsed = JSON.parse(out)
    assert.deepEqual(Object.keys(parsed), ['format', 'title', 'createdAt', 'updatedAt', 'root'])
    assert.deepEqual(Object.keys(parsed.root), ['id', 'text', 'children'])
    assert.deepEqual(Object.keys(parsed.root.children[0]), [
      'id',
      'text',
      'side',
      'collapsed',
      'children',
    ])
    assert.include(out, '\n  "title": "t"')
  })

  test('aller-retour validate(parse(serialize(doc))) égal à doc', ({ assert }) => {
    const doc = newMapDocument('Projet')
    doc.root.children.push(
      { id: 'n_1', text: 'a', side: 'right', children: [{ id: 'n_2', text: 'b', children: [] }] },
      { id: 'n_3', text: 'c', side: 'left', collapsed: true, children: [] }
    )
    assert.deepEqual(validateMapDocument(JSON.parse(serializeMapDocument(doc))), doc)
  })
})

test.group('map_document | réparations', () => {
  test('side manquant sur les enfants de la racine : alternance right, left', ({ assert }) => {
    const doc = validateMapDocument(
      base({
        id: 'r',
        text: 'r',
        children: [1, 2, 3].map((i) => ({ id: `n${i}`, text: 'x', children: [] })),
      })
    )
    assert.deepEqual(
      doc.root.children.map((c) => c.side),
      ['right', 'left', 'right']
    )
  })

  test('side sur un nœud profond est supprimé', ({ assert }) => {
    const doc = validateMapDocument(
      base({
        id: 'r',
        text: 'r',
        children: [
          {
            id: 'a',
            text: 'a',
            side: 'left',
            children: [{ id: 'b', text: 'b', side: 'left', children: [] }],
          },
        ],
      })
    )
    assert.equal(doc.root.children[0].side, 'left')
    assert.notProperty(doc.root.children[0].children[0], 'side')
  })

  test('ids en double : les suivants sont régénérés', ({ assert }) => {
    const doc = validateMapDocument(
      base({
        id: 'x',
        text: 'r',
        children: [
          { id: 'x', text: 'a', side: 'right', children: [] },
          { id: 'x', text: 'b', side: 'left', children: [] },
        ],
      })
    )
    const ids = [doc.root.id, ...doc.root.children.map((c) => c.id)]
    assert.equal(new Set(ids).size, 3)
    assert.equal(doc.root.id, 'x')
    assert.match(doc.root.children[0].id, /^n_[0-9a-z]{8}$/)
  })

  test('clés inconnues ignorées', ({ assert }) => {
    const doc = validateMapDocument({
      ...(base({ id: 'r', text: 'r', zzz: 1, children: [] }) as object),
      extra: true,
    })
    assert.notProperty(doc, 'extra')
    assert.notProperty(doc.root, 'zzz')
  })
})

test.group('map_document | refus', () => {
  const rejects = (assert: any, input: unknown, pattern: RegExp) => {
    try {
      validateMapDocument(input)
    } catch (error: any) {
      assert.instanceOf(error, MapValidationError)
      assert.match(error.message, pattern)
      return
    }
    assert.fail('une MapValidationError était attendue')
  }

  test('pas un objet', ({ assert }) => {
    rejects(assert, 'abc', /objet/)
    rejects(assert, null, /objet/)
    rejects(assert, [], /objet/)
  })

  test('format différent de 1', ({ assert }) => {
    rejects(
      assert,
      { ...(base({ id: 'r', text: 'r', children: [] }) as object), format: 2 },
      /format/
    )
  })

  test('root absent', ({ assert }) => {
    rejects(assert, { format: 1, title: 'T', createdAt: 'c', updatedAt: 'u' }, /racine/)
  })

  test('text non chaîne', ({ assert }) => {
    rejects(assert, base({ id: 'r', text: 42, children: [] }), /texte/)
  })

  test('children non tableau', ({ assert }) => {
    rejects(assert, base({ id: 'r', text: 'r', children: {} }), /enfants/)
  })

  test('arbre de plus de 200 niveaux refusé par MapValidationError', ({ assert }) => {
    let root: Record<string, unknown> = { id: 'n_leaf', text: 'f', children: [] }
    for (let i = 0; i < 300; i++) root = { id: `n_${i}`, text: 'x', children: [root] }
    rejects(assert, base(root), /trop profonde/)
  })
})
