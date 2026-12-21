// =====================================================
// frontend/src/pages/admin/AdminDefensesPage.jsx
// "Soutenances": the planning, with filters (in the address of the page),
// modification, cancellation, and the life after the defense: mark it
// completed, deposit the report, archive the dossier.
// What each button does is decided by the flags sent by the server.
// =====================================================

import { useCallback, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { CalendarDays, Download, Plus, Search, X } from "lucide-react";
import { CalendarDays, Download, Plus, Printer, Search, X } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Badge from "../../components/ui/Badge.jsx";
import Button from "../../components/ui/Button.jsx";
import CommentDialog from "../../components/ui/CommentDialog.jsx";
import ConfirmDialog from "../../components/ui/ConfirmDialog.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Pagination from "../../components/ui/Pagination.jsx";
import SelectField from "../../components/ui/SelectField.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import TextField from "../../components/ui/TextField.jsx";
import DefenseStatusBadge from "../../components/defenses/DefenseStatusBadge.jsx";
import JuryList from "../../components/defenses/JuryList.jsx";
import ReportUploadDialog from "../../components/defenses/ReportUploadDialog.jsx";
import { listJuryTeachers, listRooms } from "../../api/adminResources.js";
import {
  archiveDefense, cancelDefense, listAdminDefenses, markDefenseCompleted,
} from "../../api/defenses.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import {
  ADMIN_DEFENSE_ROUTES, DEFENSE_TABS, SEARCH_MAX_LENGTH,
} from "../../config/defenses.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { useDocumentDownload } from "../../hooks/useDocumentDownload.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import {
  hasDefenseFilters, readDefenseFilters, writeDefenseFilters,
} from "../../utils/defenseFilters.js";
import { buildFileName } from "../../utils/documentFiles.js";
import { formatDayText } from "../../utils/format.js";

