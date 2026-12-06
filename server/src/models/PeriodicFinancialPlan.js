import mongoose from 'mongoose';

/**
 * PeriodicFinancialPlan
 * - Financial goal for a user within a FinancePeriod
 */

const periodicFinancialPlanSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },

  periodId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'FinancePeriod',
    required: true,
    index: true
  },

  periodicFinancialGoal: {
    type: Number,
    required: true,
    min: 0
  },

  note: {
    type: String,
    default: ''
  },

  /** Set on submit: read-only from then on until the super admin unlocks it. */
  submittedAt: { type: Date, default: null },
  // First submission; kept when unlocked so a released plan stays released.
  firstSubmittedAt: { type: Date, default: null },
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
}, {
  timestamps: true
});

// Prevent duplicate plans per user per period
periodicFinancialPlanSchema.index(
  { userId: 1, periodId: 1 },
  { unique: true }
);

export default mongoose.model('PeriodicFinancialPlan', periodicFinancialPlanSchema);
