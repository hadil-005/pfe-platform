// =====================================================
// frontend/src/pages/admin/AdminAccountsPage.jsx
// "Comptes": create the missing accounts, send activation links,
// activate / disable accounts, search and filter.
// The accounts come from the institutional records: an administrator
// cannot invent an identity or a role from this page.
// =====================================================

import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Mail, Search, UserPlus, Users, X } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Badge from "../../components/ui/Badge.jsx";
import Button from "../../components/ui/Button.jsx";
import ConfirmDialog from "../../components/ui/ConfirmDialog.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Pagination from "../../components/ui/Pagination.jsx";
import SelectField from "../../components/ui/SelectField.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import {
  listAccounts, provisionAccounts, sendActivationLink, sendActivationLinks, setAccountStatus,
} from "../../api/adminAccounts.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { ROLE_LABELS } from "../../config/app.js";
import {
  ACCOUNT_STATUS_INFO, ACCOUNT_TABS, ROLE_FILTER_OPTIONS, SEARCH_MAX_LENGTH,
} from "../../config/accounts.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { useAuth } from "../../hooks/useAuth.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import {
  hasAccountFilters, readAccountFilters, writeAccountFilters,
} from "../../utils/accountFilters.js";
import { formatDateTime } from "../../utils/format.js";

