// =====================================================
// frontend/src/pages/admin/AdminDossiersPage.jsx
// "Dossiers": which dossiers are complete, which document is missing,
// remind the person concerned, download or remove a document.
// Filters live in the address of the page.
// =====================================================

import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BellRing, FolderCheck, Search, X } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Badge from "../../components/ui/Badge.jsx";
import Button from "../../components/ui/Button.jsx";
import CommentDialog from "../../components/ui/CommentDialog.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Pagination from "../../components/ui/Pagination.jsx";
import SelectField from "../../components/ui/SelectField.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import { deleteAdminDocument, listAdminDossiers, remindDossier } from "../../api/adminDossiers.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import {
  DELETE_COMMENT_LIMITS, DOSSIER_TABS, MISSING_OPTIONS, SEARCH_MAX_LENGTH,
} from "../../config/adminDossiers.js";
import { DOCUMENT_TYPES } from "../../config/documents.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { useDocumentDownload } from "../../hooks/useDocumentDownload.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { buildFileName } from "../../utils/documentFiles.js";
import {
  hasDossierFilters, readDossierFilters, writeDossierFilters,
} from "../../utils/dossierFilters.js";
import DossierDocumentCell from "../../components/documents/DossierDocumentCell.jsx";
const TYPES = Object.keys(DOCUMENT_TYPES); // authorization, thesis, plagiarism report

