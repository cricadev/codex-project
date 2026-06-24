<script setup lang="ts">
import {
  AlarmClock,
  Bell,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Moon,
  Pause,
  Play,
  Plus,
  Radio,
  Sparkles,
  Sun,
  Trash2,
  Volume2,
  X
} from 'lucide-vue-next'

type Reminder = {
  id: string
  label: string
  dueAt: string
  createdAt: string
  triggeredAt?: string
  enabled: boolean
}

const colorMode = useColorMode()
const now = useNow({ interval: 1000 })
const reminders = useLocalStorage<Reminder[]>('neon-reminders:v1', [], { deep: true })

const form = reactive({
  label: '',
  date: '',
  time: ''
})

const audioUnlocked = ref(false)
const isRinging = ref(false)
const activeReminder = ref<Reminder | null>(null)
const alarmTimers: number[] = []
let audioContext: AudioContext | null = null

const sortedReminders = computed(() =>
  [...reminders.value].sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())
)

const upcomingReminders = computed(() =>
  sortedReminders.value.filter((reminder) => reminder.enabled && !reminder.triggeredAt)
)

const nextReminder = computed(() => upcomingReminders.value[0])

const completedCount = computed(() => reminders.value.filter((reminder) => reminder.triggeredAt).length)

const browserDate = computed(() =>
  new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(now.value)
)

const minDate = computed(() => new Date().toISOString().slice(0, 10))

const clockFace = computed(() =>
  new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }).format(now.value)
)

onMounted(() => {
  const next = new Date(Date.now() + 5 * 60 * 1000)
  form.date = toDateInput(next)
  form.time = toTimeInput(next)

  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().catch(() => undefined)
  }
})

onBeforeUnmount(() => {
  stopAlarm()
})

watch(
  now,
  () => {
    const current = Date.now()
    for (const reminder of reminders.value) {
      if (!reminder.enabled || reminder.triggeredAt) continue

      const dueTime = new Date(reminder.dueAt).getTime()
      if (Number.isFinite(dueTime) && dueTime <= current) {
        triggerReminder(reminder)
      }
    }
  },
  { immediate: true }
)

function toDateInput(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function toTimeInput(date: Date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function formatDueAt(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(value))
}

function formatRelative(value: string) {
  const diff = new Date(value).getTime() - now.value.getTime()
  const abs = Math.abs(diff)
  const minutes = Math.max(1, Math.round(abs / 60000))
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (diff < 0) return 'Due now'
  if (days > 0) return `${days}d ${hours % 24}h`
  if (hours > 0) return `${hours}h ${minutes % 60}m`
  return `${minutes}m`
}

function addReminder() {
  const label = form.label.trim()
  if (!label || !form.date || !form.time) return

  const dueAt = new Date(`${form.date}T${form.time}`)
  if (!Number.isFinite(dueAt.getTime())) return

  reminders.value.push({
    id: crypto.randomUUID(),
    label,
    dueAt: dueAt.toISOString(),
    createdAt: new Date().toISOString(),
    enabled: true
  })

  form.label = ''
}

function toggleReminder(id: string) {
  const reminder = reminders.value.find((item) => item.id === id)
  if (!reminder) return
  reminder.enabled = !reminder.enabled
}

function removeReminder(id: string) {
  reminders.value = reminders.value.filter((item) => item.id !== id)
  if (activeReminder.value?.id === id) {
    stopAlarm()
  }
}

function resetReminder(reminder: Reminder) {
  reminder.triggeredAt = undefined
  reminder.enabled = true
}

async function unlockAudio() {
  if (audioUnlocked.value) return

  audioContext = audioContext ?? new AudioContext()
  if (audioContext.state === 'suspended') {
    await audioContext.resume()
  }
  audioUnlocked.value = true
}

async function triggerReminder(reminder: Reminder) {
  reminder.triggeredAt = new Date().toISOString()
  activeReminder.value = reminder
  isRinging.value = true

  notify(reminder)
  speak(reminder.label)

  await unlockAudio().catch(() => undefined)
  startAlarm()
}

function notify(reminder: Reminder) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return

  new Notification('Reminder due', {
    body: reminder.label,
    tag: reminder.id
  })
}

