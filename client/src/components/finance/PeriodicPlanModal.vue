<template>
  <div v-if="isOpen" class="modal-overlay">
    <div class="modal-content" @click.stop>
      <div class="modal-header">
        <h2>{{ isReadOnly ? 'Week Plan' : isEditing ? 'Edit Week Plan' : 'Create Week Plan' }}</h2>
        <button @click="close" class="modal-close">×</button>
      </div>
      <div class="modal-body">
        <div v-if="isLocked" class="plan-lock-banner" role="status">
          <span class="plan-lock-banner__icon" aria-hidden="true">🔒</span>
          <span>
            <strong>Submitted{{ submittedLabel ? ` on ${submittedLabel}` : '' }}.</strong>
            This week plan can no longer be changed.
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
        <p v-else-if="isEditing" class="plan-edit-note">Not submitted yet. It locks when you submit it.</p>

        <form @submit.prevent="requestSubmit">
          <div class="form-group">
            <label>User *</label>
            <select v-model="formData.userId" required :disabled="isEditing" ref="firstInput">
              <option value="">Select User</option>
              <option v-for="user in userOptions" :key="user.id" :value="user.id">
                {{ user.name || user.email }}
              </option>
            </select>
          </div>
          <!-- <div class="form-group">
            <label>Week*</label>
            <input type="text" v-model="formData.definition" placeholder="Optional note..." required />
          </div> -->
          <div class="form-group">
            <label>Period *</label>
            <select v-model="formData.periodId" required :disabled="isEditing">
              <option value="">Select Period</option>
              <option v-for="period in periods" :key="period._id" :value="period._id">
                {{ period.definition }}
                ({{ formatDate(period.startDate) }} – {{ formatDate(period.endDate) }})
              </option>
            </select>
          </div>
          <div class="form-group">
            <label>Target *</label>
            <input
              type="number"
              min="0"
              step="0.01"
              v-model.number="formData.periodicFinancialGoal"
              required
              :disabled="isReadOnly || goalFixed"
            />

            <!-- How this week fits the member's monthly plan (weeks must add up to it exactly) -->
            <div v-if="!isReadOnly && formData.userId && formData.periodId" class="week-budget" aria-live="polite">
              <p v-if="budgetLoading" class="week-budget__muted">Checking the monthly plan…</p>
              <p v-else-if="budgetError" class="plan-warning" role="alert">{{ budgetError }}</p>
              <template v-else-if="budget">
                <p v-if="budgetBlock" class="plan-warning" role="alert">{{ budgetBlock }}</p>
                <dl v-else class="week-budget__grid">
                  <div><dt>Monthly plan</dt><dd>{{ formatMoney(budget.monthlyGoal) }}</dd></div>
                  <div><dt>Other weeks</dt><dd>{{ formatMoney(budget.plannedOther) }}</dd></div>
                  <div class="week-budget__left"><dt>Left to plan</dt><dd>{{ formatMoney(budget.left) }}</dd></div>
                </dl>
                <p v-if="goalFixed" class="plan-fixed">
                  This is the month's last unplanned week, so its target is set to what is left —
                  the weeks then add up exactly to the monthly plan.
                </p>
                <p v-else-if="overBudget" class="plan-warning" role="alert">
                  Too high: the weeks would add up to more than the monthly plan. At most {{ formatMoney(budget.left) }}.
                </p>
                <p v-else-if="!budget.weeksComplete" class="plan-fixed">
                  Split the monthly plan across the month's weeks: enter this week's share.
                  When the month's last week is planned, the weeks must add up exactly to
                  {{ formatMoney(budget.monthlyGoal) }}.
                </p>
              </template>
            </div>

            <!-- Kept for information: the income still to book this month -->
            <p v-if="remaining !== null" class="plan-remaining">
              <span>Income still to bring in this month: <strong>{{ formatMoney(remaining) }}</strong></span>
              <span class="plan-remaining__hint">
                for information: the month's plan minus the income already booked in the earlier weeks
              </span>
            </p>
          </div>
          <div class="form-group">
            <label>Note</label>
            <ReportRichEditor v-model="formData.note" class="plan-note-editor" :disabled="isReadOnly" />
          </div>
          <div class="form-actions">
            <button type="button" @click="close" class="btn-cancel">{{ isReadOnly ? 'Close' : 'Cancel' }}</button>
            <button v-if="isLocked && isPlanAdmin" type="button" class="btn-unlock" :disabled="unlocking" @click="unlock">
              {{ unlocking ? 'Unlocking…' : '🔓 Unlock' }}
            </button>
            <button v-if="!adminCannotCreate && !isReadOnly" type="submit" class="btn-primary" :disabled="!canSubmit">
              Submit week plan
            </button>
          </div>
        </form>
      </div>

      <PlanSubmitConfirm
        :open="confirmOpen"
        title="Submit this week plan?"
        :rows="confirmRows"
        :busy="saving"
        @cancel="confirmOpen = false"
        @confirm="save"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, computed, watch, nextTick } from 'vue';
