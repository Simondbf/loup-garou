import { useState } from "react";
import { Button, CampBadge, LinkButton, campClass } from "@/components/ui-kit";
import { ROLES_BY_ID, type Role } from "@/data/roles";
import type { GameDTO, SeatDTO } from "@/lib/party.functions";
import { cn } from "@/lib/utils";

/**
 * Les outils du Maître du Jeu en cours de partie.
 *
 * L'écran de conduite ne montre qu'une chose : l'étape en cours. Tout ce qui
 * ne sert qu'à l'occasion — l'état du village, montrer une carte, corriger
 * une erreur, abandonner — vit à un toucher de là, dans le bandeau, au lieu
 * de s'empiler sous le déroulé où il finissait par masquer le bouton utile.
 */

const nom = (s: SeatDTO) => s.name || `Place ${s.position}`;

const CAUSES: Record<string, string> = {
  loups: "dévoré",
  poison: "empoisonné",
  chagrin: "mort de chagrin",
  "loup blanc": "égorgé par le Loup Blanc",
  gangrene: "gangrène",
  vote: "éliminé au vote",
  chasseur: "abattu par le Chasseur",
};

export function BandeauPartie({
  game,
  onVillage,
  onMenu,
}: {
  game: GameDTO;
  onVillage: () => void;
  onMenu: () => void;
}) {
  const vivants = game.seats.filter((s) => s.alive).length;
  const nuit = game.phase === "nuit";
  return (
    // Le bouton du menu général est fixé en haut à droite : le bandeau lui
    // laisse sa place plutôt que de passer dessous.
    <div className="sticky top-0 z-30 -mx-5 mb-4 border-b border-border bg-background/90 px-5 py-3 pr-16 backdrop-blur">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg leading-tight font-black">
            {nuit ? "Nuit" : "Jour"} {game.night}
          </p>
          <p className="truncate text-[11px] text-muted-foreground">
            {vivants} vivant{vivants > 1 ? "s" : ""} sur {game.seats.length}
            {game.singleDevice ? " · un seul téléphone" : ` · code ${game.code}`}
          </p>
        </div>
        <button
          onClick={onVillage}
          className="h-11 shrink-0 rounded-xl border border-border bg-card px-3 text-xs font-semibold"
        >
          Village
        </button>
        <button
          onClick={onMenu}
          aria-label="Autres actions"
          className="h-11 w-11 shrink-0 rounded-xl border border-border bg-card text-lg font-bold"
        >
          ⋯
        </button>
      </div>
    </div>
  );
}

