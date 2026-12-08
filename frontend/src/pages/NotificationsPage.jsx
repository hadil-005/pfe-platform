// =====================================================
// frontend/src/pages/NotificationsPage.jsx
// The notifications of the logged-in user (admin, teacher or student).
// Clicking one marks it as read and opens the page it points to.
// =====================================================

import { useCallback, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import Alert from "../components/ui/Alert.jsx";
import Badge from "../components/ui/Badge.jsx";
import Button from "../components/ui/Button.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import Pagination from "../components/ui/Pagination.jsx";
import Spinner from "../components/ui/Spinner.jsx";
import {
  announceNotificationsChanged, getNotifications, markAllNotificationsRead, markNotificationRead,
} from "../api/notifications.js";
import { toFrenchMessage } from "../api/errorMessages.js";
import { useApiQuery } from "../hooks/useApiQuery.js";
import { usePageTitle } from "../hooks/usePageTitle.js";
import { formatDateTime } from "../utils/format.js";

// ---------- CONFIGURATION ----------
const PAGE_SIZE = 20;
const MAX_PAGE = 100000;
// -----------------------------------

// A link is followed only if it is an address INSIDE the application
function isInternalLink(link) {
  return typeof link === "string" && link.startsWith("/") && !link.startsWith("//");
}

export default function NotificationsPage() {
  usePageTitle("Notifications");
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const unreadOnly = searchParams.get("tab") === "unread";
  const rawPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const page = Number.isInteger(rawPage) ? Math.min(Math.max(rawPage, 1), MAX_PAGE) : 1;

  const fetcher = useCallback(
    (signal) => getNotifications({ unreadOnly, page, limit: PAGE_SIZE }, signal),
    [unreadOnly, page]
  );
  const { data, error, loading, reload } = useApiQuery(fetcher, { keepPrevious: true });
  const [actionError, setActionError] = useState("");

  const setView = ({ tab = unreadOnly ? "unread" : "all", page: nextPage = 1 }) => {
    const next = new URLSearchParams();
    if (tab === "unread") next.set("tab", "unread");
    if (nextPage > 1) next.set("page", String(nextPage));
    setSearchParams(next);
  };

  async function open(notification) {
    setActionError("");
    try {
      if (!notification.read) {
        await markNotificationRead(notification.id);
        announceNotificationsChanged();
      }
    } catch (caught) {
      setActionError(toFrenchMessage(caught));
      return;
    }
    if (isInternalLink(notification.link)) navigate(notification.link);
    else reload();
  }

  async function markAll() {
    setActionError("");
    try {
      await markAllNotificationsRead();
      announceNotificationsChanged();
      reload();
    } catch (caught) {
      setActionError(toFrenchMessage(caught));
    }
  }

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Les événements qui vous concernent dans le déroulement des PFE."
        actions={
          <Button
            variant="secondary"
            icon={CheckCheck}
            onClick={markAll}
            disabled={!data || data.unreadCount === 0}
          >
            Tout marquer comme lu
          </Button>
        }
      />

      <div className="stack">
        <div className="tabs" role="group" aria-label="Filtrer les notifications">
          <button type="button" className="tab" aria-pressed={!unreadOnly} onClick={() => setView({ tab: "all" })}>
            Toutes
          </button>
          <button type="button" className="tab" aria-pressed={unreadOnly} onClick={() => setView({ tab: "unread" })}>
            Non lues
            {data && <span className="tab__count">{data.unreadCount}</span>}
          </button>
        </div>

        {actionError && <Alert tone="error">{actionError}</Alert>}
        {error && (
          <>
            <Alert tone="error">{toFrenchMessage(error)}</Alert>
            <div><Button onClick={reload}>Réessayer</Button></div>
          </>
        )}
        {!data && !error && <div className="page-loading"><Spinner /></div>}

        {data && (
          <div className={`catalogue-results${loading ? " is-loading" : ""}`} aria-busy={loading}>
            {data.items.length === 0 ? (
              <EmptyState
                icon={Bell}
                title={unreadOnly ? "Aucune notification non lue" : "Aucune notification"}
                text="Vous serez prévenu ici dès qu'un événement vous concerne."
              />
            ) : (
              <ul className="notification-list">
                {data.items.map((notification) => (
                  <li key={notification.id}>
                    <button
                      type="button"
                      className={`notification${notification.read ? "" : " is-unread"}`}
                      onClick={() => open(notification)}
                    >
                      <span className="notification__head">
                        <strong>{notification.title}</strong>
                        {!notification.read && <Badge tone="primary">Nouveau</Badge>}
                      </span>
                      <span className="notification__message">{notification.message}</span>
                      <span className="text-muted notification__date">{formatDateTime(notification.createdAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Pagination
              page={data.page}
              pages={data.pages}
              onChange={(value) => {
                setView({ page: value });
                window.scrollTo({ top: 0 });
              }}
            />
          </div>
        )}
      </div>
    </>
  );
}