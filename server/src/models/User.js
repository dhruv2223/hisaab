import mongoose from 'mongoose';
import { EMAIL_REGEX, USER_NAME } from '../constants.js';
import toJSONOptions from './toJSON.js';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: USER_NAME.MIN,
      maxlength: USER_NAME.MAX,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: [EMAIL_REGEX, 'must be a valid email address'],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
  },
  { timestamps: true, toJSON: toJSONOptions('passwordHash') },
);

export default mongoose.model('User', userSchema);
