<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { apiGet, apiPost, exportCsvUrl } from '../api/client.js'

const props = defineProps({
  id: {
    type: String,
    required: true,
  },
})

const route = useRoute()
const planId = computed(() => Number(props.id))

const MOTIVATION_QUOTES = [
  '每一步坚持，都是更接近理想的自己。',
  '今天的选择，塑造明天的体态与自信。',
  '小改变叠加大成果，你已经走在对的路上了。',
  '不为捷径，只为健康——你值得被认真对待。',
  '汗水从不说谎，自律让身体重获轻盈。',
  '目标在远方，脚下的每一餐、每一次运动都算数。',
]

const headlineQuote = computed(() => {
  const id = planId.value
  if (!Number.isFinite(id) || id < 1) return MOTIVATION_QUOTES[0]
  return MOTIVATION_QUOTES[(id - 1) % MOTIVATION_QUOTES.length]
})

const loading = ref(true)
const error = ref('')
const payload = ref(null)

const mealLabel = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
  snack: '加餐',
  exercise: '运动',
}

const days = computed(() => {
  const list = payload.value?.dailyPlans ?? []
  const map = new Map()
  for (const row of list) {
    const d = row.day_index
    if (!map.has(d)) map.set(d, [])
    map.get(d).push(row)
  }
  return [...map.entries()].sort((a, b) => a[0] - b[0])
})

const regeneratingWeek = ref(false)
const swappingMeals = ref({})

const videoDialogRef = ref(null)
const videoSearchQuery = ref('')

const MEAL_REFRESH = new Set(['breakfast', 'lunch', 'dinner', 'snack'])
const INTAKE_MEALS = new Set(['breakfast', 'lunch', 'dinner', 'snack'])

function swapKey(dayIndex, mealType) {
  return `${Number(dayIndex)}-${mealType}`
}

function followAlongSearchQuery(description) {
  let q = String(description || '')
    .replace(/（避开：[^）]*）/g, '')
    .replace(/；训练前后注意补水/g, '')
    .replace(/\s*·\s*约\s*[\d.]+\s*kcal.*$/i, '')
    .trim()
  if (q.length > 72) q = `${q.slice(0, 72)}…`
  return q ? `${q} 跟练` : '居家健身 跟练'
}

function bilibiliSearchUrl(keyword) {
  return `https://search.bilibili.com/all?keyword=${encodeURIComponent(keyword)}`
}

