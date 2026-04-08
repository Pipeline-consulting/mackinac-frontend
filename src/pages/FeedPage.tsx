import { useState, useMemo } from "react";
import { Search, X, FileText } from "lucide-react";
import { format } from "date-fns";


import { BillCard } from "@/components/feed/BillCard";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  mockBills,
  Bill,
  ECONOMIC_IMPACT_AREAS,
  BILL_STATUSES,
  CHAMBERS,
  IMPACT_AREA_DOT_COLORS,
} from "@/data/mockBills";

type TriageFilter = "all" | "unreviewed" | "watch" | "research";
type SortBy = "date" | "relevance";

export default function FeedPage() {
  const [bills, setBills] = useState<Bill[]>(mockBills);
  const [searchQuery, setSearchQuery] = useState("");
  const [triageFilter, setTriageFilter] = useState<TriageFilter>("all");
  const [chamberFilter, setChamberFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [impactFilter, setImpactFilter] = useState("all");
  const [sortBy, setSortBy] = useState<SortBy>("date");

  const handleTriageChange = (billId: string, status: Bill["triageStatus"]) => {
    setBills((prev) =>
      prev.map((b) => (b.id === billId ? { ...b, triageStatus: status } : b))
    );
  };

  const filteredBills = useMemo(() => {
    const query = searchQuery.toLowerCase();
    let result = bills.filter((bill) => {
      if (triageFilter !== "all" && bill.triageStatus !== triageFilter) return false;
      if (chamberFilter !== "all" && bill.chamber !== chamberFilter) return false;
      if (statusFilter !== "all" && bill.status !== statusFilter) return false;
      if (impactFilter !== "all" && bill.economicImpactArea !== impactFilter) return false;
      if (query) {
        return (
          bill.billNumber.toLowerCase().includes(query) ||
          bill.title.toLowerCase().includes(query) ||
          bill.summary.toLowerCase().includes(query) ||
          bill.sponsor.toLowerCase().includes(query)
        );
      }
      return true;
    });

    if (sortBy === "relevance") {
      result.sort((a, b) => b.relevanceScore - a.relevanceScore);
    } else {
      result.sort(
        (a, b) =>
          new Date(b.introducedDate).getTime() - new Date(a.introducedDate).getTime()
      );
    }

    return result;
  }, [bills, searchQuery, triageFilter, chamberFilter, statusFilter, impactFilter, sortBy]);

  // Group bills by date when sorting by date
  const groupedBills = useMemo(() => {
    if (sortBy === "relevance") return null;
    const groups: Record<string, Bill[]> = {};
    for (const bill of filteredBills) {
      const key = format(new Date(bill.introducedDate), "MMMM d, yyyy");
      if (!groups[key]) groups[key] = [];
      groups[key].push(bill);
    }
    return groups;
  }, [filteredBills, sortBy]);

  const activeFilterCount = [triageFilter, chamberFilter, statusFilter, impactFilter].filter(
    (f) => f !== "all"
  ).length;

  const TRIAGE_OPTIONS: { value: TriageFilter; label: string }[] = [
    { value: "all", label: "All Bills" },
    { value: "unreviewed", label: "New" },
    { value: "watch", label: "Watching" },
    { value: "research", label: "Research" },
  ];

  return (
    <div className="flex-1 overflow-auto">
      {/* Header */}
      <div className="px-6 pt-6 max-w-7xl mx-auto w-full">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold">Bill Feed</h1>
        </div>
      </div>
      <div className="border-b">
        <div className="px-6 max-w-7xl mx-auto">
          <div className="flex gap-6">
            <button className="pb-3 text-sm font-medium border-b-2 border-primary text-foreground transition-colors">
              Bills
            </button>
          </div>
        </div>
      </div>

      <div className="px-6 py-6 max-w-7xl mx-auto w-full space-y-4">
        {/* Search (left) + filters (right) */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search bills..."
              className="pl-9 w-52 h-8 text-xs"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2"
              >
                <X className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <span className="text-xs text-muted-foreground">
              {filteredBills.length} of {bills.length} bills
            </span>

            <Select value={triageFilter} onValueChange={(v) => setTriageFilter(v as TriageFilter)}>
              <SelectTrigger className="w-[120px] h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TRIAGE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={chamberFilter} onValueChange={setChamberFilter}>
              <SelectTrigger className="w-[130px] h-8 text-xs">
                <SelectValue placeholder="Chamber" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Chambers</SelectItem>
                {CHAMBERS.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[140px] h-8 text-xs">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                {BILL_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={impactFilter} onValueChange={setImpactFilter}>
              <SelectTrigger className="w-[160px] h-8 text-xs">
                <SelectValue placeholder="Impact Area" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Impact Areas</SelectItem>
                {ECONOMIC_IMPACT_AREAS.map((a) => (
                  <SelectItem key={a} value={a} className="pr-8">
                    {a}
                    <span className={`absolute right-2 top-1/2 -translate-y-1/2 h-2.5 w-2.5 rounded-full ${IMPACT_AREA_DOT_COLORS[a]}`} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortBy)}>
              <SelectTrigger className="w-[130px] h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="date">Newest First</SelectItem>
                <SelectItem value="relevance">Most Relevant</SelectItem>
              </SelectContent>
            </Select>

            {(activeFilterCount > 0 || sortBy !== "date") && (
              <button
                onClick={() => {
                  setChamberFilter("all");
                  setStatusFilter("all");
                  setImpactFilter("all");
                  setTriageFilter("all");
                  setSortBy("date");
                }}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Bill feed */}
        {filteredBills.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 border-2 border-dashed border-border rounded-lg">
            <FileText className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-base font-medium mb-2">No bills found</h3>
            <p className="text-sm text-muted-foreground text-center max-w-sm">
              {searchQuery
                ? "Try adjusting your search or filters."
                : "No bills match the current filters."}
            </p>
          </div>
        ) : groupedBills ? (
          <div className="space-y-6">
            {Object.entries(groupedBills).map(([date, dateBills]) => (
              <div key={date}>
                <h4 className="text-sm font-semibold text-muted-foreground mb-3 sticky top-0 bg-background py-1">
                  {date}
                </h4>
                <div className="space-y-3">
                  {dateBills.map((bill) => (
                    <BillCard
                      key={bill.id}
                      bill={bill}
                      onTriageChange={handleTriageChange}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredBills.map((bill) => (
              <BillCard
                key={bill.id}
                bill={bill}
                onTriageChange={handleTriageChange}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
