import mongoose from 'mongoose';
import { GROUP_DESCRIPTION_MAX, GROUP_NAME } from '../constants.js';
import toJSONOptions from './toJSON.js';

const { ObjectId } = mongoose.Schema.Types;

const groupSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: GROUP_NAME.MIN,
      maxlength: GROUP_NAME.MAX,
    },
    description: {
      type: String,
      trim: true,
      maxlength: GROUP_DESCRIPTION_MAX,
    },
    createdBy: { type: ObjectId, ref: 'User', required: true },
    members: {
      type: [{ type: ObjectId, ref: 'User' }],
      validate: [
        {
          validator: (members) => members.length >= 1,
          message: 'a group must have at least 1 member',
        },
        {
          validator: (members) => new Set(members.map(String)).size === members.length,
          message: 'members must not contain duplicates',
        },
        {
          validator(members) {
            if (!this.createdBy) return true; // the required error on createdBy covers this
            return members.some((m) => String(m) === String(this.createdBy));
          },
          message: 'members must include the group creator',
        },
      ],
    },
  },
  { timestamps: true, toJSON: toJSONOptions() },
);

groupSchema.index({ members: 1 });

export default mongoose.model('Group', groupSchema);
