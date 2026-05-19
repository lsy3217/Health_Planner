<script setup>
import { nextTick, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { apiGet, apiPost } from '../api/client.js'

const router = useRouter()

const loading = ref(true)
const submitting = ref(false)
const error = ref('')

const allergens = ref([])
const dietPreferences = ref([])
const exercisePreferences = ref([])

const form = reactive({
  currentWeight: 75,
  targetWeight: 68,
  targetDays: 60,
  gender: 'male',
  age: 30,
})

/** id -> { customValue: string } when selected */
const allergenPick = reactive({})
const dietPick = reactive({})
const exercisePick = reactive({})

const otherDialogRef = ref(null)
const otherModal = ref(null)
const otherDraft = ref('')

function isCustomRow(row) {
  if (!row) return false
  if (row.is_custom === true || Number(row.is_custom) === 1) return true
  const n = String(row.name ?? '').trim()
  return n === '其他' || n === '其它'
}

function onMultiToggle(pick, item, checked, sectionLabel) {
  const id = Number(item.id)
  if (checked) {
    if (isCustomRow(item)) {
      pick[id] = { customValue: '' }
      otherDraft.value = ''
      otherModal.value = { pick, id, sectionLabel, itemName: item.name, isNew: true }
      nextTick(() => otherDialogRef.value?.showModal())
    } else {
      pick[id] = { customValue: '' }
    }
  } else {
    delete pick[id]
  }
}

function openOtherNote(pick, item, sectionLabel) {
  const id = Number(item.id)
  if (!pick[id]) return
  otherDraft.value = pick[id].customValue ?? ''
  otherModal.value = { pick, id, sectionLabel, itemName: item.name, isNew: false }
  nextTick(() => otherDialogRef.value?.showModal())
}

function cancelOtherDialog() {
  const m = otherModal.value
  if (m?.isNew) {
    delete m.pick[m.id]
  }
  otherDialogRef.value?.close()
  otherModal.value = null
}

function confirmOtherDialog() {
  const m = otherModal.value
  if (m) {
    m.pick[m.id] = { customValue: otherDraft.value.trim() }
  }
  otherDialogRef.value?.close()
  otherModal.value = null
}

function picksToPayload(pick) {
  return Object.entries(pick).map(([id, v]) => ({
    id: Number(id),
    ...(v.customValue?.trim() ? { customValue: v.customValue.trim() } : {}),
  }))
}

function validateCustom(pick, catalog) {
  for (const id of Object.keys(pick)) {
    const row = catalog.value.find((r) => Number(r.id) === Number(id))
    if (row && isCustomRow(row)) {
      const val = pick[id]?.customValue?.trim()
      if (!val) {
        return `「${row.name}」需要填写说明`
      }
    }
  }
  return ''
}

async function loadCatalog() {
  loading.value = true
  error.value = ''
  try {
    const [a, d, e] = await Promise.all([
      apiGet('/api/catalog/allergens'),
      apiGet('/api/catalog/diet-preferences'),
      apiGet('/api/catalog/exercise-preferences'),
    ])
    allergens.value = a.data ?? []
    dietPreferences.value = d.data ?? []
    exercisePreferences.value = e.data ?? []
  } catch (e) {
    error.value = e.message || '加载枚举失败'
  } finally {
    loading.value = false
  }
}

async function onSubmit() {
  error.value = ''
  const ageNum = Math.round(Number(form.age))
  if (Number.isNaN(ageNum) || ageNum < 14 || ageNum > 90) {
    error.value = '年龄需在 14–90 之间'
    return
  }
  const e1 = validateCustom(allergenPick, allergens)
  if (e1) {
    error.value = e1
    return
  }
  const e2 = validateCustom(dietPick, dietPreferences)
  if (e2) {
    error.value = e2
    return
  }
  const e3 = validateCustom(exercisePick, exercisePreferences)
  if (e3) {
    error.value = e3
    return
  }

  submitting.value = true
  try {
    const res = await apiPost('/api/plans', {
      currentWeight: Number(form.currentWeight),
      targetWeight: Number(form.targetWeight),
      targetDays: Number(form.targetDays),
      gender: form.gender,
      age: Math.round(Number(form.age)),
      allergens: picksToPayload(allergenPick),
      dietPreferences: picksToPayload(dietPick),
      exercisePreferences: picksToPayload(exercisePick),
    })
    router.push({ name: 'plan', params: { id: String(res.id) } })
  } catch (e) {
    error.value = e.message || '创建失败'
  } finally {
    submitting.value = false
  }
}

onMounted(loadCatalog)
</script>

<template>
  <div class="page">
    <header class="hero">
      <p class="eyebrow">个性化减脂</p>
      <h1 class="title">新建一周计划</h1>
      <p class="lead">填写体重与偏好，生成 7 天吃练安排。数据来自本机 API。</p>
    </header>

    <Transition name="hp-fade" mode="out-in">
      <div v-if="loading" key="load" class="state-card">
        <div class="spinner" aria-hidden="true" />
        <p>正在加载选项…</p>
      </div>
      <p v-else-if="error && !allergens.length" key="err" class="state-card err-shake">{{ error }}</p>
      <form v-else key="form" class="form" @submit.prevent="onSubmit">
        <fieldset class="grid card-surface" style="--i: 0">
          <label class="field">
            <span class="label">当前体重 (kg)</span>
            <input v-model.number="form.currentWeight" type="number" min="1" step="0.1" required />
          </label>
          <label class="field">
            <span class="label">目标体重 (kg)</span>
            <input v-model.number="form.targetWeight" type="number" min="1" step="0.1" required />
          </label>
          <label class="field">
            <span class="label">目标天数</span>
            <input v-model.number="form.targetDays" type="number" min="1" step="1" required />
          </label>
          <label class="field">
            <span class="label">年龄（岁）</span>
            <input v-model.number="form.age" type="number" min="14" max="90" step="1" required />
          </label>
          <div class="gender card-surface">
            <span class="label">性别</span>
            <div class="pill-group">
              <label class="pill">
                <input v-model="form.gender" type="radio" name="gender" value="male" />
                <span>男</span>
              </label>
              <label class="pill">
                <input v-model="form.gender" type="radio" name="gender" value="female" />
                <span>女</span>
              </label>
            </div>
          </div>
        </fieldset>

        <section class="block card-surface" style="--i: 0">
          <h2 class="block-title">过敏原</h2>
          <ul class="checks">
            <li v-for="item in allergens" :key="item.id" class="check-row">
              <label class="chip" :class="{ 'is-on': !!allergenPick[item.id] }">
                <input
                  type="checkbox"
                  class="sr"
                  :checked="!!allergenPick[item.id]"
                  @change="onMultiToggle(allergenPick, item, $event.target.checked, '过敏原')"
                />
                <span class="chip-box" aria-hidden="true" />
                <span class="chip-label">{{ item.name }}</span>
              </label>
              <p v-if="allergenPick[item.id] && isCustomRow(item)" class="note-line">
                <span class="note-preview">{{
                  allergenPick[item.id].customValue
                    ? `备注：${allergenPick[item.id].customValue}`
                    : '尚未填写备注'
                }}</span>
                <button type="button" class="link-edit" @click="openOtherNote(allergenPick, item, '过敏原')">
                  {{ allergenPick[item.id].customValue ? '编辑' : '填写' }}
                </button>
              </p>
            </li>
          </ul>
        </section>

        <section class="block card-surface" style="--i: 1">
          <h2 class="block-title">饮食偏好</h2>
          <ul class="checks">
            <li v-for="item in dietPreferences" :key="item.id" class="check-row">
              <label class="chip" :class="{ 'is-on': !!dietPick[item.id] }">
                <input
                  type="checkbox"
                  class="sr"
                  :checked="!!dietPick[item.id]"
                  @change="onMultiToggle(dietPick, item, $event.target.checked, '饮食偏好')"
                />
                <span class="chip-box" aria-hidden="true" />
                <span class="chip-label">{{ item.name }}</span>
              </label>
              <p v-if="dietPick[item.id] && isCustomRow(item)" class="note-line">
                <span class="note-preview">{{
                  dietPick[item.id].customValue
                    ? `备注：${dietPick[item.id].customValue}`
                    : '尚未填写备注'
                }}</span>
                <button type="button" class="link-edit" @click="openOtherNote(dietPick, item, '饮食偏好')">
                  {{ dietPick[item.id].customValue ? '编辑' : '填写' }}
                </button>
              </p>
            </li>
          </ul>
        </section>

        <section class="block card-surface" style="--i: 2">
          <h2 class="block-title">运动偏好</h2>
          <ul class="checks">
            <li v-for="item in exercisePreferences" :key="item.id" class="check-row">
              <label class="chip" :class="{ 'is-on': !!exercisePick[item.id] }">
                <input
                  type="checkbox"
                  class="sr"
                  :checked="!!exercisePick[item.id]"
                  @change="onMultiToggle(exercisePick, item, $event.target.checked, '运动偏好')"
                />
                <span class="chip-box" aria-hidden="true" />
                <span class="chip-label">{{ item.name }}</span>
              </label>
              <p v-if="exercisePick[item.id] && isCustomRow(item)" class="note-line">
                <span class="note-preview">{{
                  exercisePick[item.id].customValue
                    ? `备注：${exercisePick[item.id].customValue}`
                    : '尚未填写备注'
                }}</span>
                <button type="button" class="link-edit" @click="openOtherNote(exercisePick, item, '运动偏好')">
                  {{ exercisePick[item.id].customValue ? '编辑' : '填写' }}
                </button>
              </p>
            </li>
          </ul>
        </section>

        <Transition name="hp-fade">
          <p v-if="error" class="err-banner">{{ error }}</p>
        </Transition>

        <button type="submit" class="primary" :class="{ busy: submitting }" :disabled="submitting">
          <span class="btn-label">{{ submitting ? '生成中…' : '生成计划' }}</span>
          <span class="btn-glow" aria-hidden="true" />
        </button>
      </form>
    </Transition>

    <dialog ref="otherDialogRef" class="other-dialog" @cancel.prevent="cancelOtherDialog">
      <div v-if="otherModal" class="other-dialog__panel">
        <h3 class="other-dialog__title">补充说明 · {{ otherModal.sectionLabel }}</h3>
        <p class="other-dialog__hint">
          已选「{{ otherModal.itemName }}」。请填写备注（例如未列出的过敏原、具体运动方式等），提交计划时会一并保存。
        </p>
        <textarea
          v-model="otherDraft"
          class="other-dialog__textarea"
          rows="5"
          maxlength="500"
          placeholder="请输入备注…"
        />
        <div class="other-dialog__actions">
          <button type="button" class="dialog-btn dialog-btn--ghost" @click="cancelOtherDialog">取消</button>
          <button type="button" class="dialog-btn dialog-btn--primary" @click="confirmOtherDialog">确定</button>
        </div>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
.page {
  max-width: 720px;
  margin: 0 auto;
}

.hero {
  margin-bottom: 1.75rem;
  animation: hero-in 0.55s cubic-bezier(0.22, 1, 0.36, 1) both;
}
@keyframes hero-in {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
.eyebrow {
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--hp-accent);
  margin-bottom: 0.35rem;
}
.title {
  font-size: clamp(1.6rem, 4vw, 2rem);
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.2;
  margin-bottom: 0.4rem;
  background: linear-gradient(120deg, var(--color-heading) 0%, var(--hp-accent) 55%, var(--hp-accent-2) 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.lead {
  color: var(--color-text);
  opacity: 0.78;
  max-width: 36em;
}

.state-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  padding: 2.5rem 1.5rem;
  border-radius: var(--hp-radius);
  border: 1px dashed var(--color-border);
  background: var(--color-background-soft);
  background: color-mix(in srgb, var(--color-background-soft) 90%, transparent);
  color: var(--color-text);
  opacity: 0.85;
}
.spinner {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 3px solid var(--color-border);
  border-top-color: var(--hp-accent);
  animation: spin 0.75s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.form fieldset {
  border: none;
  padding: 0;
  margin: 0 0 1.25rem;
}

.card-surface {
  border-radius: var(--hp-radius);
  border: 1px solid var(--color-border);
  background: var(--color-background-soft);
  background: color-mix(in srgb, var(--color-background) 88%, transparent);
  box-shadow: var(--hp-shadow);
  transition:
    box-shadow 0.35s ease,
    transform 0.35s ease,
    border-color 0.25s ease;
}
.card-surface:hover {
  box-shadow: var(--hp-shadow-hover);
  border-color: var(--color-border-hover);
}

.grid {
  display: grid;
  gap: 1rem;
  padding: 1.15rem 1.2rem;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  animation: rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: calc(0.05s + var(--i, 0) * 0.05s);
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.field .label,
.gender .label {
  display: block;
  font-size: 0.78rem;
  font-weight: 600;
  margin-bottom: 0.4rem;
  opacity: 0.75;
}
.field input[type='number'] {
  width: 100%;
  padding: 0.55rem 0.65rem;
  border: 1px solid var(--color-border);
  border-radius: var(--hp-radius-sm);
  background: var(--color-background);
  color: var(--color-text);
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease,
    transform 0.15s ease;
}
.field input:focus {
  outline: none;
  border-color: var(--hp-accent);
  box-shadow: 0 0 0 3px var(--hp-accent-soft);
}
.field input:hover:not(:focus) {
  border-color: var(--color-border-hover);
}

.gender {
  grid-column: 1 / -1;
  padding: 1rem 1.1rem;
}
.pill-group {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
}
.pill {
  position: relative;
  cursor: pointer;
}
.pill input {
  position: absolute;
  opacity: 0;
  inset: 0;
  cursor: pointer;
}
.pill span {
  display: inline-block;
  padding: 0.45rem 1rem;
  border-radius: 999px;
  border: 1px solid var(--color-border);
  background: var(--color-background);
  transition:
    transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1),
    border-color 0.2s ease,
    background 0.2s ease,
    color 0.2s ease;
}
.pill input:checked + span {
  border-color: var(--hp-accent);
  background: var(--hp-accent-soft);
  color: var(--hp-accent);
  font-weight: 600;
}
.pill:hover span {
  transform: translateY(-2px);
  border-color: var(--color-border-hover);
}

.block {
  margin-bottom: 1.1rem;
  padding: 1.15rem 1.2rem 1.2rem;
  animation: rise 0.52s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: calc(0.12s + var(--i) * 0.08s);
}
.block-title {
  font-size: 1rem;
  font-weight: 700;
  margin-bottom: 0.85rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.block-title::before {
  content: '';
  width: 4px;
  height: 1.1em;
  border-radius: 4px;
  background: linear-gradient(180deg, var(--hp-accent), var(--hp-warm));
}

.checks {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.check-row {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  position: relative;
  padding: 0.45rem 0.75rem 0.45rem 0.5rem;
  border-radius: 999px;
  border: 1px solid var(--color-border);
  background: var(--color-background);
  cursor: pointer;
  width: fit-content;
  max-width: 100%;
  transition:
    transform 0.22s cubic-bezier(0.34, 1.56, 0.64, 1),
    border-color 0.2s ease,
    background 0.2s ease,
    box-shadow 0.25s ease;
}
.chip:hover {
  transform: translateY(-2px);
  border-color: var(--color-border-hover);
  box-shadow: 0 6px 16px rgba(15, 23, 42, 0.06);
}
.chip.is-on {
  border-color: var(--hp-accent);
  background: var(--hp-accent-soft);
  box-shadow: 0 0 0 1px rgba(13, 148, 136, 0.15);
}
.sr {
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
}
.chip-box {
  position: relative;
  width: 18px;
  height: 18px;
  border-radius: 6px;
  border: 2px solid var(--color-border);
  background: var(--color-background);
  transition:
    border-color 0.2s ease,
    background 0.2s ease,
    transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
  flex-shrink: 0;
}
.chip.is-on .chip-box {
  border-color: var(--hp-accent);
  background: linear-gradient(145deg, var(--hp-accent), var(--hp-accent-2));
  transform: rotate(-6deg) scale(1.05);
  box-shadow: 0 2px 8px rgba(13, 148, 136, 0.35);
}
.chip.is-on .chip-box::after {
  content: '';
  display: block;
  width: 5px;
  height: 9px;
  margin: 1px 0 0 5px;
  border: solid #fff;
  border-width: 0 2px 2px 0;
  transform: rotate(38deg);
}
.chip-label {
  font-size: 0.92rem;
  font-weight: 500;
}

.note-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
  margin: 0.15rem 0 0 0.15rem;
  font-size: 0.86rem;
  color: var(--color-text);
  opacity: 0.88;
}
.note-preview {
  max-width: 100%;
  word-break: break-word;
}
.link-edit {
  border: none;
  background: none;
  padding: 0;
  font: inherit;
  font-weight: 600;
  color: var(--hp-accent);
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.link-edit:hover {
  color: var(--hp-accent-2);
}

.other-dialog {
  border: none;
  border-radius: var(--hp-radius);
  padding: 0;
  max-width: min(96vw, 440px);
  background: transparent;
  box-shadow: none;
}
.other-dialog::backdrop {
  background: rgba(15, 23, 42, 0.48);
  backdrop-filter: blur(2px);
}
.other-dialog__panel {
  padding: 1.25rem 1.35rem 1.2rem;
  border-radius: var(--hp-radius);
  border: 1px solid var(--color-border);
  background: var(--color-background);
  box-shadow: var(--hp-shadow-hover);
}
.other-dialog__title {
  margin: 0 0 0.5rem;
  font-size: 1.05rem;
  font-weight: 700;
}
.other-dialog__hint {
  margin: 0 0 0.85rem;
  font-size: 0.88rem;
  line-height: 1.45;
  opacity: 0.82;
}
.other-dialog__textarea {
  width: 100%;
  box-sizing: border-box;
  margin-bottom: 1rem;
  padding: 0.6rem 0.7rem;
  border: 1px solid var(--color-border);
  border-radius: var(--hp-radius-sm);
  background: var(--color-background-soft);
  color: var(--color-text);
  font: inherit;
  font-size: 0.92rem;
  line-height: 1.45;
  resize: vertical;
  min-height: 6rem;
}
.other-dialog__textarea:focus {
  outline: none;
  border-color: var(--hp-accent);
  box-shadow: 0 0 0 3px var(--hp-accent-soft);
}
.other-dialog__actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
}
.dialog-btn {
  padding: 0.5rem 1.1rem;
  border-radius: 999px;
  font-weight: 600;
  font-size: 0.9rem;
  cursor: pointer;
  border: 1px solid transparent;
}
.dialog-btn--ghost {
  border-color: var(--color-border);
  background: var(--color-background);
  color: var(--color-text);
}
.dialog-btn--ghost:hover {
  border-color: var(--color-border-hover);
}
.dialog-btn--primary {
  border: none;
  color: #fff;
  background: linear-gradient(120deg, var(--hp-accent) 0%, #0f766e 100%);
}
.dialog-btn--primary:hover {
  filter: brightness(1.05);
}

.err-banner {
  padding: 0.65rem 0.85rem;
  border-radius: var(--hp-radius-sm);
  background: rgba(192, 57, 43, 0.1);
  border: 1px solid rgba(192, 57, 43, 0.25);
  color: #b91c1c;
  font-size: 0.9rem;
  margin: 0.25rem 0 0.75rem;
}
.err-shake {
  border-style: solid;
  border-color: rgba(192, 57, 43, 0.35);
  color: #b91c1c;
  animation: shake 0.45s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
}
@keyframes shake {
  0%,
  100% {
    transform: translateX(0);
  }
  20% {
    transform: translateX(-6px);
  }
  40% {
    transform: translateX(6px);
  }
  60% {
    transform: translateX(-4px);
  }
  80% {
    transform: translateX(4px);
  }
}

.primary {
  position: relative;
  margin-top: 0.35rem;
  width: 100%;
  max-width: 320px;
  padding: 0.85rem 1.25rem;
  border: none;
  border-radius: 999px;
  font-weight: 700;
  font-size: 1rem;
  cursor: pointer;
  color: #fff;
  background: linear-gradient(120deg, var(--hp-accent) 0%, #0f766e 45%, var(--hp-accent-2) 100%);
  background-size: 180% 100%;
  box-shadow: 0 8px 28px rgba(13, 148, 136, 0.35);
  overflow: hidden;
  transition:
    transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1),
    box-shadow 0.3s ease,
    background-position 0.5s ease;
}
.primary:hover:not(:disabled) {
  transform: translateY(-2px) scale(1.01);
  box-shadow: 0 12px 32px rgba(13, 148, 136, 0.42);
  background-position: 100% 0;
}
.primary:active:not(:disabled) {
  transform: scale(0.98);
}
.primary:disabled {
  opacity: 0.65;
  cursor: not-allowed;
  transform: none;
}
.primary.busy .btn-label {
  opacity: 0.95;
}
.btn-glow {
  position: absolute;
  inset: -40%;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(255, 255, 255, 0.22),
    transparent
  );
  transform: translateX(-100%);
  animation: sheen 2.2s ease-in-out infinite;
  pointer-events: none;
}
.primary.busy .btn-glow,
.primary:disabled .btn-glow {
  animation: none;
  opacity: 0;
}
@keyframes sheen {
  0% {
    transform: translateX(-100%);
  }
  45%,
  100% {
    transform: translateX(100%);
  }
}
.btn-label {
  position: relative;
  z-index: 1;
}

/* Vue transitions */
.hp-fade-enter-active,
.hp-fade-leave-active {
  transition: opacity 0.28s ease;
}
.hp-fade-enter-from,
.hp-fade-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .hero,
  .grid,
  .block {
    animation: none;
  }
  .spinner {
    animation: none;
    border-top-color: var(--color-border);
  }
  .primary .btn-glow {
    display: none;
  }
  .err-shake {
    animation: none;
  }
}
</style>
