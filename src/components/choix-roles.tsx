import { useState } from "react";
import { CAMP_LABEL, ROLES_BY_ID, type Camp, type Role } from "@/data/roles";
import {
  ajoutPossible,
  ajusterRole,
  cartesComedienPossibles,
  equilibre,
  type CampCompte,
} from "@/data/composition";
import { cn } from "@/lib/utils";

/**
 * Le choix des cartes.
 *
 * L'ordre des camps est celui du livret : la meute, le village, les
 * ambigus, les solitaires.
 *
 * Trente-quatre rôles déroulés d'un bloc noyaient les quelques cartes
 * réellement retenues. Chaque camp montre donc d'abord ce qui est pris, et
 * replie le reste derrière « Ajouter un rôle » : on part presque toujours de
 * la composition conseillée, et on n'y touche qu'à la marge.
 */

const CAMPS: Camp[] = ["loups", "villageois", "ambigu", "solitaire"];

export function ChoixRoles({
  pioche,
  selection,
  attendu,
  onSelection,
  onDetail,
}: {
  pioche: Role[];
  selection: Record<string, number>;
  /** Nombre de cartes que réclame une composition donnée : grise le « + » quand elle est pleine. */
  attendu?: (selection: Record<string, number>) => number;
  onSelection: (selection: Record<string, number>) => void;
  onDetail: (role: Role) => void;
}) {
  const [ouverts, setOuverts] = useState<Camp[]>([]);

  const ligne = (role: Role) => {
    const n = selection[role.id] ?? 0;
    const auMax = !ajoutPossible(selection, role.id, attendu);
    return (
      <li key={role.id} className={cn("surface p-2.5", n > 0 && "border-primary/40")}>
        <div className="flex items-center gap-3">
          <button className="min-w-0 flex-1 text-left" onClick={() => onDetail(role)}>
            <span className="block truncate text-sm font-semibold">{role.name}</span>
            <span className="block truncate text-[11px] text-muted-foreground">{role.short}</span>
          </button>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onSelection(ajusterRole(selection, role.id, -1))}
              disabled={n === 0}
              className="btn-base btn-ghost h-9 w-9 p-0 disabled:opacity-30"
              aria-label={`Retirer un ${role.name}`}
            >
              −
            </button>
            <span
              className={cn(
                "w-5 text-center text-sm font-semibold tabular-nums",
                n > 0 ? "text-primary" : "text-muted-foreground",
              )}
            >
              {n}
            </span>
            <button
              onClick={() => onSelection(ajusterRole(selection, role.id, 1))}
              disabled={auMax}
              className="btn-base btn-ghost h-9 w-9 p-0 disabled:opacity-30"
              aria-label={`Ajouter un ${role.name}`}
            >
              +
            </button>
          </div>
        </div>
      </li>
    );
  };

  return (
    <>
      {CAMPS.map((camp) => {
        const duCamp = pioche.filter((r) => r.camp === camp);
        if (duCamp.length === 0) return null;
        const pris = duCamp.filter((r) => (selection[r.id] ?? 0) > 0);
        const autres = duCamp.filter((r) => !(selection[r.id] ?? 0));
        const ouvert = ouverts.includes(camp);
        const cartes = pris.reduce((a, r) => a + (selection[r.id] ?? 0), 0);
        return (
          <div key={camp} className="mb-5">
            <h2 className="mb-2 flex items-baseline justify-between text-xs tracking-widest text-muted-foreground uppercase">
              <span>{CAMP_LABEL[camp]}</span>
              <span className="tabular-nums normal-case tracking-normal">
                {cartes} carte{cartes > 1 ? "s" : ""}
              </span>
            </h2>
            <ul className="flex flex-col gap-2">
              {pris.map(ligne)}
              {ouvert && autres.map(ligne)}
            </ul>
            {autres.length > 0 && (
              <button
                onClick={() =>
                  setOuverts((o) => (ouvert ? o.filter((c) => c !== camp) : [...o, camp]))
                }
                className="mt-2 w-full rounded-xl border border-dashed border-border px-3 py-2.5 text-xs text-muted-foreground"
              >
                {ouvert
                  ? "Replier les autres rôles"
                  : `＋ Ajouter un rôle (${autres.length} disponible${autres.length > 1 ? "s" : ""})`}
              </button>
            )}
          </div>
        );
      })}
    </>
  );
}