export default function AdminAccountsPage() {
  usePageTitle("Comptes");
  const { user: me } = useAuth();

  const [searchParams, setSearchParams] = useSearchParams();
  const queryKey = searchParams.toString();
  const filters = useMemo(() => readAccountFilters(new URLSearchParams(queryKey)), [queryKey]);

  const fetcher = useCallback((signal) => listAccounts(filters, signal), [filters]);
  const { data, error, loading, reload } = useApiQuery(fetcher, { keepPrevious: true });

  // The search box follows the address (Back button, reset...)
  const [text, setText] = useState(filters.q);
  const [lastQ, setLastQ] = useState(filters.q);
  if (filters.q !== lastQ) {
    setLastQ(filters.q);
    setText(filters.q);
  }

  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [confirm, setConfirm] = useState(null); // { kind: "provision" | "bulk" | "disable", user? }
  const [confirming, setConfirming] = useState(false);

  const active = hasAccountFilters(filters);
  const update = (changes) => setSearchParams(writeAccountFilters({ ...filters, page: 1, ...changes }));
  const reset = () => setSearchParams(new URLSearchParams());

  // Runs one action, shows the result, and always reloads the real state
  async function run(task, successMessage) {
    setNotice("");
    setActionError("");
    try {
      const message = await task();
      setNotice(message ?? successMessage);
    } catch (caught) {
      setActionError(toFrenchMessage(caught));
    } finally {
      reload();
    }
  }

  async function handleConfirm() {
    setConfirming(true);
    if (confirm.kind === "provision") {
      await run(async () => {
        const { created } = await provisionAccounts();
        const total = created.students + created.teachers;
        return total === 0
          ? "Aucun compte à créer : tous les étudiants et enseignants ont déjà un compte."
          : `${created.students} compte${created.students > 1 ? "s" : ""} étudiant${created.students > 1 ? "s" : ""} et ${created.teachers} compte${created.teachers > 1 ? "s" : ""} enseignant${created.teachers > 1 ? "s" : ""} créé${total > 1 ? "s" : ""}. Ils sont en attente d'activation.`;
      });
    } else if (confirm.kind === "bulk") {
      await run(async () => {
        const { sent, skipped } = await sendActivationLinks();
        return `${sent} lien${sent > 1 ? "s" : ""} d'activation envoyé${sent > 1 ? "s" : ""}${skipped > 0 ? ` (${skipped} déjà invité${skipped > 1 ? "s" : ""} récemment)` : ""}.`;
      });
    } else if (confirm.kind === "disable") {
      await run(async () => {
        await setAccountStatus(confirm.user.id, "disabled");
        return `Le compte de ${confirm.user.displayName} est désactivé : ses sessions ont été fermées.`;
      });
    }
    setConfirming(false);
    setConfirm(null);
  }

  async function enable(account) {
    setBusyId(account.id);
    await run(async () => {
      const result = await setAccountStatus(account.id, "active");
      return result.user.status === "pending"
        ? `Le compte de ${account.displayName} n'a jamais été activé : il est en attente d'activation.`
        : `Le compte de ${account.displayName} est réactivé.`;
    });
    setBusyId("");
  }

  async function invite(account) {
    setBusyId(account.id);
    await run(async () => {
      await sendActivationLink(account.id);
      return `Un lien d'activation a été envoyé à ${account.email}.`;
    });
    setBusyId("");
  }

  const countOf = (key) =>
    key ? data?.counts[key] ?? 0 : Object.values(data?.counts ?? {}).reduce((a, b) => a + b, 0);

  return (
    <>
      <PageHeader
        title="Comptes"
        subtitle="Les comptes sont créés à partir des listes d'étudiants et d'enseignants de l'établissement."
        actions={
          <>
            <Button variant="secondary" icon={UserPlus} onClick={() => setConfirm({ kind: "provision" })}>
              Créer les comptes manquants
            </Button>
            <Button icon={Mail} onClick={() => setConfirm({ kind: "bulk" })}>
              Envoyer les liens d'activation
            </Button>
          </>
        }
      />

      <div className="stack">
        {notice && <Alert tone="success">{notice}</Alert>}
        {actionError && <Alert tone="error">{actionError}</Alert>}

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
              {ACCOUNT_TABS.map((tab) => (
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
              aria-label="Rechercher un compte"
              onSubmit={(event) => {
                event.preventDefault();
                update({ q: text.trim().slice(0, SEARCH_MAX_LENGTH) });
              }}
            >
              <div className="search-bar">
                <div className="search-bar__field">
                  <label htmlFor="accounts-search" className="sr-only">Rechercher un compte</label>
                  <Search size={18} aria-hidden="true" />
                  <input
                    id="accounts-search"
                    className="field__input"
                    type="search"
                    value={text}
                    maxLength={SEARCH_MAX_LENGTH}
                    placeholder="Nom ou adresse e-mail…"
                    onChange={(event) => setText(event.target.value)}
                  />
                </div>
                <Button type="submit" icon={Search}>Rechercher</Button>
              </div>
              <div className="filters__grid">
                <SelectField label="Rôle" options={ROLE_FILTER_OPTIONS} value={filters.role}
                  onChange={(event) => update({ role: event.target.value })} />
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
                  icon={Users}
                  title="Aucun compte ne correspond"
                  text="Modifiez la recherche ou retirez un filtre."
                  action={active ? <Button onClick={reset}>Réinitialiser les filtres</Button> : null}
                />
              ) : (
                <div className="table-wrap" role="region" aria-label="Tableau de données" tabIndex={0}>
                  <table className="table">
                    <caption className="sr-only">Comptes utilisateurs</caption>
                    <thead>
                      <tr>
                        <th scope="col">Utilisateur</th>
                        <th scope="col">Rôle</th>
                        <th scope="col">État</th>
                        <th scope="col">Dernière connexion</th>
                        <th scope="col"><span className="sr-only">Actions</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.items.map((account) => {
                        const info = ACCOUNT_STATUS_INFO[account.status];
                        const isMe = account.id === me.id;
                        return (
                          <tr key={account.id}>
                            <td>
                              <strong>{account.displayName ?? account.email}</strong>
                              <div className="text-muted">{account.email}</div>
                            </td>
                            <td>{ROLE_LABELS[account.role] ?? account.role}</td>
                            <td><Badge tone={info?.tone ?? "neutral"}>{info?.label ?? account.status}</Badge></td>
                            <td className="text-muted">
                              {account.lastLoginAt ? formatDateTime(account.lastLoginAt) : "Jamais"}
                            </td>
                            <td className="table__actions">
                              {isMe ? (
                                <span className="text-muted">Votre compte</span>
                              ) : (
                                <div className="cell-actions">
                                  {account.status === "pending" && (
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      icon={Mail}
                                      disabled={busyId === account.id}
                                      onClick={() => invite(account)}
                                    >
                                      Envoyer le lien
                                    </Button>
                                  )}
                                  {account.status === "disabled" && (
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      disabled={busyId === account.id}
                                      onClick={() => enable(account)}
                                    >
                                      Réactiver
                                    </Button>
                                  )}
                                  {account.status !== "disabled" && (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setConfirm({ kind: "disable", user: account })}
                                    >
                                      Désactiver
                                    </Button>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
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

      <ConfirmDialog
        open={Boolean(confirm)}
        busy={confirming}
        tone={confirm?.kind === "disable" ? "danger" : "primary"}
        title={
          confirm?.kind === "provision" ? "Créer les comptes manquants ?"
            : confirm?.kind === "bulk" ? "Envoyer les liens d'activation ?"
              : "Désactiver ce compte ?"
        }
        confirmLabel={
          confirm?.kind === "provision" ? "Créer les comptes"
            : confirm?.kind === "bulk" ? "Envoyer les liens"
              : "Désactiver"
        }
        onConfirm={handleConfirm}
        onCancel={() => { if (!confirming) setConfirm(null); }}
      >
        {confirm?.kind === "provision" && (
          <p>
            Un compte « en attente d'activation » est créé pour chaque étudiant et chaque enseignant de
            l'établissement qui n'en a pas encore. L'adresse e-mail et le rôle viennent de la liste de
            l'établissement. Aucun e-mail n'est envoyé à cette étape.
          </p>
        )}
        {confirm?.kind === "bulk" && (
          <p>
            Chaque personne dont le compte est en attente d'activation reçoit un e-mail avec un lien
            personnel (valable 48 heures) pour choisir son mot de passe. Ceux qui ont déjà reçu un lien
            il y a moins de deux minutes sont ignorés.
          </p>
        )}
        {confirm?.kind === "disable" && (
          <p>
            Le compte de {confirm.user.displayName} ne pourra plus se connecter, et ses sessions
            ouvertes seront fermées immédiatement. Vous pourrez le réactiver à tout moment.
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}