export default function AdminDossiersPage() {
  usePageTitle("Dossiers");

  const [searchParams, setSearchParams] = useSearchParams();
  const queryKey = searchParams.toString();
  const filters = useMemo(() => readDossierFilters(new URLSearchParams(queryKey)), [queryKey]);

  const fetcher = useCallback((signal) => listAdminDossiers(filters, signal), [filters]);
  const { data, error, loading, reload } = useApiQuery(fetcher, { keepPrevious: true });
  const downloader = useDocumentDownload();

  // The search box follows the address (Back button, reset...)
  const [text, setText] = useState(filters.q);
  const [lastQ, setLastQ] = useState(filters.q);
  if (filters.q !== lastQ) {
    setLastQ(filters.q);
    setText(filters.q);
  }

  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [remindingId, setRemindingId] = useState("");
  const [pendingDelete, setPendingDelete] = useState(null); // { row, type }
  const [deleting, setDeleting] = useState(false);

  const active = hasDossierFilters(filters);
  const update = (changes) => setSearchParams(writeDossierFilters({ ...filters, page: 1, ...changes }));
  const reset = () => setSearchParams(new URLSearchParams());

  async function handleRemind(row) {
    setRemindingId(row.assignmentId);
    setNotice("");
    setActionError("");
    try {
      const result = await remindDossier(row.assignmentId);
      setNotice(
        `Rappel envoyé ${result.target === "teacher" ? "à l'encadrant" : "à l'étudiant"} pour ${row.student.name}.`
      );
    } catch (caught) {
      setActionError(toFrenchMessage(caught));
    } finally {
      setRemindingId("");
    }
  }

  async function handleDelete(comment) {
    const { row, type } = pendingDelete;
    setDeleting(true);
    setNotice("");
    setActionError("");
    try {
      await deleteAdminDocument(row.documents[type].id, comment);
      setNotice(`Le document « ${DOCUMENT_TYPES[type].label} » de ${row.student.name} a été retiré.`);
    } catch (caught) {
      setActionError(toFrenchMessage(caught));
    } finally {
      setDeleting(false);
      setPendingDelete(null);
      reload();
    }
  }

  const teacherOptions = [
    { value: "", label: "Tous les encadrants" },
    ...(data?.options.teachers ?? []).map(({ id, name }) => ({ value: id, label: name })),
  ];

  return (
    <>
      <PageHeader
        title="Dossiers"
        subtitle="Repérez les dossiers complets et incomplets, et sachez précisément quel document manque."
      />

      <div className="stack">
        {notice && <Alert tone="success">{notice}</Alert>}
        {actionError && <Alert tone="error">{actionError}</Alert>}
        {downloader.error && <Alert tone="error">{downloader.error}</Alert>}

        {error && (
          <>
            <Alert tone="error">{toFrenchMessage(error)}</Alert>
            <div style={{ display: "flex", gap: "0.75rem" }}>
              <Button onClick={reload}>Réessayer</Button>
              {active && <Button variant="secondary" onClick={reset}>Réinitialiser les filtres</Button>}
            </div>
          </>
        )}

        {!data && !error && <div className="page-loading"><Spinner /></div>}

        {data && (
          <>
            <div className="tabs" role="group" aria-label="Filtrer par état du dossier">
              {DOSSIER_TABS.map((tab) => (
                <button
                  key={tab.key || "all"}
                  type="button"
                  className="tab"
                  aria-pressed={filters.status === tab.key}
                  onClick={() => update({ status: tab.key })}
                >
                  {tab.label}
                  <span className="tab__count">{data.summary[tab.summaryKey]}</span>
                </button>
              ))}
            </div>

            <form
              className="card filters"
              role="search"
              aria-label="Rechercher un dossier"
              onSubmit={(event) => {
                event.preventDefault();
                update({ q: text.trim().slice(0, SEARCH_MAX_LENGTH) });
              }}
            >
              <div className="search-bar">
                <div className="search-bar__field">
                  <label htmlFor="dossiers-search" className="sr-only">Rechercher un dossier</label>
                  <Search size={18} aria-hidden="true" />
                  <input
                    id="dossiers-search"
                    className="field__input"
                    type="search"
                    value={text}
                    maxLength={SEARCH_MAX_LENGTH}
                    placeholder="Nom, numéro, sujet ou encadrant…"
                    onChange={(event) => setText(event.target.value)}
                  />
                </div>
                <Button type="submit" icon={Search}>Rechercher</Button>
              </div>
              <div className="filters__grid">
                <SelectField
                  label="Document manquant"
                  options={MISSING_OPTIONS}
                  value={filters.missing}
                  onChange={(event) => update({ missing: event.target.value })}
                />
                <SelectField
                  label="Encadrant"
                  options={teacherOptions}
                  value={filters.teacher}
                  onChange={(event) => update({ teacher: event.target.value })}
                />
              </div>
              {active && (
                <div className="filters__footer">
                  <Button variant="ghost" size="sm" icon={X} onClick={reset}>Réinitialiser les filtres</Button>
                </div>
              )}
            </form>

            <div className={`catalogue-results${loading ? " is-loading" : ""}`} aria-busy={loading}>
              {data.items.length === 0 ? (
                <EmptyState
                  icon={FolderCheck}
                  title="Aucun dossier ne correspond"
                  text="Les dossiers apparaissent ici dès qu'un étudiant est affecté à un sujet."
                  action={active ? <Button onClick={reset}>Réinitialiser les filtres</Button> : null}
                />
              ) : (
                <div className="table-wrap" role="region" aria-label="Tableau de données" tabIndex={0}>
                  <table className="table">
                    <caption className="sr-only">Suivi des dossiers documentaires</caption>
                    <thead>
                      <tr>
                        <th scope="col">Étudiant</th>
                        <th scope="col">Sujet et encadrant</th>
                        {TYPES.map((type) => (
                          <th key={type} scope="col">{DOCUMENT_TYPES[type].label}</th>
                        ))}
                        <th scope="col">Dossier</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.items.map((row) => (
                        <tr key={row.assignmentId}>
                          <td>
                            <strong>{row.student?.name}</strong>
                            <div className="text-muted">N° {row.student?.studentNumber}</div>
                            <div className="text-muted">{row.student?.specialty} · Groupe {row.student?.group}</div>
                          </td>
                          <td>
                            {row.subject}
                            <div className="text-muted">{row.supervisor}</div>
                          </td>
                          {TYPES.map((type) => (
                            <td key={type}>
                              <DossierDocumentCell
                                cell={row.documents[type]}
                                locked={row.scheduled}
                                downloading={downloader.busyKey === `${row.documents[type].id}-${row.documents[type].currentVersion}`}
                                onDownload={() =>
                                  downloader.download({
                                    documentId: row.documents[type].id,
                                    versionNumber: row.documents[type].currentVersion,
                                    fileName: buildFileName(type, row.documents[type].currentVersion, row.student?.studentNumber),
                                  })
                                }
                                onDelete={() => setPendingDelete({ row, type })}
                              />
                            </td>
                          ))}
                          <td>
                            <div className="table-cell-stack">
                              <Badge tone={row.complete ? "success" : "warning"}>
                                {row.complete ? "Complet" : "Incomplet"}
                              </Badge>
                              {row.scheduled && <Badge tone="primary">Soutenance programmée</Badge>}
                              {!row.complete && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  icon={BellRing}
                                  disabled={remindingId === row.assignmentId}
                                  onClick={() => handleRemind(row)}
                                >
                                  {remindingId === row.assignmentId ? "Envoi…" : "Relancer"}
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <Pagination
                page={data.page}
                pages={data.pages}
                onChange={(page) => {
                  update({ page });
                  window.scrollTo({ top: 0 });
                }}
              />
            </div>
          </>
        )}
      </div>

      <CommentDialog
        open={Boolean(pendingDelete)}
        busy={deleting}
        title="Retirer ce document"
        description={
          pendingDelete
            ? `Le document « ${DOCUMENT_TYPES[pendingDelete.type].label} » de ${pendingDelete.row.student.name} et toutes ses versions seront supprimés définitivement. L'étudiant et l'encadrant en seront informés.`
            : ""
        }
        label="Motif du retrait"
        hint="Ce motif est conservé dans le journal d'audit."
        confirmLabel="Retirer le document"
        tone="danger"
        minLength={DELETE_COMMENT_LIMITS.min}
        maxLength={DELETE_COMMENT_LIMITS.max}
        onConfirm={handleDelete}
        onCancel={() => { if (!deleting) setPendingDelete(null); }}
      />
    </>
  );
}