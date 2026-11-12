import { useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ClipboardList, Flag } from "lucide-react";

import { ExpertAssignmentCard } from "@/components/feed/ExpertAssignmentCard";
import { FollowedDepartmentsTab } from "@/components/feed/FollowedDepartmentsTab";
import { RadarFlagCard } from "@/components/feed/RadarFlagCard";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAuth } from "@/contexts/AuthContext";
import {
  useExpertAssignments,
  type AssignmentScope,
  type ExpertAssignment,
} from "@/hooks/useExpertAssignments";
import { RADAR_LIMIT, useMarkRadarSeen, useRadarFlags } from "@/hooks/useExpertFlags";
import { useExperts } from "@/hooks/useExperts";
import { countByState } from "@/lib/expertAssignments";

type MyBillsTab = "by-me" | "to-me" | "radar" | "departments";

function parseTab(value: string | null): MyBillsTab | null {
  return value === "by-me" || value === "to-me" || value === "radar" || value === "departments"
    ? value
    : null;
}

function tabLabel(label: string, rows: ExpertAssignment[] | undefined) {
  if (!rows) return label;
  const { outstanding } = countByState(rows);
  return outstanding > 0 ? `${label} (${outstanding} waiting)` : label;
}

export default function MyBillsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { data: experts, isLoading: expertsLoading } = useExperts();

  // The roster email is the join between a login and an expert.
  const isRosterExpert = useMemo(() => {
    const email = user?.email?.trim().toLowerCase();
    if (!email) return false;
    return (experts ?? []).some((expert) => expert.email.toLowerCase() === email);
  }, [experts, user?.email]);

  const byMe = useExpertAssignments("by-me", user?.id);
  const toMe = useExpertAssignments("to-me", user?.email?.trim(), {
    enabled: isRosterExpert,
  });

  // Flags carry no reply, so this tab has no waiting or answered state.
  const radar = useRadarFlags(user?.email?.trim(), isRosterExpert);

  const everyone = searchParams.get("assigned") === "everyone";
  const allStaff = useExpertAssignments("all", null, { enabled: everyone });

  const requestedTab = parseTab(searchParams.get("tab"));
  // Experts land on what is waiting on them; everyone else on what they sent.
  // The expert tabs only exist for a roster expert; My departments (PIP-1525)
  // and Assignments are everyone's.
  const expertOnlyTab = requestedTab === "to-me" || requestedTab === "radar";
  const tab: MyBillsTab =
    expertOnlyTab && !isRosterExpert
      ? "by-me"
      : requestedTab ?? (isRosterExpert ? "to-me" : "by-me");
  // Hold off until the roster says whether the expert tab exists, unless the
  // URL already asks for a tab everyone has.
  const settling =
    expertsLoading && requestedTab !== "by-me" && requestedTab !== "departments";

  const scope: AssignmentScope =
    tab === "to-me" ? "to-me" : everyone ? "all" : "by-me";
  const active =
    tab === "radar" ? radar : tab === "to-me" ? toMe : everyone ? allStaff : byMe;
  const radarRows = radar.data ?? [];
  // Opening the tab clears the nav badge; the cards keep the previous visit to
  // mark what is new.
  const radarSeenBefore = useMarkRadarSeen(
    user?.id,
    tab === "radar" && radar.isSuccess,
    radar.data?.[0]?.flaggedAt
  );
  const rows = tab === "radar" ? [] : ((active.data ?? []) as ExpertAssignment[]);
  const { outstanding, responded } = countByState(rows);
  const firstAnswered = rows.findIndex((row) => row.state === "responded");

  return (
    <div className="flex-1 overflow-auto">
      <div className="px-6 py-6 max-w-4xl mx-auto w-full space-y-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Bills</h1>
          {/* Held back while the roster loads: an expert's default view is not known yet. */}
          {!settling && (
            <p className="text-sm text-muted-foreground mt-1">
              {tab === "radar"
                ? "Bills flagged for your awareness. Nothing is needed from you."
                : tab === "departments"
                  ? "Bills assigned to the departments you follow. Nothing is needed from you."
                  : tab === "to-me"
                    ? "Bills assigned to you for a position."
                    : everyone
                      ? "Every bill assigned to an expert, and whether they have replied."
                      : "Bills you assigned to an expert, and whether they have replied."}
            </p>
          )}
        </div>

        {/* Once the roster says whether the expert tabs exist, so the tab row
            does not gain two tabs (and shift) after it first shows. */}
        {!expertsLoading && (
          <Tabs
            value={tab}
            onValueChange={(value) =>
              setSearchParams(
                (prev) => {
                  const next = new URLSearchParams(prev);
                  next.set("tab", value);
                  return next;
                },
                { replace: true }
              )
            }
          >
            <TabsList className="h-auto flex-wrap justify-start">
              {isRosterExpert && (
                <>
                  <TabsTrigger value="to-me">
                    {tabLabel("Assigned to me", toMe.data)}
                  </TabsTrigger>
                  <TabsTrigger value="radar">
                    {radar.data && radar.data.length > 0
                      ? `On my radar (${radar.data.length})`
                      : "On my radar"}
                  </TabsTrigger>
                </>
              )}
              <TabsTrigger value="departments">My departments</TabsTrigger>
              <TabsTrigger value="by-me">
                {tabLabel("Assignments", everyone ? allStaff.data : byMe.data)}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        )}

        {!settling && tab === "by-me" && (
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={everyone ? "everyone" : "mine"}
            onValueChange={(value) => {
              // Clicking the selected item reports "", which would clear the choice.
              if (!value) return;
              setSearchParams(
                (prev) => {
                  const next = new URLSearchParams(prev);
                  if (value === "everyone") next.set("assigned", "everyone");
                  else next.delete("assigned");
                  return next;
                },
                { replace: true }
              );
            }}
            className="justify-start"
          >
            <ToggleGroupItem value="mine" className="h-8 px-3 text-xs">
              Mine
            </ToggleGroupItem>
            <ToggleGroupItem value="everyone" className="h-8 px-3 text-xs">
              Everyone
            </ToggleGroupItem>
          </ToggleGroup>
        )}

        {!settling &&
          tab !== "radar" &&
          tab !== "departments" &&
          !active.isLoading &&
          !active.error &&
          rows.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {outstanding} waiting on a reply · {responded} answered
          </p>
        )}

        {tab !== "departments" && active.error && (
          <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            {tab === "radar"
              ? "Failed to load flagged bills. Check your connection and try again."
              : "Failed to load assignments. Check your connection and try again."}
          </div>
        )}

        {tab === "departments" && !settling ? (
          <FollowedDepartmentsTab />
        ) : settling || active.isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-lg" />
            ))}
          </div>
        ) : tab === "radar" ? (
          !active.error && radarRows.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 border-2 border-dashed border-border rounded-lg">
              <Flag className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-base font-medium mb-2">Nothing is on your radar</h3>
              <p className="text-sm text-muted-foreground text-center max-w-sm">
                Bills a colleague flags for your awareness will show up here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {radarRows.length >= RADAR_LIMIT && (
                <p className="text-xs text-muted-foreground">
                  Showing your newest {RADAR_LIMIT} flagged bills. Older ones are still
                  on each bill.
                </p>
              )}
              {radarRows.map((item) => (
                <RadarFlagCard
                  key={item.flagId}
                  item={item}
                  isNew={
                    radarSeenBefore === null ||
                    new Date(item.flaggedAt).getTime() > radarSeenBefore
                  }
                  onOpen={(billId) => navigate(`/feed?bill_id=${billId}`)}
                />
              ))}
            </div>
          )
        ) : !active.error && rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 border-2 border-dashed border-border rounded-lg">
            <ClipboardList className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-base font-medium mb-2">
              {tab === "to-me"
                ? "Nothing is assigned to you"
                : everyone
                  ? "No bills have been assigned"
                  : "You have not assigned any bills"}
            </h3>
            <p className="text-sm text-muted-foreground text-center max-w-sm">
              {tab === "to-me"
                ? "Bills sent to you for a position will show up here."
                : "Use Assign an expert on a bill and it will be tracked here."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {rows.map((assignment, index) => (
              <div key={assignment.requestId}>
                {index === 0 && outstanding > 0 && (
                  <h4 className="text-sm font-semibold text-muted-foreground mb-3">
                    Waiting on a reply
                  </h4>
                )}
                {index === firstAnswered && (
                  <h4 className="text-sm font-semibold text-muted-foreground mb-3 mt-3">
                    Answered
                  </h4>
                )}
                <ExpertAssignmentCard
                  assignment={assignment}
                  scope={scope}
                  onOpen={(billId) => navigate(`/feed?bill_id=${billId}`)}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
