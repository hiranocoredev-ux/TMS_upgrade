<template>
  <div v-if="isOpen" class="modal-overlay">
    <div class="modal-content" @click.stop>
      <div class="modal-header">
        <h2>{{ isLocked ? 'Monthly Plan' : isEditing ? 'Edit Monthly Plan' : 'Create Monthly Plan' }}</h2>
        <button @click="close" class="modal-close">×</button>
      </div>

      <div class="modal-body">
        <div v-if="isLocked" class="plan-lock-banner" role="status">
          <span class="plan-lock-banner__icon" aria-hidden="true">🔒</span>
          <span>
            <strong>Submitted{{ submittedLabel ? ` on ${submittedLabel}` : '' }}.</strong>
            This plan can no longer be changed.
            <template v-if="plan?.released"> It is in the released all-teams summary.</template>
            <template v-if="!isPlanAdmin">Ask the super admin or Admin if it must be corrected.</template>
          </span>
        </div>
        <div v-else-if="releasedForMe" class="plan-lock-banner" role="status">
          <span class="plan-lock-banner__icon" aria-hidden="true">📢</span>
          <span>
            <strong>Released to all teams.</strong>
            It was shared with everyone on Friday at 5 PM, so only the super admin or Admin can change it now.
          </span>
        </div>
        <p v-else-if="isEditing" class="plan-edit-note">
          Not submitted yet. It locks when you submit it.
        </p>

        <form @submit.prevent="requestSubmit">
          <!-- User (only show when editing or if no selectedUserId) -->
          <div v-if="isEditing || !selectedUserId" class="form-group">
            <label>User *</label>
            <select
              v-model="formData.userId"
              required
              :disabled="isEditing"
              ref="firstInput"
            >
              <option value="">Select User</option>
              <option
                v-for="user in users"
                :key="user.id"
                :value="user.id"
              >
                {{ user.name || user.email }}
              </option>
            </select>
          </div>

          <!-- Month -->
          <div class="form-group">
            <label>Month *</label>
            <MonthSelector
              v-model="formData.month"
              :disabled="isEditing"
            />
          </div>

          <!-- Goal -->
          <div class="form-group">
            <label>Monthly Financial Goal *</label>
            <input
              v-model.number="formData.monthlyFinancialGoal"
              type="number"
              min="0"
              step="0.01"
              required
              :disabled="isReadOnly"
            />
          </div>

          <!-- Note -->
          <div class="form-group">
            <label>Note</label>
            <ReportRichEditor
              v-model="formData.note"
              class="plan-note-editor"
              :disabled="isReadOnly"
            />
          </div>

          <!-- Actions -->
          <div class="form-actions">
            <button
              type="button"
              class="btn-cancel"
              @click="close"
            >
              {{ isReadOnly ? 'Close' : 'Cancel' }}
            </button>

            <button
              v-if="isLocked && isPlanAdmin"
              type="button"
              class="btn-unlock"
              :disabled="unlocking"
              @click="unlock"
            >
              {{ unlocking ? 'Unlocking…' : '🔓 Unlock' }}
            </button>

            <button
              v-if="!isReadOnly"
              type="submit"
              class="btn-primary"
              :disabled="saving || !isValid"
            >
              Submit plan
            </button>
          </div>
        </form>
      </div>

      <PlanSubmitConfirm
        :open="confirmOpen"
        title="Submit this monthly plan?"
        :rows="confirmRows"
        :busy="saving"
        @cancel="confirmOpen = false"
        @confirm="save"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, nextTick } from 'vue';
import { useFinance } from '../../composables/useFinance';
import { fetchUsers } from '../../services/users';
import MonthSelector from './MonthSelector.vue';
import ReportRichEditor from '../reports/ReportRichEditor.vue';
import PlanSubmitConfirm from './PlanSubmitConfirm.vue';
import { unlockMonthlyPlan, apiErrorMessage } from '../../services/finance';
import { useAuthStore } from '../../composables/useAuth';
import { hasAnyRole } from '../../utils/permissions';
import { ROLES } from '../../constants/roles';

const props = defineProps({
  isOpen: {
    type: Boolean,
    required: true
  },
  plan: {
    type: Object,
    default: null
  },
  selectedUserId: {
    type: String,
    default: ''
  },
  /** Preselects the month when the dialog is opened from a month column. */
  defaultMonth: {
    type: String,
    default: ''
  }
});

