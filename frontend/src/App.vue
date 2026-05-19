<script setup>
import { RouterLink, RouterView } from 'vue-router'
</script>

<template>
  <div class="app">
    <header class="top">
      <div class="top-inner">
        <RouterLink to="/" class="brand">
          <span class="brand-mark" aria-hidden="true" />
          <span class="brand-text">Health Planner</span>
        </RouterLink>
        <span class="tagline">一周吃练 · 本地生成</span>
      </div>
    </header>
    <main class="main">
      <RouterView v-slot="{ Component }">
        <Transition name="hp-page" mode="out-in">
          <component :is="Component" />
        </Transition>
      </RouterView>
    </main>
  </div>
</template>

<style scoped>
.app {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}
.top {
  position: sticky;
  top: 0;
  z-index: 20;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--color-border);
  background: var(--color-background-soft);
  background: color-mix(in srgb, var(--color-background) 82%, transparent);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}
.top-inner {
  max-width: 960px;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  font-weight: 700;
  font-size: 1.15rem;
  letter-spacing: -0.02em;
  color: var(--color-heading);
  text-decoration: none;
  transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), color 0.2s ease;
}
.brand:hover {
  color: var(--hp-accent);
  transform: translateY(-1px);
}
.brand:active {
  transform: scale(0.97);
}
.brand-mark {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--hp-accent), var(--hp-accent-2));
  box-shadow: 0 0 0 3px var(--hp-accent-soft);
  animation: pulse-dot 2.4s ease-in-out infinite;
}
@keyframes pulse-dot {
  0%,
  100% {
    transform: scale(1);
    opacity: 1;
  }
  50% {
    transform: scale(1.15);
    opacity: 0.85;
  }
}
@media (prefers-reduced-motion: reduce) {
  .brand-mark {
    animation: none;
  }
  .brand:hover {
    transform: none;
  }
}
.tagline {
  font-size: 0.8rem;
  opacity: 0.65;
  font-weight: 500;
}
.main {
  flex: 1;
  padding: 1.5rem 1rem 2.5rem;
  max-width: 960px;
  margin: 0 auto;
  width: 100%;
}
</style>