import { useFinance } from '../../composables/useFinance';
import { fetchUsers } from '../../services/users';
import { useAuthStore } from '../../composables/useAuth';
import { canManageAllFinanceUser, isReadOnlyFinanceAdmin } from '../../constants/roles';
import { excludeSuperAdmin } from '../../utils/userFilters';
import { formatDate } from '../../utils/financeHelpers';
import ReportRichEditor from '../reports/ReportRichEditor.vue';
import PlanSubmitConfirm from './PlanSubmitConfirm.vue';
import { getPeriodicWeekBudget, unlockPeriodicPlan, apiErrorMessage } from '../../services/finance';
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
  periods: {
    type: Array,
    default: () => []
  },
  /** Preselected member and week when opened from the overview grid. */
  defaultUserId: {
    type: String,
    default: ''
  },
  defaultPeriodId: {
    type: String,
    default: ''
  },
  /** Month plan minus the income booked in the earlier weeks; null when unknown. */
  remaining: {
    type: Number,
    default: null
  },
  /** The last week of the month has to carry whatever is left. */
  isLastWeek: {
    type: Boolean,
    default: false
  }
});
const emit = defineEmits(['close', 'saved']);

const { addPeriodicPlan, editPeriodicPlan, loading } = useFinance();
const users = ref([]);
const saving = ref(false);

const isEditing = computed(() => !!props.plan?._id);

const formatMoney = (value) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(
    Number(value) || 0,
  );

const formData = ref({
  userId: '',
  periodId: '',
  periodicFinancialGoal: 0,
  note: ''
});

const close = () => {
  emit('close');
};

const save = async () => {
  if (saving.value) return;
  // Admin (SYSTEM_ADMIN) never creates week plans; it may only correct existing ones.
  if (adminCannotCreate.value) return;

  if (!formData.value.periodId) {
    alert('Period is required');
    return;
  }

  saving.value = true;

  try {
    const payload = {
      userId: formData.value.userId,
      periodId: formData.value.periodId,
      periodicFinancialGoal: Number(formData.value.periodicFinancialGoal),
      note: formData.value.note
    };

    if (isEditing.value) {
      await editPeriodicPlan(props.plan._id, payload);
    } else {
      await addPeriodicPlan(payload);
    }

    confirmOpen.value = false;
    emit('saved');
    close();
  } catch (err) {
    console.error('Failed to save periodic plan', err);
    confirmOpen.value = false;
    alert(apiErrorMessage(err, 'Failed to submit the week plan'));
    // The weeks may have changed meanwhile: show the current numbers.
    loadBudget();
  } finally {
    saving.value = false;
  }
};

/* Load users */

const authStore = useAuthStore();
/** Super admin or finance manager: may plan for every team. */
const isSuperAdmin = computed(() => canManageAllFinanceUser(authStore.user));
/** Admin (SYSTEM_ADMIN): finance read-only, except correcting existing plans. */
const isReadOnlyAdmin = computed(() => isReadOnlyFinanceAdmin(authStore.user));
const adminCannotCreate = computed(() => isReadOnlyAdmin.value && !isEditing.value);

/**
 * Users the viewer may plan for: super admin / finance manager -> every user,
 * group boss -> own group only (the server enforces the same rule). Super admins
 * and finance managers are never planned for.
 */
const loadUsers = async () => {
  try {
    const ownGroup = authStore.user?.group;
    if (!isSuperAdmin.value && !ownGroup) {
      users.value = [];
      return;
    }
    const response = await fetchUsers(isSuperAdmin.value ? { limit: 1000 } : { limit: 1000, group: ownGroup });
    if (response.ok && response.data) {
      users.value = excludeSuperAdmin(response.data.users || []);
      if (!isEditing.value && !formData.value.userId && !props.defaultUserId && users.value.length > 0) {
        formData.value.userId = users.value[0].id;
      }
    }
  } catch (err) {
    console.error('Error loading users:', err);
  }
};

