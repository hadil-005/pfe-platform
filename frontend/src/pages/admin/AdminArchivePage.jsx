// =====================================================
// frontend/src/pages/admin/AdminArchivePage.jsx
// "Archives": the single digital dossier of each archived PFE (student,
// subject, jury, dates, the four documents). Read-only.
// =====================================================

import { useCallback, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Archive, Download, Search } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Pagination from "../../components/ui/Pagination.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import JuryList from "../../components/defenses/JuryList.jsx";
import { listArchive } from "../../api/defenses.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { ARCHIVE_DOCUMENTS, SEARCH_MAX_LENGTH } from "../../config/defenses.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { useDocumentDownload } from "../../hooks/useDocumentDownload.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { buildFileName } from "../../utils/documentFiles.js";
import { formatDate, formatDayText } from "../../utils/format.js";

const MAX_PAGE = 100000;

export default function AdminArchivePage() {
  usePageTitle("Archives");

  const [searchParams, setSearchParams] = useSearchParams();
  const q = (searchParams.get("q") ?? "").trim().slice(0, SEARCH_MAX_LENGTH);
  const rawPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const page = Number.isInteger(rawPage) ? Math.min(Math.max(rawPage, 1), MAX_PAGE) : 1;

  const fetcher = useCallback((signal) => listArchive({ q, page }, signal), [q, page]);
  const { data, error, loading, reload } = useApiQuery(fetcher, { keepPrevious: true });
  const downloader = useDocumentDownload();

  const [text, setText] = useState(q);
  const [lastQ, setLastQ] = useState(q);
  if (q !== lastQ) {
    setLastQ(q);
    setText(q);
  }

  const setView = ({ q: nextQ = q, page: nextPage = 1 }) => {
    const next = new URLSearchParams();
    if (nextQ) next.set("q", nextQ);
    if (nextPage > 1) next.set("page", String(nextPage));
    setSearchParams(next);
  };

  return (
    <>
      <PageHeader
        title="Archives"
        subtitle="Les dossiers de PFE archivés : tous les documents regroupés dans un dossier numérique unique."
      />

      <div className="stack">
        {downloader.error && <Alert tone="error">{downloader.error}</Alert>}
        {error && (
          <>
            <Alert tone="error">{toFrenchMessage(error)}</Alert>
            <div><Button onClick={reload}>Réessayer</Button></div>
          </>
        )}
        {!data && !error && <div className="page-loading"><Spinner /></div>}

        {data && (
          <>
            <form
              className="card filters"
              role="search"
              aria-label="Rechercher un dossier archivé"
              onSubmit={(event) => {
                event.preventDefault();
                setView({ q: text.trim().slice(0, SEARCH_MAX_LENGTH) });
              }}
            >
              <div className="search-bar">
                <div className="search-bar__field">
                  <label htmlFor="archive-search" className="sr-only">Rechercher un dossier archivé</label>
                  <Search size={18} aria-hidden="true" />
                  <input
                    id="archive-search"
                    className="field__input"
                    type="search"
                    value={text}
                    maxLength={SEARCH_MAX_LENGTH}
                    placeholder="Étudiant, numéro, sujet ou encadrant…"
                    onChange={(event) => setText(event.target.value)}
                  />
                </div>
                <Button type="submit" icon={Search}>Rechercher</Button>
              </div>
            </form>

            <div className={`catalogue-results${loading ? " is-loading" : ""}`} aria-busy={loading}>
              {data.items.length === 0 ? (
                <EmptyState
                  icon={Archive}
                  title={q ? "Aucun dossier ne correspond" : "Aucun dossier archivé"}
                  text={q
                    ? "Modifiez la recherche."
                    : "Un dossier est archivé depuis la page Soutenances, une fois le rapport de soutenance déposé."}
                />
              ) : (
                <div className="table-wrap" role="region" aria-label="Tableau de données" tabIndex={0}>
                  <table className="table">
                    <caption className="sr-only">Dossiers de PFE archivés</caption>
                    <thead>
                      <tr>
                        <th scope="col">Étudiant</th>
                        <th scope="col">Sujet et encadrant</th>
                        <th scope="col">Soutenance et jury</th>
                        <th scope="col">Documents</th>
                        <th scope="col">Archivé le</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.items.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <strong>{item.student?.name}</strong>
                            <div className="text-muted">N° {item.student?.studentNumber}</div>
                            <div className="text-muted">{item.student?.specialty} · Groupe {item.student?.group}</div>
                          </td>
                          <td>
                            {item.subject}
                            <div className="text-muted">{item.supervisor}</div>
                          </td>
                          <td>
                            <strong>{formatDayText(item.defenseDate, { full: false })}</strong>
                            <JuryList jury={item.jury} />
                          </td>
                          <td>
                            <div className="cell-actions">
                              {ARCHIVE_DOCUMENTS.map(({ type, label }) => {
                                const document = item.documents[type];
                                if (!document) return <span key={type} className="text-muted">{label} : —</span>;
                                return (
                                  <Button
                                    key={type}
                                    variant="secondary"
                                    size="sm"
                                    icon={Download}
                                    disabled={downloader.busyKey === `${document.id}-${document.currentVersion}`}
                                    onClick={() =>
                                      downloader.download({
                                        documentId: document.id,
                                        versionNumber: document.currentVersion,
                                        fileName: buildFileName(type, document.currentVersion, item.student?.studentNumber),
                                      })
                                    }
                                  >
                                    {label}
                                  </Button>
                                );
                              })}
                            </div>
                          </td>
                          <td className="text-muted">{formatDate(item.archivedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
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
          </>
        )}
      </div>
    </>
  );
}