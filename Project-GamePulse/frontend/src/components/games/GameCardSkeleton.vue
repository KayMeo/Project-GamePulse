<template>
  <div class="skeleton-card" aria-hidden="true">
    <div class="skeleton cover"></div>

    <div class="body">
      <div class="skeleton title"></div>
      <div class="skeleton genre"></div>

      <div class="metrics">
        <div class="skeleton price"></div>
        <div class="skeleton players"></div>
      </div>

      <div class="footer">
        <div class="skeleton action"></div>
        <div class="skeleton icon"></div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.skeleton-card {
  overflow: hidden;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.skeleton {
  background: var(--color-surface-active);
  border-radius: var(--radius-sm);
  animation: pulse 1.6s ease-in-out infinite;
}

.cover {
  aspect-ratio: 460 / 215;
  border-radius: 0;
}

.body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
}

.title {
  width: 75%;
  height: 18px;
}

.genre {
  width: 30%;
  height: 24px;
}

.metrics,
.footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.metrics {
  padding-top: 4px;
}

.price {
  width: 60px;
  height: 18px;
}

.players {
  width: 70px;
  height: 18px;
}

.footer {
  padding-top: 12px;
  border-top: 1px solid var(--color-border);
}

.action {
  width: 85px;
  height: 30px;
}

.icon {
  width: 30px;
  height: 30px;
}

@keyframes pulse {
  0%, 100% {
    opacity: 0.55;
  }

  50% {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .skeleton {
    animation: none;
  }
}
</style>
