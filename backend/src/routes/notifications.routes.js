// =====================================================
// backend/src/routes/notifications.routes.js
// The logged-in user's own notifications (every role).
// GET  /api/notifications               list (?unread=true&page=&limit=)
// GET  /api/notifications/unread-count  number of unread ones (the bell)
// POST /api/notifications/read-all      mark all as read
// POST /api/notifications/:id/read      mark one as read
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import { idParamSchema } from "../validators/common.js";
import { notificationsQuerySchema } from "../validators/notification.validators.js";
import {
  listNotifications, countUnread, markRead, markAllRead,
} from "../services/notification.service.js";

const router = Router();
const guard = protect("notification:read-own");

router.get("/", ...guard, validate(notificationsQuerySchema, "query"), async (req, res) => {
  res.json({ status: "ok", ...(await listNotifications(req.user, req.valid.query)) });
});

router.get("/unread-count", ...guard, async (req, res) => {
  res.json({ status: "ok", unreadCount: await countUnread(req.user) });
});

router.post("/read-all", ...guard, async (req, res) => {
  res.json({ status: "ok", updated: await markAllRead(req.user) });
});

router.post("/:id/read", ...guard, validate(idParamSchema, "params"), async (req, res) => {
  res.json({ status: "ok", notification: await markRead(req.user, req.valid.params.id) });
});

export default router;