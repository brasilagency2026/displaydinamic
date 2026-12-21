import { useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import LinkPageCard from "../components/LinkPageCard";

export default function LinkPagePublic() {
  const { slug = "" } = useParams();
  const normalizedSlug = slug.trim().toLowerCase();
  const page = useQuery(
    api.linkPages.getPublicBySlug,
    normalizedSlug ? { slug: normalizedSlug } : "skip",
  );
  const recordView = useMutation(api.linkPages.recordView);
  const recordedRef = useRef("");

  useEffect(() => {
    if (!page || !normalizedSlug || recordedRef.current === normalizedSlug) return;
    recordedRef.current = normalizedSlug;
    void recordView({ slug: normalizedSlug }).catch(() => {
      // Non-blocking view counter.
    });
  }, [page, normalizedSlug, recordView]);

  if (!normalizedSlug || page === undefined) {
    return (
      <section className="container narrow link-public-wrap">
        <p>Carregando…</p>
      </section>
    );
  }

  if (page === null) {
    return (
      <section className="container narrow link-public-wrap">
        <article className="link-card">
          <header className="link-card-header">
            <h1>Página indisponível</h1>
          </header>
          <p className="hint">Este cartão digital não foi encontrado ou está desativado.</p>
        </article>
      </section>
    );
  }

  return (
    <section className="container narrow link-public-wrap">
      <LinkPageCard
        businessName={page.businessName}
        logoUrl={page.logoUrl}
        links={page.links}
      />
    </section>
  );
}
