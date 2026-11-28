import { useState } from "react";
import { Button, Modal, RoleDetail } from "@/components/ui-kit";
import { ChoixCartesComedien, ChoixRoles, ResumeComposition } from "@/components/choix-roles";
import { CAMP_LABEL, ROLES_BY_ID, type Camp, type Role } from "@/data/roles";
import {
  ajusterRole,
  cartesAttendues,
  compositionAuto,
  rolesDistribuables,
} from "@/data/composition";
import {
  PLACES_MAX,
  PLACES_MIN,
  addSeat,
  libererProfil,
  removeSeat,
  setComedienCartes,
  setHostState,
  setSelection,
  validerProfils,
  type GameDTO,
} from "@/lib/party.functions";
import { cn } from "@/lib/utils";

/**
 * L'assistant de préparation : du salon vide aux cartes distribuées.
 *
 * Avant lui, la composition se choisissait à deux endroits différents selon
 * le mode, et le Capitaine n'était proposé que dans l'un des deux. Un seul
 * parcours, en quatre étapes numérotées, sert désormais aux deux modes comme
 * aux parties qui s'enchaînent.
 *
 * L'étape Joueurs correspond au statut `lobby` du serveur, les trois
 * suivantes au statut `composition` : quitter les Joueurs valide les profils
 * (et pose la composition conseillée si celle en place ne tombe pas juste),
 * y revenir les rouvre. Cartes, Options et Récap ne sont que des écrans : ils
 * vivent dans l'état local, puisque rien ne les distingue côté serveur.
 */

export const ETAPES_PREPARATION = [
  { id: "joueurs", label: "Joueurs" },
  { id: "cartes", label: "Cartes" },
  { id: "options", label: "Options" },
  { id: "recap", label: "Récap" },
] as const;

type IdEtape = (typeof ETAPES_PREPARATION)[number]["id"];
type Vue = Exclude<IdEtape, "joueurs">;

const CAMPS: Camp[] = ["loups", "villageois", "ambigu", "solitaire"];