/** Ce que le MJ porte d'ordinaire de tête : qui est qui, qui tient quoi. */
export function PanneauVillage({
  game,
  sansAppel,
  onClose,
}: {
  game: GameDTO;
  sansAppel: Role[];
  onClose: () => void;
}) {
  const etat = game.hostState;
  const vivants = game.seats.filter((s) => s.alive).sort((a, b) => a.position - b.position);
  const morts = game.seats.filter((s) => !s.alive).sort((a, b) => a.deathOrder - b.deathOrder);
  const enJeu = new Set(game.seats.map((s) => s.roleId));

  const marques = (s: SeatDTO) => {
    const m: string[] = [];
    if (s.isCaptain) m.push("Capitaine");
    if (s.loverGroup != null) m.push("Amoureux");
    if (s.statuses.includes("baillonne")) m.push("Bâillonné");
    if (s.statuses.includes("sans-vote")) m.push("Sans vote");
    if (etat.charmed?.includes(s.position)) m.push("Envoûté");
    if (etat.devenusLoups?.includes(s.position)) m.push("Passé Loup");
    if (etat.modele === s.position) m.push("Modèle de l'Enfant Sauvage");
    if (etat.gangrene === s.position) m.push("Gangrène");
    if (s.publicRole && s.alive) m.push("Carte publique");
    return m;
  };

  const ressources: string[] = [];
  if (enJeu.has("sorciere")) {
    ressources.push(
      `Sorcière : potion de vie ${etat.potionVie === false ? "utilisée" : "disponible"}, potion de mort ${
        etat.potionMort === false ? "utilisée" : "disponible"
      }.`,
    );
  }
  if (enJeu.has("infect-pere")) {
    ressources.push(
      `Infect Père : infection ${etat.infectionUtilisee ? "jouée" : "encore possible"}.`,
    );
  }
  if (enJeu.has("chien-loup") && etat.chienLoup) {
    ressources.push(
      `Chien-Loup : a choisi ${etat.chienLoup === "loups" ? "la meute" : "le village"}.`,
    );
  }
  if (game.comedienCartes.length > 0 && enJeu.has("comedien")) {
    ressources.push(
      `Cartes du Comédien : ${game.comedienCartes.map((id) => ROLES_BY_ID[id]?.name ?? id).join(", ")}.`,
    );
  }
  if ((etat.pouvoirsUtilises ?? []).length > 0) {
    ressources.push(
      `Pouvoirs déjà utilisés : ${(etat.pouvoirsUtilises ?? [])
        .map((id) => ROLES_BY_ID[id]?.name ?? id)
        .join(", ")}.`,
    );
  }
  if (etat.villageSansPouvoirs)
    ressources.push("L'Ancien est tombé au vote : le village n'a plus de pouvoirs.");

  const ligne = (s: SeatDTO) => {
    const role = s.roleId ? ROLES_BY_ID[s.roleId] : undefined;
    const m = marques(s);
    return (
      <li
        key={s.position}
        className={cn("rounded-xl border border-border p-2.5", !s.alive && "opacity-60")}
      >
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">
            {nom(s)}
            {!s.alive && " †"}
          </span>
          {role && (
            <span
              className={cn(
                "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                campClass(role.camp),
              )}
            >
              {role.name}
            </span>
          )}
        </div>
        {(m.length > 0 || (!s.alive && s.deathCause)) && (
          <p className="mt-1 text-[11px] text-muted-foreground">
            {[!s.alive && s.deathCause ? (CAUSES[s.deathCause] ?? s.deathCause) : null, ...m]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
      </li>
    );
  };

  return (
    <div>
      <h2 className="font-display text-lg font-black">Le village</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Réservé au Maître du Jeu : ne tournez pas l'écran vers la table.
      </p>

      <h3 className="mt-4 mb-2 text-[11px] tracking-widest text-muted-foreground uppercase">
        En vie · {vivants.length}
      </h3>
      <ul className="flex flex-col gap-1.5">{vivants.map(ligne)}</ul>

      {morts.length > 0 && (
        <>
          <h3 className="mt-4 mb-2 text-[11px] tracking-widest text-muted-foreground uppercase">
            Éliminés · {morts.length}
          </h3>
          <ul className="flex flex-col gap-1.5">{morts.map(ligne)}</ul>
        </>
      )}

      {ressources.length > 0 && (
        <>
          <h3 className="mt-4 mb-2 text-[11px] tracking-widest text-muted-foreground uppercase">
            Pouvoirs
          </h3>
          <ul className="flex flex-col gap-1 text-xs leading-relaxed">
            {ressources.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </>
      )}

      {sansAppel.length > 0 && (
        <>
          <h3 className="mt-4 mb-2 text-[11px] tracking-widest text-destructive uppercase">
            À ne jamais appeler à voix haute
          </h3>
          <ul className="flex flex-col gap-2 text-xs leading-relaxed">
            {sansAppel.map((r) => (
              <li key={r.id}>
                <span className="font-semibold">{r.name}</span>
                <span className="text-muted-foreground"> — {r.sansAppel}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <Button className="mt-5 w-full" onClick={onClose}>
        Fermer
      </Button>
    </div>
  );
}

/**
 * Les gestes rares, et ceux qui ne se rattrapent pas.
 *
 * Abandonner demande une confirmation : le bouton rouge restait en
 * permanence sous le déroulé, à un pouce du « Suivant ».
 */
export function MenuPartie({
  game,
  onClose,
  onMontrer,
  onCorriger,
  onAbandonner,
}: {
  game: GameDTO;
  onClose: () => void;
  onMontrer: () => void;
  onCorriger: () => void;
  onAbandonner: () => Promise<void>;
}) {
  const [confirmer, setConfirmer] = useState(false);
  const entree = "w-full rounded-xl border border-border bg-secondary p-3 text-left";

  if (confirmer) {
    return (
      <div>
        <h2 className="font-display text-lg font-black">Abandonner la partie ?</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Les cartes sont reprises et la partie suivante s'ouvre aussitôt, avec les mêmes joueurs et
          un nouveau code que personne n'a besoin de retaper. Quand un camp gagne, le déroulé vous
          l'annonce tout seul : inutile de passer par ici.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Button variant="danger" onClick={() => void onAbandonner()}>
            Oui, abandonner
          </Button>
          <Button variant="ghost" onClick={() => setConfirmer(false)}>
            Non, continuer la partie
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h2 className="font-display text-lg font-black">Autres actions</h2>
      <div className="mt-4 flex flex-col gap-2">
        {game.singleDevice && (
          <>
            <button className={entree} onClick={onMontrer}>
              <span className="block text-sm font-semibold">Montrer une carte</span>
              <span className="block text-[11px] text-muted-foreground">
                Pour la Voyante et les autres regards : la carte s'affiche, vous tournez l'écran.
              </span>
            </button>
            <LinkButton to="/distribution" variant="ghost" className="w-full justify-start p-3">
              <span className="block text-left">
                <span className="block text-sm font-semibold">Faire tourner le téléphone</span>
                <span className="block text-[11px] font-normal text-muted-foreground">
                  Rouvrir les prénoms et les cartes, joueur par joueur.
                </span>
              </span>
            </LinkButton>
          </>
        )}
        {game.seats.some((s) => !s.alive) && (
          <button className={entree} onClick={onCorriger}>
            <span className="block text-sm font-semibold">Corriger une mort</span>
            <span className="block text-[11px] text-muted-foreground">
              Rendre à la vie un joueur marqué mort par erreur.
            </span>
          </button>
        )}
        <button className={cn(entree, "border-destructive/40")} onClick={() => setConfirmer(true)}>
          <span className="block text-sm font-semibold text-destructive">Abandonner la partie</span>
          <span className="block text-[11px] text-muted-foreground">Demande une confirmation.</span>
        </button>
      </div>
      <Button variant="ghost" className="mt-4 w-full" onClick={onClose}>
        Fermer
      </Button>
    </div>
  );
}

/** Mode un seul téléphone : la carte s'affiche, le MJ tourne l'écran vers qui a le droit de la voir. */
export function MontrerCarte({ game, onClose }: { game: GameDTO; onClose: () => void }) {
  const [cible, setCible] = useState<number | null>(null);
  const place = game.seats.find((s) => s.position === cible);
  const role = place?.roleId ? ROLES_BY_ID[place.roleId] : undefined;

  if (place) {
    return (
      <div className="py-6 text-center">
        <p className="text-xs text-muted-foreground">{nom(place)}</p>
        <p className="mt-1 font-display text-4xl font-black text-primary">
          {role?.name ?? "carte inconnue"}
        </p>
        {role && <CampBadge camp={role.camp} className="mt-3" />}
        <Button variant="ghost" className="mt-8 w-full" onClick={() => setCible(null)}>
          Cacher
        </Button>
      </div>
    );
  }

  return (
    <div>
      <h2 className="font-display text-lg font-black">Montrer une carte</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Touchez le joueur dont la carte doit être vue, puis tournez l'écran.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {game.seats.map((s) => (
          <button
            key={s.position}
            onClick={() => setCible(s.position)}
            className="rounded-xl border border-border bg-secondary px-3 py-2 text-xs"
          >
            {nom(s)}
          </button>
        ))}
      </div>
      <Button variant="ghost" className="mt-5 w-full" onClick={onClose}>
        Fermer
      </Button>
    </div>
  );
}

/** Une mort marquée par erreur fausse toute la fin de partie : seul ce geste la défait. */
export function CorrigerMort({
  game,
  onRelever,
  onClose,
}: {
  game: GameDTO;
  onRelever: (position: number) => void;
  onClose: () => void;
}) {
  const morts = game.seats.filter((s) => !s.alive);
  return (
    <div>
      <h2 className="font-display text-lg font-black">Rendre quelqu'un à la vie</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        À n'utiliser qu'en cas de fausse manipulation. Le joueur revient en jeu comme s'il n'était
        jamais tombé, et sa carte redevient secrète si elle n'avait pas été retournée.
      </p>
      <ul className="mt-4 flex flex-col gap-2">
        {morts.map((s) => (
          <li key={s.position} className="flex items-center gap-3">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{nom(s)}</span>
              <span className="block truncate text-[11px] text-muted-foreground">
                {s.roleId ? (ROLES_BY_ID[s.roleId]?.name ?? "—") : "—"}
              </span>
            </span>
            <Button variant="ghost" onClick={() => onRelever(s.position)}>
              Rendre à la vie
            </Button>
          </li>
        ))}
        {morts.length === 0 && (
          <li className="text-xs text-muted-foreground">Personne n'est tombé.</li>
        )}
      </ul>
      <Button className="mt-5 w-full" onClick={onClose}>
        Fermer
      </Button>
    </div>
  );
}
