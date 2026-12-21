// =====================================================
// frontend/src/components/assignments/SubjectsOverview.jsx
// The subjects view: supervisor, assigned students, applications, places,
// with the alerts "sans candidature" / "sans affectation" / "complet".
// =====================================================

import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ClipboardCheck, Search, X } from "lucide-react";
import Alert from "../ui/Alert.jsx";
import Badge from "../ui/Badge.jsx";
import Button from "../ui/Button.jsx";
import EmptyState from "../ui/EmptyState.jsx";
import Pagination from "../ui/Pagination.jsx";
import SelectField from "../ui/SelectField.jsx";
import Spinner from "../ui/Spinner.jsx";
import { getSubjectsOverview } from "../../api/adminAssignments.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { SEARCH_MAX_LENGTH, SUBJECT_TABS } from "../../config/assignments.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import {
  hasSubjectFilters, readSubjectFilters, writeSubjectFilters,
} from "../../utils/assignmentFilters.js";

export default function SubjectsOverview() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryKey = searchParams.toString();
  const filters = useMemo(() => readSubjectFilters(new URLSearchParams(queryKey)), [queryKey]);

  const fetcher = useCallback((signal) => getSubjectsOverview(filters, signal), [filters]);
  const { data, error, loading, reload } = useApiQuery(fetcher, { keepPrevious: true });

  const [text, setText] = useState(filters.q);
  const [lastQ, setLastQ] = useState(filters.q);
  if (filters.q !== lastQ) {
    setLastQ(filters.q);
    setText(filters.q);
  }

  const active = hasSubjectFilters(filters);
  const update = (changes) => setSearchParams(writeSubjectFilters({ ...filters, page: 1, ...changes }));
  const reset = () => setSearchParams(new URLSearchParams({ view: "subjects" }));

  const teacherOptions = [
    { value: "", label: "Tous les enseignants" },
    ...(data?.options.teachers ?? []).map(({ id, name }) => ({ value: id, label: name })),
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
          <div className="tabs" role="group" aria-label="Filtrer les sujets">
            {SUBJECT_TABS.map((tab) => (
              <button
                key={tab.key || "all"}
                type="button"
                className="tab"
                aria-pressed={filters.flag === tab.key}
                onClick={() => update({ flag: tab.key })}
              >
                {tab.label}
                <span className="tab__count">{data.summary[tab.summaryKey]}</span>
              </button>
            ))}
          </div>

          <form
            className="card filters"
            role="search"
            aria-label="Rechercher un sujet"
            onSubmit={(event) => {
              event.preventDefault();
              update({ q: text.trim().slice(0, SEARCH_MAX_LENGTH) });
            }}
          >
            <div className="search-bar">
              <div className="search-bar__field">
                <label htmlFor="subjects-search" className="sr-only">Rechercher un sujet</label>
                <Search size={18} aria-hidden="true" />
                <input
                  id="subjects-search"
                  className="field__input"
                  type="search"
                  value={text}
                  maxLength={SEARCH_MAX_LENGTH}
                  placeholder="Titre, domaine ou enseignant…"
                  onChange={(event) => setText(event.target.value)}
                />
              </div>
              <Button type="submit" icon={Search}>Rechercher</Button>
            </div>
            <div className="filters__grid">
              <SelectField
                label="Enseignant"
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
                icon={ClipboardCheck}
                title="Aucun sujet ne correspond"
                text="Aucun sujet publié ne correspond à ces critères."
                action={active ? <Button onClick={reset}>Réinitialiser les filtres</Button> : null}
              />
            ) : (
              <div className="table-wrap" role="region" aria-label="Tableau de données" tabIndex={0}>
                <table className="table">
                  <caption className="sr-only">Sujets publiés et leurs affectations</caption>
                  <thead>
                    <tr>
                      <th scope="col">Sujet</th>
                      <th scope="col">Encadrant</th>
                      <th scope="col">Places</th>
                      <th scope="col">Candidatures</th>
                      <th scope="col">Étudiants affectés</th>
                      <th scope="col">Alertes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((subject) => (
                      <tr key={subject.id}>
                        <td>
                          <strong>{subject.title}</strong>
                          {subject.domain && <div className="text-muted">{subject.domain}</div>}
                          {subject.status === "closed" && <Badge tone="neutral">Clôturé</Badge>}
                        </td>
                        <td>{subject.teacherName ?? "—"}</td>
                        <td>{subject.students.length} / {subject.maxStudents}</td>
                        <td>
                          {subject.applications.total}
                          {subject.applications.pending > 0 && (
                            <div className="text-muted">{subject.applications.pending} en attente</div>
                          )}
                        </td>
                        <td>
                          {subject.students.length === 0
                            ? "—"
                            : subject.students.map((student) => (
                                <div key={student.studentNumber}>
                                  {student.name} <span className="text-muted">({student.studentNumber})</span>
                                </div>
                              ))}
                        </td>
                        <td>
                          {subject.applications.total === 0 && <Badge tone="warning">Aucune candidature</Badge>}
                          {subject.applications.total > 0 && subject.students.length === 0 && (
                            <Badge tone="neutral">Aucune affectation</Badge>
                          )}
                          {subject.placesLeft === 0 && <Badge tone="success">Complet</Badge>}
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
  );
}