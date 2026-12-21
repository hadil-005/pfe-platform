// =====================================================
// frontend/src/pages/admin/AdminAuditPage.jsx
// "Journal d'audit": who did what, when, with which result. Read-only.
// Everything shown comes from the server as plain text (never as HTML).
// =====================================================

import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ScrollText, Search, X } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Badge from "../../components/ui/Badge.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Pagination from "../../components/ui/Pagination.jsx";
import SelectField from "../../components/ui/SelectField.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import TextField from "../../components/ui/TextField.jsx";
import { listAuditEvents } from "../../api/audit.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { ROLE_LABELS } from "../../config/app.js";
import { OUTCOME_OPTIONS, SEARCH_MAX_LENGTH, actionLabel } from "../../config/audit.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { hasAuditFilters, readAuditFilters, writeAuditFilters } from "../../utils/auditFilters.js";
import { formatDateTime } from "../../utils/format.js";

function Details({ details }) {
  const entries = Object.entries(details);
  if (entries.length === 0) return <span className="text-muted">—</span>;
  return (
    <ul className="audit-details">
      {entries.map(([key, value]) => (
        <li key={key}>
          <span className="audit-details__key">{key} : </span>
          {String(value)}
        </li>
      ))}
    </ul>
  );
}

export default function AdminAuditPage() {
  usePageTitle("Journal d'audit");

  const [searchParams, setSearchParams] = useSearchParams();
  const queryKey = searchParams.toString();
  const filters = useMemo(() => readAuditFilters(new URLSearchParams(queryKey)), [queryKey]);

  const fetcher = useCallback((signal) => listAuditEvents(filters, signal), [filters]);
  const { data, error, loading, reload } = useApiQuery(fetcher, { keepPrevious: true });

  // The search box follows the address (Back button, reset...)
  const [text, setText] = useState(filters.q);
  const [lastQ, setLastQ] = useState(filters.q);
  if (filters.q !== lastQ) {
    setLastQ(filters.q);
    setText(filters.q);
  }

  const active = hasAuditFilters(filters);
  const update = (changes) => setSearchParams(writeAuditFilters({ ...filters, page: 1, ...changes }));
  const reset = () => setSearchParams(new URLSearchParams());

  const actionOptions = [
    { value: "", label: "Toutes les actions" },
    ...(data?.actions ?? [])
      .map((action) => ({ value: action, label: actionLabel(action) }))
      .sort((a, b) => a.label.localeCompare(b.label, "fr")),
  ];

  return (
    <>
      <PageHeader
        title="Journal d'audit"
        subtitle="Les actions sensibles de la plateforme : qui, quoi, quand, avec quel résultat. Ce journal ne peut pas être modifié."
      />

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
            <form
              className="card filters"
              role="search"
              aria-label="Filtrer le journal"
              onSubmit={(event) => {
                event.preventDefault();
                update({ q: text.trim().slice(0, SEARCH_MAX_LENGTH) });
              }}
            >
              <div className="search-bar">
                <div className="search-bar__field">
                  <label htmlFor="audit-search" className="sr-only">Rechercher un auteur</label>
                  <Search size={18} aria-hidden="true" />
                  <input
                    id="audit-search"
                    className="field__input"
                    type="search"
                    value={text}
                    maxLength={SEARCH_MAX_LENGTH}
                    placeholder="Auteur : nom ou adresse e-mail…"
                    onChange={(event) => setText(event.target.value)}
                  />
                </div>
                <Button type="submit" icon={Search}>Rechercher</Button>
              </div>
              <div className="filters__grid">
                <SelectField label="Action" options={actionOptions} value={filters.action}
                  onChange={(event) => update({ action: event.target.value })} />
                <SelectField label="Résultat" options={OUTCOME_OPTIONS} value={filters.outcome}
                  onChange={(event) => update({ outcome: event.target.value })} />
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
                  icon={ScrollText}
                  title="Aucun événement"
                  text={active ? "Modifiez la recherche ou retirez un filtre." : "Le journal est vide."}
                  action={active ? <Button onClick={reset}>Réinitialiser les filtres</Button> : null}
                />
              ) : (
                <div className="table-wrap" role="region" aria-label="Tableau de données" tabIndex={0}>
                  <table className="table">
                    <caption className="sr-only">Journal d'audit, du plus récent au plus ancien</caption>
                    <thead>
                      <tr>
                        <th scope="col">Date et heure</th>
                        <th scope="col">Auteur</th>
                        <th scope="col">Action</th>
                        <th scope="col">Résultat</th>
                        <th scope="col">Objet</th>
                        <th scope="col">Détails</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.items.map((event) => (
                        <tr key={event.id}>
                          <td className="text-muted">{formatDateTime(event.createdAt)}</td>
                          <td>
                            {event.actor ? (
                              <>
                                <strong>{event.actor.displayName ?? event.actor.email}</strong>
                                <div className="text-muted">
                                  {ROLE_LABELS[event.actor.role] ?? event.actor.role} · {event.actor.email}
                                </div>
                              </>
                            ) : (
                              <span className="text-muted">Visiteur / système</span>
                            )}
                          </td>
                          <td>
                            {actionLabel(event.action)}
                            {actionLabel(event.action) !== event.action && (
                              <div className="mono text-muted">{event.action}</div>
                            )}
                          </td>
                          <td>
                            <Badge tone={event.outcome === "success" ? "success" : "danger"}>
                              {event.outcome === "success" ? "Réussie" : "Échec"}
                            </Badge>
                          </td>
                          <td>
                            {event.resourceType ? (
                              <>
                                {event.resourceType}
                                {event.resourceId && (
                                  <div className="mono text-muted" title={event.resourceId}>
                                    …{event.resourceId.slice(-6)}
                                  </div>
                                )}
                              </>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td><Details details={event.details} /></td>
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
    </>
  );
}