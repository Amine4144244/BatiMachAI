import { ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import type { CatalogueSource } from "@/types/chat";

interface CitationTextProps {
  text: string;
  sources: CatalogueSource[];
}

export function CitationText({ text, sources }: CitationTextProps) {
  const sourceByNumber = new Map(sources.map((source) => [source.number, source]));

  return <>{text.split(/(\[\d+\])/g).map((part, index) => {
    const match = /^\[(\d+)\]$/.exec(part);
    const source = match ? sourceByNumber.get(Number(match[1])) : undefined;
    if (!source) return part;

    return (
      <span className="bm-citation" key={`${index}-${source.number}`}>
        <Link
          to={source.url}
          target="_blank"
          rel="noopener noreferrer"
          className="bm-citation-link"
          aria-label={`Source ${source.number} : ${source.title}. Ouvrir la fiche catalogue`}
        >
          [{source.number}]
        </Link>
        <span className="bm-citation-preview" role="tooltip">
          {source.image_url && <span className="bm-citation-preview-image"><img src={source.image_url} alt="" loading="lazy" /></span>}
          <span className="bm-citation-preview-label">SOURCE {String(source.number).padStart(2, "0")}</span>
          <span className="bm-citation-preview-title">{source.title}</span>
          {source.image_url && <span className="bm-citation-preview-note">Visuel illustratif de la catégorie</span>}
          <span className="bm-citation-preview-action">Ouvrir la fiche catalogue <ExternalLink className="h-3 w-3" aria-hidden="true" /></span>
        </span>
      </span>
    );
  })}</>;
}
