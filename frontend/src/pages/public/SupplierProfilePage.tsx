import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ChevronDown,
  Headphones,
  Clock,
  CreditCard,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Send,
  Star,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { CommercialTermsSummary } from "@/components/shared/CommercialTermsSummary";
import { SupplierProfileMiniMap } from "@/components/shared/SupplierProfileMiniMap";
import { hasCommercialTerms } from "@/types/commercial";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { ErrorState, Skeleton } from "@/components/ui/StateBlocks";
import {
  apiFetch,
  startSupplierQuoteConversation,
  listSupplierComments,
  createSupplierComment,
  type ProductSummaryPublic,
  type SupplierCommentCreate,
  type SupplierCommentPublic,
  type SupplierDetailPublic,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";

import "./SupplierProfilePage.css";

interface AskResponse {
  answer: string;
  matched_products: ProductSummaryPublic[];
  grounded_only: boolean;
}

export function SupplierProfilePage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const citedProductId = searchParams.get("product");
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [commentText, setCommentText] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [commentNotice, setCommentNotice] = useState<string | null>(null);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [showAllProducts, setShowAllProducts] = useState(false);
  const [question, setQuestion] = useState("");
  const [requestingQuote, setRequestingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const { data: supplier, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["public", "supplier", slug],
    queryFn: () => apiFetch<SupplierDetailPublic>(`/api/public/suppliers/${slug}`),
    enabled: Boolean(slug),
  });

  const { data: comments = [], isLoading: commentsLoading } = useQuery({
    queryKey: ["public", "supplier", slug, "comments"],
    queryFn: () => listSupplierComments(slug!),
    enabled: Boolean(slug),
  });

  const commentMutation = useMutation({
    mutationFn: (payload: SupplierCommentCreate) =>
      createSupplierComment(slug!, payload),
    onSuccess: (added) => {
      queryClient.setQueryData<SupplierCommentPublic[]>(
        ["public", "supplier", slug, "comments"],
        (prev) => [added, ...(prev ?? [])],
      );
      setCommentText("");
      setRating(null);
      setCommentNotice("Commentaire publié.");
      setCommentError(null);
    },
    onError: (err) => {
      setCommentError(
        err instanceof Error ? err.message : "Impossible de publier le commentaire.",
      );
    },
  });

  useEffect(() => {
    if (!supplier || !citedProductId || !supplier.products.some((product) => product.id === citedProductId)) return;
    setShowAllProducts(true);
    requestAnimationFrame(() => document.getElementById(`product-${citedProductId}`)?.scrollIntoView({ block: "center" }));
  }, [supplier, citedProductId, showAllProducts]);

  const askMutation = useMutation({
    mutationFn: (q: string) =>
      apiFetch<AskResponse>(`/api/public/suppliers/${slug}/ask`, {
        method: "POST",
        body: JSON.stringify({ question: q }),
      }),
  });

  const handleRequestQuote = async () => {
    if (!supplier || requestingQuote) return;
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(`/suppliers/${supplier.slug}`)}`);
      return;
    }
    if (!user.email_verified) {
      navigate("/app/chat");
      return;
    }
    setQuoteError(null);
    setRequestingQuote(true);
    try {
      const conversationId = await startSupplierQuoteConversation(
        supplier.name,
        supplier.city,
        "Je souhaite préparer une demande de devis auprès de",
      );
      navigate(`/app/chat/${conversationId}`);
    } catch (err) {
      setQuoteError(
        err instanceof Error ? err.message : "Impossible de démarrer la demande de devis.",
      );
    } finally {
      setRequestingQuote(false);
    }
  };

  const handleAsk = (e: FormEvent) => {
    e.preventDefault();
    if (!question.trim() || askMutation.isPending) return;
    askMutation.mutate(question.trim());
  };

  const handlePublishComment = (e: FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || commentMutation.isPending) return;
    commentMutation.mutate({ content: commentText.trim(), rating });
  };

  const initials = supplier
    ? supplier.name
        .split(" ")
        .slice(0, 2)
        .map((w) => w[0])
        .join("")
        .toUpperCase()
    : "";

  const supplierType = supplier?.supplier_type === "carriere" ? "Carrière" : supplier?.supplier_type.replaceAll("_", " ");
  const visibleProducts = supplier ? (showAllProducts ? supplier.products : supplier.products.slice(0, 4)) : [];

  return (
    <PublicLayout>
      <div className="sp-page">
        <div className="sp-wrap">
          <Link to="/suppliers" className="sp-back"><ArrowLeft size={14} aria-hidden="true" />Retour à l&apos;annuaire</Link>
          {isLoading && <Skeleton className="mt-6 h-80 w-full rounded-[24px]" />}
          {isError && <ErrorState message={error instanceof Error ? error.message : "Impossible de charger ce profil."} onRetry={() => void refetch()} />}

          {supplier && <>
            {/* HERO: the orange diagonal joins the supplier identity to its building. */}
            <section className={`sp-hero ${supplier.building_image_url ? "sp-hero--photo" : ""}`} aria-labelledby="supplier-name">
              {supplier.building_image_url && <figure className="sp-hero-photo">
                <img src={supplier.building_image_url} alt={`Bâtiment de ${supplier.name}`} fetchPriority="high" />
                <figcaption className="sr-only">Image de présentation fournie par le fournisseur</figcaption>
              </figure>}
              <div className="sp-hero-panel">
                <div className="sp-hero-top">
                  <div className="sp-logo">
                    {supplier.logo_url ? <img src={supplier.logo_url} alt={`Logo de ${supplier.name}`} /> : <span>{initials}</span>}
                  </div>
                  <span className={`sp-verification ${supplier.is_verified ? "sp-verification--verified" : ""}`}>
                    <ShieldCheck size={14} aria-hidden="true" />{supplier.is_verified ? "Vérifié RC/ICE" : "Vérification en cours"}
                  </span>
                </div>
                <p className="sp-eyebrow sp-hero-eyebrow">Fournisseur · {supplier.city}, {supplier.region}</p>
                <h1 id="supplier-name">{supplier.name}</h1>
                <p className="sp-hero-type">{supplierType}</p>
                <div className="sp-hero-actions">
                  <button type="button" className="sp-quote" disabled={requestingQuote} onClick={() => void handleRequestQuote()}>
                    {requestingQuote ? "Ouverture…" : "Demander un devis"}<ArrowRight size={17} aria-hidden="true" />
                  </button>
                  {supplier.phone && <a href={`tel:${supplier.phone}`} className="sp-phone"><Phone size={15} aria-hidden="true" />{supplier.phone}</a>}
                </div>
                {supplier.building_map && <a href="#supplier-location" className="sp-location-link"><MapPin size={15} aria-hidden="true" />Voir l&apos;emplacement 3D</a>}
                {quoteError && <p className="sp-quote-error" role="alert">{quoteError}</p>}
              </div>
            </section>

            <div className={`sp-location-row ${supplier.building_map ? "" : "sp-location-row--no-map"}`}>
              <section className="sp-card sp-intro" aria-labelledby="supplier-intro">
                <div>
                  <p className="sp-eyebrow">À propos</p>
                  <h2 id="supplier-intro">{supplier.building_map ? <>Voir le lieu,<br />avant la visite.</> : "Votre prochain partenaire."}</h2>
                  <p className="sp-muted">{supplier.building_map
                    ? "Explorez la position publiée et la représentation 3D approximative du bâtiment."
                    : supplier.description || "Consultez les informations publiées et contactez ce fournisseur pour préparer votre projet."}</p>
                </div>
                <div className="sp-intro-address">
                  <MapPin size={19} aria-hidden="true" />
                  <div><span>Retrouvez-nous</span><p>{supplier.address || `${supplier.city}, ${supplier.region}`}</p></div>
                </div>
                <div className="sp-intro-foot">
                  <ShieldCheck size={17} aria-hidden="true" />
                  <span>{supplier.is_verified ? "Dossier fournisseur vérifié RC/ICE" : "Dossier en cours de vérification"}</span>
                </div>
              </section>
              {supplier.building_map && <div id="supplier-location" className="sp-map-frame">
                <SupplierProfileMiniMap location={supplier.building_map} name={supplier.name} />
              </div>}
            </div>

            <dl className="sp-stats" aria-label="Le fournisseur en bref">
              <div><Package aria-hidden="true" /><div><dt>Produits actifs</dt><dd>{supplier.products.length}</dd></div></div>
              <div><Truck aria-hidden="true" /><div><dt>Zones livrées</dt><dd>{supplier.delivery_zones.length}</dd></div></div>
              <div><ShieldCheck aria-hidden="true" /><div><dt>Statut</dt><dd>{supplier.is_verified ? "Vérifié" : "En attente"}{supplier.is_verified && <ShieldCheck className="sp-stat-check" size={15} aria-hidden="true" />}</dd></div></div>
              <div><Building2 aria-hidden="true" /><div><dt>Profil</dt><dd className="capitalize">{supplierType}</dd></div></div>
            </dl>

            <section className="sp-catalogue" aria-labelledby="supplier-products">
              <div className="sp-section-heading">
                <h2 id="supplier-products">Produits & spécialités</h2>
                {supplier.products.length > 4 && <button type="button" className="sp-text-action" aria-expanded={showAllProducts} aria-controls="supplier-product-list" onClick={() => setShowAllProducts(!showAllProducts)}>
                  {showAllProducts ? "Voir moins" : `Voir tout (${supplier.products.length})`}<ArrowRight size={16} aria-hidden="true" />
                </button>}
              </div>
              {supplier.products.length > 0 ? <div id="supplier-product-list" className="sp-products">
                {visibleProducts.map((product) => <article id={`product-${product.id}`} className="sp-product" key={product.id}>
                  <div className="sp-product-image">
                    {product.image_url ? <img src={product.image_url} alt={`Illustration de la catégorie ${product.category_name}`} loading="lazy" /> : <Package size={44} strokeWidth={1.2} aria-hidden="true" />}
                  </div>
                  <div className="sp-product-body">
                    <p className="sp-product-category">{product.category_name} · Visuel illustratif</p>
                    <h3>{product.name}</h3>
                    <p className="sp-product-price">
                      {product.unit_price !== null
                        ? `${product.unit_price} ${product.currency} / ${product.unit}${product.price_negotiable ? " · Négociable" : ""}`
                        : "Prix sur demande"}
                    </p>
                    <p className="sp-product-min">Commande min. : {product.min_order_qty} {product.unit}</p>
                    {Object.keys(product.specifications || {}).length > 0 && <dl className="sp-product-specs">
                      {Object.entries(product.specifications).slice(0, 3).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{String(value)}</dd></div>)}
                    </dl>}
                  </div>
                </article>)}
              </div> : supplier.categories.length > 0 ? <>
                <div className="sp-products">{supplier.categories.map((category) => <article className="sp-product sp-specialty" key={category.id}>
                  <img src={category.image_url} alt={`Illustration de ${category.name_fr}`} className="mx-auto mb-3 h-28 w-full object-contain" /><h3>{category.name_fr}</h3><p>Spécialité déclarée · Visuel illustratif</p>
                </article>)}</div>
                <p className="sp-catalogue-note">Le catalogue détaillé n&apos;est pas encore publié. Contactez le fournisseur pour connaître les produits disponibles.</p>
              </> : <div className="sp-catalogue-empty"><Package size={30} strokeWidth={1.3} aria-hidden="true" /><div><h3>Le catalogue se prépare.</h3><p>Ce fournisseur n&apos;a pas encore publié de produits. Contactez-le pour préciser votre besoin.</p></div></div>}
            </section>

            <div className="sp-bottom-grid">
              <section className="sp-card sp-details" aria-labelledby="supplier-details">
                <div className="sp-section-heading"><h2 id="supplier-details"><Building2 size={20} aria-hidden="true" />Informations pratiques</h2></div>
                <p className="sp-description">{supplier.description || "Aucune description détaillée renseignée pour ce fournisseur."}</p>
                <dl className="sp-contact-list">
                  {supplier.address && <div><MapPin size={17} aria-hidden="true" /><div><dt>Adresse</dt><dd>{supplier.address}</dd></div></div>}
                  {supplier.phone && <div><Phone size={17} aria-hidden="true" /><div><dt>Téléphone</dt><dd><a href={`tel:${supplier.phone}`}>{supplier.phone}</a></dd></div></div>}
                  {supplier.email && <div><Mail size={17} aria-hidden="true" /><div><dt>E-mail</dt><dd><a href={`mailto:${supplier.email}`}>{supplier.email}</a></dd></div></div>}
                  {supplier.business_hours && <div><Clock size={17} aria-hidden="true" /><div><dt>Horaires</dt><dd>{supplier.business_hours}</dd></div></div>}
                  {supplier.payment_terms && <div><CreditCard size={17} aria-hidden="true" /><div><dt>Conditions de paiement</dt><dd>{supplier.payment_terms}</dd></div></div>}
                </dl>
                <details className="sp-delivery">
                  <summary><span><Truck size={17} aria-hidden="true" />Zones de livraison ({supplier.delivery_zones.length})</span><ChevronDown size={17} aria-hidden="true" /></summary>
                  {supplier.delivery_zones.length === 0 ? <p className="sp-muted">Aucune zone de livraison renseignée.</p> : <ul>
                    {supplier.delivery_zones.map((zone) => <li key={zone.id}>
                      <div><strong>{zone.city}</strong><span>{zone.region}</span></div>
                      <div>{zone.estimated_delay_days !== null && <Badge variant="orange">Délai : {zone.estimated_delay_days} j</Badge>}{zone.min_order_note && <span>{zone.min_order_note}</span>}</div>
                    </li>)}
                  </ul>}
                </details>
                {hasCommercialTerms(supplier.commercial_terms) && (
                  <div className="mt-5 border-t border-black/[0.08] pt-5">
                    <CommercialTermsSummary terms={supplier.commercial_terms} />
                  </div>
                )}
              </section>

              <aside className="sp-assistant" aria-labelledby="supplier-assistant">
                <div className="sp-assistant-content">
                  <h2 id="supplier-assistant"><Headphones size={23} aria-hidden="true" />Assistance fournisseur</h2>
                  <p>Réponses basées sur les informations publiées par {supplier.name} et son catalogue.</p>
                  <button type="button" className="sp-suggestion" disabled={askMutation.isPending} onClick={() => {
                    const q = "Quels matériaux propose ce fournisseur ?";
                    setQuestion(q);
                    askMutation.mutate(q);
                  }}>Quels matériaux propose ce fournisseur ? <ArrowRight size={14} aria-hidden="true" /></button>
                  <form onSubmit={handleAsk} className="sp-question">
                    <Input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Votre question…" aria-label="Votre question au fournisseur" />
                    <Button type="submit" disabled={askMutation.isPending || !question.trim()} aria-label="Envoyer la question"><Send size={17} /></Button>
                  </form>
                  <div aria-live="polite">
                    {askMutation.isPending && <p className="sp-assistant-status" role="status">Recherche dans le profil et le catalogue…</p>}
                    {askMutation.data && <p className="sp-answer">{askMutation.data.answer}</p>}
                    {askMutation.isError && <p className="sp-assistant-status" role="alert">Impossible de traiter votre question pour le moment.</p>}
                  </div>
                </div>
              </aside>
            </div>

            {/* Comments & reviews */}
            <section className="sp-card sp-comments" aria-labelledby="supplier-comments">
              <div className="sp-section-heading">
                <h2 id="supplier-comments"><MessageCircle size={20} aria-hidden="true" />Commentaires &amp; avis</h2>
              </div>
              {user && user.email_verified ? (
                <form onSubmit={handlePublishComment} className="sp-comment-form">
                  <div className="sp-comment-rating">
                    <span className="sp-rating-label">Votre note</span>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        type="button"
                        key={n}
                        aria-label={`Note ${n} sur 5`}
                        onClick={() => setRating(n)}
                        className={`sp-star ${rating === n ? "sp-star--on" : ""}`}
                        disabled={commentMutation.isPending}
                      >
                        <Star size={18} strokeWidth={1.5} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                  <Textarea
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Partagez votre expérience avec ce fournisseur…"
                    className="sp-comment-textarea"
                    rows={3}
                    disabled={commentMutation.isPending}
                  />
                  <div className="sp-comment-actions">
                    {commentNotice && <span className="sp-comment-notice">{commentNotice}</span>}
                    {commentError && <span className="sp-comment-error" role="alert">{commentError}</span>}
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={!commentText.trim() || rating === null || commentMutation.isPending}
                    >
                      {commentMutation.isPending ? "Publication…" : "Publier le commentaire"}
                    </Button>
                  </div>
                </form>
              ) : (
                <p className="sp-comment-login">
                  Connectez-vous (e-mail vérifié) pour laisser un commentaire sur ce fournisseur.
                </p>
              )}
              <div className="sp-comment-list">
                {commentsLoading ? (
                  <p className="sp-muted">Chargement des commentaires…</p>
                ) : comments.length === 0 ? (
                  <p className="sp-muted">Aucun commentaire pour le moment. Soyez le premier à partager votre avis.</p>
                ) : (
                  comments.map((comment) => (
                    <div key={comment.id} className="sp-comment-item">
                      <div className="sp-comment-header">
                        <span className="sp-comment-author">{comment.user_name}</span>
                        <div className="sp-comment-stars">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              size={14}
                              strokeWidth={1.5}
                              className={`sp-star ${comment.rating !== null && n <= comment.rating ? "sp-star--on" : ""}`}
                              aria-hidden="true"
                            />
                          ))}
                        </div>
                        <span className="sp-comment-date">{new Date(comment.created_at).toLocaleDateString("fr-FR")}</span>
                      </div>
                      <p className="sp-comment-body">{comment.content}</p>
                    </div>
                  ))
                )}
              </div>
            </section>

          </>}
        </div>
      </div>
    </PublicLayout>
  );
}
