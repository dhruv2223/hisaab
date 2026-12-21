// Shared toJSON options: expose `id` (string) instead of `_id`, drop `__v`,
// and remove any extra fields named (e.g. passwordHash).
export default function toJSONOptions(...hiddenFields) {
  return {
    virtuals: false,
    versionKey: false,
    transform(_doc, ret) {
      ret.id = String(ret._id);
      delete ret._id;
      for (const field of hiddenFields) delete ret[field];
      return ret;
    },
  };
}
