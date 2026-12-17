"use client";

import { PageHead } from "@/components/PageHead";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createWorkspaceShift,
  deleteWorkspaceShift,
  getWorkspaceShifts,
  getWorkspaceTeam,
  type WorkspaceShift,
  type WorkspaceTeamMember,
} from "@/lib/auth";
import { useCrm } from "@/lib/crm-store";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

type Shift = WorkspaceShift;
const POSITIONS: Array<[Shift["position"], string]> = [
  ["CHATTEUR", "Chatteur"],
  ["VIRTUAL_ASSISTANT", "VA"],
];

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function mondayOf(date: Date) {
  const monday = new Date(date);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

function shiftDate(week: Date, amount: number) {
  const next = new Date(week);
  next.setDate(next.getDate() + amount);
  return next;
}

export default function EmploiDuTempsPage() {
  const { authRole, authLoading } = useCrm();
  const [week, setWeek] = useState(() => mondayOf(new Date()));
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [members, setMembers] = useState<WorkspaceTeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [date, setDate] = useState(() => dateKey(mondayOf(new Date())));
  const [userId, setUserId] = useState("");
  const [position, setPosition] = useState<Shift["position"]>("CHATTEUR");
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("17:00");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const from = dateKey(week);
    const to = dateKey(shiftDate(week, 6));
    void Promise.all([getWorkspaceShifts(from, to), getWorkspaceTeam()])
      .then(([nextShifts, nextMembers]) => {
        if (!active) return;
        setShifts(nextShifts);
        const team = nextMembers.filter((member) =>
          ["CHATTEUR", "VIRTUAL_ASSISTANT"].includes(member.role),
        );
        setMembers(team);
        setUserId((current) =>
          team.some((member) => member.id === current)
            ? current
            : (team.find((member) => member.role === "CHATTEUR")?.id ?? ""),
        );
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : "Impossible de charger le planning.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [week]);

  if (authLoading) return null;
  if (
    authRole !== "ADMIN" &&
    authRole !== "SUPER_ADMIN" &&
    authRole !== "MANAGER"
  ) {
    return (
      <p className="p-8 text-muted-foreground">
        Réservé aux administrateurs et aux managers.
      </p>
    );
  }

  const weekDays = Array.from({ length: 7 }, (_, index) =>
    shiftDate(week, index),
  );
  const weekStart = weekDays[0];
  const weekEnd = weekDays[6];
  const visibleShifts = shifts
    .filter(
      (shift) =>
        shift.date >= dateKey(weekStart) && shift.date <= dateKey(weekEnd),
    )
    .sort(
      (left, right) =>
        left.date.localeCompare(right.date) ||
        left.start.localeCompare(right.start),
    );
  const weekLabel = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
  }).format(weekStart);
  const weekEndLabel = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(weekEnd);

  function changeWeek(amount: number) {
    setLoading(true);
    setError("");
    setWeek((current) => shiftDate(current, amount));
  }

  async function addShift(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!userId || end <= start) {
      setError("L’heure de fin doit être après l’heure de début.");
      return;
    }
    setSaving(true);
    try {
      const created = await createWorkspaceShift({
        userId,
        date,
        position,
        start,
        end,
      });
      setShifts((current) => [...current, created]);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Création du créneau impossible.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeShift(id: string) {
    setError("");
    try {
      await deleteWorkspaceShift(id);
      setShifts((current) => current.filter((shift) => shift.id !== id));
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Suppression du créneau impossible.",
      );
    }
  }

  return (
    <div>
      <PageHead
        title="Emploi du temps"
        sub="Planning hebdomadaire de l’équipe"
      />
      <div className="space-y-7 p-6 md:p-8">
        <section className="flex flex-wrap items-center justify-between gap-4 border-b pb-5">
          <div>
            <p className="font-medium capitalize">
              {weekLabel} – {weekEndLabel}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {visibleShifts.length} créneau
              {visibleShifts.length > 1 ? "x" : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Semaine précédente"
              onClick={() => changeWeek(-7)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const current = mondayOf(new Date());
                setLoading(true);
                setError("");
                setWeek(current);
                setDate(dateKey(current));
              }}
            >
              Cette semaine
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Semaine suivante"
              onClick={() => changeWeek(7)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </section>

        <section className="border-b pb-7">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide">
            Ajouter un créneau
          </h2>
          <form
            onSubmit={addShift}
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"
          >
            <label className="space-y-1.5 text-sm">
              <span>Collaborateur</span>
              <select
                required
                value={userId}
                onChange={(event) => setUserId(event.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Sélectionner un membre</option>
                {members
                  .filter((member) => member.role === position)
                  .map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name || member.username}
                    </option>
                  ))}
              </select>
            </label>
            <label className="space-y-1.5 text-sm">
              <span>Poste</span>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={position}
                onChange={(event) => {
                  const nextPosition = event.target.value as Shift["position"];
                  setPosition(nextPosition);
                  setUserId(
                    members.find((member) => member.role === nextPosition)
                      ?.id ?? "",
                  );
                }}
              >
                {POSITIONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-sm">
              <span>Date</span>
              <Input
                required
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5 text-sm">
                <span>Début</span>
                <Input
                  required
                  type="time"
                  value={start}
                  onChange={(event) => setStart(event.target.value)}
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span>Fin</span>
                <Input
                  required
                  type="time"
                  value={end}
                  onChange={(event) => setEnd(event.target.value)}
                />
              </label>
            </div>
            <div className="flex items-end">
              <Button
                className="w-full"
                type="submit"
                disabled={saving || !userId}
              >
                {saving ? "Enregistrement…" : "Ajouter"}
              </Button>
            </div>
          </form>
          {error && (
            <p className="mt-3 text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </section>

        <section aria-label="Créneaux de la semaine">
          <div className="grid grid-cols-[minmax(105px,1fr)_minmax(90px,0.8fr)_minmax(140px,1.3fr)_minmax(100px,0.8fr)_40px] gap-3 border-b px-3 py-2 text-xs font-medium text-muted-foreground">
            <span>Jour</span>
            <span>Poste</span>
            <span>Collaborateur</span>
            <span>Horaires</span>
            <span />
          </div>
          {loading ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Chargement du planning…
            </p>
          ) : visibleShifts.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Aucun créneau prévu cette semaine.
            </p>
          ) : (
            visibleShifts.map((shift) => {
              const shiftDay = new Date(`${shift.date}T12:00:00`);
              return (
                <div
                  key={shift.id}
                  className="grid grid-cols-[minmax(105px,1fr)_minmax(90px,0.8fr)_minmax(140px,1.3fr)_minmax(100px,0.8fr)_40px] items-center gap-3 border-b px-3 py-3 text-sm"
                >
                  <span className="capitalize">
                    {new Intl.DateTimeFormat("fr-FR", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    }).format(shiftDay)}
                  </span>
                  <span>
                    {POSITIONS.find(([value]) => value === shift.position)?.[1]}
                  </span>
                  <span className="truncate font-medium">
                    {shift.user.name || shift.user.username}
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    {shift.start} – {shift.end}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Supprimer le créneau de ${shift.user.name || shift.user.username}`}
                    onClick={() => void removeShift(shift.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}