const PASTILLES_CAMP: { camp: CampCompte; label: string; classe: string }[] = [
  { camp: "loups", label: "Loups", classe: "text-wolf" },
  { camp: "villageois", label: "Village", classe: "text-village" },
  { camp: "ambigu", label: "Ambigus", classe: "text-primary" },
  { camp: "solitaire", label: "Solitaires", classe: "text-solo" },
];

/**
 * Le compte de la table, toujours sous les yeux pendant le choix.
 *
 * Collé en haut de l'écran : on retouche la liste plus bas sans perdre de
 * vue ni le total, ni ce que la retouche fait à l'équilibre des camps.
 */
export function ResumeComposition({
  effectif,
  selection,
  attendu,
}: {
  effectif: number;
  selection: Record<string, number>;
  attendu: number;
}) {
  const total = Object.values(selection).reduce((a, b) => a + b, 0);
  const ecart = total - attendu;
  const { parCamp, alertes } = equilibre(effectif, selection);
  const cartes = Object.entries(selection)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => ({ role: ROLES_BY_ID[id], n }))
    .filter((x): x is { role: Role; n: number } => !!x.role)
    .sort((a, b) => CAMPS.indexOf(a.role.camp) - CAMPS.indexOf(b.role.camp));

  return (
    <div className="surface sticky top-2 z-20 p-3 shadow-lg">
      {/* Marge à droite : le bouton du menu général flotte à cette hauteur. */}
      <div className="flex items-center justify-between gap-2 pr-12">
        <span
          className={cn(
            "rounded-lg border px-2 py-1 text-xs font-bold tabular-nums",
            ecart === 0
              ? "border-primary/50 bg-primary/10 text-primary"
              : "border-destructive/50 bg-destructive/10 text-destructive",
          )}
        >
          {total} / {attendu} cartes
        </span>
        <span className="text-[11px] text-muted-foreground">
          {ecart === 0
            ? "Le compte est bon"
            : ecart > 0
              ? `${ecart} carte${ecart > 1 ? "s" : ""} en trop`
              : `Il manque ${-ecart} carte${-ecart > 1 ? "s" : ""}`}
        </span>
      </div>

      <div className="mt-2 grid grid-cols-4 gap-1 text-center">
        {PASTILLES_CAMP.map(({ camp, label, classe }) => (
          <div key={camp} className="rounded-lg bg-secondary py-1">
            <p className={cn("text-base font-bold tabular-nums", classe)}>{parCamp[camp]}</p>
            <p className="text-[10px] text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      {cartes.length > 0 && (
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
          {cartes.map(({ role, n }) => (n > 1 ? `${role.name} ×${n}` : role.name)).join(" · ")}
        </p>
      )}

      {alertes.map((a) => (
        <p
          key={a}
          className="mt-2 rounded-lg border border-amber-500/50 bg-amber-500/10 px-2 py-1.5 text-[11px] text-foreground"
        >
          {a}
        </p>
      ))}
    </div>
  );
}

/**
 * Les trois cartes du Comédien, choisies avec le reste de la composition.
 *
 * Elles viennent de la boîte et ne comptent pas dans le total : on ne peut
 * donc pas les « ajouter » à la composition, il faut les désigner ici. Sans
 * elles, la distribution refuse de partir.
 */
export function ChoixCartesComedien({
  selection,
  cartes,
  onCartes,
}: {
  selection: Record<string, number>;
  cartes: string[];
  onCartes: (cartes: string[]) => void;
}) {
  return (
    <section className="mb-4 rounded-xl border border-border p-3">
      <h3 className="text-[11px] tracking-widest text-muted-foreground uppercase">
        Les trois cartes du Comédien
      </h3>
      <p className="mt-1 text-[11px] text-muted-foreground">
        Elles viennent de la boîte et ne comptent pas dans votre composition : trois personnages du
        village à pouvoir, qu'aucun joueur ne tient déjà. Elles sont posées face visible une fois
        les cartes distribuées. {cartes.length} sur 3.
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {cartesComedienPossibles(selection).map((r) => {
          const prise = cartes.includes(r.id);
          return (
            <button
              key={r.id}
              onClick={() =>
                onCartes(prise ? cartes.filter((x) => x !== r.id) : [...cartes, r.id].slice(-3))
              }
              className={cn(
                "rounded-lg border px-2 py-1 text-[11px]",
                prise ? "border-primary bg-primary/15 text-primary" : "border-border bg-secondary",
              )}
            >
              {r.name}
            </button>
          );
        })}
      </div>
    </section>
  );
}
