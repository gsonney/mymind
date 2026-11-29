<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Head } from '@inertiajs/vue3'
import { serializeMapDocument } from '#shared/map_document'
import type { MapDocument, MapSummary, MapVersion } from '#shared/map_document'
import ConfirmDialog from '~/components/ConfirmDialog.vue'
import ConflictBanner from '~/components/ConflictBanner.vue'
import SaveVersionDialog from '~/components/SaveVersionDialog.vue'
import VersionsPanel from '~/components/VersionsPanel.vue'
import MapCanvas from '~/components/map/MapCanvas.vue'
import NodeEditor from '~/components/map/NodeEditor.vue'
import Sidebar from '~/components/Sidebar.vue'
import TopBar from '~/components/TopBar.vue'
import { UnsavedChangesError, useEditor } from '~/composables/use_editor'
import { typedSeed, useKeyboard } from '~/composables/use_keyboard'
import { ApiError, createMapApi } from '~/lib/api'
import { dropTarget, type DropTarget } from '~/lib/drop_target'
import { useAnimatedLayout } from '~/lib/animate_layout'
import { canvasWidthOf } from '~/lib/text_measure'
import { focusCanvas, shouldRefocusCanvas } from '~/lib/focus'
import { useTheme } from '~/lib/theme'
import { findNode } from '~/lib/tree'
import { formatDate } from '~/lib/format_date'
import { layoutMap } from '~/lib/layout'

// Types en ligne : un import `#shared` ferait inférer `never` à vue-tsc pour les props de page.
type MapRow = { slug: string; title: string; updatedAt: string }
const props = defineProps<{ maps: MapRow[]; initialSlug: string | null }>()

const api = createMapApi()
const { theme, toggle: toggleTheme } = useTheme()
const widthOf = canvasWidthOf()
const editor = useEditor(api, widthOf)
const canvasRef = ref<InstanceType<typeof MapCanvas> | null>(null)

function sortMaps(list: MapSummary[]): MapSummary[] {
  return [...list].sort((a, b) =>
    a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0
  )
}

const maps = ref<MapSummary[]>(sortMaps(props.maps))
const ready = ref(false)
const drop = ref<DropTarget | null>(null)
const notice = ref<string | null>(null)
let noticeTimer: ReturnType<typeof setTimeout> | undefined

type Pending =
  | { kind: 'remove'; slug: string; message: string }
  | { kind: 'discard'; slug: string; message: string }
const pending = ref<Pending | null>(null)

const SIDEBAR_KEY = 'mymind.sidebar'
function readCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === 'collapsed'
  } catch {
    return false
  }
}
const collapsed = ref(readCollapsed())
function toggleSidebar() {
  collapsed.value = !collapsed.value
  try {
    localStorage.setItem(SIDEBAR_KEY, collapsed.value ? 'collapsed' : 'open')
  } catch {
    // stockage indisponible
  }
}

function say(message: string) {
  notice.value = message
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (notice.value = null), 4500)
}
async function refreshMaps() {
  try {
    maps.value = sortMaps(await api.list())
  } catch {
    // la liste se rafraîchira à la prochaine occasion
  }
}

// --- Rendu -----------------------------------------------------------------

// `ready` attend les polices avant la première mise en page.
// --- Versions : tiroir, aperçu en lecture seule, enregistrement ------------------
const panelOpen = ref(false)
const versionList = ref<MapVersion[]>([])
const versionsEnabled = ref(true)
const versionsLoading = ref(false)
const versionsError = ref<string | null>(null)
const preview = ref<{ sha: string; date: string; doc: MapDocument } | null>(null)
const previewLayout = computed(() => (preview.value ? layoutMap(preview.value.doc, widthOf) : null))
const saveDialog = ref(false)
const saving = ref(false)
const saveError = ref<string | null>(null)
const NOT_SAVED = 'Impossible d’enregistrer une version : la carte n’est pas enregistrée.'
const NO_REPO = 'Les versions sont désactivées : le dossier des cartes n’est pas dans un dépôt Git.'

function apiMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const body = error.body as { error?: string; message?: unknown } | null
    if (body?.error === 'no_repo') return NO_REPO
    if (body && typeof body.message === 'string') return body.message
  }
  return fallback
}

let versionsRequest = 0
async function loadVersions() {
  const slug = editor.slug.value
  const request = ++versionsRequest
  versionList.value = []
  versionsError.value = null
  if (!slug) {
    versionsLoading.value = false
    return
  }
  versionsLoading.value = true
  try {
    const info = await api.versions(slug)
    if (request !== versionsRequest) return
    versionsEnabled.value = info.enabled
    versionList.value = info.versions
  } catch (error) {
    if (request !== versionsRequest) return
    versionsError.value = apiMessage(error, 'Les versions n’ont pas pu être chargées.')
  } finally {
    if (request === versionsRequest) versionsLoading.value = false
  }
}

function openVersions() {
  if (panelOpen.value) return closeVersions()
  panelOpen.value = true
  void loadVersions()
}
function closeVersions() {
  panelOpen.value = false
  preview.value = null
  refocus()
}
function closePreview() {
  preview.value = null
  refocus()
}
async function previewVersion(sha: string) {
  const slug = editor.slug.value
  const entry = versionList.value.find((v) => v.sha === sha)
  if (!slug || !entry) return
  try {
    const doc = await api.version(slug, sha)
    if (slug !== editor.slug.value || !panelOpen.value) return
    editor.cancelEdit()
    preview.value = { sha, date: entry.date, doc }
  } catch (error) {
    say(apiMessage(error, 'Cette version n’a pas pu être ouverte.'))
  }
}
const isMac =
  typeof navigator !== 'undefined' &&
  /mac|iphone|ipad/i.test(
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
      navigator.platform ||
      ''
  )
const undoKey = isMac ? 'Cmd+Z' : 'Ctrl+Z'

function restoreVersion() {
  const current = preview.value
  if (!current) return
  if (editor.saveState.value === 'conflict') {
    say(NOT_SAVED)
    return
  }
  editor.restore(current.doc)
  preview.value = null
  say(`Version restaurée — ${undoKey} pour annuler`)
  refocus()
}

function askSaveVersion() {
  if (!editor.doc.value || preview.value || saveDialog.value) return
  if (editor.saveState.value === 'conflict') {
    say(NOT_SAVED)
    return
  }
  saveError.value = null
  saveDialog.value = true
}
async function saveVersion(message: string) {
  const slug = editor.slug.value
  if (!slug || saving.value) return
  saving.value = true
  saveError.value = null
  try {
    await editor.flush()
    if (editor.saveState.value !== 'saved') {
      saveError.value = NOT_SAVED
      return
    }
    const result = await api.commitVersion(slug, message)
    saveDialog.value = false
    say(
      result.status === 'unchanged'
        ? 'Aucun changement depuis la dernière version'
        : 'Version enregistrée'
    )
    if (panelOpen.value) void loadVersions()
  } catch (error) {
    saveError.value = apiMessage(error, 'La version n’a pas pu être enregistrée.')
  } finally {
    saving.value = false
  }
}
// Ctrl/Cmd+S ne doit jamais ouvrir « Enregistrer la page » du navigateur.
function onSaveShortcut(e: KeyboardEvent) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 's') return
  e.preventDefault()
  if (e.repeat || pending.value || editor.editingId.value) return
  askSaveVersion()
}
onMounted(() => window.addEventListener('keydown', onSaveShortcut, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onSaveShortcut, true))
watch(saveDialog, (open) => {
  if (!open) refocus()
})
watch(
  () => editor.slug.value,
  () => {
    preview.value = null
    if (panelOpen.value) void loadVersions()
  }
)

const target = computed(() => (ready.value ? (previewLayout.value ?? editor.layout.value) : null))
const shownLayout = useAnimatedLayout(target)
const editingNode = computed(() => {
  const id = editor.editingId.value
  // Repli sur la mise en page cible : le champ doit exister dès la création du nœud (frappes rapides),
  // sans attendre l'animation de mise en page.
  return id ? (shownLayout.value?.nodes.get(id) ?? target.value?.nodes.get(id) ?? null) : null
})

