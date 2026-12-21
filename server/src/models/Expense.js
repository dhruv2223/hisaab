import mongoose from 'mongoose';
import {
  AMOUNT_PAISE,
  DEFAULT_EXPENSE_CATEGORY,
  EXPENSE_CATEGORIES,
  EXPENSE_DESCRIPTION,
  SPLIT_TYPES,
} from '../constants.js';
import toJSONOptions from './toJSON.js';

const { ObjectId } = mongoose.Schema.Types;

const integer = { validator: Number.isInteger, message: '{PATH} must be a whole number of paise' };

// Cross-document rules (payer and every split user must be group members) are enforced in the service layer, not here.

const splitSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    sharePaise: { type: Number, required: true, min: 0, validate: integer },
    // Percentage splits keep the percent each person was given, so the expense
    // can be edited later with the same numbers.
    percent: { type: Number, min: 0, max: 100 },
  },
  { _id: false },
);

const expenseSchema = new mongoose.Schema(
  {
    group: { type: ObjectId, ref: 'Group', required: true },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: EXPENSE_DESCRIPTION.MIN,
      maxlength: EXPENSE_DESCRIPTION.MAX,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: AMOUNT_PAISE.MIN,
      max: AMOUNT_PAISE.MAX,
      validate: integer,
    },
    paidBy: { type: ObjectId, ref: 'User', required: true },
    category: { type: String, enum: EXPENSE_CATEGORIES, default: DEFAULT_EXPENSE_CATEGORY },
    splitType: { type: String, enum: SPLIT_TYPES, required: true },
    splits: {
      type: [splitSchema],
      validate: [
        {
          validator: (splits) => splits.length >= 1,
          message: 'splits must have at least 1 entry',
        },
        {
          validator: (splits) => new Set(splits.map((s) => String(s.user))).size === splits.length,
          message: 'a user must not appear more than once in splits',
        },
        {
          validator(splits) {
            const amount = this.amountPaise;
            // Bad amounts or shares already get their own errors; only compare whole numbers.
            if (!Number.isInteger(amount) || !splits.every((s) => Number.isInteger(s.sharePaise))) {
              return true;
            }
            return splits.reduce((sum, s) => sum + s.sharePaise, 0) === amount;
          },
          message: 'split shares must add up to exactly amountPaise',
        },
      ],
    },
    date: { type: Date, required: true, default: Date.now },
    createdBy: { type: ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, toJSON: toJSONOptions() },
);

expenseSchema.index({ group: 1, date: -1 });

export default mongoose.model('Expense', expenseSchema);