function speak(label: string) {
  if (!('speechSynthesis' in window)) return

  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(label)
  utterance.rate = 0.94
  utterance.pitch = 1.1
  utterance.volume = 1
  window.speechSynthesis.speak(utterance)
}

function startAlarm() {
  if (!audioContext || !audioUnlocked.value) return

  stopAlarm(false)
  const playTone = () => {
    if (!audioContext) return

    const oscillator = audioContext.createOscillator()
    const gain = audioContext.createGain()
    oscillator.type = 'sawtooth'
    oscillator.frequency.setValueAtTime(660, audioContext.currentTime)
    oscillator.frequency.exponentialRampToValueAtTime(990, audioContext.currentTime + 0.18)
    gain.gain.setValueAtTime(0.0001, audioContext.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.18, audioContext.currentTime + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 0.55)
    oscillator.connect(gain)
    gain.connect(audioContext.destination)
    oscillator.start()
    oscillator.stop(audioContext.currentTime + 0.6)
  }

  playTone()
  alarmTimers.push(window.setInterval(playTone, 900))
}

function stopAlarm(clearActive = true) {
  for (const timer of alarmTimers.splice(0)) {
    window.clearInterval(timer)
  }

  window.speechSynthesis?.cancel()
  isRinging.value = false

  if (clearActive) {
    activeReminder.value = null
  }
}
</script>

