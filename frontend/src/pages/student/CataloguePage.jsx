// =====================================================
// frontend/src/pages/student/CataloguePage.jsx
// The student catalogue. All filters live in the address of the page.
// =====================================================

import { useCallback, useMemo } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { BookOpen } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Pagination from "../../components/ui/Pagination.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import CatalogueCard from "../../components/catalogue/CatalogueCard.jsx";
import CatalogueFilters from "../../components/catalogue/CatalogueFilters.jsx";
import { getCatalogueFilters, searchCatalogue } from "../../api/catalogue.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { hasActiveFilters, readCatalogueParams, toSearchParams } from "../../utils/catalogueQuery.js";

export default function CataloguePage() {
  usePageTitle("Catalogue des sujets");

  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  // The cleaned filters. "queryKey" changes only when the address really changes.
  const queryKey = searchParams.toString();
  const params = useMemo(() => readCatalogueParams(new URLSearchParams(queryKey)), [queryKey]);

  const fetcher = useCallback((signal) => searchCatalogue(params, signal), [params]);
  const { data, error, loading, reload } = useApiQuery(fetcher, { keepPrevious: true });
  const filtersQuery = useApiQuery(getCatalogueFilters);

  const filtersActive = hasActiveFilters(params);

  // Any change goes back to page 1, except when the change IS the page
  const update = (changes) => setSearchParams(toSearchParams({ ...params, page: 1, ...changes }));
  const reset = () => setSearchParams(new URLSearchParams());
  const goToPage = (page) => {
    update({ page });
    window.scrollTo({ top: 0 });
  };

  let countText = "";
  if (data) {
    countText = data.total === 0
      ? "Aucun sujet trouvé"
      : `${data.total} sujet${data.total > 1 ? "s" : ""} trouvé${data.total > 1 ? "s" : ""}`;
  }

  return (
    <>
      <PageHeader
        title="Catalogue des sujets"
        subtitle="Parcourez les sujets validés par l'administration et trouvez celui qui vous correspond."
      />

      <div className="stack">
        <CatalogueFilters
          params={params}
          filters={filtersQuery.data}
          hasFilters={filtersActive}
          onChange={update}
          onReset={reset}
        />

        {error && (
          <>
            <Alert tone="error">{toFrenchMessage(error)}</Alert>
            <div style={{ display: "flex", gap: "0.75rem" }}>
              <Button onClick={reload}>Réessayer</Button>
              {filtersActive && <Button variant="secondary" onClick={reset}>Réinitialiser les filtres</Button>}
            </div>
          </>
        )}

        {!data && !error && <div className="page-loading"><Spinner /></div>}

        {data && (
          <div className={`catalogue-results${loading ? " is-loading" : ""}`} aria-busy={loading}>
            {/* Announced by screen readers each time the results change */}
            <p className="results-count" aria-live="polite">{countText}</p>

            {data.items.length === 0 && data.page > 1 && (
              <EmptyState
                icon={BookOpen}
                title="Cette page est vide"
                text="Il n'y a pas autant de résultats."
                action={<Button onClick={() => update({ page: 1 })}>Revenir à la première page</Button>}
              />
            )}

            {data.items.length === 0 && data.page === 1 && (
              filtersActive ? (
                <EmptyState
                  icon={BookOpen}
                  title="Aucun sujet ne correspond à votre recherche"
                  text="Essayez d'autres mots, ou retirez un filtre."
                  action={<Button onClick={reset}>Réinitialiser les filtres</Button>}
                />
              ) : (
                <EmptyState
                  icon={BookOpen}
                  title="Aucun sujet n'est publié pour le moment"
                  text="Les sujets apparaissent ici dès que l'administration les a validés. Revenez bientôt."
                />
              )
            )}

            {data.items.length > 0 && (
              <div className="subject-grid">
                {data.items.map((subject) => (
                  <CatalogueCard
                    key={subject.id}
                    subject={subject}
                    linkState={{ search: location.search }}
                  />
                ))}
              </div>
            )}

            <Pagination page={data.page} pages={data.pages} onChange={goToPage} />
          </div>
        )}
      </div>
    </>
  );
}