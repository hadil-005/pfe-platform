// =====================================================
// frontend/src/pages/admin/AdminSubjectsPage.jsx
// "Sujets à valider": the administrator's list, filtered by tabs.
// The current tab and page are kept in the address (?tab=...&page=...),
// so the Back button and bookmarks work.
// =====================================================

import { useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ClipboardCheck } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Pagination from "../../components/ui/Pagination.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import SubjectStatusBadge from "../../components/subjects/SubjectStatusBadge.jsx";
import { listAdminSubjects } from "../../api/adminSubjects.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import {
  ADMIN_ROUTES, ADMIN_TABS, EMPTY_TAB_TEXT, PAGE_SIZE,
} from "../../config/adminSubjects.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { formatDateTime } from "../../utils/format.js";

export default function AdminSubjectsPage() {
  usePageTitle("Sujets à valider");

  const [searchParams, setSearchParams] = useSearchParams();
  // Anything unknown in the address falls back to the default tab / page 1
  const tab = ADMIN_TABS.find((item) => item.key === searchParams.get("tab")) ?? ADMIN_TABS[0];
  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);

  const fetcher = useCallback(
    (signal) => listAdminSubjects({ statuses: tab.statuses, page, limit: PAGE_SIZE }, signal),
    [tab, page]
  );
  const { data, error, loading, reload } = useApiQuery(fetcher, { keepPrevious: true });

  const countOf = (item) =>
    item.statuses
      ? item.statuses.reduce((sum, status) => sum + (data?.counts[status] ?? 0), 0)
      : data?.counts.all ?? 0;

  const selectTab = (key) => setSearchParams({ tab: key });
  const selectPage = (value) => setSearchParams({ tab: tab.key, page: String(value) });

  return (
    <>
      <PageHeader
        title="Sujets à valider"
        subtitle="Vérifiez les sujets proposés par les enseignants avant leur publication aux étudiants."
      />

      <div className="stack">
        <div className="tabs" role="group" aria-label="Filtrer par statut">
          {ADMIN_TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              className="tab"
              aria-pressed={item.key === tab.key}
              onClick={() => selectTab(item.key)}
            >
              {item.label}
              {data && <span className="tab__count">{countOf(item)}</span>}
            </button>
          ))}
        </div>

        {error && (
          <>
            <Alert tone="error">{toFrenchMessage(error)}</Alert>
            <div><Button onClick={reload}>Réessayer</Button></div>
          </>
        )}

        {!data && !error && <div className="page-loading"><Spinner /></div>}

        {data && data.items.length === 0 && (
          <EmptyState
            icon={ClipboardCheck}
            title="Rien à afficher"
            text={page > 1 ? "Cette page est vide." : EMPTY_TAB_TEXT[tab.key]}
            action={page > 1 ? <Button variant="secondary" onClick={() => selectTab(tab.key)}>Première page</Button> : null}
          />
        )}

        {data && data.items.length > 0 && (
          <div className={`table-wrap${loading ? " is-loading" : ""}`} aria-busy={loading}>
            <table className="table">
              <caption className="sr-only">Liste des sujets proposés</caption>
              <thead>
                <tr>
                  <th scope="col">Sujet</th>
                  <th scope="col">Enseignant</th>
                  <th scope="col">Statut</th>
                  <th scope="col">Dernière mise à jour</th>
                  <th scope="col"><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((subject) => (
                  <tr key={subject.id}>
                    <td>
                      <Link to={ADMIN_ROUTES.detail(subject.id)} className="table__title">
                        {subject.title}
                      </Link>
                    </td>
                    <td>{subject.teacherName ?? "—"}</td>
                    <td><SubjectStatusBadge status={subject.status} /></td>
                    <td className="text-muted">{formatDateTime(subject.updatedAt)}</td>
                    <td className="table__actions">
                      <Button
                        as={Link}
                        to={ADMIN_ROUTES.detail(subject.id)}
                        size="sm"
                        variant={["submitted", "under_review"].includes(subject.status) ? "primary" : "secondary"}
                      >
                        {["submitted", "under_review"].includes(subject.status) ? "Examiner" : "Voir"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && <Pagination page={data.page} pages={data.pages} onChange={selectPage} />}
      </div>
    </>
  );
}