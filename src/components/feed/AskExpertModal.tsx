import { useEffect, useMemo, useState } from "react";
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
import { useSendExpertRequest } from "@/hooks/useExpertRequest";
import { cn } from "@/lib/utils";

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
}

export function AskExpertModal({
  open,
  onOpenChange,
  billId,
  billNumber,
}: AskExpertModalProps) {
  const { data: experts = [], isLoading } = useExperts();
  const addExpert = useAddExpert();
  const updateExpert = useUpdateExpert();
  const setActive = useSetExpertActive();
  const sendRequest = useSendExpertRequest();

  const [step, setStep] = useState<Step>("pick");
  const [search, setSearch] = useState("");
  const [note, setNote] = useState("");
  const [selected, setSelected] = useState<SelectedTarget | null>(null);
  const [editing, setEditing] = useState<DbBillExpert | null>(null);
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    focusArea: "",
  });

  useEffect(() => {
    if (!open) return;
    setStep("pick");
    setSearch("");
    setNote("");
    setSelected(null);
    setEditing(null);
    setForm({ firstName: "", lastName: "", email: "", focusArea: "" });
  }, [open, billId]);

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

  const handleSend = () => {
    if (!selected) return;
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
      }
    );
  };

  const title =
    step === "confirm" && selected
      ? `Send to ${expertDisplayName(selected.firstName, selected.lastName)}`
      : step === "add"
        ? "Add an expert"
        : step === "oneoff"
          ? "Send to someone not on the roster"
          : step === "manage" || step === "edit"
            ? "Manage experts"
            : "Assign an expert";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[460px] gap-4 p-5">
        <DialogHeader className="space-y-1">
          <div className="flex items-center gap-2">
            <DialogTitle className="text-base">{title}</DialogTitle>
            {step === "pick" && (
              <span className="ml-auto text-xs text-muted-foreground">
                {billNumber} · one expert per bill
              </span>
            )}
          </div>
          <DialogDescription className="sr-only">
            Choose an expert, add a note, and send a position request.
          </DialogDescription>
        </DialogHeader>

        {step === "pick" && (
          <div className="space-y-3">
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
              ) : filtered.length === 0 ? (
                <p className="px-2 py-6 text-center text-sm text-muted-foreground">
                  No experts match that search.
                </p>
              ) : (
                filtered.map((expert) => (
                  <div
                    key={expert.id}
                    className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-sky-50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-semibold">
                        {expertDisplayName(expert.first_name, expert.last_name)}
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

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-3 text-xs">
              <button
                type="button"
                className="font-medium text-sky-700 hover:underline"
                onClick={() => {
                  resetForm();
                  setStep("add");
                }}
              >
                Add an expert
              </button>
              <button
                type="button"
                className="font-medium text-sky-700 hover:underline"
                onClick={() => {
                  resetForm();
                  setStep("oneoff");
                }}
              >
                Send to another email
              </button>
              <button
                type="button"
                className="ml-auto font-medium text-muted-foreground hover:text-foreground"
                onClick={() => setStep("manage")}
              >
                Manage experts
              </button>
            </div>
          </div>
        )}

        {step === "confirm" && selected && (
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5 rounded-lg border bg-slate-50 px-3 py-2.5">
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
                className="text-[12.5px] font-semibold text-sky-700"
                onClick={() => setStep("pick")}
              >
                Change
              </button>
            </div>
            <div className="space-y-1.5">
              <Label className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                Note{" "}
                <span className="font-medium text-slate-400">· optional</span>
              </Label>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Why are you pulling this person in?"
                className="min-h-[84px] text-[13.5px]"
              />
            </div>
            <div className="flex items-center gap-3.5 border-t pt-3.5">
              <Button
                type="button"
                onClick={handleSend}
                disabled={sendRequest.isPending}
              >
                {sendRequest.isPending && (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                )}
                Send request
              </Button>
              <p className="text-[12.5px] text-muted-foreground">
                {sendRequest.isPending
                  ? "Getting JACK's suggested position, then sending. This can take a minute."
                  : "The email carries the bill, your note and JACK's suggested position."}
              </p>
            </div>
          </div>
        )}

        {(step === "add" || step === "oneoff" || step === "edit") && (
          <ExpertForm
            values={form}
            onChange={setForm}
            pending={
              addExpert.isPending ||
              updateExpert.isPending
            }
            submitLabel={
              step === "edit" ? "Save" : step === "oneoff" ? "Continue" : "Save and select"
            }
            onSubmit={
              step === "edit"
                ? handleEditSave
                : step === "oneoff"
                  ? handleOneOff
                  : handleAdd
            }
            onBack={() => {
              if (step === "edit") setStep("manage");
              else setStep("pick");
            }}
          />
        )}

        {step === "manage" && (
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
            <button
              type="button"
              className="text-xs font-medium text-muted-foreground hover:text-foreground"
              onClick={() => setStep("pick")}
            >
              Back to list
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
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
        <button
          type="button"
          className="text-xs font-medium text-muted-foreground hover:text-foreground"
          onClick={onBack}
        >
          Back
        </button>
      </div>
    </form>
  );
}
