import { cn } from "@/lib/cn";

type Props = {
  /** "accent" : poulpe bleu sur fond clair. "inverse" : poulpe blanc sur fond sombre (menu). */
  tone?: "accent" | "inverse";
  className?: string;
  /** Texte alternatif ; laisser vide si le nom « Octopus » est déjà écrit à côté. */
  title?: string;
};

// Logo Octopus — dessin original, couleurs issues des tokens.
export function OctopusLogo({ tone = "accent", className, title }: Props) {
  const body = tone === "accent" ? "var(--mm-accent)" : "var(--mm-sidebar-text)";
  const eye = tone === "accent" ? "var(--mm-on-accent)" : "var(--mm-sidebar-bg)";
  const pupil = tone === "accent" ? "var(--mm-sidebar-bg)" : "var(--mm-sidebar-text)";
  return (
    <svg
      viewBox="0 0 64 64"
      className={cn("shrink-0", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <g fill="none" stroke={body} strokeWidth={6} strokeLinecap="round">
        <path d="M19 33 C17 42 11 43 9 50" />
        <path d="M26 35 C25 44 20 49 23 56" />
        <path d="M38 35 C39 44 44 49 41 56" />
        <path d="M45 33 C47 42 53 43 55 50" />
      </g>
      <path fill={body} d="M14 33 C14 17 22 7 32 7 C42 7 50 17 50 33 C50 36 48 37 45 37 L19 37 C16 37 14 36 14 33 Z" />
      <circle cx="25.5" cy="24" r="4" fill={eye} />
      <circle cx="38.5" cy="24" r="4" fill={eye} />
      <circle cx="26.3" cy="24.8" r="2" fill={pupil} />
      <circle cx="39.3" cy="24.8" r="2" fill={pupil} />
    </svg>
  );
}