/** Selectable users; when editing, keep the plan's own user visible even if outside the list. */
const userOptions = computed(() => {
  const planUser = props.plan?.userId;
  if (isEditing.value && planUser && typeof planUser === 'object') {
    const id = String(planUser._id);
    if (!users.value.some((u) => String(u.id) === id)) {
      return [{ id, name: planUser.name, email: planUser.email }, ...users.value];
    }
  }
  return users.value;
});
function resetForm() {
  formData.value = {
    userId: '',
    periodId: '',
    periodicFinancialGoal: 0,
    note: ''
  };
};
/* Sync form when plan changes */
watch(
  () => props.plan,
  (plan) => {
    if (plan) {
      formData.value = {
        userId: typeof plan.userId === 'object' ? plan.userId._id : plan.userId,
        periodId: plan.periodId?._id || plan.periodId,
        periodicFinancialGoal: plan.periodicFinancialGoal,
        note: plan.note || ''
      };
    } else {
      resetForm();
    }
  },
  { immediate: true }
);
const firstInput = ref(null);

/* ── Submitting locks the plan; only the super admin or Admin can unlock it ── */
const isPlanAdmin = computed(() => hasAnyRole(authStore.user, [ROLES.SUPER_ADMIN, ROLES.SYSTEM_ADMIN]));
const isSuperAdminUser = computed(() => hasAnyRole(authStore.user, [ROLES.SUPER_ADMIN]));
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

/* ── The week's share of the monthly plan (the weeks add up to it exactly) ── */
const budget = ref(null);
const budgetLoading = ref(false);
const budgetError = ref('');
const cents = (value) => Math.round((Number(value) || 0) * 100);

let budgetRequest = 0;
async function loadBudget() {
  const { userId, periodId } = formData.value;
  budget.value = null;
  budgetError.value = '';
  if (!props.isOpen || isReadOnly.value || !userId || !periodId) return;
  const ticket = ++budgetRequest;
  budgetLoading.value = true;
  try {
    const res = await getPeriodicWeekBudget({ userId, periodId, planId: props.plan?._id });
    if (ticket !== budgetRequest) return; // a newer member / week was picked meanwhile
    budget.value = res?.data?.budget || null;
  } catch (err) {
    if (ticket !== budgetRequest) return;
    budgetError.value = apiErrorMessage(err, 'Could not check the monthly plan.');
  } finally {
    if (ticket === budgetRequest) budgetLoading.value = false;
  }
}
watch(
  () => [props.isOpen, formData.value.userId, formData.value.periodId, props.plan?._id, isReadOnly.value],
  loadBudget,
  { immediate: true },
);

/** Why this week cannot be planned yet (no submitted monthly plan), or ''. */
const budgetBlock = computed(() => {
  const b = budget.value;
  if (!b) return '';
  if (b.monthlyGoal === null) {
    return "This member has no monthly plan for this month yet. Create and submit it first — the week targets are split from it.";
  }
  if (!b.monthlySubmitted) {
    return "This member's monthly plan for this month is not submitted yet. Submit it first — the week targets are split from it.";
  }
  // The weeks already add up to the monthly plan: only the super admin adds entries.
  if (b.fullyPlanned && !isEditing.value && !isSuperAdminUser.value) {
    return `This member's week plans already add up to the monthly plan (${formatMoney(b.monthlyGoal)}). Only the super admin can add further entries.`;
  }
  return '';
});
/** The month's last unplanned week takes exactly what is left. */
const goalFixed = computed(() => !isReadOnly.value && !!budget.value && !budgetBlock.value && budget.value.isLastOpenWeek);
watch(
  () => [goalFixed.value, budget.value?.left],
  () => {
    if (goalFixed.value) formData.value.periodicFinancialGoal = budget.value.left;
  },
);
const overBudget = computed(
  () => !!budget.value && !budgetBlock.value && cents(formData.value.periodicFinancialGoal) > cents(budget.value.left),
);
const canSubmit = computed(
  () =>
    !isReadOnly.value &&
    !saving.value &&
    !budgetLoading.value &&
    !budgetError.value &&
    !!budget.value &&
    !budgetBlock.value &&
    !overBudget.value &&
    !!formData.value.userId &&
    !!formData.value.periodId &&
    Number(formData.value.periodicFinancialGoal) >= 0,
);

