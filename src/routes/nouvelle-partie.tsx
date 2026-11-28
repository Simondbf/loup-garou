import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { PageHeader } from "@/components/ui-kit";
import { ETAPES_PREPARATION } from "@/components/preparation-partie";
import { createGame } from "@/lib/party.functions";
import { useGame } from "@/lib/game-store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/nouvelle-partie")({
  head: () => ({
    meta: [
      { title: "Créer une partie de Loup-Garou — composition et code" },
      {
        name: "description",
        content:
          "Choisissez comment la table joue, réunissez les joueurs, ajustez la composition conseillée puis distribuez les cartes.",
      },
      { property: "og:title", content: "Créer une partie de Loup-Garou" },
      {
        property: "og:description",
        content: "Composez votre table de 7 à 30 joueurs et partagez le code de partie.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NouvellePartie,
});

/**
 * Le seul choix qui ne se rattrape pas : comment la table va jouer.
 *
 * Tout le reste — joueurs, cartes, options — se règle ensuite dans
 * l'assistant du Maître du Jeu, le même pour les deux modes et pour les
 * parties qui s'enchaînent. Le mode, lui, décide de ce qu'est une place
 * (un téléphone ou une main autour de la table) : il se choisit ici, une
 * fois, et la partie est créée dans la foulée.
 */
const MODES = [
  {
    unSeul: false,
    titre: "Un téléphone par joueur",
    detail:
      "Vous donnez un code à quatre lettres, chacun rejoint depuis son téléphone. Un appareil peut porter jusqu'à trois joueurs.",
  },
  {
    unSeul: true,
    titre: "Un seul téléphone",
    detail:
      "Votre téléphone porte toutes les places : il passe de main en main pour que chacun découvre sa carte.",
  },
];

function NouvellePartie() {
  const navigate = useNavigate();
  const { token, saveSession } = useGame();
  const [enCours, setEnCours] = useState<boolean | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function creer(singleDevice: boolean) {
    setEnCours(singleDevice);
    setErreur(null);
    try {
      const { code } = await createGame({
        data: {
          hostToken: token,
          // Point de départ en mode un seul téléphone, ajustable à l'étape
          // Joueurs. En multi-téléphones, le village se compte en arrivant.
          playerCount: 8,
          selection: {},
          singleDevice,
        },
      });
      saveSession({ code, host: true });
      await navigate({ to: "/maitre" });
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Impossible de créer la partie");
      setEnCours(null);
    }
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-md px-5 pt-10 pb-16">
      <PageHeader
        title="Nouvelle partie"
        subtitle="Comment la table va-t-elle jouer ? Le Maître du Jeu ne compte pas parmi les joueurs."
        back="/"
      />

      <div className="flex flex-col gap-3">
        {MODES.map((m) => (
          <button
            key={m.titre}
            disabled={enCours !== null}
            onClick={() => void creer(m.unSeul)}
            className={cn(
              "surface w-full p-5 text-left transition active:scale-[0.98] disabled:opacity-60",
              enCours === m.unSeul && "border-primary",
            )}
          >
            <span className="block font-display text-lg font-bold">{m.titre}</span>
            <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">
              {m.detail}
            </span>
            <span className="mt-3 block text-xs font-semibold text-primary">
              {enCours === m.unSeul ? "Création de la partie…" : "Choisir ce mode →"}
            </span>
          </button>
        ))}
      </div>

      {erreur && <p className="mt-4 text-center text-xs text-destructive">{erreur}</p>}

      <div className="mt-8">
        <p className="text-center text-[11px] tracking-widest text-muted-foreground uppercase">
          Ensuite
        </p>
        <ol className="mt-3 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          {ETAPES_PREPARATION.map((e, i) => (
            <li key={e.id} className="flex items-center gap-2">
              {i > 0 && <span aria-hidden>→</span>}
              {e.label}
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
