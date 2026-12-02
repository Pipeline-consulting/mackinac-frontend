import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Pencil, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  EMAIL_FORMAT_RE,
  EXPERT_EMAIL_DOMAIN_ERROR,
  expertDisplayName,
  isAllowedExpertEmail,
  type DbBillExpert,
} from "@/data/bills";
import {
  useAddExpert,
  useExperts,
  useSetExpertActive,
  useUpdateExpert,
} from "@/hooks/useExperts";
import { useFlagExpert, useBillFlags } from "@/hooks/useExpertFlags";
import { useExpertRequest, useSendExpertRequest } from "@/hooks/useExpertRequest";
import { flagBlock } from "@/lib/expertFlags";
import { isAdmin } from "@/lib/roles";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

/** `request` asks for a position; `flag` only puts the bill on their radar (PIP-1397). */
export type ExpertIntent = "request" | "flag";

type Step = "pick" | "confirm" | "add" | "oneoff" | "manage" | "edit";

interface SelectedTarget {
  expertId?: string;
  firstName: string;
  lastName: string;
  email: string;
  focusArea?: string | null;
}

interface AskExpertModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  billId: string;
  billNumber: string;
  /** The roster expert assigned to the bill, if any; they cannot also be flagged. */
  assignedExpertId?: string | null;
}