const emit = defineEmits(['close', 'saved']);

const { addMonthlyPlan, editMonthlyPlan } = useFinance();

const users = ref([]);
const saving = ref(false);

const isEditing = computed(() => !!props.plan?._id);

const authStore = useAuthStore();
/** Super admin or Admin: may unlock a submitted plan and change a released one. */
const isPlanAdmin = computed(() => hasAnyRole(authStore.user, [ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMIN]));
/** Submitted plans are read-only; plans saved before locking existed are not. */
const isLocked = computed(() => isEditing.value && !!props.plan?.submittedAt);
/** Released on Friday 5 PM: unlocked or not, only a plan administrator may change it. */
const releasedForMe = computed(() => isEditing.value && !!props.plan?.released && !isPlanAdmin.value);
const isReadOnly = computed(() => isLocked.value || releasedForMe.value);
const submittedLabel = computed(() => {
  const at = props.plan?.submittedAt;
  return at ? new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
});

const confirmOpen = ref(false);
const unlocking = ref(false);

const memberName = computed(() => {
  const id = props.selectedUserId || formData.value.userId;
  const planUser = props.plan?.userId;
  if (planUser && typeof planUser === 'object' && String(planUser._id) === String(id)) {
    return planUser.name || planUser.email;
  }
  const u = users.value.find((x) => String(x.id) === String(id));
  return u ? u.name || u.email : '—';
});
const monthName = (key) => {
  const [y, m] = String(key || '').split('-').map(Number);
  if (!y || !m) return key || '—';
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
};
const money = (value) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(Number(value) || 0);
const confirmRows = computed(() => [
  { label: 'Member', value: memberName.value },
  { label: 'Month', value: monthName(formData.value.month) },
  { label: 'Monthly financial goal', value: money(formData.value.monthlyFinancialGoal), strong: true },
]);

/** The form's Submit opens the confirmation; the plan is sent only from there. */
const requestSubmit = () => {
  if (isReadOnly.value || !isValid.value) return;
  confirmOpen.value = true;
};

const unlock = async () => {
  if (!props.plan?._id || unlocking.value) return;
  unlocking.value = true;
  try {
    await unlockMonthlyPlan(props.plan._id);
    emit('saved');
    close();
  } catch (err) {
    alert(apiErrorMessage(err, 'Could not unlock the plan'));
  } finally {
    unlocking.value = false;
  }
};

const formData = ref({
  userId: '',
  month: '',
  monthlyFinancialGoal: 0,
  note: ''
});
const close = () => {
  emit('close');
};
const isValid = computed(() => {
  const hasUserId = props.selectedUserId || formData.value.userId;
  return !!hasUserId &&
    !!formData.value.month &&
    formData.value.monthlyFinancialGoal >= 0;
});
function resetForm() {
  formData.value = {
    userId: props.selectedUserId || '',
    // Opened from a month column, that month is already the one being planned.
    month: props.defaultMonth || '',
    monthlyFinancialGoal: 0,
    note: ''
  };
};
/* Sync form when plan changes */
watch(
  () => props.plan,
  (plan) => {
    if (plan) {
      formData.value = {
        userId:
          typeof plan.userId === 'object'
            ? plan.userId._id
            : plan.userId,
        month: plan.month ? plan.month.slice(0, 7) : '',
        monthlyFinancialGoal: plan.monthlyFinancialGoal,
        note: plan.note || ''
      };
    } else {
      resetForm();
    }
  },
  { immediate: true }
);

/* Sync form when the caller changes the member or month (create mode) */
watch(
  () => [props.selectedUserId, props.defaultMonth, props.isOpen],
  ([userId, month, isOpen]) => {
    if (isEditing.value || !isOpen) return;
    if (userId) formData.value.userId = userId;
    if (month) formData.value.month = month;
  },
  { immediate: true }
);