function youtubeSearchUrl(keyword) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(keyword)}`
}

function openExerciseVideos(row) {
  videoSearchQuery.value = followAlongSearchQuery(row.description)
  nextTick(() => videoDialogRef.value?.showModal())
}

function closeVideoDialog() {
  videoDialogRef.value?.close()
}

/** 当日饮食（四餐）摄入热量合计 */
function dayIntakeTotal(rows) {
  let sum = 0
  for (const r of rows) {
    if (INTAKE_MEALS.has(normMealType(r.meal_type))) sum += Number(r.calories) || 0
  }
  return Math.round(sum)
}

function normMealType(mt) {
  return String(mt ?? '')
    .toLowerCase()
    .trim()
}

function normalizeDailyRow(row) {
  if (!row) return null
  return {
    ...row,
    id: Number(row.id),
    day_index: Number(row.day_index ?? row.dayIndex),
    meal_type: normMealType(row.meal_type ?? row.mealType),
    description: row.description,
    calories: Number(row.calories),
    generated_at: row.generated_at ?? row.generatedAt,
  }
}

/** 运动消耗：优先用库里的数；旧数据为 0 时按文案粗估，保证页面上始终有数字 */
function exerciseBurnKcal(row) {
  const c = Number(row.calories)
  if (Number.isFinite(c) && c > 0) return Math.round(c)
  const s = String(row.description || '')
  let base = 260
  if (s.includes('散步')) base = 120
  if (s.includes('拉伸')) base = 55
  if (s.includes('瑜伽')) base = 140
  if (s.includes('跑步') || s.includes('慢跑') || s.includes('快走')) base = 300
  if (s.includes('游泳')) base = 380
  if (s.includes('力量')) base = 240
  return Math.min(620, Math.max(40, Math.round(base)))
}

async function refreshMeal(dayIndex, row) {
  if (!MEAL_REFRESH.has(normMealType(row.meal_type))) return
  const key = swapKey(dayIndex, normMealType(row.meal_type))
  swappingMeals.value[key] = true
  error.value = ''
  try {
    const res = await apiPost(
      `/api/plans/${planId.value}/days/${dayIndex}/meals/${normMealType(row.meal_type)}/refresh`,
      { variation: Date.now() + Math.floor(Math.random() * 1_000_000) }
    )
    const updated = normalizeDailyRow(res.dailyPlan)
    if (!updated) return
    const di = updated.day_index
    const mt = updated.meal_type
    const prev = payload.value?.dailyPlans ?? []
    const next = prev.map((r) => {
      const same =
        Number(r.day_index) === Number(di) && normMealType(r.meal_type) === mt
      return same ? normalizeDailyRow({ ...r, ...updated }) : r
    })
    payload.value = { ...payload.value, dailyPlans: next }
  } catch (e) {
    error.value = e.message || '更换失败'
  } finally {
    swappingMeals.value[key] = false
  }
}

async function load() {
  loading.value = true
  error.value = ''
  payload.value = null
  try {
    const data = await apiGet(`/api/plans/${planId.value}`)
    const plans = (data.dailyPlans ?? []).map((r) => normalizeDailyRow(r)).filter(Boolean)
    payload.value = { ...data, dailyPlans: plans }
  } catch (e) {
    error.value = e.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function regenerateWeek() {
  regeneratingWeek.value = true
  error.value = ''
  try {
    const res = await apiPost(`/api/plans/${planId.value}/regenerate-week`, {
      variation: Date.now() + Math.floor(Math.random() * 1_000_000),
    })
    const list = (res.dailyPlans ?? []).map((r) => normalizeDailyRow(r)).filter(Boolean)
    payload.value = { ...payload.value, dailyPlans: list }
  } catch (e) {
    error.value = e.message || '重新生成失败'
  } finally {
    regeneratingWeek.value = false
  }
}

function openExport() {
  window.open(exportCsvUrl(planId.value), '_blank', 'noopener,noreferrer')
}

onMounted(load)
watch(
  () => route.params.id,
  () => load(),
)
</script>

<template>
  <div class="page">
    <nav class="nav">
      <router-link to="/" class="back-link">
        <span class="back-ico" aria-hidden="true">←</span>
        返回新建
      </router-link>
    </nav>

    <Transition name="hp-fade" mode="out-in">
      <div v-if="loading" key="ld" class="state-card">
        <div class="spinner" aria-hidden="true" />
        <p>加载计划…</p>
      </div>
      <p v-else-if="error && !payload" key="er" class="state-card err">{{ error }}</p>
      <div v-else-if="payload" key="ok" class="content">
        <header class="head card-surface">
          <div class="head-text">
            <p class="eyebrow">计划详情</p>
            <h1 class="title title--quote">{{ headlineQuote }}</h1>
          </div>
          <div class="actions">
            <button type="button" class="secondary" @click="load">刷新</button>
            <button
              type="button"
              class="secondary"
              :class="{ working: regeneratingWeek }"
              :disabled="regeneratingWeek"
              @click="regenerateWeek"
            >
              {{ regeneratingWeek ? '生成中…' : '重新生成这一周' }}
            </button>
            <button type="button" class="primary" @click="openExport">导出 CSV</button>
          </div>
        </header>

        <section class="summary card-surface">
          <p>
            <strong>体重</strong>：{{ payload.plan.current_weight }} kg →
            {{ payload.plan.target_weight }} kg（{{ payload.plan.target_days }} 天）
          </p>
          <p><strong>性别</strong>：{{ payload.plan.gender === 'male' ? '男' : '女' }}</p>
          <p>
            <strong>年龄</strong>：{{
              payload.plan.age != null && payload.plan.age !== '' ? `${payload.plan.age} 岁` : '—'
            }}
          </p>
          <p v-if="payload.allergens?.length" class="row-tags">
            <strong>过敏原</strong>
            <span v-for="a in payload.allergens" :key="a.id" class="badge">
              {{ a.name }}<template v-if="a.customValue"> · {{ a.customValue }}</template>
            </span>
          </p>
          <p v-if="payload.dietPreferences?.length" class="row-tags">
            <strong>饮食</strong>
            <span v-for="a in payload.dietPreferences" :key="a.id" class="badge">
              {{ a.name }}<template v-if="a.customValue"> · {{ a.customValue }}</template>
            </span>
          </p>
          <p v-if="payload.exercisePreferences?.length" class="row-tags">
            <strong>运动</strong>
            <span v-for="a in payload.exercisePreferences" :key="a.id" class="badge">
              {{ a.name }}<template v-if="a.customValue"> · {{ a.customValue }}</template>
            </span>
          </p>
        </section>

        <Transition name="hp-fade">
          <p v-if="error" class="err-banner">{{ error }}</p>
        </Transition>

        <section
          v-for="[day, rows] in days"
          :key="day"
          class="day card-surface"
          :style="{ '--stagger': day }"
        >
          <div class="day-head">
            <h2>第 {{ day }} 天</h2>
          </div>
          <p class="day-intake-total">
            本日饮食摄入合计：<strong>{{ dayIntakeTotal(rows) }}</strong> kcal（早餐至加餐，不含运动）
          </p>
          <ul class="rows">
            <li v-for="row in rows" :key="row.id" class="meal-row">
              <div class="meal-row-head">
                <span class="meal">{{ mealLabel[row.meal_type] || row.meal_type }}</span>
                <span v-if="normMealType(row.meal_type) === 'exercise'" class="kcal kcal--burn">
                  运动消耗：{{ exerciseBurnKcal(row) }} kcal
                </span>
                <span v-else class="kcal">摄入约 {{ row.calories }} kcal</span>
              </div>
              <p class="desc">{{ row.description }}</p>
              <div class="meal-row-actions">
                <button
                  v-if="MEAL_REFRESH.has(normMealType(row.meal_type))"
                  type="button"
                  class="action-btn"
                  :class="{ working: swappingMeals[swapKey(day, normMealType(row.meal_type))] }"
                  :disabled="swappingMeals[swapKey(day, normMealType(row.meal_type))]"
                  @click="refreshMeal(day, row)"
                >
                  {{ swappingMeals[swapKey(day, normMealType(row.meal_type))] ? '生成中…' : '换一份' }}
                </button>
                <button
                  v-else-if="normMealType(row.meal_type) === 'exercise'"
                  type="button"
                  class="action-btn action-btn--accent"
                  @click="openExerciseVideos(row)"
                >
                  跟练视频
                </button>
              </div>
            </li>
          </ul>
        </section>

        <dialog ref="videoDialogRef" class="video-dialog" @cancel.prevent="closeVideoDialog">
          <div class="video-dialog__panel">
            <h3 class="video-dialog__title">跟练视频</h3>
            <p class="video-dialog__hint">
              将使用下方关键词在视频平台搜索，请在结果页自行选择合适的跟练内容（第三方链接，非本应用托管）。
            </p>
            <p class="video-dialog__query">{{ videoSearchQuery }}</p>
            <div class="video-dialog__links">
              <a
                class="video-link"
                :href="bilibiliSearchUrl(videoSearchQuery)"
                target="_blank"
                rel="noopener noreferrer"
              >
                在哔哩哔哩搜索
              </a>
              <a
                class="video-link video-link--yt"
                :href="youtubeSearchUrl(videoSearchQuery)"
                target="_blank"
                rel="noopener noreferrer"
              >
                在 YouTube 搜索
              </a>
            </div>
            <button type="button" class="video-dialog__close" @click="closeVideoDialog">关闭</button>
          </div>
        </dialog>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.page {
  max-width: 800px;
  margin: 0 auto;
}

.nav {
  margin-bottom: 1rem;
}
.back-link {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-weight: 600;
  color: var(--hp-accent);
  text-decoration: none;
  padding: 0.35rem 0.6rem;
  margin: -0.35rem -0.6rem;
  border-radius: 999px;
  transition:
    background 0.2s ease,
    transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.back-link:hover {
  background: var(--hp-accent-soft);
  transform: translateX(-3px);
}
.back-ico {
  display: inline-block;
  transition: transform 0.25s ease;
}
.back-link:hover .back-ico {
  transform: translateX(-4px);
}

.state-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  padding: 2.25rem 1.25rem;
  border-radius: var(--hp-radius);
  border: 1px dashed var(--color-border);
  background: var(--color-background-soft);
  color: var(--color-text);
}
.state-card.err {
  border-style: solid;
  border-color: rgba(192, 57, 43, 0.35);
  color: #b91c1c;
}
.spinner {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 3px solid var(--color-border);
  border-top-color: var(--hp-accent);
  animation: spin 0.72s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.content {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.card-surface {
  border-radius: var(--hp-radius);
  border: 1px solid var(--color-border);
  background: var(--color-background-soft);
  background: color-mix(in srgb, var(--color-background) 90%, transparent);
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

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.1rem 1.2rem;
  animation: rise 0.48s cubic-bezier(0.22, 1, 0.36, 1) both;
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
.eyebrow {
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--hp-accent);
  margin-bottom: 0.2rem;
}
.title {
  font-size: clamp(1.45rem, 3.5vw, 1.85rem);
  font-weight: 800;
  letter-spacing: -0.03em;
  background: linear-gradient(120deg, var(--color-heading) 0%, var(--hp-accent) 60%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.title--quote {
  font-size: clamp(1.12rem, 2.8vw, 1.42rem);
  font-weight: 700;
  line-height: 1.35;
  letter-spacing: -0.02em;
  max-width: 28em;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
}
.primary,
.secondary {
  padding: 0.5rem 1rem;
  border-radius: 999px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
  transition:
    transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1),
    box-shadow 0.25s ease,
    background 0.2s ease,
    border-color 0.2s ease;
}
.primary {
  background: linear-gradient(120deg, var(--hp-accent), #0f766e);
  color: #fff;
  box-shadow: 0 6px 20px rgba(13, 148, 136, 0.3);
}
.primary:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 26px rgba(13, 148, 136, 0.38);
}
.secondary {
  background: var(--color-background);
  color: var(--color-text);
  border-color: var(--color-border);
}
.secondary:hover:not(:disabled) {
  transform: translateY(-2px);
  border-color: var(--hp-accent);
  color: var(--hp-accent);
}
.secondary:disabled {
  opacity: 0.55;
  cursor: not-allowed;
  transform: none;
}
.secondary.working {
  position: relative;
  overflow: hidden;
}
.secondary.working::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    110deg,
    transparent 40%,
    rgba(13, 148, 136, 0.12) 50%,
    transparent 60%
  );
  animation: sweep 1.1s linear infinite;
}
@keyframes sweep {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(100%);
  }
}

.summary {
  padding: 1rem 1.15rem;
  animation: rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: 0.06s;
}
.summary p {
  margin: 0.4rem 0;
}
.row-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.4rem 0.6rem;
}
.row-tags strong {
  margin-right: 0.15rem;
}
.badge {
  display: inline-block;
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  font-size: 0.82rem;
  font-weight: 500;
  background: var(--hp-accent-soft);
  color: var(--hp-accent);
  border: 1px solid rgba(13, 148, 136, 0.2);
  transition: transform 0.2s ease;
}
.badge:hover {
  transform: scale(1.03);
}

.err-banner {
  padding: 0.6rem 0.85rem;
  border-radius: var(--hp-radius-sm);
  background: rgba(192, 57, 43, 0.1);
  border: 1px solid rgba(192, 57, 43, 0.28);
  color: #b91c1c;
  font-size: 0.9rem;
}

.day {
  padding: 1rem 1.1rem 1.05rem;
  animation: rise 0.48s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: calc(0.08s + (var(--stagger) - 1) * 0.055s);
}
.day-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.65rem;
}
.day-head h2 {
  font-size: 1.08rem;
  font-weight: 700;
}
.day-intake-total {
  margin: 0 0 0.75rem;
  font-size: 0.88rem;
  line-height: 1.45;
  color: var(--color-text);
  opacity: 0.88;
}
.day-intake-total strong {
  font-variant-numeric: tabular-nums;
  color: var(--hp-accent);
}
.sm {
  font-size: 0.82rem;
  padding: 0.38rem 0.75rem;
}
.rows {
  list-style: none;
  padding: 0;
  margin: 0;
}
.meal-row {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.65rem 0.45rem;
  margin: 0 -0.35rem;
  border-radius: var(--hp-radius-sm);
  border-top: 1px solid var(--color-border);
  transition:
    background 0.22s ease,
    transform 0.2s ease;
}
.meal-row:first-child {
  border-top: none;
  padding-top: 0.2rem;
}
.meal-row:hover {
  background: var(--hp-accent-soft);
  transform: translateX(2px);
}
.meal-row-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
}
.meal {
  font-weight: 700;
  font-size: 0.88rem;
  color: var(--hp-accent);
}
.desc {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 0.92rem;
}
.kcal {
  font-variant-numeric: tabular-nums;
  opacity: 0.8;
  white-space: nowrap;
  font-size: 0.85rem;
}
.kcal--burn {
  color: var(--hp-warm, #d97706);
  opacity: 0.95;
  font-weight: 600;
}
.meal-row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}
.action-btn {
  align-self: flex-start;
  padding: 0.32rem 0.75rem;
  border-radius: 999px;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid var(--color-border);
  background: var(--color-background);
  color: var(--hp-accent);
  transition:
    border-color 0.2s ease,
    background 0.2s ease,
    transform 0.2s ease;
}
.action-btn:hover:not(:disabled) {
  border-color: var(--hp-accent);
  background: var(--hp-accent-soft);
  transform: translateY(-1px);
}
.action-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
  transform: none;
}
.action-btn.working {
  position: relative;
  overflow: hidden;
}
.action-btn.working::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    110deg,
    transparent 40%,
    rgba(13, 148, 136, 0.12) 50%,
    transparent 60%
  );
  animation: sweep 1.1s linear infinite;
}
.action-btn--accent {
  border-color: rgba(13, 148, 136, 0.35);
  background: linear-gradient(120deg, var(--hp-accent-soft), transparent);
}

.video-dialog {
  border: none;
  border-radius: var(--hp-radius);
  padding: 0;
  max-width: min(96vw, 420px);
  background: transparent;
}
.video-dialog::backdrop {
  background: rgba(15, 23, 42, 0.48);
  backdrop-filter: blur(2px);
}
.video-dialog__panel {
  padding: 1.2rem 1.3rem 1.1rem;
  border-radius: var(--hp-radius);
  border: 1px solid var(--color-border);
  background: var(--color-background);
  box-shadow: var(--hp-shadow-hover);
}
.video-dialog__title {
  margin: 0 0 0.45rem;
  font-size: 1.05rem;
  font-weight: 700;
}
.video-dialog__hint {
  margin: 0 0 0.65rem;
  font-size: 0.84rem;
  line-height: 1.45;
  opacity: 0.82;
}
.video-dialog__query {
  margin: 0 0 0.85rem;
  padding: 0.5rem 0.65rem;
  border-radius: var(--hp-radius-sm);
  background: var(--hp-accent-soft);
  font-size: 0.88rem;
  word-break: break-word;
}
.video-dialog__links {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 0.85rem;
}
.video-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.55rem 0.85rem;
  border-radius: var(--hp-radius-sm);
  font-weight: 600;
  font-size: 0.88rem;
  text-decoration: none;
  color: #fff;
  background: linear-gradient(120deg, #fb7299, #ff8fa3);
}
.video-link--yt {
  background: linear-gradient(120deg, #c00, #e53935);
}
.video-link:hover {
  filter: brightness(1.06);
}
.video-dialog__close {
  width: 100%;
  padding: 0.45rem;
  border-radius: var(--hp-radius-sm);
  border: 1px solid var(--color-border);
  background: var(--color-background);
  font-weight: 600;
  cursor: pointer;
}
.video-dialog__close:hover {
  border-color: var(--hp-accent);
  color: var(--hp-accent);
}

.hp-fade-enter-active,
.hp-fade-leave-active {
  transition: opacity 0.28s ease;
}
.hp-fade-enter-from,
.hp-fade-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .head,
  .summary,
  .day {
    animation: none;
  }
  .spinner {
    animation: none;
    border-top-color: var(--color-border);
  }
  .meal-row:hover {
    transform: none;
  }
  .secondary.working::after,
  .action-btn.working::after {
    animation: none;
  }
  .back-link:hover,
  .primary:hover,
  .secondary:hover:not(:disabled) {
    transform: none;
  }
}
</style>
