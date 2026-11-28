import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Modal, PageHeader } from "@/components/ui-kit";
import { ConduiteJour } from "@/components/conduite-jour";
import { ConduiteNuit } from "@/components/conduite-nuit";
import {
  BandeauPartie,
  CorrigerMort,
  MenuPartie,
  MontrerCarte,
  PanneauVillage,
} from "@/components/outils-mj";
import { PreparationPartie } from "@/components/preparation-partie";
import { ROLES_BY_ID } from "@/data/roles";
import { useConseils } from "@/lib/conseils";
import { useGame } from "@/lib/game-store";
import {
  AVANT_DISTRIBUTION,
  dealCards,
  endGame,
  gagPlayer,
  reculerJour,
  resolveNight,
  servanteAnnuler,
  servanteEchange,
  setCaptain,
  setDayAction,
  setDead,
  setHostState,
  setPhase,
  setPublicRole,
  setLovers,
  setNightAction,
  type GameDTO,
  type PatchJour,
  type PatchNuit,
} from "@/lib/party.functions";

export const Route = createFileRoute("/maitre")({
  head: () => ({
    meta: [
      { title: "Tableau de bord du Maître du Jeu — Loup-Garou" },
      {
        name: "description",
        content:
          "Ordre de réveil, morts, capitaine, amoureux, révélations privées et bâillon du Magicien : tout le village en un écran.",
      },
      { property: "og:title", content: "Maître du Jeu — Loup-Garou" },
      {
        property: "og:description",
        content: "Pilotez la nuit, marquez les morts et montrez les cartes aux bons joueurs.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Maitre,
});

type Panneau = "village" | "menu" | "montrer" | "corriger";

function Maitre() {
  const navigate = useNavigate();
  const { game, session, token, hydrated, apply, saveSession } = useGame();
  const [panneau, setPanneau] = useState<Panneau | null>(null);
  const { conseils } = useConseils();
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    if (hydrated && !session?.host) void navigate({ to: "/" });
  }, [hydrated, session, navigate]);

  const run = async (p: Promise<GameDTO>) => {
    try {
      apply(await p);
      setErreur(null);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Action impossible");
    }
  };

  const sansAppel = useMemo(() => {
    if (!game) return [];
    const ids = new Set(game.seats.map((s) => s.roleId).filter(Boolean) as string[]);
    return [...ids].map((id) => ROLES_BY_ID[id]!).filter((r) => r?.sansAppel);
  }, [game]);

  if (!game) {
    return (
      <main className="mx-auto min-h-screen w-full max-w-md px-5 pt-16 text-center">
        <p className="text-sm text-muted-foreground">Chargement de la partie…</p>
      </main>
    );
  }

  const abandonner = async () => {
    const dto = await endGame({ data: { code: game.code, token } });
    saveSession({ code: dto.code, host: true });
    apply(dto);
    setPanneau(null);
  };

  if (AVANT_DISTRIBUTION.includes(game.status)) {
    return (
      <main className="mx-auto min-h-screen w-full max-w-md px-5 pt-10">
        <PageHeader
          back="/"
          backLabel="Accueil"
          title="Préparer la partie"
          subtitle={
            game.singleDevice
              ? "Un seul téléphone : il passera de main en main."
              : "Un téléphone par joueur : chacun rejoint avec le code."
          }
        />
        {erreur && <p className="mb-3 text-center text-xs text-destructive">{erreur}</p>}
        <PreparationPartie
          game={game}
          token={token}
          run={run}
          onDistribuer={async () => {
            try {
              apply(await dealCards({ data: { code: game.code, token } }));
              setErreur(null);
            } catch (e) {
              setErreur(e instanceof Error ? e.message : "Distribution impossible");
              return;
            }
            if (game.singleDevice) await navigate({ to: "/tour-de-table" });
          }}
        />
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-md px-5 pb-16">
      <BandeauPartie
        game={game}
        onVillage={() => setPanneau("village")}
        onMenu={() => setPanneau("menu")}
      />

      {erreur && <p className="mb-3 text-center text-xs text-destructive">{erreur}</p>}

      {game.hostState.villageSansPouvoirs && (
        <div className="surface mb-3 border border-destructive/60 p-4">
          <h2 className="font-display text-sm font-bold text-destructive">
            L'Ancien a été éliminé par le village
          </h2>
          <p className="mt-1 text-xs leading-relaxed">
            Annoncez-le à voix haute : par dépit, tous les villageois perdent leur pouvoir pour le
            reste de la partie. Voyante, Sorcière, Salvateur, Renard, Chasseur… n'agissent plus, et
            inutile de les appeler la nuit. Les Loups-Garous et les solitaires jouent normalement.
          </p>
        </div>
      )}

      {game.phase === "jour" ? (
        <ConduiteJour
          game={game}
          onJour={(patch: PatchJour) =>
            run(setDayAction({ data: { code: game.code, token, patch } }))
          }
          onMort={(position, cause) =>
            run(setDead({ data: { code: game.code, token, position, alive: false, cause } }))
          }
          onCapitaine={(position) =>
            run(setCaptain({ data: { code: game.code, token, position } }))
          }
          onPublic={(position, value) =>
            run(setPublicRole({ data: { code: game.code, token, position, value } }))
          }
          onServante={(servante, morte) =>
            run(servanteEchange({ data: { code: game.code, token, servante, morte } }))
          }
          onServanteAnnuler={() => run(servanteAnnuler({ data: { code: game.code, token } }))}
          onEtat={(patch) => run(setHostState({ data: { code: game.code, token, patch } }))}
          onNuitSuivante={() =>
            run(
              setPhase({
                data: { code: game.code, token, phase: "nuit", night: game.night + 1 },
              }),
            )
          }
          onReculer={() => run(reculerJour({ data: { code: game.code, token } }))}
          onTerminer={abandonner}
        />
      ) : (
        <ConduiteNuit
          game={game}
          onAction={(patch: PatchNuit) =>
            void run(setNightAction({ data: { code: game.code, token, patch } }))
          }
          onEtape={(index) =>
            void run(setNightAction({ data: { code: game.code, token, patch: { etape: index } } }))
          }
          onLovers={(positions) =>
            void run(setLovers({ data: { code: game.code, token, positions } }))
          }
          onResoudre={() => void run(resolveNight({ data: { code: game.code, token } }))}
          onBaillon={(position) =>
            void run(gagPlayer({ data: { code: game.code, token, position } }))
          }
        />
      )}

      {/* Rappel discret : la liste complète est dans le panneau Village. */}
      {game.phase === "nuit" && conseils && sansAppel.length > 0 && (
        <button
          onClick={() => setPanneau("village")}
          className="mt-4 w-full rounded-xl border border-destructive/40 p-3 text-left text-[11px] text-muted-foreground"
        >
          <span className="font-semibold text-destructive">
            À ne jamais appeler à voix haute :{" "}
          </span>
          {sansAppel.map((r) => r.name).join(", ")}.
        </button>
      )}

      <Modal open={panneau === "village"} onClose={() => setPanneau(null)}>
        <PanneauVillage game={game} sansAppel={sansAppel} onClose={() => setPanneau(null)} />
      </Modal>
      <Modal open={panneau === "menu"} onClose={() => setPanneau(null)}>
        <MenuPartie
          game={game}
          onClose={() => setPanneau(null)}
          onMontrer={() => setPanneau("montrer")}
          onCorriger={() => setPanneau("corriger")}
          onAbandonner={abandonner}
        />
      </Modal>
      {/* Fermer la fenêtre cache la carte montrée : elle ne doit pas
          réapparaître sous les yeux du joueur suivant. */}
      <Modal open={panneau === "montrer"} onClose={() => setPanneau(null)}>
        <MontrerCarte game={game} onClose={() => setPanneau(null)} />
      </Modal>
      <Modal open={panneau === "corriger"} onClose={() => setPanneau(null)}>
        <CorrigerMort
          game={game}
          onClose={() => setPanneau(null)}
          onRelever={(position) =>
            void run(setDead({ data: { code: game.code, token, position, alive: true } }))
          }
        />
      </Modal>
    </main>
  );
}