const memberName = computed(() => {
  const id = String(formData.value.userId || '');
  const u = userOptions.value.find((x) => String(x.id) === id);
  return u ? u.name || u.email : '—';
});
const weekName = computed(() => {
  const p = props.periods.find((x) => String(x._id) === String(formData.value.periodId)) || props.plan?.periodId;
  if (!p || typeof p !== 'object') return '—';
  return `${p.definition || 'Week'} (${formatDate(p.startDate)} – ${formatDate(p.endDate)})`;
});
const confirmRows = computed(() => {
  const goal = Number(formData.value.periodicFinancialGoal) || 0;
  const rows = [
    { label: 'Member', value: memberName.value },
    { label: 'Week', value: weekName.value },
    { label: 'Week target', value: formatMoney(goal), strong: true },
  ];
  if (budget.value && budget.value.monthlyGoal !== null) {
    rows.push({
      label: 'Weeks planned after this',
      value: `${formatMoney(budget.value.plannedOther + goal)} of ${formatMoney(budget.value.monthlyGoal)}`,
    });
  }
  return rows;
});

/** The form's Submit opens the confirmation; the plan is sent only from there. */
const requestSubmit = () => {
  if (adminCannotCreate.value || !canSubmit.value) return;
  confirmOpen.value = true;
};

const unlock = async () => {
  if (!props.plan?._id || unlocking.value) return;
  unlocking.value = true;
  try {
    await unlockPeriodicPlan(props.plan._id);
    emit('saved');
    close();
  } catch (err) {
    alert(apiErrorMessage(err, 'Could not unlock the week plan'));
  } finally {
    unlocking.value = false;
  }
};

watch(
  () => props.isOpen,
  (isOpen) => {
    if (!isOpen) confirmOpen.value = false;
  },
);

/* Opened from the overview grid: that member and that week are the subject. */
watch(
  () => [props.defaultUserId, props.defaultPeriodId, props.isOpen],
  ([userId, periodId, isOpen]) => {
    if (isEditing.value || !isOpen) return;
    if (userId) formData.value.userId = userId;
    if (periodId) formData.value.periodId = periodId;
  },
  { immediate: true }
);

// Focus first input when modal opens
watch(() => props.isOpen, async (isOpen) => {
  if (isOpen) {
    await nextTick();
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
  // if (props.plan) {
  //   formData.value = {
  //     userId: props.plan.userId,
  //     month: props.plan.month,
  //     startDate: props.plan.startDate?.slice(0, 10),
  //     endDate: props.plan.endDate?.slice(0, 10),
  //     definition: props.plan.definition,
  //     periodicFinancialGoal: props.plan.periodicFinancialGoal,
  //     note: props.plan.note || ''
  //   };
  // }
});
</script>

<style scoped>
.plan-remaining {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 6px 0 0;
  font-size: 13px;
  color: #374151;
}

.plan-remaining__hint {
  font-size: 11px;
  color: #6b7280;
}

.plan-warning {
  margin: 6px 0 0;
  padding: 7px 10px;
  border-left: 3px solid #d97706;
  border-radius: 0 4px 4px 0;
  background: #fffbeb;
  font-size: 12px;
  color: #92400e;
}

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
  width: 480px;
  max-width: 480px;
  max-height: 90vh;
  overflow-y: auto;
  box-shadow: var(--shadow-xl);
  border: 1px solid var(--border-light);
}

@media (max-width: 520px) {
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

/* ── Week budget: the weeks add up exactly to the monthly plan ── */
.week-budget { margin-top: 8px; }
.week-budget__muted { margin: 0; font-size: 12px; color: var(--text-secondary, #6b7280); }
.week-budget__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin: 0;
}
.week-budget__grid > div {
  padding: 6px 8px;
  border-radius: 6px;
  background: var(--bg-secondary, #f8fafc);
  border: 1px solid var(--border-light, #e5e7eb);
  min-width: 0;
}
.week-budget__grid dt { font-size: 11px; color: var(--text-secondary, #6b7280); }
.week-budget__grid dd { margin: 2px 0 0; font-size: 13px; font-weight: 700; color: var(--text-primary, #111827); }
.week-budget__left { border-color: rgba(37, 99, 235, 0.4) !important; background: rgba(37, 99, 235, 0.06) !important; }
.week-budget__left dd { color: rgb(37, 99, 235); }
.plan-fixed {
  margin: 6px 0 0;
  padding: 7px 10px;
  border-left: 3px solid rgb(37, 99, 235);
  border-radius: 0 4px 4px 0;
  background: rgba(37, 99, 235, 0.06);
  font-size: 12px;
  color: var(--text-primary, #1e3a8a);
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
.plan-edit-note { margin: 0 0 14px; font-size: 0.8rem; color: var(--text-secondary); }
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
input:disabled, select:disabled { opacity: 0.75; cursor: not-allowed; }
</style>
