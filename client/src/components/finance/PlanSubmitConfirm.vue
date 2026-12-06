<template>
  <div
    v-if="open"
    ref="root"
    class="psc-overlay"
    role="alertdialog"
    aria-modal="true"
    aria-labelledby="psc-title"
    aria-describedby="psc-desc"
    tabindex="-1"
    @click.self="!busy && $emit('cancel')"
    @keydown.esc.stop.prevent="!busy && $emit('cancel')"
  >
    <div class="psc-panel">
      <div class="psc-icon" aria-hidden="true">🔒</div>
      <h3 id="psc-title" class="psc-title">{{ title }}</h3>
      <p id="psc-desc" class="psc-desc">
        Once submitted, this plan <strong>can no longer be changed</strong>. Only the super admin can unlock it.
        Please check the details carefully.
      </p>

      <dl class="psc-rows">
        <div v-for="row in rows" :key="row.label" class="psc-row">
          <dt>{{ row.label }}</dt>
          <dd :class="{ 'psc-row__strong': row.strong }">{{ row.value }}</dd>
        </div>
      </dl>

      <div class="psc-actions">
        <button ref="backBtn" type="button" class="psc-btn psc-btn--ghost" :disabled="busy" @click="$emit('cancel')">
          Go back and check
        </button>
        <button type="button" class="psc-btn psc-btn--primary" :disabled="busy" @click="$emit('confirm')">
          {{ busy ? 'Submitting…' : 'Submit, I have checked it' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { nextTick, ref, watch } from 'vue';

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: 'Submit this plan?' },
  /** [{ label, value, strong? }] — what is being submitted. */
  rows: { type: Array, default: () => [] },
  busy: { type: Boolean, default: false },
});
defineEmits(['confirm', 'cancel']);

const root = ref(null);
const backBtn = ref(null);

// Focus "Go back" first, so a stray Enter never submits by accident.
watch(
  () => props.open,
  async (open) => {
    if (!open) return;
    await nextTick();
    (backBtn.value || root.value)?.focus();
  },
);
</script>

<style scoped>
.psc-overlay {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(15, 23, 42, 0.55);
  outline: none;
}
.psc-panel {
  width: min(420px, 100%);
  padding: 22px 22px 18px;
  border-radius: 12px;
  background: var(--bg-primary, #fff);
  border: 1px solid var(--border-light, #e2e8f0);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.3);
  text-align: center;
}
.psc-icon {
  width: 44px;
  height: 44px;
  margin: 0 auto 10px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.25rem;
  background: rgba(217, 119, 6, 0.12);
}
.psc-title {
  margin: 0 0 6px;
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--text-primary, #0f172a);
}
.psc-desc {
  margin: 0 0 14px;
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--text-secondary, #475569);
}
.psc-desc strong { color: #b45309; }
.psc-rows {
  margin: 0 0 16px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--bg-secondary, #f8fafc);
  border: 1px solid var(--border-light, #e2e8f0);
  text-align: left;
}
.psc-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 4px 0;
  font-size: 0.875rem;
}
.psc-row + .psc-row { border-top: 1px dashed var(--border-light, #e2e8f0); }
.psc-row dt { color: var(--text-secondary, #64748b); }
.psc-row dd { margin: 0; font-weight: 600; color: var(--text-primary, #0f172a); text-align: right; overflow-wrap: anywhere; }
.psc-row__strong { font-size: 1rem; }
.psc-actions { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
.psc-btn {
  min-height: 38px;
  padding: 8px 16px;
  border-radius: 8px;
  font: inherit;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
}
.psc-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.psc-btn--ghost {
  background: transparent;
  border-color: var(--border-medium, #cbd5e1);
  color: var(--text-primary, #0f172a);
}
.psc-btn--ghost:hover:not(:disabled) { background: var(--bg-secondary, #f1f5f9); }
.psc-btn--primary { background: var(--color-primary, #2563eb); color: #fff; }
.psc-btn--primary:hover:not(:disabled) { filter: brightness(0.93); }
.psc-btn:focus-visible { outline: none; box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.3); }
</style>