export function AskExpertModal({
  open,
  onOpenChange,
  billId,
  billNumber,
  assignedExpertId = null,
}: AskExpertModalProps) {
  const { data: experts = [], isLoading } = useExperts();
  // Only an admin adds, edits or deactivates roster experts (PIP-1518). Anyone
  // with the Bill Tracker picks from the roster or sends to another email.
  const { user } = useAuth();
  const canManageRoster = isAdmin(user);
  const addExpert = useAddExpert();
  const updateExpert = useUpdateExpert();
  const setActive = useSetExpertActive();
  const sendRequest = useSendExpertRequest();
  const flagExpert = useFlagExpert();
  const liveRequest = useExpertRequest(billId).data ?? null;
  const { data: flags = [] } = useBillFlags(billId);

  // Assignment stays one per bill: with a live request, the only thing left to
  // do here is flag.
  const requestLocked = Boolean(liveRequest);

  const [intentChoice, setIntentChoice] = useState<ExpertIntent>("request");
  const intent: ExpertIntent = requestLocked ? "flag" : intentChoice;
  const [notice, setNotice] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("pick");
  const [search, setSearch] = useState("");
  const [note, setNote] = useState("");
  const [selected, setSelected] = useState<SelectedTarget | null>(null);
  // What the user chose when they left the list, so a lock that arrives later
  // can tell a request in progress from a flag.
  const [startedAs, setStartedAs] = useState<ExpertIntent | null>(null);
  const [editing, setEditing] = useState<DbBillExpert | null>(null);
  // "Add an expert" from the list adds and selects them for this bill; from
  // Manage experts it only adds them to the roster.
  const [addFrom, setAddFrom] = useState<"pick" | "manage">("pick");
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    focusArea: "",
  });

  useEffect(() => {
    if (!open) return;
    setIntentChoice("request");
    setNotice(null);
    sendingRef.current = false;
    setStep("pick");
    setSearch("");
    setNote("");
    setSelected(null);
    setStartedAs(null);
    setEditing(null);
    setAddFrom("pick");
    setForm({ firstName: "", lastName: "", email: "", focusArea: "" });
  }, [open, billId]);

  // Someone else assigned the bill while this dialog was mid-request: the
  // request would now go out as a flag, or not at all for a one-off email, so
  // go back to the list and say why.
  const lockedMidRequest =
    open &&
    requestLocked &&
    startedAs === "request" &&
    (step === "confirm" || step === "oneoff" || step === "add");
  useEffect(() => {
    if (!lockedMidRequest) return;
    setSelected(null);
    setStartedAs(null);
    setStep("pick");
    setNotice(
      "This bill was just assigned to an expert, so you can only flag others now."
    );
  }, [lockedMidRequest]);

  // Roster screens render only for admins. If the rights go while one is open
  // (a session refresh without the admin role), go back to the list rather
  // than leave an empty dialog.
  const onRosterScreen = step === "add" || step === "edit" || step === "manage";
  useEffect(() => {
    if (!canManageRoster && onRosterScreen) setStep("pick");
  }, [canManageRoster, onRosterScreen]);

  const flaggedExpertIds = useMemo(
    () => flags.map((flag) => flag.expertId),
    [flags]
  );
  const blockFor = (expert: DbBillExpert) =>
    flagBlock({
      expert,
      assignedExpertId,
      requestExpertId: liveRequest?.expert_id,
      assignedEmail: liveRequest?.expert_email,
      flaggedExpertIds,
    });

  const activeExperts = useMemo(
    () => experts.filter((expert) => expert.is_active),
    [experts]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activeExperts;
    return activeExperts.filter((expert) => {
      const name = expertDisplayName(expert.first_name, expert.last_name).toLowerCase();
      const focus = (expert.focus_area ?? "").toLowerCase();
      return (
        name.includes(q) ||
        focus.includes(q) ||
        expert.email.toLowerCase().includes(q)
      );
    });
  }, [activeExperts, search]);

  const selectExpert = (expert: DbBillExpert) => {
    if (intent === "flag") {
      const block = blockFor(expert);
      if (block) {
        const name = expertDisplayName(expert.first_name, expert.last_name);
        setNotice(
          block === "assigned"
            ? `${name} is already assigned to this bill, so they already have it.`
            : `${name} is already flagged on this bill.`
        );
        // The notice shows on the list, which is also where "Add an expert"
        // returns to when the new expert turns out to be blocked.
        setStep("pick");
        return;
      }
    }
    setNotice(null);
    setStartedAs(intent);
    setSelected({
      expertId: expert.id,
      firstName: expert.first_name,
      lastName: expert.last_name,
      email: expert.email,
      focusArea: expert.focus_area,
    });
    setStep("confirm");
  };

  const resetForm = () =>
    setForm({ firstName: "", lastName: "", email: "", focusArea: "" });

  const handleAdd = () => {
    addExpert.mutate(
      {
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        focusArea: form.focusArea,
      },
      {
        onSuccess: (expert) => {
          resetForm();
          if (addFrom === "manage") {
            toast.success(
              `${expertDisplayName(expert.first_name, expert.last_name)} is on the roster`
            );
            setStep("manage");
            return;
          }
          selectExpert(expert);
        },
      }
    );
  };

  const handleOneOff = () => {
    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();
    const email = form.email.trim().toLowerCase();
    if (!firstName || !lastName) {
      toast.error("First name and last name are required");
      return;
    }
    if (!EMAIL_FORMAT_RE.test(email)) {
      toast.error("Enter a valid email address");
      return;
    }
    if (!isAllowedExpertEmail(email)) {
      toast.error(EXPERT_EMAIL_DOMAIN_ERROR);
      return;
    }
    setSelected({ firstName, lastName, email });
    resetForm();
    setStep("confirm");
  };

  const handleEditSave = () => {
    if (!editing) return;
    updateExpert.mutate(
      {
        id: editing.id,
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        focusArea: form.focusArea,
      },
      {
        onSuccess: () => {
          setEditing(null);
          resetForm();
          setStep("manage");
        },
      }
    );
  };

  // A double click lands before the disabled button re-renders. A second call
  // would fail as a duplicate and, as the latest call, swallow the first
  // call's onSuccess, leaving the dialog open on a saved send.
  const sendingRef = useRef(false);

  const handleSend = () => {
    if (!selected || sendingRef.current) return;
    if (intent === "flag") {
      if (!selected.expertId) return;
      sendingRef.current = true;
      flagExpert.mutate(
        {
          billId,
          expertId: selected.expertId,
          note,
          expertName: expertDisplayName(selected.firstName, selected.lastName),
        },
        {
          onSuccess: () => onOpenChange(false),
          onSettled: () => {
            sendingRef.current = false;
          },
        }
      );
      return;
    }
    sendingRef.current = true;
    sendRequest.mutate(
      selected.expertId
        ? {
            billId,
            expertId: selected.expertId,
            note,
          }
        : {
            billId,
            oneOff: {
              firstName: selected.firstName,
              lastName: selected.lastName,
              email: selected.email,
            },
            note,
          },
      {
        onSuccess: () => onOpenChange(false),
        onSettled: () => {
          sendingRef.current = false;
        },
      }
    );
  };

  const flagging = intent === "flag";
  const sending = flagging ? flagExpert.isPending : sendRequest.isPending;

  const title =
    step === "confirm" && selected
      ? flagging
        ? `Flag ${expertDisplayName(selected.firstName, selected.lastName)}`
        : `Send to ${expertDisplayName(selected.firstName, selected.lastName)}`
      : step === "add"
        ? "Add an expert"
        : step === "oneoff"
          ? "Send to someone not on the roster"
          : step === "manage" || step === "edit"
            ? "Manage experts"
            : flagging
              ? "Flag an expert"
              : "Assign an expert";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[460px] gap-4 p-5">
        <DialogHeader className="space-y-1">
          <div className="flex items-center gap-2">
            <DialogTitle className="text-base">{title}</DialogTitle>
            {step === "pick" && (
              <span className="ml-auto text-xs text-muted-foreground">
                {billNumber} ·{" "}
                {flagging ? "flag as many as you like" : "one expert per bill"}
              </span>
            )}
          </div>
          <DialogDescription className="sr-only">
            {flagging
              ? "Choose an expert, add a note, and make them aware of this bill."
              : "Choose an expert, add a note, and send a position request."}
          </DialogDescription>
        </DialogHeader>

        {step === "pick" && (
          <div className="space-y-3">
            <div
              role="radiogroup"
              aria-label="What do you need from them?"
              className="grid grid-cols-2 gap-2"
            >
              <IntentOption
                selected={!flagging}
                disabled={requestLocked}
                title="Request their position"
                hint={
                  requestLocked
                    ? "This bill already has an assigned expert."
                    : "Emails them and asks for a position and priority."
                }
                onSelect={() => {
                  setIntentChoice("request");
                  setNotice(null);
                }}
              />
              <IntentOption
                selected={flagging}
                title="Just make them aware"
                hint="Sends an FYI email. No response needed."
                onSelect={() => {
                  setIntentChoice("flag");
                  setNotice(null);
                }}
              />
            </div>

            {notice && (
              <p
                role="alert"
                className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
              >
                {notice}
              </p>
            )}

            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or focus area"
                className="h-10 pl-9"
              />
            </div>

            <div className="max-h-64 space-y-0.5 overflow-y-auto">
              {isLoading ? (
                <p className="px-2 py-6 text-center text-sm text-muted-foreground">
                  Loading experts…
                </p>
              ) : activeExperts.length === 0 ? (
                <p className="px-2 py-6 text-center text-sm text-muted-foreground">
                  {experts.length === 0
                    ? canManageRoster
                      ? "No experts on the roster yet. Add one below."
                      : "No experts on the roster yet. Ask an admin to add one."
                    : canManageRoster
                      ? "No active experts. Reactivate one in Manage experts, or add one below."
                      : "No active experts. Ask an admin to reactivate or add one."}
                </p>
              ) : filtered.length === 0 ? (
                <p className="px-2 py-6 text-center text-sm text-muted-foreground">
                  No experts match that search.
                </p>
              ) : (
                filtered.map((expert) => (
                  <div
                    key={expert.id}
                    className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-sky-50 dark:hover:bg-sky-950/50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-semibold">
                        {expertDisplayName(expert.first_name, expert.last_name)}
                        {flagging && blockFor(expert) && (
                          <span className="ml-1.5 text-[11px] font-medium text-muted-foreground">
                            {blockFor(expert) === "assigned" ? "assigned" : "flagged"}
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {[expert.focus_area, expert.email]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 px-3 text-xs"
                      onClick={() => selectExpert(expert)}
                    >
                      Select
                    </Button>
                  </div>
                ))
              )}
            </div>

            {/* Without roster rights a flag has no actions here, so no empty bar. */}
            {(canManageRoster || !flagging) && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-3 text-xs">
                {canManageRoster && (
                  <button
                    type="button"
                    className="font-medium text-sky-700 hover:underline dark:text-sky-300"
                    onClick={() => {
                      resetForm();
                      setNotice(null);
                      setStartedAs(intent);
                      setAddFrom("pick");
                      setStep("add");
                    }}
                  >
                    Add an expert
                  </button>
                )}
                {/* A flag goes to a roster expert only. */}
                {!flagging && (
                  <button
                    type="button"
                    className="font-medium text-sky-700 hover:underline dark:text-sky-300"
                    onClick={() => {
                      resetForm();
                      setNotice(null);
                      setStartedAs("request");
                      setStep("oneoff");
                    }}
                  >
                    Send to another email
                  </button>
                )}
                {canManageRoster && (
                  <button
                    type="button"
                    className="ml-auto font-medium text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      setNotice(null);
                      setStep("manage");
                    }}
                  >
                    Manage experts
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {step === "confirm" && selected && (
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5 rounded-lg border bg-slate-50 px-3 py-2.5 dark:bg-slate-900">
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold">
                  {expertDisplayName(selected.firstName, selected.lastName)}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {[selected.focusArea, selected.email]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <button
                type="button"
                className="text-[12.5px] font-semibold text-sky-700 dark:text-sky-300"
                onClick={() => setStep("pick")}
              >
                Change
              </button>
            </div>
            <div className="space-y-1.5">
              <Label className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                Note{" "}
                <span className="font-medium text-slate-400 dark:text-slate-500">· optional</span>
              </Label>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  flagging
                    ? "Why should this be on their radar?"
                    : "Why are you pulling this person in?"
                }
                className="min-h-[84px] text-[13.5px]"
              />
            </div>
            <div className="flex items-center gap-3.5 border-t pt-3.5">
              <Button type="button" onClick={handleSend} disabled={sending}>
                {sending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                {flagging ? "Flag for awareness" : "Send request"}
              </Button>
              <p className="text-[12.5px] text-muted-foreground">
                {flagging
                  ? sending
                    ? "Saving the flag, then sending the email."
                    : "They get an FYI email with the bill and your note. No reply is needed."
                  : sending
                    ? "Getting JACK's suggested position, then sending. This can take a minute."
                    : "The email carries the bill, your note and JACK's suggested position."}
              </p>
            </div>
          </div>
        )}

        {(step === "oneoff" ||
          (canManageRoster && (step === "add" || step === "edit"))) && (
          <ExpertForm
            values={form}
            onChange={setForm}
            pending={
              addExpert.isPending ||
              updateExpert.isPending
            }
            submitLabel={
              step === "edit"
                ? "Save"
                : step === "oneoff"
                  ? "Continue"
                  : addFrom === "manage"
                    ? "Add to roster"
                    : "Save and select"
            }
            onSubmit={
              step === "edit"
                ? handleEditSave
                : step === "oneoff"
                  ? handleOneOff
                  : handleAdd
            }
            onBack={() => {
              if (step === "edit" || (step === "add" && addFrom === "manage")) setStep("manage");
              else setStep("pick");
            }}
          />
        )}

        {step === "manage" && canManageRoster && (
          <div className="space-y-3">
            <div className="max-h-72 space-y-1 overflow-y-auto">
              {experts.map((expert) => (
                <div
                  key={expert.id}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-2 py-2",
                    !expert.is_active && "opacity-60"
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold">
                      {expertDisplayName(expert.first_name, expert.last_name)}
                      {!expert.is_active && (
                        <span className="ml-1.5 text-[11px] font-medium text-muted-foreground">
                          inactive
                        </span>
                      )}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {expert.email}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2"
                    onClick={() => {
                      setEditing(expert);
                      setForm({
                        firstName: expert.first_name,
                        lastName: expert.last_name,
                        email: expert.email,
                        focusArea: expert.focus_area ?? "",
                      });
                      setStep("edit");
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    disabled={setActive.isPending}
                    onClick={() =>
                      setActive.mutate({
                        id: expert.id,
                        isActive: !expert.is_active,
                      })
                    }
                  >
                    {expert.is_active ? "Deactivate" : "Reactivate"}
                  </Button>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-4 border-t pt-3 text-xs">
              <button
                type="button"
                className="font-medium text-sky-700 hover:underline dark:text-sky-300"
                onClick={() => {
                  resetForm();
                  // Not part of a send, so a bill assigned meanwhile does not interrupt it.
                  setStartedAs(null);
                  setAddFrom("manage");
                  setStep("add");
                }}
              >
                Add an expert
              </button>
              <button
                type="button"
                className="ml-auto font-medium text-muted-foreground hover:text-foreground"
                onClick={() => setStep("pick")}
              >
                Back to list
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function IntentOption({
  selected,
  disabled = false,
  title,
  hint,
  onSelect,
}: {
  selected: boolean;
  disabled?: boolean;
  title: string;
  hint: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "rounded-lg border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        selected
          ? "border-sky-600 bg-sky-50 dark:border-sky-500 dark:bg-sky-950/40"
          : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
      )}
    >
      <span className="block text-[13px] font-semibold">{title}</span>
      <span className="block text-[11.5px] leading-snug text-muted-foreground">
        {hint}
      </span>
    </button>
  );
}

function ExpertForm({
  values,
  onChange,
  pending,
  submitLabel,
  onSubmit,
  onBack,
}: {
  values: {
    firstName: string;
    lastName: string;
    email: string;
    focusArea: string;
  };
  onChange: (values: {
    firstName: string;
    lastName: string;
    email: string;
    focusArea: string;
  }) => void;
  pending: boolean;
  submitLabel: string;
  onSubmit: () => void;
  onBack: () => void;
}) {
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1.5">
          <Label htmlFor="expert-first-name" className="text-xs">
            First name
          </Label>
          <Input
            id="expert-first-name"
            value={values.firstName}
            onChange={(e) =>
              onChange({ ...values, firstName: e.target.value })
            }
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="expert-last-name" className="text-xs">
            Last name
          </Label>
          <Input
            id="expert-last-name"
            value={values.lastName}
            onChange={(e) => onChange({ ...values, lastName: e.target.value })}
            required
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="expert-email" className="text-xs">
          Email
        </Label>
        <Input
          id="expert-email"
          type="email"
          value={values.email}
          onChange={(e) => onChange({ ...values, email: e.target.value })}
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="expert-focus" className="text-xs">
          Focus area{" "}
          <span className="font-normal text-muted-foreground">· optional</span>
        </Label>
        <Input
          id="expert-focus"
          value={values.focusArea}
          onChange={(e) => onChange({ ...values, focusArea: e.target.value })}
          placeholder="Education, Fiscal…"
        />
      </div>
      <div className="flex items-center gap-3 pt-1">
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
          {submitLabel}
        </Button>
        {/* Not while saving: a save that lands after leaving would pull the
            dialog back to its own next step. */}
        <button
          type="button"
          className="text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
          onClick={onBack}
          disabled={pending}
        >
          Back
        </button>
      </div>
    </form>
  );
}