<template>
  <main class="relative min-h-screen overflow-hidden bg-[#f6f7fb] text-slate-950 transition dark:bg-[#050816] dark:text-slate-100">
    <div class="pointer-events-none absolute inset-0">
      <div class="absolute inset-0 bg-[linear-gradient(120deg,rgba(6,182,212,0.14),transparent_35%,rgba(217,70,239,0.13)_68%,transparent)] dark:bg-[linear-gradient(120deg,rgba(6,182,212,0.18),transparent_33%,rgba(217,70,239,0.15)_68%,transparent)]" />
      <div class="absolute inset-0 bg-[linear-gradient(rgba(15,23,42,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(15,23,42,0.06)_1px,transparent_1px)] bg-[size:48px_48px] dark:bg-[linear-gradient(rgba(103,232,249,0.08)_1px,transparent_1px),linear-gradient(90deg,rgba(103,232,249,0.08)_1px,transparent_1px)] dark:bg-[size:48px_48px]" />
      <div class="absolute left-0 right-0 top-0 h-1/3 animate-scan bg-gradient-to-b from-transparent via-cyan-300/10 to-transparent" />
    </div>

    <section class="relative mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 py-5 sm:px-6 lg:px-8">
      <header class="flex flex-wrap items-center justify-between gap-3 pb-5">
        <div class="flex items-center gap-3">
          <div class="flex h-12 w-12 items-center justify-center rounded-md border border-cyan-300/40 bg-slate-950 text-cyan-200 shadow-neon">
            <AlarmClock :size="25" />
          </div>
          <div>
            <p class="text-xs font-extrabold uppercase tracking-[0.28em] text-fuchsia-600 dark:text-fuchsia-300">ChronoDeck</p>
            <h1 class="font-display text-2xl font-extrabold tracking-normal sm:text-4xl">Neon Reminders</h1>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <button class="icon-button" title="Unlock alarm audio" type="button" @click="unlockAudio">
            <Volume2 :size="20" />
          </button>
          <button
            class="icon-button"
            title="Toggle color mode"
            type="button"
            @click="colorMode.preference = colorMode.value === 'dark' ? 'light' : 'dark'"
          >
            <Sun v-if="colorMode.value === 'dark'" :size="20" />
            <Moon v-else :size="20" />
          </button>
        </div>
      </header>

      <div class="grid flex-1 gap-5 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.35fr)]">
        <section class="glass-panel relative overflow-hidden rounded-lg p-5 sm:p-6">
          <div class="absolute inset-x-0 top-0 neon-line" />
          <div class="mb-6 flex items-start justify-between gap-4">
            <div>
              <p class="text-xs font-bold uppercase tracking-[0.24em] text-cyan-600 dark:text-cyan-300">Local persistence</p>
              <h2 class="mt-2 text-xl font-extrabold sm:text-2xl">Create a reminder</h2>
            </div>
            <div class="rounded-md border border-fuchsia-400/40 bg-fuchsia-500/10 px-3 py-2 text-right">
              <p class="font-display text-lg font-bold">{{ clockFace }}</p>
              <p class="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">{{ browserDate }}</p>
            </div>
          </div>

          <form class="space-y-4" @submit.prevent="addReminder">
            <label class="block">
              <span class="mb-2 block text-xs font-extrabold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Reminder label</span>
              <input v-model="form.label" class="field" maxlength="90" placeholder="Hydrate the reactor core" required>
            </label>

            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block">
                <span class="mb-2 block text-xs font-extrabold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Date</span>
                <input v-model="form.date" class="field" :min="minDate" required type="date">
              </label>
              <label class="block">
                <span class="mb-2 block text-xs font-extrabold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Time</span>
                <input v-model="form.time" class="field" required type="time">
              </label>
            </div>

            <button class="primary-button w-full" type="submit">
              <Plus :size="18" />
              Arm Reminder
            </button>
          </form>

          <div class="mt-6 grid grid-cols-3 gap-3">
            <div class="rounded-md border border-slate-200 bg-white/70 p-3 dark:border-cyan-300/15 dark:bg-slate-950/50">
              <p class="text-xs font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Queued</p>
              <p class="mt-2 font-display text-3xl font-extrabold">{{ upcomingReminders.length }}</p>
            </div>
            <div class="rounded-md border border-slate-200 bg-white/70 p-3 dark:border-cyan-300/15 dark:bg-slate-950/50">
              <p class="text-xs font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Done</p>
              <p class="mt-2 font-display text-3xl font-extrabold">{{ completedCount }}</p>
            </div>
            <div class="rounded-md border border-slate-200 bg-white/70 p-3 dark:border-cyan-300/15 dark:bg-slate-950/50">
              <p class="text-xs font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Audio</p>
              <p class="mt-2 text-sm font-extrabold" :class="audioUnlocked ? 'text-emerald-500' : 'text-amber-500'">
                {{ audioUnlocked ? 'Ready' : 'Tap' }}
              </p>
            </div>
          </div>

          <div class="mt-6 rounded-md border border-cyan-300/25 bg-cyan-400/10 p-4">
            <div class="flex items-center gap-3">
              <Radio class="text-cyan-500 dark:text-cyan-200" :size="20" />
              <div>
                <p class="text-sm font-extrabold">Next transmission</p>
                <p class="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {{ nextReminder ? `${nextReminder.label} in ${formatRelative(nextReminder.dueAt)}` : 'No active reminders queued.' }}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section class="glass-panel relative overflow-hidden rounded-lg p-5 sm:p-6">
          <div class="absolute inset-x-0 top-0 neon-line" />
          <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p class="text-xs font-bold uppercase tracking-[0.24em] text-fuchsia-600 dark:text-fuchsia-300">Alarm queue</p>
              <h2 class="mt-2 text-xl font-extrabold sm:text-2xl">Mission timeline</h2>
            </div>
            <div class="flex items-center gap-2 rounded-md border border-slate-200 bg-white/70 px-3 py-2 text-sm font-bold dark:border-cyan-300/15 dark:bg-slate-950/50">
              <Sparkles :size="16" class="text-fuchsia-500" />
              Browser stored
            </div>
          </div>

          <div v-if="sortedReminders.length" class="space-y-3">
            <article
              v-for="reminder in sortedReminders"
              :key="reminder.id"
              class="group rounded-lg border p-4 transition"
              :class="[
                reminder.triggeredAt
                  ? 'border-emerald-300/60 bg-emerald-400/10'
                  : reminder.enabled
                    ? 'border-cyan-300/40 bg-white/76 shadow-neon dark:bg-slate-950/58'
                    : 'border-slate-200 bg-white/55 opacity-70 dark:border-slate-700 dark:bg-slate-950/40'
              ]"
            >
              <div class="flex items-start gap-3">
                <div
                  class="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-md"
                  :class="reminder.triggeredAt ? 'bg-emerald-500 text-white' : 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-200'"
                >
                  <CheckCircle2 v-if="reminder.triggeredAt" :size="20" />
                  <BellRing v-else-if="reminder.enabled" :size="20" />
                  <Bell v-else :size="20" />
                </div>

                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <div class="min-w-0">
                      <h3 class="break-words text-base font-extrabold sm:text-lg">{{ reminder.label }}</h3>
                      <p class="mt-1 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                        <CalendarClock :size="16" />
                        {{ formatDueAt(reminder.dueAt) }}
                      </p>
                    </div>
                    <span class="rounded-md border px-2.5 py-1 text-xs font-extrabold uppercase tracking-[0.16em]" :class="reminder.triggeredAt ? 'border-emerald-300/70 text-emerald-600 dark:text-emerald-200' : 'border-fuchsia-300/60 text-fuchsia-600 dark:text-fuchsia-200'">
                      {{ reminder.triggeredAt ? 'Fired' : formatRelative(reminder.dueAt) }}
                    </span>
                  </div>

                  <div class="mt-4 flex flex-wrap gap-2">
                    <button class="icon-button h-10 w-10" :title="reminder.enabled ? 'Pause reminder' : 'Enable reminder'" type="button" @click="toggleReminder(reminder.id)">
                      <Pause v-if="reminder.enabled" :size="17" />
                      <Play v-else :size="17" />
                    </button>
                    <button v-if="reminder.triggeredAt" class="icon-button h-10 w-10" title="Arm again" type="button" @click="resetReminder(reminder)">
                      <BellRing :size="17" />
                    </button>
                    <button class="danger-button" title="Delete reminder" type="button" @click="removeReminder(reminder.id)">
                      <Trash2 :size="17" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          </div>

          <div v-else class="flex min-h-[360px] flex-col items-center justify-center rounded-lg border border-dashed border-cyan-300/35 bg-white/50 p-8 text-center dark:bg-slate-950/35">
            <div class="mb-5 flex h-20 w-20 items-center justify-center rounded-full border border-cyan-300/40 bg-cyan-400/10 text-cyan-500 animate-pulseRing">
              <BellRing :size="34" />
            </div>
            <h3 class="text-xl font-extrabold">No reminders armed</h3>
            <p class="mt-2 max-w-sm text-sm text-slate-600 dark:text-slate-300">Create one on the left and keep this tab open when it is time to fire.</p>
          </div>
        </section>
      </div>
    </section>

    <Transition
      enter-active-class="transition duration-200"
      enter-from-class="opacity-0 translate-y-3"
      leave-active-class="transition duration-150"
      leave-to-class="opacity-0 translate-y-3"
    >
      <div v-if="isRinging && activeReminder" class="fixed inset-x-4 bottom-4 z-20 mx-auto max-w-2xl rounded-lg border border-fuchsia-300/50 bg-slate-950 p-4 text-white shadow-magenta sm:p-5">
        <div class="flex items-start gap-4">
          <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-fuchsia-500 text-white">
            <BellRing :size="24" />
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-xs font-extrabold uppercase tracking-[0.24em] text-cyan-200">Reminder due</p>
            <h2 class="mt-1 break-words text-xl font-extrabold">{{ activeReminder.label }}</h2>
          </div>
          <button class="icon-button border-white/20 bg-white/10 text-white hover:text-cyan-200" title="Dismiss alarm" type="button" @click="stopAlarm()">
            <X :size="19" />
          </button>
        </div>
      </div>
    </Transition>
  </main>
</template>