export function PreparationPartie({
  game,
  token,
  run,
  onDistribuer,
}: {
  game: GameDTO;
  token: string;
  run: (p: Promise<GameDTO>) => Promise<void>;
  onDistribuer: () => Promise<void>;
}) {
  const [vue, setVue] = useState<Vue>("cartes");
  const [detail, setDetail] = useState<Role | null>(null);
  const [busy, setBusy] = useState(false);

  const code = game.code;
  const effectif = game.seats.length;
  const selection = game.selection;
  const variante = game.thiefVariant;
  const attendu = cartesAttendues(effectif, selection, variante);
  const total = Object.values(selection).reduce((a, b) => a + b, 0);
  const ecart = total - attendu;
  const comedienCartes = game.comedienCartes.filter((id) => !selection[id]);
  const comedienPret = !selection["comedien"] || comedienCartes.length === 3;
  const avecCapitaine = game.hostState.avecCapitaine !== false;

  const courante: IdEtape = game.status === "lobby" ? "joueurs" : vue;
  const rang = ETAPES_PREPARATION.findIndex((e) => e.id === courante);

  // Ce qui retient chaque étape, dans l'ordre : la première raison trouvée
  // est celle qu'affiche le bouton « Suivant ».
  const blocage: Record<IdEtape, string | null> = {
    joueurs:
      effectif < PLACES_MIN
        ? `Encore ${PLACES_MIN - effectif} joueur${PLACES_MIN - effectif > 1 ? "s" : ""} au minimum`
        : null,
    cartes:
      ecart === 0
        ? null
        : ecart > 0
          ? `${ecart} carte${ecart > 1 ? "s" : ""} en trop`
          : `Il manque ${-ecart} carte${-ecart > 1 ? "s" : ""}`,
    options: comedienPret ? null : "Choisissez les 3 cartes du Comédien",
    recap: null,
  };
  const accessible = (id: IdEtape) => {
    const i = ETAPES_PREPARATION.findIndex((e) => e.id === id);
    return ETAPES_PREPARATION.slice(0, i).every((e) => !blocage[e.id]);
  };

  async function allerA(id: IdEtape) {
    if (id === courante || !accessible(id)) return;
    if (id === "joueurs") {
      setVue("cartes");
      await run(validerProfils({ data: { code, token, valide: false } }));
      return;
    }
    if (game.status === "lobby") {
      await run(validerProfils({ data: { code, token, valide: true } }));
    }
    setVue(id);
  }

  const suivante = ETAPES_PREPARATION[rang + 1];
  const precedente = ETAPES_PREPARATION[rang - 1];

  return (
    <section className="flex flex-col gap-4 pb-24">
      <ol className="grid grid-cols-4 gap-1.5">
        {ETAPES_PREPARATION.map((e, i) => {
          const faite = i < rang;
          const active = i === rang;
          return (
            <li key={e.id}>
              <button
                onClick={() => void allerA(e.id)}
                disabled={!accessible(e.id)}
                className={cn(
                  "w-full rounded-xl border px-1 py-2 text-center text-[11px] font-semibold transition disabled:opacity-40",
                  active
                    ? "border-primary bg-primary/15 text-primary"
                    : faite
                      ? "border-primary/40 text-foreground"
                      : "border-border text-muted-foreground",
                )}
              >
                <span className="block text-[10px] font-normal tabular-nums opacity-70">
                  {faite ? "✓" : i + 1}
                </span>
                {e.label}
              </button>
            </li>
          );
        })}
      </ol>

      {courante !== "joueurs" && !game.singleDevice && (
        <p className="text-center text-[11px] text-muted-foreground">
          Code <span className="font-bold tracking-widest text-foreground">{code}</span> ·{" "}
          {effectif} joueurs · un retardataire peut encore rejoindre, le compte suivra.
        </p>
      )}

      {courante === "joueurs" &&
        (game.singleDevice ? (
          <EtapeJoueursUnTelephone game={game} token={token} run={run} />
        ) : (
          <EtapeJoueursCode game={game} token={token} run={run} />
        ))}

      {courante === "cartes" && (
        <>
          <ResumeComposition effectif={effectif} selection={selection} attendu={attendu} />

          <div className="flex gap-2">
            <Button
              variant="ghost"
              className="flex-1 px-2 py-2.5 text-xs"
              onClick={() =>
                void run(
                  setSelection({
                    data: {
                      code,
                      token,
                      selection: compositionAuto(effectif, game.singleDevice, variante),
                    },
                  }),
                )
              }
            >
              Composition conseillée
            </Button>
            {ecart < 0 && (
              <Button
                variant="ghost"
                className="flex-1 px-2 py-2.5 text-xs"
                onClick={() =>
                  void run(
                    setSelection({
                      data: {
                        code,
                        token,
                        selection: ajusterRole(selection, "simple-villageois", -ecart),
                      },
                    }),
                  )
                }
              >
                + {-ecart} Simple{-ecart > 1 ? "s" : ""} Villageois
              </Button>
            )}
          </div>

          {attendu > effectif && (
            <p className="rounded-xl border border-border p-3 text-[11px] text-muted-foreground">
              Le Voleur choisit la première nuit parmi deux cartes posées au centre, face cachée :{" "}
              {attendu - effectif} cartes de plus que de joueurs.
            </p>
          )}

          <ChoixRoles
            pioche={rolesDistribuables(game.singleDevice)}
            selection={selection}
            attendu={(sel) => cartesAttendues(effectif, sel, variante)}
            onSelection={(s) => void run(setSelection({ data: { code, token, selection: s } }))}
            onDetail={setDetail}
          />
        </>
      )}

      {courante === "options" && (
        <>
          <label className="surface flex cursor-pointer items-start gap-3 p-4">
            <input
              type="checkbox"
              checked={avecCapitaine}
              onChange={(e) =>
                void run(
                  setHostState({
                    data: { code, token, patch: { avecCapitaine: e.target.checked } },
                  }),
                )
              }
              className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
            />
            <span className="min-w-0">
              <span className="block font-display text-sm font-bold">Jouer avec un Capitaine</span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                Élu le premier jour, sa voix compte double et il désigne son successeur en mourant.
                Sans lui, une égalité au vote ne fait aucune victime.
              </span>
            </span>
          </label>

          {selection["comedien"] ? (
            <ChoixCartesComedien
              selection={selection}
              cartes={comedienCartes}
              onCartes={(cartes) => void run(setComedienCartes({ data: { code, token, cartes } }))}
            />
          ) : null}

          {selection["voleur"] ? (
            <div className="surface p-4">
              <p className="font-display text-sm font-bold">Le Voleur</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {variante === "centre"
                  ? "Un seul téléphone : il choisit la première nuit, en tout premier, l'une des deux cartes posées au centre."
                  : "Plusieurs téléphones : il échange sa carte avec celle d'un joueur, en toute fin de nuit, chaque nuit."}
              </p>
            </div>
          ) : null}

          {!selection["comedien"] && !selection["voleur"] && (
            <p className="text-center text-[11px] text-muted-foreground">
              Aucune autre option pour cette composition.
            </p>
          )}
        </>
      )}

      {courante === "recap" && (
        <Recapitulatif
          game={game}
          avecCapitaine={avecCapitaine}
          comedienCartes={comedienCartes}
          onModifier={(id) => void allerA(id)}
        />
      )}

      {/* La navigation reste au pouce, quelle que soit la longueur de l'étape. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-md gap-2 px-5 py-3">
          {precedente && (
            <Button
              variant="ghost"
              className="px-4"
              disabled={busy}
              onClick={() => void allerA(precedente.id)}
            >
              ←
            </Button>
          )}
          {suivante ? (
            <Button
              className="flex-1 py-3.5"
              disabled={!!blocage[courante] || busy}
              onClick={() => void allerA(suivante.id)}
            >
              {blocage[courante] ?? `Suivant : ${suivante.label}`}
            </Button>
          ) : (
            <Button
              className="flex-1 py-3.5"
              disabled={busy || ETAPES_PREPARATION.some((e) => !!blocage[e.id])}
              onClick={async () => {
                setBusy(true);
                try {
                  await onDistribuer();
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy
                ? "Distribution…"
                : game.singleDevice
                  ? "Distribuer et faire tourner le téléphone"
                  : "Distribuer les cartes"}
            </Button>
          )}
        </div>
      </div>

      <Modal open={!!detail} onClose={() => setDetail(null)}>
        {detail && <RoleDetail role={detail} onClose={() => setDetail(null)} />}
      </Modal>
    </section>
  );
}

/* ------------------------------ Joueurs ------------------------------ */

type ProprietesEtape = {
  game: GameDTO;
  token: string;
  run: (p: Promise<GameDTO>) => Promise<void>;
};

/** Le MJ donne le code et regarde le village arriver : il ne saisit rien lui-même. */
function EtapeJoueursCode({ game, token, run }: ProprietesEtape) {
  const code = game.code;
  const nommes = game.seats.filter((s) => s.name).length;
  return (
    <>
      <div className="surface p-5 text-center">
        <p className="text-xs tracking-widest text-muted-foreground uppercase">Code de partie</p>
        <p className="mt-1 font-display text-5xl font-black tracking-[0.3em] text-gradient-moon">
          {code}
        </p>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          Chacun ouvre l'application, touche « Rejoindre avec un code », entre ce code puis son
          prénom. Les profils apparaissent ci-dessous en direct.
        </p>
      </div>

      <div className="flex items-baseline justify-between px-1">
        <h2 className="font-display text-sm font-bold">Le village</h2>
        <span className="text-xs text-muted-foreground tabular-nums">
          {game.seats.length} joueur{game.seats.length > 1 ? "s" : ""}
          {nommes < game.seats.length ? ` · ${game.seats.length - nommes} en train d'écrire` : ""}
        </span>
      </div>

      <ul className="flex flex-col gap-2">
        {game.seats.map((s) => (
          <li key={s.position} className="surface flex items-center gap-3 p-3">
            <span className="w-6 text-xs text-muted-foreground tabular-nums">{s.position}</span>
            <span className="min-w-0 flex-1 truncate text-sm">
              {s.name || <span className="text-muted-foreground italic">prénom en cours…</span>}
            </span>
            <button
              onClick={() =>
                void run(
                  s.name
                    ? libererProfil({ data: { code, token, position: s.position } })
                    : removeSeat({ data: { code, token, position: s.position } }),
                )
              }
              aria-label={
                s.name ? `Libérer le profil de ${s.name}` : `Retirer la place ${s.position}`
              }
              className="shrink-0 rounded-lg border border-border px-2 py-1 text-[11px] text-muted-foreground"
            >
              {s.name ? "Libérer" : "Retirer"}
            </button>
          </li>
        ))}
        {game.seats.length === 0 && (
          <li className="surface p-4 text-center text-xs text-muted-foreground">
            Le village est encore vide. Donnez le code à voix haute.
          </li>
        )}
      </ul>

      <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
        « Libérer » efface un prénom mal saisi : le joueur le retape sur son téléphone. Il faut au
        moins {PLACES_MIN} joueurs.
      </p>
    </>
  );
}

/** Un seul téléphone : on compte la tablée, les prénoms viendront au tour de table. */
function EtapeJoueursUnTelephone({ game, token, run }: ProprietesEtape) {
  const code = game.code;
  const n = game.seats.length;
  const prenoms = game.seats.filter((s) => s.name).map((s) => s.name);
  return (
    <>
      <div className="surface flex items-center justify-between p-5">
        <button
          onClick={() => void run(removeSeat({ data: { code, token, position: n } }))}
          disabled={n <= PLACES_MIN}
          className="btn-base btn-ghost h-14 w-14 text-2xl"
          aria-label="Un joueur de moins"
        >
          −
        </button>
        <div className="text-center">
          <p className="text-5xl font-semibold text-primary tabular-nums">{n}</p>
          <p className="text-xs text-muted-foreground">joueurs autour de la table</p>
        </div>
        <button
          onClick={() => void run(addSeat({ data: { code, token } }))}
          disabled={n >= PLACES_MAX}
          className="btn-base btn-ghost h-14 w-14 text-2xl"
          aria-label="Un joueur de plus"
        >
          +
        </button>
      </div>
      <p className="text-center text-xs leading-relaxed text-muted-foreground">
        De {PLACES_MIN} à {PLACES_MAX} joueurs, sans compter le Maître du Jeu. Chacun saisira son
        prénom au moment de découvrir sa carte.
      </p>
      {prenoms.length > 0 && (
        <p className="rounded-xl border border-border p-3 text-[11px] leading-relaxed text-muted-foreground">
          Prénoms de la partie précédente, reproposés au tour de table : {prenoms.join(", ")}.
        </p>
      )}
    </>
  );
}

/* ------------------------------- Récap ------------------------------- */

function Recapitulatif({
  game,
  avecCapitaine,
  comedienCartes,
  onModifier,
}: {
  game: GameDTO;
  avecCapitaine: boolean;
  comedienCartes: string[];
  onModifier: (id: IdEtape) => void;
}) {
  const parCamp = CAMPS.map((camp) => ({
    camp,
    cartes: Object.entries(game.selection)
      .map(([id, n]) => ({ role: ROLES_BY_ID[id], n }))
      .filter((x): x is { role: Role; n: number } => !!x.role && x.role.camp === camp && x.n > 0),
  })).filter((g) => g.cartes.length > 0);

  return (
    <>
      <BlocRecap onModifier={onModifier} titre={`${game.seats.length} joueurs`} etape="joueurs">
        {game.singleDevice
          ? "Un seul téléphone : il passera de main en main, chacun saisit son prénom puis découvre sa carte."
          : game.seats.map((s) => s.name || `Place ${s.position}`).join(", ")}
      </BlocRecap>

      <BlocRecap onModifier={onModifier} titre="Cartes" etape="cartes">
        <div className="flex flex-col gap-2">
          {parCamp.map(({ camp, cartes }) => (
            <p key={camp}>
              <span className="font-semibold text-foreground">{CAMP_LABEL[camp]} : </span>
              {cartes.map(({ role, n }) => (n > 1 ? `${role.name} ×${n}` : role.name)).join(", ")}
            </p>
          ))}
        </div>
      </BlocRecap>

      <BlocRecap onModifier={onModifier} titre="Options" etape="options">
        <p>{avecCapitaine ? "Avec un Capitaine." : "Sans Capitaine."}</p>
        {game.selection["comedien"] ? (
          <p>
            Cartes du Comédien :{" "}
            {comedienCartes.map((id) => ROLES_BY_ID[id]?.name ?? id).join(", ") || "—"}
          </p>
        ) : null}
      </BlocRecap>

      <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
        {game.singleDevice
          ? "Après la distribution, tendez le téléphone au premier joueur."
          : "Chaque téléphone affichera sa carte dès la distribution. La première nuit commence ensuite."}
      </p>
    </>
  );
}

function BlocRecap({
  titre,
  etape,
  onModifier,
  children,
}: {
  titre: string;
  etape: IdEtape;
  onModifier: (id: IdEtape) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="surface p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-sm font-bold">{titre}</h2>
        <button onClick={() => onModifier(etape)} className="text-[11px] text-primary underline">
          Modifier
        </button>
      </div>
      <div className="mt-2 text-xs leading-relaxed text-muted-foreground">{children}</div>
    </div>
  );
}