export default function AdminDefensesPage() {
  usePageTitle("Soutenances");

  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryKey = searchParams.toString();
  const filters = useMemo(() => readDefenseFilters(new URLSearchParams(queryKey)), [queryKey]);

  const fetcher = useCallback((signal) => listAdminDefenses(filters, signal), [filters]);
  const { data, error, loading, reload } = useApiQuery(fetcher, { keepPrevious: true });
  const roomsQuery = useApiQuery(listRooms);
  const teachersQuery = useApiQuery(listJuryTeachers);
  const downloader = useDocumentDownload();

  // The search box follows the address (Back button, reset...)
  const [text, setText] = useState(filters.q);
  const [lastQ, setLastQ] = useState(filters.q);
  if (filters.q !== lastQ) {
    setLastQ(filters.q);
    setText(filters.q);
  }

  const [notice, setNotice] = useState(location.state?.notice ?? "");
  const [actionError, setActionError] = useState("");
  const [pendingCancel, setPendingCancel] = useState(null);
  const [pendingComplete, setPendingComplete] = useState(null);
  const [pendingArchive, setPendingArchive] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const active = hasDefenseFilters(filters);
  const update = (changes) => setSearchParams(writeDefenseFilters({ ...filters, page: 1, ...changes }));
  const reset = () => setSearchParams(new URLSearchParams());

  // Runs one action, shows its result, and always reloads the real state
  async function run(task, message) {
    setBusy(true);
    setNotice("");
    setActionError("");
    try {
      await task();
      setNotice(message);
    } catch (caught) {
      setActionError(toFrenchMessage(caught));
    } finally {
      setBusy(false);
      setPendingCancel(null);
      setPendingComplete(null);
      setPendingArchive(null);
      reload();
    }
  }

  const roomOptions = [
    { value: "", label: "Toutes les salles" },
    ...(roomsQuery.data?.items ?? []).map((room) => ({ value: room.id, label: room.name })),
  ];
  const teacherOptions = [
    { value: "", label: "Tous les enseignants" },
    ...(teachersQuery.data?.items ?? []).map((teacher) => ({ value: teacher.id, label: teacher.name })),
  ];
  const countOf = (key) =>
    key ? data?.counts[key] ?? 0 : Object.values(data?.counts ?? {}).reduce((a, b) => a + b, 0);

  return (
    <>
      <PageHeader
        title="Soutenances"
        subtitle="Programmez, suivez et archivez les soutenances de PFE."
                actions={
          <>
            <Button variant="secondary" icon={Printer} onClick={() => window.print()}>Imprimer</Button>
            <Button as={Link} to={ADMIN_DEFENSE_ROUTES.create} icon={Plus}>Programmer une soutenance</Button>
          </>
        }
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
            <div className="tabs" role="group" aria-label="Filtrer par état">
              {DEFENSE_TABS.map((tab) => (
                <button
                  key={tab.key || "all"}
                  type="button"
                  className="tab"
                  aria-pressed={filters.status === tab.key}
                  onClick={() => update({ status: tab.key })}
                >
                  {tab.label}
                  <span className="tab__count">{countOf(tab.key)}</span>
                </button>
              ))}
            </div>

            <form
              className="card filters"
              role="search"
              aria-label="Rechercher une soutenance"
              onSubmit={(event) => {
                event.preventDefault();
                update({ q: text.trim().slice(0, SEARCH_MAX_LENGTH) });
              }}
            >
              <div className="search-bar">
                <div className="search-bar__field">
                  <label htmlFor="defenses-search" className="sr-only">Rechercher une soutenance</label>
                  <Search size={18} aria-hidden="true" />
                  <input
                    id="defenses-search"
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
              <div className="filters__grid">
                <SelectField label="Salle" options={roomOptions} value={filters.room}
                  onChange={(event) => update({ room: event.target.value })} />
                <SelectField label="Enseignant (encadrant ou jury)" options={teacherOptions} value={filters.teacher}
                  onChange={(event) => update({ teacher: event.target.value })} />
                <TextField label="Du" type="date" value={filters.from}
                  onChange={(event) => update({ from: event.target.value })} />
                <TextField label="Au" type="date" value={filters.to}
                  onChange={(event) => update({ to: event.target.value })} />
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
                  icon={CalendarDays}
                  title={active ? "Aucune soutenance ne correspond" : "Aucune soutenance programmée"}
                  text={active
                    ? "Modifiez la recherche ou retirez un filtre."
                    : "Programmez la première soutenance d'un étudiant dont le dossier est complet."}
                  action={active
                    ? <Button onClick={reset}>Réinitialiser les filtres</Button>
                    : <Button as={Link} to={ADMIN_DEFENSE_ROUTES.create} icon={Plus}>Programmer une soutenance</Button>}
                />
              ) : (
                <div className="table-wrap" role="region" aria-label="Tableau de données" tabIndex={0}>
                  <table className="table">
                    <caption className="sr-only">Planning des soutenances</caption>
                    <thead>
                      <tr>
                        <th scope="col">Date et heure</th>
                        <th scope="col">Salle</th>
                        <th scope="col">Étudiant</th>
                        <th scope="col">Sujet et encadrant</th>
                        <th scope="col">Jury</th>
                        <th scope="col">État</th>
                        <th scope="col"><span className="sr-only">Actions</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.items.map((defense) => (
                        <tr key={defense.id}>
                          <td>
                            <strong>{formatDayText(defense.date, { full: false })}</strong>
                            <div className="text-muted">
                              {defense.timeSlot?.startTime} – {defense.timeSlot?.endTime}
                            </div>
                          </td>
                          <td>
                            {defense.room?.name}
                            {defense.room?.building && <div className="text-muted">{defense.room.building}</div>}
                          </td>
                          <td>
                            <strong>{defense.student?.name}</strong>
                            <div className="text-muted">N° {defense.student?.studentNumber}</div>
                          </td>
                          <td>
                            {defense.subject}
                            <div className="text-muted">{defense.supervisor}</div>
                          </td>
                          <td><JuryList jury={defense.jury} /></td>
                          <td>
                            <div className="table-cell-stack">
                              <DefenseStatusBadge status={defense.status} />
                              {defense.archived && <Badge tone="neutral">Archivée</Badge>}
                            </div>
                          </td>
                          <td className="table__actions">
                            <div className="cell-actions">
                              {defense.canModify && (
                                <>
                                  <Button as={Link} to={ADMIN_DEFENSE_ROUTES.edit(defense.id)} variant="secondary" size="sm">
                                    Modifier
                                  </Button>
                                  <Button variant="ghost" size="sm" onClick={() => setPendingCancel(defense)}>
                                    Annuler
                                  </Button>
                                </>
                              )}
                              {defense.canMarkCompleted && (
                                <Button variant="secondary" size="sm" onClick={() => setPendingComplete(defense)}>
                                  Marquer réalisée
                                </Button>
                              )}
                              {defense.canDepositReport && (
                                <Button variant="secondary" size="sm" onClick={() => setReportTarget(defense)}>
                                  {defense.report ? "Remplacer le rapport" : "Déposer le rapport"}
                                </Button>
                              )}
                              {defense.report && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  icon={Download}
                                  disabled={downloader.busyKey === `${defense.report.id}-${defense.report.currentVersion}`}
                                  onClick={() =>
                                    downloader.download({
                                      documentId: defense.report.id,
                                      versionNumber: defense.report.currentVersion,
                                      fileName: buildFileName("defense_report", defense.report.currentVersion, defense.student?.studentNumber),
                                    })
                                  }
                                >
                                  Rapport
                                </Button>
                              )}
                              {defense.canArchive && (
                                <Button size="sm" onClick={() => setPendingArchive(defense)}>Archiver</Button>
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
        open={Boolean(pendingCancel)}
        busy={busy}
        title="Annuler cette soutenance"
        description={
          pendingCancel
            ? `La soutenance de ${pendingCancel.student?.name} sera annulée. Les enseignants et la salle seront libérés, et l'étudiant, l'encadrant et le jury seront informés.`
            : ""
        }
        label="Motif (facultatif)"
        hint="Ce motif est conservé dans le journal d'audit."
        confirmLabel="Confirmer l'annulation"
        tone="danger"
        minLength={0}
        maxLength={1000}
        onConfirm={(comment) =>
          run(() => cancelDefense(pendingCancel.id, comment), `La soutenance de ${pendingCancel.student?.name} a été annulée.`)
        }
        onCancel={() => { if (!busy) setPendingCancel(null); }}
      />

      <ConfirmDialog
        open={Boolean(pendingComplete)}
        busy={busy}
        title="Marquer cette soutenance comme réalisée ?"
        confirmLabel="Marquer réalisée"
        onConfirm={() =>
          run(() => markDefenseCompleted(pendingComplete.id), `La soutenance de ${pendingComplete.student?.name} est marquée comme réalisée.`)
        }
        onCancel={() => { if (!busy) setPendingComplete(null); }}
      >
        <p>La soutenance de {pendingComplete?.student?.name} a bien eu lieu. Le rapport pourra ensuite être déposé.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(pendingArchive)}
        busy={busy}
        title="Archiver ce dossier de PFE ?"
        confirmLabel="Archiver définitivement"
        onConfirm={() =>
          run(() => archiveDefense(pendingArchive.id), `Le dossier de ${pendingArchive.student?.name} a été archivé.`)
        }
        onCancel={() => { if (!busy) setPendingArchive(null); }}
      >
        <p>
          Le dossier de {pendingArchive?.student?.name} sera archivé : plus aucun document ne pourra être
          remplacé, supprimé, ni la soutenance modifiée. Cette action est définitive.
        </p>
      </ConfirmDialog>

      <ReportUploadDialog
        defense={reportTarget}
        onClose={() => setReportTarget(null)}
        onUploaded={(defense) => {
          setReportTarget(null);
          setNotice(`Le rapport de soutenance de ${defense.student?.name} a été déposé.`);
          reload();
        }}
      />
    </>
  );
}