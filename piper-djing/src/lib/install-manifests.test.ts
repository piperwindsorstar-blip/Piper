import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

type ManifestIcon = {
  src: string
  sizes: string
  type: string
  purpose?: string
}
type Manifest = {
  name: string
  short_name: string
  id: string
  start_url: string
  scope: string
  display: string
  background_color: string
  theme_color: string
  icons: Array<ManifestIcon>
}

function loadManifest(file: string): Manifest {
  const url = new URL(`../../public/${file}`, import.meta.url)
  return JSON.parse(readFileSync(url, 'utf8')) as Manifest
}

function pngSize(src: string) {
  const bytes = readFileSync(new URL(`../../public${src}`, import.meta.url))
  assert.equal(bytes.toString('ascii', 1, 4), 'PNG')
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
}

const MANIFESTS = [
  'manifest.webmanifest',
  'portal.webmanifest',
  'rsvp.webmanifest',
  'desk.webmanifest',
]

describe('install manifests', () => {
  it('every manifest is standalone with 192, 512 and maskable icons on disk', () => {
    for (const file of MANIFESTS) {
      const manifest = loadManifest(file)
      assert.equal(manifest.display, 'standalone', file)
      assert.ok(manifest.start_url.startsWith(manifest.scope), file)
      const bySize = new Map(manifest.icons.map((icon) => [icon.sizes, icon]))
      assert.ok(bySize.has('192x192'), `${file}: 192 icon`)
      assert.ok(bySize.has('512x512'), `${file}: 512 icon`)
      const maskable = manifest.icons.find(
        (icon) => icon.purpose === 'maskable',
      )
      assert.ok(maskable, `${file}: maskable icon`)
      for (const icon of manifest.icons) {
        const [width, height] = pngSize(icon.src)
        assert.equal(`${width}x${height}`, icon.sizes, `${file}: ${icon.src}`)
      }
    }
  })

  it('the portal and RSVP manifests open their own surfaces', () => {
    const portal = loadManifest('portal.webmanifest')
    assert.equal(portal.start_url, '/portal')
    assert.equal(portal.scope, '/portal')
    assert.equal(portal.short_name, 'Wedding Plan')
    const rsvp = loadManifest('rsvp.webmanifest')
    assert.equal(rsvp.start_url, '/rsvp')
    assert.equal(rsvp.scope, '/rsvp')
    assert.equal(rsvp.short_name, 'Wedding RSVP')
  })

  it('the Apple touch icon on disk is 180x180', () => {
    assert.deepEqual(pngSize('/icons/icon-180.png'), [180, 180])
  })
})