const save = async () => {
  try {
    saving.value = true;

    if (isEditing.value) {
      await editMonthlyPlan(props.plan._id, {
        monthlyFinancialGoal: formData.value.monthlyFinancialGoal,
        note: formData.value.note
      });
    } else {
      // Use selectedUserId if provided, otherwise use formData.userId
      const userId = props.selectedUserId || formData.value.userId;
      await addMonthlyPlan({
        ...formData.value,
        userId
      });
    }

    confirmOpen.value = false;
    emit('saved');
    close();
  } catch (err) {
    console.error('Error saving monthly plan:', err);
    confirmOpen.value = false;
    alert(apiErrorMessage(err, 'Failed to submit the monthly plan'));
  } finally {
    saving.value = false;
  }
};

const loadUsers = async () => {
  try {
    const response = await fetchUsers();
    if (response?.ok) {
      users.value = response.data?.users || [];
    }
  } catch (err) {
    console.error('Error loading users:', err);
  }
};

const firstInput = ref(null);

// Focus first input when modal opens
watch(() => props.isOpen, async (isOpen) => {
  if (!isOpen) confirmOpen.value = false;
  if (isOpen) {
    await nextTick();
    // Focus user field if visible
    if (firstInput.value) {
      firstInput.value.focus();
    }
  }
});

onMounted(() => {
  loadUsers();
  if (props.isOpen) {
    nextTick(() => {
      if (firstInput.value) {
        firstInput.value.focus();
      }
    });
  }
});
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
}

.modal-content {
  background: var(--bg-primary);
  border-radius: 8px;
  width: 450px;
  max-width: 450px;
  max-height: 90vh;
  overflow-y: auto;
  box-shadow: var(--shadow-xl);
  border: 1px solid var(--border-light);
}

@media (max-width: 500px) {
  .modal-content {
    width: calc(100vw - 40px);
    max-width: calc(100vw - 40px);
  }
}

.modal-header {
  padding: 20px 24px;
  border-bottom: 1px solid var(--border-light);
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: var(--bg-primary);
}

.modal-header h2 {
  font-size: 20px;
  font-weight: 600;
  color: var(--text-primary);
}

.modal-close {
  background: none;
  border: none;
  font-size: 32px;
  color: var(--text-tertiary);
  cursor: pointer;
  padding: 0;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
}

.modal-close:hover {
  background: var(--bg-tertiary);
}

.modal-body {
  padding: 24px;
}

.form-group {
  margin-bottom: 20px;
}

.form-group label {
  display: block;
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
  margin-bottom: 6px;
}

.form-group input,
.form-group select,
.form-group textarea {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--border-medium);
  border-radius: 6px;
  font-size: 14px;
  background: var(--bg-primary);
  color: var(--text-primary);
}

.form-group input:focus,
.form-group select:focus,
.form-group textarea:focus {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.1);
}

.form-group input:disabled,
.form-group select:disabled {
  background: var(--bg-tertiary);
  cursor: not-allowed;
}

.form-group textarea {
  resize: vertical;
  font-family: inherit;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 24px;
  padding-top: 24px;
  border-top: 1px solid var(--border-light);
}

.btn-primary {
  padding: 10px 20px;
  background: var(--color-primary);
  color: var(--text-inverse);
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-weight: 500;
}

.btn-primary:hover:not(:disabled) {
  background: var(--color-primary-dark);
}

.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-cancel {
  padding: 10px 20px;
  background: var(--bg-tertiary);
  color: var(--text-primary);
  border: 1px solid var(--border-medium);
  border-radius: 6px;
  cursor: pointer;
  font-weight: 500;
}

.btn-cancel:hover {
  background: var(--bg-secondary);
}

/* ── Submitted (locked) plans ── */
.plan-lock-banner {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 16px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid rgba(217, 119, 6, 0.35);
  background: rgba(217, 119, 6, 0.08);
  font-size: 0.85rem;
  line-height: 1.45;
  color: var(--text-primary);
}
.plan-lock-banner__icon { flex: none; }
.plan-edit-note {
  margin: 0 0 14px;
  font-size: 0.8rem;
  color: var(--text-secondary);
}
.btn-unlock {
  padding: 10px 20px;
  background: transparent;
  color: #b45309;
  border: 1px solid rgba(217, 119, 6, 0.55);
  border-radius: 6px;
  cursor: pointer;
  font-weight: 600;
}
.btn-unlock:hover:not(:disabled) { background: rgba(217, 119, 6, 0.08); }
.btn-unlock:disabled { opacity: 0.6; cursor: not-allowed; }
input:disabled { opacity: 0.75; cursor: not-allowed; }
</style>