const editingText = computed(() => {
  const id = editor.editingId.value
  return (id && editor.doc.value && findNode(editor.doc.value.root, id)?.text) || ''
})

useKeyboard(
  editor,
  {
    saveVersion: () => {}, // Ctrl/Cmd+S est géré par onSaveShortcut
    center: () => canvasRef.value?.center(),
    panned: computed(() => canvasRef.value?.panned ?? false),
  },
  {
    disabled: computed(
      () =>
        !!pending.value ||
        !!preview.value ||
        saveDialog.value ||
        editor.saveState.value === 'conflict'
    ),
  }
)

// --- Focus ------------------------------------------------------------------------

function refocus() {
  focusCanvas() // tout de suite : une frappe immédiate (Tab) ne doit pas déplacer le focus du bouton
  setTimeout(() => focusCanvas(), 0) // puis après le gestionnaire du bouton (menu, champ, boîte de dialogue)
}
function onChromeClick(event: MouseEvent) {
  if (shouldRefocusCanvas(event)) refocus()
}
watch(pending, (value) => {
  if (!value) refocus()
})

// --- Ouverture de cartes ------------------------------------------------------

async function openSlug(slug: string, discard = false): Promise<boolean> {
  if (slug === editor.slug.value && !discard) return true
  try {
    await editor.open(slug, discard ? { discard: true } : {})
    refocus()
    return true
  } catch (error) {
    if (error instanceof UnsavedChangesError) {
      pending.value = {
        kind: 'discard',
        slug,
        message:
          'Des modifications n’ont pas pu être enregistrées. Les abandonner et ouvrir l’autre carte ?',
      }
      return false
    }
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
      say('Carte introuvable')
      await refreshMaps()
      return false
    }
    say('La carte n’a pas pu être ouverte.')
    return false
  }
}

async function reloadConflict() {
  try {
    await editor.resolveConflict('reload')
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      say('Carte introuvable')
      await refreshMaps()
      const next = maps.value.find((m) => m.slug !== editor.slug.value) ?? null
      if (next) await openSlug(next.slug, true)
      else await createMap('Ma première carte', true)
    } else {
      say('La carte n’a pas pu être rechargée.')
    }
  }
}

async function createMap(title = 'Nouvelle carte', discard = false) {
  try {
    const created = await api.create(title)
    await refreshMaps()
    if (await openSlug(created.slug, discard)) {
      const root = editor.doc.value?.root.id
      if (root) {
        typedSeed.value = ''
        editor.startEdit(root, true) // le titre par défaut est remplacé à la frappe
      }
    }
  } catch {
    say('La carte n’a pas pu être créée.')
  }
}

async function duplicateMap(slug: string) {
  try {
    const copy = await api.duplicate(slug)
    await refreshMaps()
    await openSlug(copy.slug)
  } catch {
    say('La carte n’a pas pu être dupliquée.')
  }
}

async function renameMap(slug: string, title: string) {
  if (slug === editor.slug.value) {
    editor.rename(title)
    return
  }
  try {
    await api.rename(slug, title)
    await refreshMaps()
  } catch {
    say('La carte n’a pas pu être renommée.')
  }
}

async function askRemove(slug: string) {
  let tracked = false // sans réponse, on avertit d'une perte définitive
  try {
    const info = await api.versions(slug)
    tracked = info.tracked
  } catch {
    // l'avertissement de perte définitive reste affiché
  }
  const name = maps.value.find((m) => m.slug === slug)?.title ?? slug
  pending.value = {
    kind: 'remove',
    slug,
    message: tracked
      ? `Supprimer « ${name} » ? Son historique de versions reste conservé. Les modifications faites depuis la dernière version seront perdues.`
      : 'Cette carte n’a jamais été versionnée : elle sera perdue définitivement.',
  }
}

