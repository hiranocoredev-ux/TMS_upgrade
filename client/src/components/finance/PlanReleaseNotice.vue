<template>
  <div v-if="release" class="release-notice" :class="{ 'is-team-only': release.teamOnly }" role="status">
    <span class="release-notice__icon" aria-hidden="true">{{ release.teamOnly ? '👥' : '📢' }}</span>

    <!-- Monthly / Weekly plan pages -->
    <p v-if="kind === 'plans'">
      <template v-if="release.teamOnly">
        You see your own team's plans as they are submitted. Other teams' plans are shared with everyone
        every <strong>Friday at 5:00 PM</strong> (US Eastern). Next release:
        <strong>{{ when(release.nextReleaseAt) }}</strong>.
      </template>
      <template v-else>
        Each team sees only its own plans until <strong>Friday 5:00 PM</strong> (US Eastern). Then every plan
        submitted so far is released to all teams.
      </template>
      Plans released on <strong>{{ when(release.lastReleaseAt) }}</strong> or earlier can only be changed by the
      super admin or Admin.
    </p>

    <!-- Summarize -->
    <p v-else>
      <template v-if="release.released">
        Released to all teams on <strong>{{ when(release.releaseAt) }}</strong>.
        Only the super admin or Admin can change this table.
      </template>
      <template v-else-if="release.teamOnly">
        Only your team is shown for now. This {{ periodWord }}'s table for all teams opens on
        <strong>{{ release.releaseAt ? when(release.releaseAt) : 'its Friday at 5:00 PM' }}</strong>.
      </template>
      <template v-else>
        Each team sees only its own rows until
        <strong>{{ release.releaseAt ? when(release.releaseAt) : 'Friday 5:00 PM' }}</strong>; then this
        {{ periodWord }}'s table opens to all teams.
      </template>
    </p>
  </div>
</template>

<script setup>
defineProps({
  /** The `release` block of the plan matrix / summarize response. */
  release: { type: Object, default: null },
  /** 'plans' (plan grids) or 'summary' (Summarize page). */
  kind: { type: String, default: 'plans' },
  /** For Summarize: 'week' or 'month'. */
  periodWord: { type: String, default: 'week' },
});

const FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

/** A release time in US Eastern, the time the rule is set in. */
const when = (iso) => (iso ? `${FORMAT.format(new Date(iso))} ET` : '');

</script>

<style scoped>
.release-notice {
  display: flex;
  gap: var(--spacing-sm, 0.5rem);
  align-items: flex-start;
  padding: 0.65rem 0.9rem;
  border: 1px solid #bfdbfe;
  border-radius: var(--radius-md, 8px);
  background: #eff6ff;
  color: #1e3a8a;
  font-size: var(--font-size-sm, 0.875rem);
  line-height: 1.45;
}

.release-notice.is-team-only {
  border-color: #fde68a;
  background: #fffbeb;
  color: #78350f;
}

.release-notice p {
  margin: 0;
}

.release-notice__icon {
  flex: none;
}
</style>
