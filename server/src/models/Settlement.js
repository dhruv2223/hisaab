import mongoose from 'mongoose';
import { AMOUNT_PAISE, SETTLEMENT_NOTE_MAX } from '../constants.js';
import toJSONOptions from './toJSON.js';

const { ObjectId } = mongoose.Schema.Types;

// One member paying another back.
const settlementSchema = new mongoose.Schema(
  {
    group: { type: ObjectId, ref: 'Group', required: true },
    from: { type: ObjectId, ref: 'User', required: true },
    to: {
      type: ObjectId,
      ref: 'User',
      required: true,
      validate: {
        validator(to) {
          return !this.from || !to || !to.equals(this.from);
        },
        message: 'from and to must be different users',
      },
    },
    amountPaise: {
      type: Number,
      required: true,
      min: AMOUNT_PAISE.MIN,
      validate: { validator: Number.isInteger, message: '{PATH} must be a whole number of paise' },
    },
    note: { type: String, trim: true, maxlength: SETTLEMENT_NOTE_MAX },
    date: { type: Date, default: Date.now },
    createdBy: { type: ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, toJSON: toJSONOptions() },
);

settlementSchema.index({ group: 1, date: -1 });

export default mongoose.model('Settlement', settlementSchema);