async function confirmPending() {
  const action = pending.value
  pending.value = null
  if (!action) return
  if (action.kind === 'discard') {
    await openSlug(action.slug, true)
    return
  }
  try {
    const isCurrent = action.slug === editor.slug.value
    if (isCurrent) await editor.flush().catch(() => {})
    await api.remove(action.slug)
    await refreshMaps()
    if (isCurrent) {
      const next = maps.value[0]
      if (next) await openSlug(next.slug, true)
      else await createMap('Ma première carte')
    }
  } catch {
    say('La carte n’a pas pu être supprimée.')
  }
}

// --- Démarrage ---------------------------------------------------------------

async function loadFonts() {
  try {
    await Promise.all([
      document.fonts.load('600 18px "Space Grotesk"'),
      document.fonts.load('500 14px "Space Grotesk"'),
      document.fonts.load('400 14px "Inter"'),
      document.fonts.load('500 14px "Inter"'),
    ])
    await document.fonts.ready
  } catch {
    // polices système : la mesure s'adaptera
  }
}

onMounted(async () => {
  await loadFonts()
  ready.value = true
  let opened = false
  if (props.initialSlug) opened = await openSlug(props.initialSlug)
  if (!opened && !editor.slug.value) {
    const first = maps.value[0]
    if (first) await openSlug(first.slug)
    else await createMap('Ma première carte')
  }
})

watch(
  () => editor.slug.value,
  (slug) => {
    if (slug) {
      window.history.replaceState(window.history.state, '', `/maps/${encodeURIComponent(slug)}`)
    }
  }
)
watch(
  () => editor.saveState.value,
  (state) => {
    if (state === 'saved') void refreshMaps()
  }
)
onBeforeUnmount(() => clearTimeout(noticeTimer))

// --- Glisser-déposer -------------------------------------------------------------

function onDrag(id: string, point: { x: number; y: number }) {
  const layout = editor.layout.value
  const doc = editor.doc.value
  drop.value = layout && doc ? dropTarget(layout, doc, id, point) : null
}
function onDrop(id: string, point: { x: number; y: number }) {
  const layout = editor.layout.value
  const doc = editor.doc.value
  const found = layout && doc ? dropTarget(layout, doc, id, point) : null
  drop.value = null
  if (found) editor.moveNode(id, found)
}

// --- Import / export ----------------------------------------------------------------

async function importFile(file: File) {
  try {
    const raw = JSON.parse(await file.text())
    const created = await api.importDoc(raw)
    await refreshMaps()
    await openSlug(created.slug)
  } catch (error) {
    const body = error instanceof ApiError ? (error.body as { message?: unknown } | null) : null
    say(
      body && typeof body.message === 'string'
        ? `Import impossible : ${body.message}`
        : 'Import impossible : ce fichier n’est pas une carte valide.'
    )
  }
}

