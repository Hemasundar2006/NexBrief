import mongoose, { Schema } from 'mongoose';

const announcementSchema = new Schema({
  kind: { type: String, enum: ['notification', 'update'], required: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  message: { type: String, required: true, trim: true, maxlength: 1200 },
  audience: { type: String, enum: ['all', 'web-developer', 'video-editor', 'creative', 'user'], required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User' },
  imageUrl: { type: String, maxlength: 1000 },
  relatedUpdateId: { type: Schema.Types.ObjectId, ref: 'PlatformAnnouncement' },
  expiresAt: { type: Date, required: true, index: true },
  active: { type: Boolean, default: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true, versionKey: false });
announcementSchema.index({ kind: 1, active: 1, expiresAt: 1, createdAt: -1 });

const readSchema = new Schema({
  announcementId: { type: Schema.Types.ObjectId, ref: 'PlatformAnnouncement', required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  readAt: { type: Date, default: Date.now },
}, { versionKey: false });
readSchema.index({ announcementId: 1, userId: 1 }, { unique: true });

export const PlatformAnnouncement = mongoose.models.PlatformAnnouncement || mongoose.model('PlatformAnnouncement', announcementSchema);
export const PlatformAnnouncementRead = mongoose.models.PlatformAnnouncementRead || mongoose.model('PlatformAnnouncementRead', readSchema);
