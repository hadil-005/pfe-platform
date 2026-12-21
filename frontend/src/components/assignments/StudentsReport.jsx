// =====================================================
// frontend/src/components/assignments/StudentsReport.jsx
// The students view: status tabs, search, filters, table, and the
// export of the statement (Excel / PDF) with the filters currently applied.
// Filters live in the address of the page.
// =====================================================

import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FileSpreadsheet, FileText, Search, Users, X } from "lucide-react";
import Alert from "../ui/Alert.jsx";
import Button from "../ui/Button.jsx";
import EmptyState from "../ui/EmptyState.jsx";
import Pagination from "../ui/Pagination.jsx";
import SelectField from "../ui/SelectField.jsx";
import Spinner from "../ui/Spinner.jsx";
import AssignmentStatusBadge from "./AssignmentStatusBadge.jsx";
import { downloadAssignmentsExport, getAssignmentReport } from "../../api/adminAssignments.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { APP_CONFIG } from "../../config/app.js";
import { SEARCH_MAX_LENGTH, STATUS_TABS } from "../../config/assignments.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { formatDate } from "../../utils/format.js";
import {
  hasStudentFilters, readStudentFilters, writeStudentFilters,
} from "../../utils/assignmentFilters.js";
import { saveBlob } from "../../utils/download.js";

// Builds the options of a drop-down: "All..." + the values from the API
const withAll = (label, values) => [
  { value: "", label },
  ...values.map((value) => ({ value, label: value })),
];

export default function StudentsReport() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryKey = searchParams.toString();
  const filters = useMemo(() => readStudentFilters(new URLSearchParams(queryKey)), [queryKey]);

  const fetcher = useCallback((signal) => getAssignmentReport(filters, signal), [filters]);
  const { data, error, loading, reload } = useApiQuery(fetcher, { keepPrevious: true });

  // The search box follows the address (Back button, reset...)
  const [text, setText] = useState(filters.q);
  const [lastQ, setLastQ] = useState(filters.q);
  if (filters.q !== lastQ) {
    setLastQ(filters.q);
    setText(filters.q);
  }

  const [exporting, setExporting] = useState("");
  const [exportError, setExportError] = useState("");

  const active = hasStudentFilters(filters);
  const update = (changes) => setSearchParams(writeStudentFilters({ ...filters, page: 1, ...changes }));
  const reset = () => setSearchParams(new URLSearchParams());

  async function handleExport(format) {
    setExporting(format);
    setExportError("");
    try {
      const blob = await downloadAssignmentsExport(filters, format);
      saveBlob(blob, `etat-des-affectations-${APP_CONFIG.ACADEMIC_YEAR}.${format}`);
    } catch (caught) {
      setExportError(toFrenchMessage(caught));
    } finally {
      setExporting("");
    }
  }

  const options = data?.options;
  const teacherOptions = [
    { value: "", label: "Tous les encadrants" },
    ...(options?.teachers ?? []).map(({ id, name }) => ({ value: id, label: name })),
  ];

  return (
    <div className="stack">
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
          <div className="tabs" role="group" aria-label="Filtrer par statut">
            {STATUS_TABS.map((tab) => (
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
            aria-label="Rechercher un étudiant"
            onSubmit={(event) => {
              event.preventDefault();
              update({ q: text.trim().slice(0, SEARCH_MAX_LENGTH) });
            }}
          >
            <div className="search-bar">
              <div className="search-bar__field">
                <label htmlFor="students-search" className="sr-only">Rechercher un étudiant</label>
                <Search size={18} aria-hidden="true" />
                <input
                  id="students-search"
                  className="field__input"
                  type="search"
                  value={text}
                  maxLength={SEARCH_MAX_LENGTH}
                  placeholder="Nom, numéro, e-mail, sujet ou encadrant…"
                  onChange={(event) => setText(event.target.value)}
                />
              </div>
              <Button type="submit" icon={Search}>Rechercher</Button>
            </div>

            <div className="filters__grid">
              <SelectField
                label="Formation"
                options={withAll("Toutes les formations", options.formations)}
                value={filters.formation}
                onChange={(event) => update({ formation: event.target.value })}
              />
              <SelectField
                label="Spécialité"
                options={withAll("Toutes les spécialités", options.specialties)}
                value={filters.specialty}
                onChange={(event) => update({ specialty: event.target.value })}
              />
              <SelectField
                label="Groupe"
                options={withAll("Tous les groupes", options.groups)}
                value={filters.group}
                onChange={(event) => update({ group: event.target.value })}
              />
              <SelectField
                label="Encadrant"
                options={teacherOptions}
                value={filters.teacher}
                onChange={(event) => update({ teacher: event.target.value })}
              />
            </div>

            <div className="filters__footer filters__footer--split">
              <div className="filters__actions">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={FileSpreadsheet}
                  disabled={Boolean(exporting)}
                  onClick={() => handleExport("xlsx")}
                >
                  {exporting === "xlsx" ? "Préparation…" : "Exporter en Excel"}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={FileText}
                  disabled={Boolean(exporting)}
                  onClick={() => handleExport("pdf")}
                >
                  {exporting === "pdf" ? "Préparation…" : "Exporter en PDF"}
                </Button>
              </div>
              {active && (
                <Button variant="ghost" size="sm" icon={X} onClick={reset}>
                  Réinitialiser les filtres
                </Button>
              )}
            </div>
          </form>

          {exportError && <Alert tone="error">{exportError}</Alert>}

          <div className={`catalogue-results${loading ? " is-loading" : ""}`} aria-busy={loading}>
            <p className="results-count" aria-live="polite">
              {data.total === 0
                ? "Aucun étudiant trouvé"
                : `${data.total} étudiant${data.total > 1 ? "s" : ""} affiché${data.total > 1 ? "s" : ""} (l'export contient tous ces étudiants)`}
            </p>

            {data.items.length === 0 ? (
              <EmptyState
                icon={Users}
                title="Aucun étudiant ne correspond"
                text="Modifiez la recherche ou retirez un filtre."
                action={active ? <Button onClick={reset}>Réinitialiser les filtres</Button> : null}
              />
            ) : (
              <div className="table-wrap" role="region" aria-label="Tableau de données" tabIndex={0}>
                <table className="table">
                  <caption className="sr-only">État des affectations</caption>
                  <thead>
                    <tr>
                      <th scope="col">Étudiant</th>
                      <th scope="col">Formation</th>
                      <th scope="col">Sujet de PFE</th>
                      <th scope="col">Encadrant</th>
                      <th scope="col">Affecté le</th>
                      <th scope="col">Statut</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <strong>{row.name}</strong>
                          <div className="text-muted">N° {row.studentNumber}</div>
                        </td>
                        <td>
                          {row.formation}
                          <div className="text-muted">{row.specialty} · Groupe {row.group}</div>
                        </td>
                        <td>{row.subject ?? "—"}</td>
                        <td>{row.supervisor ?? "—"}</td>
                        <td className="text-muted">{row.assignedAt ? formatDate(row.assignedAt) : "—"}</td>
                        <td><AssignmentStatusBadge status={row.status} /></td>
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
  );
}