function exportJson() {
  const doc = editor.doc.value
  const slug = editor.slug.value
  if (!doc || !slug) return
  const url = URL.createObjectURL(
    new Blob([serializeMapDocument(doc)], { type: 'application/json' })
  )
  const link = document.createElement('a')
  link.href = url
  link.download = `${slug}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const title = computed(() => editor.doc.value?.title ?? '')
</script>

<template>
  <Head :title="title" />
  <div class="app" :data-theme="theme" @click.capture="onChromeClick">
    <div class="stage">
      <MapCanvas
        ref="canvasRef"
        class="focusable"
        tabindex="-1"
        :layout="shownLayout"
        :theme="theme"
        :selection="preview ? null : editor.selection.value"
        :editing-id="editor.editingId.value"
        :readonly="editor.saveState.value === 'conflict' || !!preview"
        :drop-target="drop"
        @select="(id: string | null) => id && editor.select(id)"
        @edit="(id: string) => editor.startEdit(id)"
        @drag-node="onDrag"
        @drop-node="onDrop"
        @cancel-drag="drop = null"
      />
    </div>

    <NodeEditor
      v-if="editingNode && canvasRef"
      :key="editingNode.id"
      :node="editingNode"
      :text="editingText"
      :replace="editor.editReplace.value"
      :theme="theme"
      :zoom="canvasRef.zoom"
      :to-screen="(x: number, y: number) => canvasRef!.toScreen(x, y)"
      @commit="editor.commitEdit"
      @cancel="editor.cancelEdit"
    />

    <div class="chrome">
      <Sidebar
        :maps="maps"
        :current="editor.slug.value"
        :collapsed="collapsed"
        @open="openSlug($event)"
        @create="createMap()"
        @rename="renameMap"
        @duplicate="duplicateMap"
        @remove="askRemove"
        @toggle="toggleSidebar"
      />
      <div class="top">
        <TopBar
          :title="title"
          :save-state="editor.saveState.value"
          :theme="theme"
          :disabled="!editor.doc.value"
          :retrying="editor.saveRetrying.value"
          @open-versions="openVersions"
          @import="importFile"
          @export="exportJson"
          @rename="editor.rename"
          @toggle-theme="toggleTheme"
        />
      </div>
    </div>

    <div class="floating">
      <div v-if="preview" class="preview-banner" role="status">
        <span>Version du {{ formatDate(preview.date) }}</span>
        <button type="button" class="strong" @click="restoreVersion">Restaurer</button>
        <button type="button" @click="closePreview">Fermer</button>
      </div>
      <ConflictBanner
        v-if="editor.saveState.value === 'conflict'"
        @reload="reloadConflict"
        @keep="editor.resolveConflict('keep')"
      />
      <Transition name="toast">
        <div v-if="notice" class="toast" role="status">{{ notice }}</div>
      </Transition>
      <div v-if="editor.saveError.value && editor.saveState.value === 'error'" class="toast soft">
        {{ editor.saveError.value }}
      </div>
    </div>

    <VersionsPanel
      v-if="panelOpen"
      :versions="versionList"
      :enabled="versionsEnabled"
      :loading="versionsLoading"
      :error="versionsError"
      :active="preview?.sha ?? null"
      @preview="previewVersion"
      @close="closeVersions"
    />

    <SaveVersionDialog
      v-if="saveDialog"
      :initial="`Mise à jour de ${title}`"
      :busy="saving"
      :error="saveError"
      @confirm="saveVersion"
      @cancel="saveDialog = false"
    />

    <ConfirmDialog
      v-if="pending"
      :message="pending.message"
      :confirm-label="pending.kind === 'remove' ? 'Supprimer' : 'Abandonner'"
      danger
      @confirm="confirmPending"
      @cancel="pending = null"
    />
  </div>
</template>

<style scoped>
.app {
  position: fixed;
  inset: 0;
  background: var(--bg-app);
  color: var(--text);
  font-family: var(--f-body);
  overflow: hidden;
}
.stage {
  position: absolute;
  inset: 0;
}
.focusable:focus {
  outline: none;
}
.chrome {
  position: absolute;
  inset: 14px;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  pointer-events: none;
}
.top {
  position: absolute;
  left: 50%;
  top: 0;
  transform: translateX(-50%);
  max-width: calc(100% - 560px);
  pointer-events: none;
}
@media (max-width: 900px) {
  .top {
    left: 56px;
    transform: none;
    max-width: calc(100% - 56px);
  }
}
.floating {
  position: absolute;
  left: 50%;
  bottom: 22px;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  z-index: 30;
}
.toast {
  padding: 9px 16px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--surface) 88%, transparent);
  backdrop-filter: blur(14px);
  border: 1px solid var(--border);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.25);
  font: 500 13px var(--f-body);
}
.preview-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 8px 8px 16px;
  border-radius: 14px;
  background: color-mix(in srgb, var(--surface) 82%, transparent);
  backdrop-filter: blur(14px);
  border: 1px solid color-mix(in srgb, var(--accent) 55%, var(--border));
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.25);
  font: 500 13px var(--f-body);
}
.preview-banner span {
  margin-right: 6px;
}
.preview-banner button {
  font: 500 12.5px var(--f-body);
  padding: 6px 12px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  cursor: pointer;
}
.preview-banner button:hover {
  background: var(--surface-2);
}
.preview-banner button.strong {
  background: var(--accent);
  border-color: transparent;
  color: #fff;
}
.toast.soft {
  color: var(--text-muted);
}
.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 200ms,
    transform 200ms;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
@media (max-width: 700px) {
  .chrome {
    inset: 8px;
  }
}
</style>
