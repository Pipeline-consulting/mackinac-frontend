# Changelog

All notable changes to the Mackinaw Center frontend are documented in this file.

## Unreleased

### Highlights
- **Step through MCL sections and open the whole chapter in the reader (PIP-1562):** a Compiled Laws section now has a bar above its text with the previous and next numbered sections of its chapter and a "Chapter N" button that opens every section of the chapter, grouped by Act, in number order (18.1364 < 18.1364a < 18.1365 < 18.1370), with the section being read marked and a filter by number or title. A second bar under the text has previous and next. The first and last sections of a chapter say "First section in this chapter" / "Last section in this chapter" instead of a link; a section the lookup does not find, or a failed lookup, shows no bar and the section reads as before; a chapter list that fails to load offers Try again. In the side reader (chat and Library), stepping or picking from the chapter replaces the current tab instead of opening one per step (a section already open in another tab is switched to, and the tab left keeps its place), while cross-references (PIP-1381) still open beside. On the full page it navigates, starts the new section at its top, keeps the way back to the chat, and mounts the page afresh per record (`RegulationDetailsRoute`), so the last section's search, selection and feedback do not carry over. A project's resource reader has no tabs, so there a section opens in a browser tab, as its cross-references do. The links are real `/regulation/<id>` links, so Cmd/Ctrl-click opens a browser tab. Labels read "MCL 18.1364", "MCL 712A.1" for a Probate Code number stored as "Section 712A.1", and "Const. art. IV, § 4" / "Const. Schedule § 10" for chapter 1. `MclSectionFrame` (both bars around a reader's content), `MclSectionNav` and `MclChapterContents` (`src/components/mcl-navigation/`) take only a section, its record id and an `onOpenSection` callback, so the centered reader can use them as they are; the chapter filter is deferred so typing stays responsive in a 3,000-section chapter. Needs the backend's `/mcl/chapters/{chapter}` and `/mcl/sections/{section}/neighbors` (mackinac-backend, same ticket). Touched: `src/components/mcl-navigation/MclSectionNav.tsx` (new), `src/components/mcl-navigation/MclChapterContents.tsx` (new), `src/hooks/useMclNavigation.ts` (new), `src/utils/mclNavigation.ts` (new, + tests), `src/lib/api.ts`, `src/components/feed/useDocumentTabs.ts` (`replaceTab`, `stepTab`), `src/components/feed/DocumentViewerPanel.tsx`, `src/pages/ChatPage.tsx`, `src/pages/HomePage.tsx`, `src/pages/RegulationDetailsPage.tsx`, `src/App.tsx`.
- **Each chat source shows its date (PIP-222):** the Sources list under an answer now shows when each source was published, next to its title, so a reader can tell an old source from a new one (a 2014 commentary on "Proposal 1" from a current one): "Mar 4, 2014" for a day, "1973" for a year, "Introduced Mar 4, 2025" for a bill, and "Date unknown" for a source that should have a date and has none. Compiled Laws sections and Administrative Code rules are current law and show no date, and sources saved before dates were sent show none either. The order is unchanged (most relevant first). Dates are calendar days as written, never shifted by time zone. Needs the backend change that sends `metadata.published_date`, `published_precision` and `published_kind` with each source; a label shows only on a source with `published_kind`, so a raw `published_date` copied from search metadata (older or classic-chat sources) never shows, and until the backend is deployed the list looks as before. Touched: `src/utils/sourceDate.ts` (new, + tests), `src/pages/ChatPage.tsx`.
- **Unused API client functions are removed:** `src/lib/api.ts` no longer has `createAgent`, `getDocumentCommentary`, `getSourceCommentaryAgents`, `createCommentaryAgent`, `updateCommentaryAgent`, `deleteCommentaryAgent`, `getPromptTemplate`, or `getDocumentContext`. No screen called them, and the backend routes they called are removed in the paired backend PR. Nothing changes on screen. No migration.
- **Find a committee's bills: Committee filter and committee sort (PIP-1535):** Michael Van Beek asked to filter and sort the Bill Tracker by committee ("Regulatory Reform", "Health Policy"). The toolbar has a **Committee** filter next to **Sponsor**, built the same way: every committee bills in the session were referred to, with how many, found by typing any part of the name ("health" finds "Health Policy"), and **No committee** first for bills that have none (about one in ten this session); with **Search all sessions** on it lists every session's committees, older OCR'd names among them as stored. Names that differ only in capitalization are one entry with their bills counted together ("Transportation and Infrastructure" and "Transportation And Infrastructure"), named by the spelling the database sorts first (lowercase before capitals), and the filter matches every capitalization; stored names are not changed. The Sort menu has **Committee (A–Z)**, which heads each committee's bills with its name, each committee's bills newest first, and lists bills with no committee last under "No committee"; a committee stored in two capitalizations is one heading, named as in the drop-down, with one spelling's bills (newest first) and then the other's, so loading more only adds bills below the ones shown. A link naming a committee in another capitalization shows it as listed. Changing the session clears the committee, as it does the sponsor and category, and so does turning **Search all sessions** off, since a category, sponsor or committee picked from every session's list may not be in the one session; turning it on keeps them. The filter is the `committee` URL param (a name, or `none`), in the toolbar's group, so saved views and links keep it, the toolbar's **Clear** clears it, and the **Bills tracked** card and a sponsor link clear it with the other filters. The paging button reads "Load more bills" for the committee sort, as for the sponsor sort. No migration: the feed matches `bills.committee` with `ILIKE` and no wildcards (`%`, `_` and `\` escaped; a `*`, which PostgREST would read as a wildcard and cannot escape, is sent as `_`, one character, so such a name still matches in any capitalization; only OCR'd 1990s rows have one), sorts on the column (the database's collation puts capitalization variants next to each other, and the page puts them under one heading), and finds bills with none as NULL or a blank name (nothing left once trimmed: the characters JavaScript's `trim()` removes, the same set in the database's pattern; none is stored today), for the filter, its count, the list and the cards, with an `or` filter that PostgREST combines with the search box's own. The database sorts a blank name before every other and NULL after, so the Committee sort over every committee reads named committees first and then every bill with none, blank and NULL together and newest first, paged as one list under one "No committee" heading at the end (two reads a page, as a bill-number search reads its exact matches and the rest). The drop-down's list is read once the filter is hovered, focused or opened for the current session (or all sessions), or at once when a link names a committee in one session, so the button shows the listed spelling, and kept five minutes: the one column, a page at a time at the server's row cap (four pages for a session, about 70 for all sessions, six at once, only the first counting the total; one retry, since a retry reads every page again), grouped in the browser. The `committee` param is not trimmed, so it matches the stored name exactly. When a bill sync finishes, the committee, sponsor and category lists are refreshed with the feed. `SearchablePickFilter` takes an optional `optionLabel`, so `none` reads "No committee" on the button, in the list and when typing. It also moves focus to its search box when reopened before it finished closing, where focus used to stay on the button and each letter typed restarted the search ("heal" became "l"); this applies to the Sponsor and Official Category filters too; `formatBillCount` (was `sponsorBillCount`) moved to `src/data/bills.ts` for both filters. Touched: `src/components/feed/CommitteeFilter.tsx` (new), `src/lib/billCommittees.ts` (new, + tests), `src/components/feed/SearchablePickFilter.tsx`, `src/components/feed/SponsorFilter.tsx`, `src/lib/wordSearch.ts`, `src/hooks/useBills.ts`, `src/pages/FeedPage.tsx`, `src/lib/billFeedQuery.ts` (+ tests), `src/lib/billSponsors.ts` (+ tests), `src/hooks/useBillSync.ts`, `src/data/bills.ts`.
- **Follow departments to see their bills in My Bills (PIP-1525):** My Bills has a **My departments** tab for every Bill Tracker user (roster experts see it next to Assigned to me and On my radar; everyone else next to Assignments, which stays their default). At the top, **Departments you follow** is the department picker: Done saves the follows (the picker keeps showing the new choice while it saves; new follows are added before dropped ones are removed, so a failed save never leaves the user following nothing), Esc discards the change. Below it are this session's bills assigned to any followed department, newest first, as feed cards that open the bill in the feed, with Load earlier bills for more. The list updates when a bill's departments change: feed lists filtered by department are marked out of date (not reloaded under an open feed), so the next visit shows the change. While a new set of departments loads, the list shows loading, not the previous set's bills; a result that includes a bill outside the followed departments is shown as a failure rather than a list. Following is awareness only: it creates no expert request and sends no email. A department an admin removes stays followed, shown as "(removed)" so it can be unfollowed, and its bills still show; a removed department cannot be newly followed. The department picker (here and on bills) also lists a chosen department the loaded list does not know, so it can still be unticked. The My Bills tabs show once it is known whether the user is a roster expert, so they do not shift. Migration `20261112150247_bill_department_follows.sql` adds `bill_department_follows` (one row per user and department, referencing `bill_departments`); its policies let each Bill Tracker user read, add and remove only their own follows. Until the migration is applied, the tab says following needs the database update. `src/integrations/supabase/types.ts` is not edited by hand, so the table is read through the untyped client until the types are regenerated. Review fixes: a list that is only out of date while it refetches (a bill just left a followed department) is no longer shown as a failure; following a department an admin removed after the list was opened says so ("X was just removed from the department list") instead of "Only Bill Tracker users can follow departments", and refreshes the list; after a save the new set is written to the cache at once, so the picker never shows the old set while the refetch runs; the feed's query key is built and read back by one helper (`src/lib/billsFeedKey.ts`, + tests), so marking department-filtered lists stale cannot drift from how `useBills` keys them; the department picker leaves an unknown department out only while the list is still loading for the first time, so a failed list still lets it be unticked; and the migration grants `select, insert, delete` to `authenticated` explicitly. Touched: `supabase/migrations/20261112150247_bill_department_follows.sql`, `src/hooks/useDepartmentFollows.ts` (new), `src/lib/departmentFollows.ts` (new, + tests), `src/components/feed/FollowedDepartmentsTab.tsx` (new), `src/pages/MyBillsPage.tsx`, `src/hooks/useMcppPosition.ts`, `src/components/feed/DepartmentMultiSelect.tsx`, `src/hooks/useDepartments.ts`, `src/hooks/useBills.ts`, `src/lib/billsFeedKey.ts` (new, + tests).
- **Find a lawmaker's bills: Sponsor filter, sponsor sort and clickable sponsor names (PIP-1522):** Michael Van Beek asked to click a sponsor's name and see all their bills, and for a drop-down of lawmakers to type into, for Government Affairs. A sponsor's name on a feed card, in bill detail's header and in its Sponsor field now shows all of that lawmaker's bills: it filters the feed to them and clears whatever else narrowed it (search, Status and the pane filters), keeping Search all sessions and the sort; the session is the bill's own, so a bill from another session shows that session's bills by the same lawmaker. From bill detail opened outside the feed (Backfill positions) the name links to the feed filtered the same way, closing the panel first. A bill with no sponsor ("—") is not a link. The toolbar above the list has a **Sponsor** filter next to **Saved views**, where Michael pointed in his recording: every lawmaker who sponsored a bill in the session, with how many, found by typing any part of the name ("meer" finds "Luke Meerman", "st germ" finds "Alicia St. Germaine"); with **Search all sessions** on it lists every session's lawmakers. It matches the primary sponsor only, exactly as stored. The Sort menu has **Sponsor (A–Z)**, which heads each lawmaker's bills with their name (also a link) and always lists bills with no sponsor last under "No sponsor"; each lawmaker's bills are newest first. Changing the session clears the sponsor, as it does the category, since both are listed per session. A sponsor from a link that is not in the session's list still shows, checked, in the drop-down. Links, grouping and the filter trim names exactly as `sponsor_sort` does (spaces, tabs, line breaks), so a name with another kind of space still matches. The filter is the `sponsor` URL param, in the toolbar's group, so saved views and links keep it, the toolbar's **Clear** clears it, and the **Bills tracked** card counts it. The paging button reads "Load more bills" for the sponsor sort, which is by name, not date; the other sorts keep "Load earlier bills". A feed card is no longer a button itself: its title is the button that opens the bill (Enter or Space), and a click elsewhere on the card still opens it, so the sponsor link and the card's other controls are not nested inside another button. Migration `20261112160843_bill_sponsors.sql` adds `bills.sponsor_sort`, a generated column holding the sponsor trimmed (NULL when blank), with an index on `(legislative_cycle, sponsor_sort)`, and `bill_sponsors(p_cycle)`, which returns each sponsor and their bill count as one JSON array in that column's order (one session, or all with no cycle). The filter, the sort and the list all use `sponsor_sort`, so " Smith" and "Smith" are one lawmaker, a blank sponsor sorts last with the missing ones (so headings never split or move as pages load), and the drop-down's order and counts match the feed's; it is SECURITY INVOKER, so the bills table's own policy decides what is read, and only signed-in users may call it. The Official Category filter and the Sponsor filter now share one searchable list (`SearchablePickFilter`) and one type-to-find helper (`src/lib/wordSearch.ts`), which now keeps letters and marks of any script and folds ł, ø, ß, ð, ħ, ŧ and the like ("luk" finds "Łukasz", "dor" finds "Ðorđe"); the category filter behaves as before, except that a category from a link that is no longer in the session's list now shows, checked, in its drop-down too, instead of being left unmarked. Touched: `supabase/migrations/20261112160843_bill_sponsors.sql`, `src/components/feed/SearchablePickFilter.tsx` (new), `src/components/feed/SponsorFilter.tsx` (new), `src/components/feed/SponsorLink.tsx` (new), `src/lib/billSponsors.ts` (new, + tests), `src/lib/wordSearch.ts` (new, + tests; moved from `officialCategories.ts`), `src/components/feed/OfficialCategoryFilter.tsx`, `src/lib/officialCategories.ts` (+ tests), `src/components/feed/BillCard.tsx` (title is the open button), `src/components/feed/BillDetailSheet.tsx`, `src/hooks/useBills.ts`, `src/pages/FeedPage.tsx`, `src/lib/billFeedQuery.ts`, `src/data/bills.ts`.
- **Bill Tracker filters: Your tags and Priority first, Official Category last (PIP-1524):** Michael Van Beek uses Your tags and Priority most and Official Category least, so the filter pane now opens with **Your tags** and **Priority** (above Search all sessions, Cycle and the rest), and **Official Category** moved from the toolbar above the list to the bottom of the pane, after Chamber. The toolbar keeps Saved views, Status and Sort, on every screen size. On narrow screens the pane is the Filters sheet, so the category is now there, and the sheet button's "On" badge counts it. **Clear All Filters** now clears the category and the toolbar's **Clear** no longer does (`impact` moved from the toolbar to the pane's URL group); saved views and links are unchanged, including views saved before the move. The desktop pane is capped at the screen height and scrolls on its own, so the bottom filters (Chamber, Official Category) are reachable on a laptop screen without scrolling to the end of the bill list. In the Filters sheet and the bill panel (both modal), the category and department lists open as modal popovers, so a long list scrolls instead of being stopped by the sheet's scroll lock; on the desktop pane they stay non-modal, so a click outside still reaches what it lands on. The department list is capped at the room left on screen and only its options scroll, so Done and Manage departments stay reachable, as admins can now add departments. The **Bills tracked** card lights up only when nothing narrows the feed (Status, Watch, Skipped committee, Your tags and Official Category now count too), and clicking it clears all of those (the search box keeps its own clear). Both use one list, every pane and toolbar filter but the session, search and sort (`FEED_FILTER_KEYS`), so a new filter is covered without touching the card. The Official Category label is tied to its button. Touched: `src/components/feed/FeedFilterSidebar.tsx`, `src/components/feed/OfficialCategoryFilter.tsx`, `src/components/feed/DepartmentMultiSelect.tsx`, `src/components/feed/BillDetailSheet.tsx`, `src/pages/FeedPage.tsx`, `src/lib/billFeedQuery.ts` (+ tests).
- **Official Category filter: every category, a search box and a scrollbar (PIP-1521):** The Bill Tracker toolbar's **Impact Areas** filter is now **Official Category** (button, "All Official Categories", and the category chips' tooltips on cards and bill detail). It opens a search box over the list: each typed word must start a word of the category, in any order ("court jur" finds "Courts: juries"; "ord" finds "ordinances", not "Records"), and names whose words start with the typed words, in order, come first. It opens on the current category, highlighted and scrolled into view (Enter keeps it); typing on the closed button starts the search instead; arrow keys and Enter pick, Esc closes. The list has a scrollbar that is always shown, in every browser (Radix `ScrollArea`). It now lists every category: it read only 500 bills before, which showed 427 of the 993 categories in 2025–2026 on production. With **Search all sessions** on it lists every session's categories (~9,800 on production), drawing the first 1,000 with "n more. Type to narrow the list." and keeping the current category reachable. Migration `20261111154301_bill_official_categories.sql` adds `bill_official_categories(p_cycle)`, which returns the distinct categories as one array (one session, or all with no cycle); it is SECURITY INVOKER, so the bills table's own policy decides what is read, and only signed-in users may call it. The list loads the first time the filter is hovered, focused or opened, keeps showing what it loaded if a later reload fails, and offers **Try again** if it never loaded. Category names are kept exactly as stored, so the feed's exact match always finds their bills. The URL keeps `impact`, so saved views and links still work. `src/integrations/supabase/types.ts` is not edited by hand, so the function is called through the untyped client until the types are regenerated. Touched: `supabase/migrations/20261111154301_bill_official_categories.sql`, `src/components/feed/OfficialCategoryFilter.tsx` (new), `src/lib/officialCategories.ts` (new, + tests), `src/hooks/useBills.ts`, `src/pages/FeedPage.tsx`, `src/components/ui/scroll-area.tsx` (optional viewport and scrollbar classes), `src/components/feed/BillCard.tsx`, `src/components/feed/BillDetailSheet.tsx`.
- **Only admins change the Bill Tracker expert roster (PIP-1518):** In **Assign an expert**, **Add an expert** and **Manage experts** (edit, deactivate, reactivate) now show only for admins. Anyone with the Bill Tracker still picks from the roster, flags an expert, or uses **Send to another email**, which does not change the roster. **Manage experts** has its own **Add an expert**, which adds someone to the roster and returns to the list ("Add to roster"), so an admin can update the roster without sending anything; **Add an expert** from the list still adds and selects them for the bill. The database enforces it too: migration `20261110120000_bill_experts_admin_writes.sql` lets only admins (who also have the Bill Tracker) insert or update `bill_experts`; everyone with the Bill Tracker still reads it, and edge functions are not affected. Removing an expert means deactivating them: requests and flags keep pointing at the row, and there is no delete. `send-expert-request` now refuses a **Send to another email** to an address that belongs to a deactivated expert ("That expert is deactivated", the same error as picking them from the roster), so typing the address cannot route around a removal. When nobody on the roster is active, the list says so and points an admin to Reactivate or Add (a non-admin to ask an admin), instead of calling the roster empty. Back on the add and edit forms is disabled while saving, so a save that lands after leaving cannot pull the dialog to another step, and if admin rights go while a roster screen is open, the dialog returns to the expert list. A non-admin flagging an expert no longer sees an empty action bar. Deploy: apply the migration and deploy `send-expert-request` (backend; Hassan reviews). Touched: `src/components/feed/AskExpertModal.tsx`, `src/lib/roles.ts` (`isAdmin`, with tests), `supabase/migrations/20261110120000_bill_experts_admin_writes.sql`, `supabase/functions/send-expert-request/index.ts`.
- **Admins rename, add and remove Bill Tracker departments (PIP-1523):** The department picker (on a bill and in the feed filter) has **Manage departments** for admins. In it an admin renames a department in place, adds one (it goes last), and removes or restores one. Bills store a department's slug, which never changes, so a rename keeps every bill's assignment, and the new name shows on cards, pickers, the filter and the package dialog. Removing archives a department: it leaves the pickers and the filter, bills that have it keep it (their card chip and picker mark it "removed", and it can be unticked), and nothing is deleted. A link or saved view naming a department that no longer exists is ignored, as an unknown value always was; one naming a removed department still filters to the bills that have it. Applying departments to a tie-barred package keeps a removed department only on the bills in the package that already have it and gives the others the rest, in one save, so the whole package saves or none of it does; the dialog says so. Opening a picker reads the list again, so a department another admin just removed drops out, and a save that names one says to reopen the list instead of showing a database error. Esc while renaming cancels the rename without closing the dialog. A rename or remove the database does not allow (the admin role was taken away mid-session) says nothing changed instead of reporting success. If the department list cannot be read, a link's department filter is kept rather than dropped. A new department's name is turned into its slug with accents removed (`Énergie` becomes `energie`). Migration `20261111120000_bill_departments.sql` adds the `bill_departments` table, seeded with the nine departments, their labels and order; everyone with the Bill Tracker reads it and only admins (who also have the Bill Tracker) insert or update it, with no delete. It replaces the fixed nine-value check on `mcpp_positions.department` with a trigger: every department must exist in the table, and one newly added to a bill must be active (an upsert counts the bill's current departments as already there). A slug cannot change, and two departments cannot share a name in any case. Until the migration is applied, the app uses the nine built-in departments and the admin dialog says editing needs the database update. `src/integrations/supabase/types.ts` is not edited by hand, so the table is read through the untyped client until the types are regenerated. Touched: `supabase/migrations/20261111120000_bill_departments.sql`, `src/hooks/useDepartments.ts` (new), `src/components/feed/ManageDepartmentsDialog.tsx` (new), `src/components/feed/DepartmentMultiSelect.tsx`, `src/components/feed/BillCard.tsx`, `src/components/feed/TieBarApplyDialog.tsx`, `src/hooks/useMcppPosition.ts`, `src/pages/FeedPage.tsx`, `src/data/bills.ts` (+ tests).
- **Kudos on the feedback portal (PIP-394):** The feedback portal (`/ideas`) only took problems: ideas and bugs. A **Give Kudos** button beside **Submit** now opens the same dialog to share what went well ("What went well?"), with an optional part of the app (AI answers, Search & Library, Projects, Bill Tracker, Agents, Something else) and the same screenshots or screen recording. Every card and the detail view now show what the item is (Idea, Bug, or a green Kudos badge with its area); a new **Kudos** tab lists only kudos. A kudos is praise, not work: it shows no status badge, admins get no status picker for it, the status filters and their counts leave it out ("All" still counts it), and it has no vote buttons, so it never ranks against requests in All Feedback. Submit and Give Kudos never share a draft. The detail view's messages name the type ("Delete Kudos", "Bug updated"), and a comment notification says "your kudos" or "your bug report" instead of always "your idea". Only a kudos sends `area`, so ideas and bugs keep working on a database the migration has not reached; `src/integrations/supabase/types.ts` is not edited by hand, so `useIdeas` passes `area` through one marked cast until the types are regenerated after the migration is applied. Migration `20261109220000_feedback_kudos.sql` allows the `kudos` type, adds the nullable `area` column (with a check on its values), updates `notify_idea_comment` (now with a fixed `search_path`), and adds `type`, `screenshot_url`, `problem_statement` and `desired_outcome` when missing: production has them, but no migration ever created them, so a database built from the migrations could not save feedback. Slack routing (the ticket's stretch goal, PIP-362) is not included: no Slack integration exists yet. Clicking Submit or Give Kudos while the dialog records the screen no longer throws the recording away and leaves the screen shared with no Stop button: the header buttons and the sidebar Feedback actions stay disabled while the dialog is hidden for a recording, and hovering one says to stop the recording first. The sidebar Feedback menu has Give Kudos next to Submit. Opening the Kudos tab clears a status filter, so All Feedback and My Feedback do not keep it. Leaving the page mid-recording now stops the recorder and the screen and mic capture, so the browser stops sharing; a finished recording no longer closes its audio twice (a console error on every switch). On a narrow screen the two header buttons stack instead of running off the edge. Touched: `supabase/migrations/20261109220000_feedback_kudos.sql`, `src/constants/ideaType.ts` (new), `src/utils/feedbackFilters.ts` (+ tests), `src/components/ideas/TypeBadge.tsx` (new), `src/components/ideas/ideaTypeIcons.ts` (new), `src/components/ideas/SubmitIdeaDialog.tsx`, `src/components/ideas/IdeaCard.tsx`, `src/components/ideas/IdeaDetailDialog.tsx`, `src/pages/IdeasPage.tsx`, `src/components/Sidebar.tsx`, `src/hooks/useIdeas.ts`. A test checks the types and areas against the migration's constraints.
- **A larger, centered bill view (PIP-1319):** The bill side panel has a new control (top right) that opens the same bill in a large view centered on the page, 1000 px wide and nearly full height, so the full text runs about 100 characters a line instead of 68 and its frame is taller. The open tab and an unsaved note carry over. The side panel stays the default for quick scanning, and the last choice is remembered per user in this browser, including when going back to the panel. The larger view has its own link, `/feed?bill_id=<id>&expanded=1`. **Copy link** in the larger view gives that clean link anywhere, including the backfill page, whose address does not name a bill; the address bar on the Bill Tracker also opens the view but carries the sender's filters too. Opening someone's link shows the larger view without changing the reader's own choice. The flag is not a feed filter, so saved views and restored filters leave it out, and it leaves the address when the bill closes. Moving between tie-barred bills keeps the view. Closing returns to the list where it was, since the list stays in place behind the view. A link to a bill that does not exist, or a mistyped one, now says "Bill not found" at once instead of spinning through retries and reporting a failed load. The view's icons and the close button stay clickable over the sticky tab bar while scrolling. Below 768 px wide, where the panel already fills the screen, the larger view is full screen too and the switch is hidden. Not included: a signed-out reader who opens a link lands on Chat after signing in, as with every link in the app, because sign-in does not return to the page that was asked for. No migration and no backend change. Touched: `src/components/feed/BillDetailSheet.tsx`, `src/components/ui/sheet.tsx` (a `center` side), `src/lib/billDetailView.ts` (new, with tests), `src/hooks/useBillDetailExpanded.ts` (new), `src/components/feed/BillTextPanel.tsx`, `src/components/feed/BillDocumentText.tsx`, `src/hooks/useBillDetail.ts` (`BillNotFoundError`), `src/lib/supabaseErrors.ts` (`isRowNotFound`, with tests), `src/pages/FeedPage.tsx`, `src/pages/BillBackfillPage.tsx`.
- **Bill search suggests bills as you type (PIP-690):** The Bill Tracker search box moves from the filter sidebar to the page header, under the title, and lists up to 10 matching bills 300 ms after typing stops: the bill number and a shortened title, with the session when it is not the one shown. A bill number ranks first and then longer numbers that start with it, in number order ("SB 1" lists SB 1, SB 10, SB 11... SB 100...), and a bare number ("4001") then lists bills that mention it, as the feed's number search does; a bill type alone ("SB") lists that type from its lowest number; words list bills whose title has every word, then the feed's wider keyword match (description, sponsor, number); "R. Miller" stays a sponsor search. Picking a bill (click, or the arrow keys and Enter) opens its detail slide-over without changing the feed. Enter with no bill highlighted, or the last row ("Show all results for ..."), searches the feed as the old Search button did, so `?q=` links and saved views work as before. Escape closes the list only, X clears the box and the feed search, and a query with nothing to match shows "No bills match your search". Suggestions search the whole session, or every session when **Search all sessions** is on (the switch stays in the sidebar); the feed's other filters do not narrow them. A newer query cancels the one in flight, and one-letter words are left out of the lookup (a digit stays, as in "section 2"). A bill with no title shows its description, as on its feed card. Search now has its own box and X, so the sidebar's **Clear All Filters** and the phone's **Filters** marker no longer count or clear it, unless a default view is set, where clearing still returns to that view. A bill type alone is now that type in the feed too: Enter on "SB" lists Senate bills rather than a keyword match on the letters. The same box (`BillSearchBar`) links a bill to its earlier-session version: the bill slide-over's Summary tab has a **Prior sessions** list with **Link prior bill**, which opens a dialog with the box limited to earlier sessions, without the bill itself or bills already linked, and without the "Show all results" row. Picking a bill saves a confirmed `cross_cycle_links` row (`match_type` "confirmed", no confidence, `created_by` the signed-in user); a link that already exists says "That bill is already linked." A linked bill opens in the same slide-over, and X removes the link and offers Undo under the list (a toast's button cannot be clicked while the slide-over is open). While a link is saving, picking another bill does nothing. Escape inside the dialog closes the list first and the dialog on the next press. The full cross-cycle history panel (PIP-688) and the `create-cross-cycle-link` API with its staff and duplicate checks (PIP-693) are still to come; until then the table's own policies apply (any signed-in user, as BT-02 left them). The ticket's `get-bill-list` edge function does not exist (the feed reads `bills` directly), so the suggestions use the same table and the same search parser (`parseBillSearch`). No migration and no backend change: `cross_cycle_links` is already on production. Touched: `src/components/feed/BillSearchBar.tsx` (new), `src/hooks/useBillSuggestions.ts` (new), `src/components/feed/PriorBillLinks.tsx` (new), `src/hooks/useCrossCycleLinks.ts` (new), `src/components/feed/BillDetailSheet.tsx`, `src/lib/billSuggestions.ts` (new, with tests), `src/components/feed/FeedHeader.tsx`, `src/components/feed/FeedFilterSidebar.tsx` (search box removed), `src/pages/FeedPage.tsx`, `src/lib/billSearch.ts` (+ tests), `src/lib/billFeedQuery.ts`, `src/hooks/useBills.ts`, `src/data/bills.ts` (`billDisplayTitle`).
- **One link per MCL section in each paragraph (PIP-1070):** The chat's MCL linker (PIP-1420) linked every plain "MCL 333.2221" in an answer. It now links a section only at its first mention in each line (a paragraph or a bullet), and not at all when that line already links the section, so a section named twice in a paragraph, or named and then cited in parentheses, shows one link. A different section in the same line is still linked, and the next paragraph links its first mention again. This matches the backend, which now makes the words that name a source its link (backend PIP-1070); answers saved before that change show no more MCL links than before and never two for one section in a line. Code is still left alone, and a line holding inline code still counts as one line; a link whose label runs onto the next line is still read whole. Touched: `src/utils/mclReferences.ts` (`link`, `lineStarts`, `lineOf`, `linkSection`), `src/utils/mclReferences.test.ts`.
- **The chat shows what it is doing during a long answer (PIP-425):** While an answer was on its way, the chat showed only a spinner and a seconds counter, so a 40–50 second search looked frozen. The backend already reported each step ("Searching the Michigan library...", "Searching the web..."), but the page dropped them. The chat now shows them as they come: the current step with a pulsing dot and the time so far, the steps already finished with a check (the last three), and after 15 seconds a line saying it is still working (after 60, that it is taking longer than usual but has not stopped). A step that comes back in a later round moves to the end, so no step shows as both done and current. When the model writes a sentence first ("Let me look up the statute.") and then searches, the current step and the time stay under that text until more text arrives. It works the same when an answer is sent, sent from a link (`?message=`), or regenerated; Stop still ends it. The count (`useElapsedSeconds`, replacing `useElapsedTimer`) checks every quarter second instead of on animation frames, so it keeps time in a busy or hidden tab; it counts whole seconds from when the wait began, so it never flashes 0s when the indicator reappears. A status ending in a single period no longer reads "Done.…". The project document chat ("Working on it…") and the regulation chat dialog show the same indicator without steps, and their long-wait line does not mention searching sources. Tested in Microsoft Edge 156. Touched: `src/components/chat/StreamingStatus.tsx` (new; replaces `StreamingTimer.tsx`), `src/utils/streamStatus.ts` (+ tests), `src/hooks/useElapsedSeconds.ts` (new; replaces `useElapsedTimer.ts`), `src/pages/ChatPage.tsx`, `src/components/chat/ChatMessageBubble.tsx`, `src/components/RegulationChatDialog.tsx`.
- **Bill Tracker is a switch for every user (PIP-1511):** An admin can turn Bill Tracker on or off for any account, including a `@mackinac.org` login. The switch used to stay on for those addresses, so only an outside email could be turned off. A new invite does not get the feed unless **Grant Bill Tracker** is checked. People who can open the feed today keep it: apply `20261104120000_bill_tracker_follows_role.sql` first, which grants them the role and then stops treating the Mackinac email as access. Ship this SPA with the API change, and redeploy `send-expert-request` and `send-expert-flag`, or a user who was turned off can still send those emails. The public Ask an Expert answer page is unchanged and still needs no login. The admin role does not include the feed.
- **Statute cross-references in the side reader are links (PIP-1381):** When a section of the Michigan Compiled Laws is open in the reader, each citation of another section is a link. In MCL 388.1764l, "MCL 18.1364 and 18.1364a" are two links; clicking one opens that section in a new reader tab beside the current one, so a reader can follow a statute's cross-references without going back to chat to ask for MCL 18.1364. Going back (switching to the first tab, or closing the new one) returns to the first section at the same place on the page; before, the reader reopened it from the top, so a tab switch lost the reader's place. The place is kept per document and per Original/Summary sub-tab, so opening the short Summary does not replace it. The tab list owns these positions: the reader in the chat and the Library remembers them, while a slide-over, project tab or popout starts at the top and leaves nothing behind, and closing the Library forgets them. Clicking the same section again just switches to its tab. A cited section the library does not hold is shown with a dotted underline and "Not in library" on hover, and clicking it does nothing, so there is no dead click. Only explicit "MCL <section>" citations are linked: lists and ranges ("MCL 18.1364; MCL 18.1365", "MCL 333.2221 to .2230"), a range joined by an en dash or ampersand written as an HTML entity, a section sign, a lettered section (18.1364a) and a non-breaking space between MCL and the number all work, and a plain number, "section 364" or a public act such as 1984 PA 431 never becomes a link. The section being read is not linked to itself, and links that were already in the text are left as they were. Cmd, Ctrl, Shift and middle-click keep the browser's own open-in-a-new-tab. The reader with a tab bar is the chat and the Library; where it has none (the slide-over for a linked resource, a project's documents), a section link opens in a browser tab. The in-document search finds a phrase that runs through a link ("MCL 18.1364 and 18.1364a") or through bold or italic text, never from one paragraph into the next, and the "n of N" beside the box is the number of matches marked on the page. It reads an entity as the character the page shows, so "MCL 18.1364" finds "MCL&nbsp;18.1364" and "R&D" finds "R&amp;D", and a search for "nbsp" or "amp" no longer breaks the text by marking inside an entity (it did before); saved highlights stay on the text when the links appear (they used to be lost whenever the text was rebuilt). Not included: an act name with a section number ("section 364 of the management and budget act"), which can follow; AG opinions and bill text (an AG opinion already lists its MCL citations at the top, and those open a browser tab); and the full-page statute view, which has no tab bar and is unchanged. Typing in the search box still removes a saved highlight from a statute, as it did before. Front end only; no migration and no backend change: each section is looked up once per session with the same lookup that links statutes in chat answers (PIP-1420). Touched: `src/utils/mclReaderLinks.ts` (new, with tests), `src/utils/htmlSearchHighlight.ts` (new, with tests), `src/utils/htmlParts.ts` (new, with tests), `src/utils/readerScroll.ts` (new, with tests), `src/utils/mclReferences.ts` (the text-level splitter, with tests), `src/hooks/useRetainedScroll.ts` (new), `src/components/MCLDocumentFormatter.tsx`, `src/components/feed/DocumentViewerPanel.tsx`, `DocumentViewerOriginalContent.tsx`, `useDocumentTabs.ts`, `src/components/highlights/HighlightedContent.tsx`, `src/pages/ChatPage.tsx`, `src/pages/HomePage.tsx`.
- **A document's original source is one click away, in a new tab (PIP-896):** The document viewer links the document's own page or file on the web as **Original source** (**Official PDF** for a fiscal analysis): the legislature page of an MCL section or MAC rule, the michigan.gov page of a current Attorney General opinion, the PDF of a House or Senate Fiscal Agency analysis, the legislature file of a bill version, and the mackinac.org page of an article ingested from the site's RSS feed. The record's stored address comes first, so a statute opens the exact record ("mcl-206-30b", "mcl-388-1764l-amended") rather than a page built from its section number, and the reader and chat link the same page; the legislature page is only built when nothing is stored. The link sits beside the source name at the top of the viewer, as before (and in the footer of the slide-over for linked resources). The full document page (`/regulation/:id`, where Recently Viewed and History land) uses the same rule and also opens the original in a new tab; its link read "View <section>" and opened the preview panel. Clicking it opens the original in a new browser tab (`target=_blank`, `rel=noopener noreferrer`); before, a plain click opened the in-app preview panel. In chat, each item under **Sources** has an **Original** link beside its title that opens the same page in a new tab; the title still opens the document in the reader, and links in the answer itself are unchanged. A document with no original shows no link: a historical bound-report letter (stored as a `preservica:` path), a court opinion and an older Mackinac Center article that stores no address (left to PIP-1509). One of this app's own reader pages (a path that starts with `/regulation/`, on any host) is never shown as the original. The address comes from the API's new `metadata.source_url` on each chat source (backend PIP-896, deploy it first); a chat saved before that still gets the legislature page of an MCL section or MAC rule from its citation label, and no link for other kinds. The viewer also reads a record's `original_url` or `url` when it has no `source_url`. Front end only besides that API field; no migration. Touched: `src/utils/originalSource.ts` (new, with tests; `documentOriginalUrl` is the one rule for the reader and the full page), `src/components/feed/DocumentViewerPanel.tsx`, `src/pages/RegulationDetailsPage.tsx`, `src/components/DocumentLinkWrapper.tsx` (a link marked `data-open-in-new-tab` keeps the browser's new tab), `src/pages/ChatPage.tsx`.
- **The Attorney General notices now follow the opinions an answer cites (PIP-1418):** The two red notices under an answer ("Attorney General opinions shown here are informational copies from michigan.gov…" and "Informational copy from a historical bound report…") showed whenever the search had returned an AG opinion for the question, whether or not the answer used it. Michael's chat about CapCon and the Auditor General (conv_1793191203832_aatmd9w8i) is the case: its 24 sources were 11 Mackinac website articles, 5 House and Senate Fiscal Agency analyses, 4 MCL sections, 3 current AG opinions (OAG 5794, 6949 and 4576) and 1 historical bound-report letter, and the answer's 11 links went to two CapCon articles and no AG opinion, so both notices showed on an answer that cited none. A notice now shows only for an AG opinion the answer itself links to: a current michigan.gov opinion shows the first notice, a bound-report letter the second, both kinds show both, and an AG opinion that is only in the Sources list shows none. The match is by document id, whether the answer links it as a markdown link, an anchor or a plain address (`/regulation/<id>`, `/document/<id>` or `?doc_id=<id>`), so a similar-looking id never matches. A follow-up answer that links an opinion an earlier turn found ("what did that AG opinion say?") shows its notice too: the model sees the earlier answers, but each turn's sources hold only what that turn searched, so each answer is read against the sources of the chat up to and including it. The notice wording and its place under References and Sources are unchanged. The same fix makes a live answer match a reopened one: the live answer used to drop the sources and references its stream carried, so the Sources and References lists and any notice appeared only after the chat was reopened from history, which is why Michael saw them "after recalling this chat". A live answer, and a regenerated one, now has both from the start, the same as a reopened one. An old chat saved without sources shows no notice, since nothing says what a linked document is. The References list is built as HTML from the answer's links, and it now escapes the link text and address and leaves out a `javascript:` or `data:` address: before, a link whose text held HTML (`[<img src=x onerror=…>](…)`) ran it, which a reopened or shared chat already did and a live answer would have done from now on. Front end only; no migration. Touched: `src/constants/agOpinions.ts` (`agOpinionNotices` and `agOpinionNoticesByMessage` replace the old any-source checks, with tests), `src/utils/chatReferences.ts` (new, with tests), `src/utils/chatMarkdown.ts` (exports `isSafeHref`), `src/pages/ChatPage.tsx`.
- **Court opinions read as paragraphs in the viewer (PIP-1416):** An opinion such as Miller v. Michigan State Apple Commission (296 Mich. 248) showed every fragment on its own line and split reporter citations ("104 N. / Y. 306", "58 Am. / Rep. 502") across paragraphs. Two things caused it, and both are fixed when the opinion is displayed; nothing stored changes and no corpus reload is needed. First, opinions fell through to the generic formatter, whose "start a paragraph after every period and capital" rule split "N. Y." and "Am. Rep.". Second, the stored text of the older HTML-derived opinions (70,183 of the 73,389 in `court_opinions`, `extraction_method = html_with_citations`) is not paragraph text: 39,715 of them put every italic case name and page marker on its own line, set off by a space-padded blank line, and 30,356 put one paragraph on each line. The PDF-derived opinions (3,206, `plain_text`) are hard-wrapped. Opinions now go through `formatCourtOpinionText`: lines of one paragraph are joined with a space, and a paragraph starts at a run of blank lines (or a single blank line in single-spaced PDF text), a first-line indent, a heading (capitals, a `[Lead opinion]` label, a centered line, `I.`), a list marker (also after an item ending "; and" or "; or"), or a footnote number (kept as the first word of its own paragraph, also where a footnote interrupts a paragraph at a page break). Page markers such as `*253` stay inside the sentence they interrupt, PDF page numbers (`-3-`, or a lone centered number of one to three digits just before a page break or at the end of the text; a four-digit number is a year or an amount and stays) are dropped, a block quotation stays one paragraph, and stray spaces inside a citation's parentheses and before its `;` `,` `.` are removed (an ellipsis is left alone). The one-paragraph-per-line shape is recognised by its long lines, by lines that end with a space (a short per curiam opinion has no long line), or by nearly every line ending a sentence (the 112 remaining HTML-derived opinions, which put a blank line between one-line paragraphs); in that shape every line is a paragraph, signature lines included. A few stray space-padded blank lines (for example inside a quoted letter) do not make such an opinion count as fragmented; about one in ten opinions with that blank-line pattern is this shape, and they used to come out as one or two large blocks. The first two signs caught 400 of 400 sampled opinions, and the PDF-derived text trips none of them. Capitals start a heading only where they stand alone, not inside a sentence, and a block quotation stays one paragraph however deep its indent: the first line of a quotation is not taken for a centered heading when the line under it carries on in lower case or starts directly below it, not set further in. The Search document box matches across what used to be a split, so "104 N. Y. 306" is now one match. A highlight saved on an opinion before this change may not re-anchor if its text crossed one of the old splits or included the spaces now removed inside a citation's parentheses. Front end only; no migration. Not changed: the "Regulatory Affairs" subtitle and the Title/Content/Additional Information lines around the opinion, which are separate from this ticket. Touched: `src/utils/formatCourtOpinion.ts` (new, with tests), `src/utils/documentFormatter.ts`.
- **Regenerate an AI position suggestion or summary on demand (PIP-1423):** On bill detail, the AI Suggestion and the Summary each end with "Generated on <date>" and a **Regenerate** button (the suggestion's date line also keeps "Requires human review"). It asks the API with `force=true`, so a stored suggestion or summary no longer has to wait for someone to run it on the backend: Brian or Michael can refresh a bill after an algorithm or prompt change, or after the bill is amended, and see the new date at once. The new row is saved first and only then replaces the old one, which stays in the table as history, so there is still one active suggestion per bill. While it runs (about 15 seconds for a suggestion, a few for a summary) the button reads "Regenerating…" and is disabled, and the earlier text stays on screen. If it fails (a model error, an invalid answer, no bill text for a summary), the earlier text and date stay and a message says so and names the bill, since the run may end after you have moved on: "Could not regenerate the suggestion for HB 4001. The previous one is unchanged. (reason)". The Summary now shows its generated-on date like the suggestion does; before, it had a plain "Regenerate" link that hid the old summary behind a spinner and said nothing when it failed. A bill with no suggestion still shows **Generate**. A run belongs to its bill, tracked in the shared mutation cache: another bill never shows it as running, and coming back to the first bill shows it still running (and the button still disabled), also when a second bill is regenerating at the same time or the card is redrawn because an expert request appeared. A read of the old suggestion or summary that was already in flight cannot overwrite the new one. After a regenerate, My Bills (and its suggestion tooltip) refetches the next time you open it instead of waiting for its poll. Anyone with Bill Tracker access can regenerate, and each click runs the model. It does not touch Position, Priority, Department, the assigned expert or flags. Front end only: the API already supported `force=true`, so there is no backend change and no migration. Not included: regenerating automatically when the algorithm changes, and feeding human positions into generation (PIP-1131, PIP-1398). Test on staging only; do not press it on production bills, since it replaces the stored suggestion. Touched: `src/components/feed/AiGeneratedMeta.tsx` (new), `AiSuggestionCard.tsx`, `BillDetailSheet.tsx`, `src/hooks/useAiPositionSuggestion.ts`, `useBillSummary.ts`, `src/utils/aiGenerated.ts` (new, with tests). The date uses the existing `formatLocalDate`.
- **A bill can have more than one department (PIP-1421):** On the bill detail panel, **Department** is now a list of checkboxes: tick as many of the nine departments as apply, and **Clear** removes them all. The choice is saved when you press **Done** or click outside the list, so a bill in a tie-barred package asks about the package once, not once per tick; **Esc** closes it without saving, and the field cannot be opened while a save is running, so a second edit cannot undo the first. A bill that had one department keeps it. **Fundamentals** is a normal value and can be combined with the others. The **Department** filter in the sidebar is the same list and applies on **Done** or a click outside (Esc leaves the filter as it was): a bill shows when it has **any** of the departments ticked, so a bill tagged Fiscal and Labor appears under either, and ticking two shows bills that match either. The feed URL carries them as `?department=labor,fiscal`; an old `?department=labor` link or saved view still works, and the same departments in a different order count as the same view. Feed cards show the first two departments and a **+n** chip for the rest, with every name on hover. In the apply-to-package dialog a bill counts as already set only when it has the same departments, and one with a different set is listed as "Currently …" and left alone unless ticked. Nothing downstream needed to change: the column was already a list, no migration is needed, and the experts, flags, My Bills, relevance and position-suggestion code never read the department. Touched: `src/components/feed/DepartmentMultiSelect.tsx` (new), `BillDetailSheet.tsx`, `FeedFilterSidebar.tsx`, `BillCard.tsx`, `TieBarApplyDialog.tsx`, `src/hooks/useBills.ts`, `useMcppPosition.ts`, `useTieBarPackages.ts`, `src/lib/billFeedQuery.ts`, `src/pages/FeedPage.tsx`, `src/data/bills.ts`.
- **Stop a chat answer that is still running (PIP-1415):** While an answer is being written, the send button in the chat box becomes a **Stop** button (square icon, "Stop generating"). It shows as soon as the question is sent and stays until the answer is complete, with web search on or off, and also while a response is being regenerated or a chat opened from a link is answering. Stop ends the request at once: the backend cancels it, so it stops spending model and search calls (the backend logs "Agentic chat cancelled by client"). What had arrived stays on screen with a "Response stopped" note, or just the note if nothing had arrived yet, and the chat is ready for the next message in the same conversation; a new chat that was stopped is listed in History right away. The stopped answer is saved with the conversation, so a reload shows the question with that answer and note under it, not a bare question; the saved text can run a few words past what was on screen when Stop was pressed. Asking the question again adds it as a new turn below. MCL references in a stopped answer are linked, except a cut-off last word. Regenerate keeps a stopped version as its own version, and the note follows that version. A failed request or a lost connection still shows its error, never "stopped". A chat left while it was answering (New Chat, another conversation) still finishes and is saved, and no longer turns off the loading state, and the Stop button, of an answer started after it. Pause and resume, and editing a sent message in place, are not included. Only the main chat has Stop; the welcome screen, the regulation chat dialog and the project document chat keep the spinner. `StandardChatInput` takes an optional `onStop`; `simpleChatStream` takes an optional `signal`. Deploy the API change (PIP-1415 in the API changelog) first: without it Stop still ends the request, but a reloaded chat shows the question with no answer under it. No migration.
- **MCL references in chat now link to the statute, and a wrong link is corrected (PIP-1420):** A statute named in plain text, such as "(MCL 333.2221)", is now a link to that section. In the main chat it opens in the side viewer; in a document chat or the project chat panel it opens the statute page in a new tab, as other links there do. This covers lettered sections, including two letters (MCL 388.1764l, MCL 205.54aa), a section sign or "Section", ranges (MCL 333.2221 to 333.2230, the short form 333.2221–.2230, and a short lettered continuation such as MCL 8.3a to 8.3b) and lists (MCLs 333.2221, 333.2301 and § 333.2305, including a short lettered member such as 400.57e); the link text stays exactly as the agent wrote it. A link labelled with an MCL section that opens some other document (the reported MCL 500.3135 opening McCormick v. Carrier, and MCL 388.1618 sharing the OAG 6888 URL) is repointed to the statute record for that section, including when the link uses this page's host or localhost. A section the corpus does not hold stays plain text and is logged once in the browser console, including an in-app link that pointed at some other document; an external link such as legislature.mi.gov stays. An answer is linked once it finishes (while it streams, the text is shown as written, so a half-typed number never links to the wrong section). A failed lookup still links sections this session already resolved, and leaves the rest as written; the links earlier answers already have stay. Each section is looked up once per session, however many answers or chat bubbles name it. It applies to saved chats as well as new ones, because the fix is made when the answer is displayed. Code and external links such as legislature.mi.gov are left alone. Front end only; no migration. The agent still builds the wrong URL on the web-search path, and `citation_rewrite` in the backend does not check that an MCL link opens the matching statute, so the correction is made at display time.
- **AI suggestion text opens with the suggested position (PIP-1422):** The short explanation under the suggestion badge, the same text in the Assign an Expert email, and the My Bills suggestion tooltip now open with "The suggested position on this bill is Support" (or Oppose, Neutral, or No position). They used to open with "The answer recommends…". The badge, the position value, and any position a person already saved stay as they are. Suggestions already stored are rewritten when they are shown or emailed; they are not generated again. Redeploy `send-expert-request` with the API change. The full agent paragraph is unchanged.
- **Search within a chat (PIP-1419):** A long chat can now be searched for a word or phrase without scrolling. Press **Ctrl+F** (**Cmd+F** on Mac; Ctrl+F on a Mac keeps its usual meaning) while you are in the chat, or click the magnifier next to Share (inside the chat column while the side viewer or highlights drawer is open). Typing highlights every match in the questions and the answers, shows how many there are ("3 of 12"), and scrolls to the first one; **Enter** and **Shift+Enter**, or the arrow buttons, move to the next and previous match, and wrap around at the ends; **Esc** or the X closes the bar and clears the highlights. Matching ignores case, reads any run of spaces or line breaks as one space, finds a phrase even where bold or italic splits it, and never matches the web address behind a link, only the words you can see. A match does not run from one paragraph into the next. Text you cannot see, such as a collapsed section or screen-reader-only text, is not counted until it is shown. With more than 2,000 matches it shows the first 2,000 and says so. Pressing Enter straight after typing searches at once rather than stepping through the previous results. The count updates while a reply is still streaming in (at most four times a second) without moving you off the current match, the search follows the chat when the side viewer opens, and switching to another chat with the bar open starts at that chat's first match. On the welcome screen, and after you click in the side viewer or the history panel, Ctrl/Cmd+F is the browser's as before. Starting a new chat closes the bar and leaves the cursor in the new chat's box. Highlights are painted by the browser (CSS Custom Highlight API) rather than by wrapping text, so the chat is not rewritten, and the search bar keeps its own state so typing does not re-render the answers (a 60-turn chat stays responsive; a keystroke used to cost about 0.7 s when this lived in the page). It needs Chrome or Edge 105+ (or Safari 17.2+, Firefox 140+); in an older browser the count and next/previous work but matches are not coloured. The side viewer's own Search document box is unchanged apart from accessible labels. Front end only; no migration.
- **Bill Tracker no longer freezes on Search all sessions:** Searching across every session (for example `5875`) was cancelled by the database after about 8 seconds, then retried three more times. The list kept spinning, and the next search waited behind those requests. Access is now checked once per request instead of once per bill. A search that still runs long fails once, with a message telling you to try a bill type such as `HB 5875` or turn Search all sessions off, and starting a new search cancels the one already running. Apply `20261029000000_bill_tracker_rls_check_access_once.sql` before this SPA. The one-session feed gets faster from the same change.
- **Flag an expert on a bill for awareness, no response requested (PIP-1397):** The Assign an Expert dialog now asks what you need: **Request their position** (the same as before, and still the default) or **Just make them aware**. A flag emails the expert an FYI with the bill, its status, the plain-English summary, who flagged it and your optional note, and a link to **On my radar**. It has no answer buttons, and it creates no request, token, assignment, position or priority change. Flagging does not touch Position, Priority, Department, Watch or the assigned expert, and removing a flag (the X on the bill) deletes only the flag. Several experts can be flagged on one bill alongside the one assigned expert. Flagging the assigned expert, or one already flagged, is blocked with a plain message ("[Name] is already assigned to this bill, so they already have it."), and assigning an expert who is flagged removes their flag on that bill; the **Assign an expert** box stays on bill detail after an expert is assigned, and from then on the dialog offers only the flag option, so assignment stays one per bill and the same button still reaches the flag. Flags go to roster experts only (@mackinac.org plus the existing test addresses); there is no "send to another email" for a flag. Where it shows: bill detail has an **On their radar** list under the assignment (shown once someone is flagged; it has no button of its own), listing each flagged expert with who flagged, the date and the note (a deactivated expert keeps their name); feed cards get an amber **Flagged: name** chip next to the dark assigned chip; the Expert filter gets **Me** (the roster expert whose email is your login) and an **Assigned / Flagged / Either** choice (URL `expert_role`; `assigned` is the default, so existing links and saved views behave as before). An expert on the roster gets an **On my radar** tab in **My Bills**, next to Assigned to me, listing flagged bills newest first with who flagged each, the note and which are new, and with no waiting or answered state. The **My Bills** nav item shows a count of flags added since the expert last opened that tab. The last-seen point is the newest flag's server time, kept in the browser, so a wrong clock does not matter but the count can differ between devices. The flag is saved before the email is sent; if the email fails, the flag stays and the reason is stored on it (the bill shows "email not delivered"). Anyone with Bill Tracker access can flag, see and remove flags; every flag records who made it. Apply `20261027120000_expert_flags.sql` (table `bill_expert_flags`) before the SPA, then deploy `send-expert-flag`. `send-expert-request` now shares its recipient rules and labels with it (`_shared/expertEmailCommon.ts`) and clears the new assignee's flag, so redeploy it as well. Both dialogs now show the function's own error (for example "already flagged") instead of "Edge Function returned a non-2xx status code". `src/integrations/supabase/types.ts` has the new table added by hand; regenerate it after the migration. Not included: reminder or escalation emails, replies from a flagged expert, department routing (PIP-699), and flagging an address that is not on the roster. Dialog wording is Brian's (Oct 28): the two choices say "Emails them and asks for a position and priority" and "Sends an FYI email. No response needed.", and the flag button reads **Flag for awareness**. Cami reviews it on staging.
- **Copying a chat response no longer leaks internal links (PIP-1399):** The **Copy** button used to put the answer's raw source on the clipboard (`<a href="…">` tags and `##` markdown, no formatting), and copying a selection by hand put app-relative links such as `/regulation/<id>?conversation=<id>&from=chat` into the HTML, so the internal path and conversation ID reached whoever got the paste, and the links were dead outside the app. Both now write two formats: HTML with real hyperlinks (absolute URLs, no conversation ID, no `from=chat`, no styling) and plain text with link labels only, bullets kept. A small arrow next to **Copy** adds **Copy with sources**, which numbers each link `[1]` and lists the full URLs under "Sources" at the end. Applies to the main chat and the project chat; in the project chat the Proposed task and Applied-to notices are no longer copied with the answer. The pasted HTML states its font weight (bold headings and bold text, normal paragraphs), so Gmail should no longer show the whole answer in bold. Numbered lists keep their numbers (including a list that continues after a paragraph), your own highlights and search hits are not pasted as yellow marks, and a link to an uploaded file keeps its name but not its signed, expiring URL. Citation links in an answer and in its References list no longer carry the conversation ID at all, so **Copy link address** and dragging a link are clean too; clicking still opens the document (a References link now opens it in the side panel, like Sources) and the regulation page still offers the way back to the chat. Answers keep their inline citation links after they finish and when a conversation is reopened; before, they were moved into References and the answer text lost them. Links take the address of the page they were copied from, so copied from production they are production links. Other text that leaves the app is unchanged: Share only copies a link to the conversation. Front end only. Checked in Chrome; pasting into Gmail, Google Docs, Word and Outlook, and Safari, still need confirming on the ticket.
- **My Bills: assignments you made and assignments made to you (PIP-1095):** A **My Bills** item in the sidebar lists the bills you assigned to an expert, waiting-on-a-reply first with the longest wait at the top, then the answered ones. **Mine / Everyone** switches to every staffer's assignments, each row naming who assigned it, so Cami and Michael can see what is still outstanding across the team. Each row shows the expert, the assignment date and note, JACK's current suggestion, and either **Waiting n days** or the expert's position, priority and reasoning. A failed assignment email is flagged so a staffer can resend from the bill, and so is an expert's reply link that has expired (links last 30 days), since that expert can no longer answer. An expert whose login email is on the roster also gets **Assigned to me**, the same list from their side with who assigned each bill, and lands on it. Clicking a row opens the bill in the feed. It reads the same assignment rows as the bill page, so an answer from the email link and one from the app look identical, and a bill reassigned or cancelled since drops off. An open page checks for new replies every minute and when you come back to the tab. A failed Assign an Expert email now records Resend's reason (for example "API key is invalid") instead of "[object Object]"; redeploy `send-expert-request` with the SPA. Front end only; no migration. The **On my radar** tab and flag count came later, with PIP-1397. Not included: reminder emails, and a private-bill rule (private/public bills were replaced by personal tags on Oct 15).
- **Historical Attorney General letters (PIP-1258):** A letter or book from 1838–1962 shows as historical, with its book file and PDF pages. When the exact day was not read, the page says "Year of the book" and the subtitle leaves that year off. Chat shows the bound-report note when a cited source is historical, and the michigan.gov note when it is a current opinion. An answer that cites both shows both notes. Ship with the backend change that writes `is_historical`.
- **Court Opinion badge (PIP-912):** Library → Recently Viewed labels `Michigan Court Opinions` as Court Opinion. Ship with the backend that serves those documents. The table is `20261021140000_court_opinions.sql`, already applied in production.
- **Fiscal analysis rows in chat Sources (PIP-1378):** A House or Senate Fiscal Agency source whose id is a UUID now opens `/regulation/{id}`, the same way a Library document does. Snippets no longer show the `**` marks left in older saved conversations. The list stays collapsed. Titles and duplicate rows on conversations already saved are unchanged; the titles themselves come from the API change in the paired backend PR. Ship the two together.
- **Senate analyses no longer show "/2526" in the middle of a sentence (PIP-1380):** The Senate Fiscal Agency page footer lists every bill of a package ("sb357/358/2526", "sb731-732/2526", "sb512&513/0304", "sb176/330/364/2324", "sb180etal./0102", "sb747etc./9798", "hb4102(s-1)/1516", "sb554,729-731/9798", and with the chamber repeated: "sb21&hb4524/9798", "sb966/hb5806/5807/2526"), and only the first bill and its slash were being removed, so SB 357's 11/7/25 Fiscal Impact read "…differing magnitudes /2526 at rates…", SB 731 showed "sb731-732/2526" inside a sentence, and SB 21 (1997-98) kept "sb21&" in front of its title. The whole footer now goes, including one that lost its "sb"/"hb" in extraction ("Page 2 of 8 878/2526", "…/sfa 559,561&912/2526"). Rendering happens when the analysis is opened, so nothing is re-saved: about 3,494 of 19,495 stored Senate analyses read differently now, and the 15,993 House analyses are unchanged.
- **Bill labels are colored by category (PIP-1382):** A label such as "Environmental protection: sewage" is now colored by the words before the colon, so every "Environmental protection: ..." label shares one color. Before, the color came from the whole label text, so two Environmental protection labels on one bill could be amber and green, and the Cities, Villages, Townships and Counties "ordinances" labels came out purple, amber, purple and emerald. Related categories share a color on purpose: Education is orange, every tax category is red, Energy and Public utilities are yellow, Environment and natural resources are green, Health and human services are blue, Local government (Cities, Villages, Townships, Counties) is indigo, Crime and the courts are pink, Labor and occupations are purple, Business and commerce are lime, Transportation is cyan, Elections and the legislature are teal, Appropriations are fuchsia, and State government is slate. About 87% of labels in production land in one of those 13 groups. The rest (one-off and legacy categories) get an outlined grey pill with no fill, so they read differently from State government's filled slate. The left edge of a bill card follows its first label. Pill text is at least 5.9:1 on its background (WCAG AA asks for 4.5:1). This is a proposal for Michael and Cami to react to: moving a category or changing a color is a one-line edit.
- **Set Priority from the bill list (PIP-1317):** Each Bill Tracker card has a **Priority** dropdown next to **Position** (High, Medium, Low, Unimportant, and **Clear priority** once one is set), so priority no longer needs the bill opened (Michael, FB-10). It saves the same way as bill detail: the same row, who set it and when, the same permissions, and on a tie-barred bill the same **Apply to all n bills in this package** choice. Bill detail and the **High priority** count show the change straight away. The card keeps its place: the list is not reloaded, and both dropdowns have one fixed width so a new value does not rewrap the title. With a Priority filter on, a card changed to another priority stays until the next refresh, the same as Position today. On a wide card the two sit side by side; on a narrow one (phones and smaller windows) Priority sits under Position. Re-picking a bill's current value, on the card or in bill detail, no longer resaves that bill (which only restamped who set it and when); on a tie-barred bill it still opens the package choice, so a value can be copied to the rest of the package. The current value is ticked in both menus, and Position and Priority on a card are both disabled while either saves. The priority text after the sponsor is gone, since the dropdown shows it. Front end only; no migration. Builds on PIP-1316 (PR #173).
- **Tie-barred bill packages on the Bill Tracker (PIP-1316):** Bills that are tie-barred (they only take effect together) now show as one package. Feed cards get a **Tie-barred (n)** badge, n being the whole package (the same count bill detail and the apply dialog use); a click lists the other bills as links. Bill detail has a **Package** row with every bill's status and position and **previous / next** through the package, e.g. HB 6061-6065. The Package line, the count and previous / next always show; a list with more than four other bills (HB 5016 has 15) collapses behind **Show all n bills**, opened the same way as **Show full official title**, so it does not push the rest of the bill down. Setting a position, priority or department on a tie-barred bill opens **Apply to all n bills in this package** (on by default): bills not set yet are ticked, a bill already set to something different is listed with its current value and only changes if you tick it, and each saved bill records who set it. When any bill already differs, the checkbox reads **Apply to the bills that are not set yet. Tick a bill below to replace its current value.** instead of claiming all n. Packages come from the "TIE BAR WITH" clause in the title, read both ways, so HB 4033 joins HB 4034's package even though only HB 4034 names it (451 packages in 2025-2026; zero-padded numbers such as "SB 0012" are matched). Front end only, no migration; the local seed adds the HB 6061-6065 package, the six-bill HB 5016-5021 package (collapsed list) and a one-way pair for testing. AI suggestions are unchanged (PIP-1303).
- **Bill Tracker search matches every word (PIP-1375):** Searching `licensing occupations` no longer looks for that exact phrase, which returned no bills. Each word must appear, in any order, in the bill number, title, description, or sponsor. `licensing` by itself is unchanged. `SB 40` and `R. Miller` still use the exact-number and sponsor-initial search.
- **My Feedback opens on the newest item (PIP-1321):** **My Feedback** now lists the most recently created item first. It was ordered by vote count with no tie-break, so with few or no votes the list fell back to database order and the newest items sat at the bottom (Michael, FB-45, filed about 40 items in two days). The order follows when an item was created, so editing a title or changing its status does not move it, and the list no longer reshuffles when someone votes. The status filters and search keep that order. **All Feedback** is unchanged and still ranks by votes. Also on the Feedback page: search ignores spaces before or after the text (a trailing space used to hide every match), and My Feedback waits for the signed-in user instead of briefly listing everyone's items while sign-in loads. Front end only; no migration.
- **Close all document tabs at once (PIP-828):** The tab bar above the document viewer in Chat (and the Library) gets a **Close all** button once two or more tabs are open. One click closes every tab and the side panel collapses back to the single chat screen. With one tab open the button is hidden, since that tab's own X does the same. It sits outside the scrolling tab strip, so it stays reachable when many tabs overflow, and it shows a focus ring for keyboard users. Fixes on the way: when the panel opens or closes, the chat now jumps straight back to where you were instead of scrolling visibly up from the top, and the scroll-to-bottom button keeps working afterwards (it stopped updating until a reload). A restored chat reopens on the tab that was active, not the last one. Closing tabs one after another, or **New chat** with tabs open, no longer leaves the active tab pointing at a closed one. Front end only; no migration. The Projects page tab bar is separate and unchanged.
- **Bill Tracker keeps your filters, and saved views (PIP-1315):** Leaving the Bill Tracker for Chat or Projects and coming back now restores the filters, sort and search you had, also after a refresh, on another device, or after logging out and back in, because they are saved per user. A link that names a filter (a shared link, Backfill's **Back to feed**) opens exactly as written and does not replace what is saved; only a change you make on that visit does. **Saved views** above the bill list saves the current filters and sort under a name, reopens them in one click, renames or deletes them (with a confirmation), and stars one as the default. **Clear All Filters** and the toolbar **Clear** go back to the starred view; without one they clear as before. The default view also applies the first time a user opens the feed; after that, the last filters win. Views and saved filters are private to each user. If the saved filters cannot be read, nothing is restored rather than guessing. Migration `20261019100000_bill_feed_views.sql` (tables `bill_feed_state` and `bill_feed_views`, owner-only RLS) is already applied on prod. Regenerate `src/integrations/supabase/types.ts`, since its two new table blocks were added by hand before the migration existed.
- **One more Ask an Expert test address:** `i.saudshakeel@gmail.com` can be assigned a bill, along with the existing test addresses `hassan@boostpanda.ai` and `brian@pipeline.app`. Any `@mackinac.org` address is unchanged. Apply `20261016210000_expert_email_extra_test_address.sql` before the SPA and before redeploying `send-expert-request`.
- **Definitions key for positions, priorities, Watching and Out of scope (PIP-1327):** An info icon next to **MCPP Position** and **Priority** on bill detail, and next to the **Position** and **Priority** filters in the feed, opens the definitions on hover or click (click keeps it open; Escape or a click outside closes it). The Position key ends with Watching, so the eye toggle is findable; the eye toggle (native tooltip), the **Watch** filter (info icon) and the Watch chip on feed cards also explain Watching. The expert response page shows each definition under its position and priority choice, and the Assign an Expert email lists the four positions under the answer buttons. Bills at the relevance exclusion floor show **Out of scope** with no percentage on feed cards, bill detail and the backfill list (replacing PIP-1086's `1% · Out of scope`); hovering or clicking the badge shows what it means and the bill's topics. The bill detail line "Out of scope — every assigned topic is on Mackinac's always-exclude list: …" stays. Unimportant's definition is a placeholder ("Unimportant") until Cami's wording is posted on PIP-1352.
- **Skipped Committee warning on the status timeline (PIP-883):** The Status tab shows a warning when any history row has `skipped_committee`, and marks those lines. The feed card is unchanged. Filters has a Skipped committee checkbox under Watch that lists only those bills. Apply `20261016220000_bill_skipped_committee.sql` and run the backend backfill before the warning or the filter can match. Ship with the backend that writes the flag.
- **Assign an Expert email: note first, and JACK's suggested position (PIP-1354):** The assigner's note is now the first block of the email, above the bill summary, labelled **Note from {first name}** and keeping its line breaks. When the bill has an active AI position suggestion, the email shows it in the same block, under the note after a thin divider: the position (Support / Oppose / Neutral / No position), the same short basis the bill page shows (two sentences, or the first one when two are long, without `[1]` citation markers; the start of the rationale when there is no basis), and the line "AI generated position". With only a note or only a suggestion, the block holds just that part; with neither, there is no block. When the bill has no suggestion yet, **Send request** (and **Resend email**) first asks JACK to generate one, so the email carries it; the dialog says "Getting JACK's suggested position, then sending. This can take a minute." while it waits. If generation fails or takes over two minutes, the email goes without a suggestion. **Resend** from the bill card now keeps the stored note (it used to drop it) and names whoever made the request as the assigner and the note's author, even when someone else presses Resend; when that person's profile is gone, the note is labelled just **Note**. An email with no note and no suggestion is unchanged.
- **Search all sessions on the Bill Tracker (PIP-1247):** A switch under Search, off by default, runs the current query across every session instead of the selected cycle. Cards then show the session next to the bill number. The cycle dropdown is disabled while the switch is on, and Clear All Filters turns it off. A bare bill number is paged, not capped at 16, so matches past the first session still appear. A keyword such as "insurance" across every session took 3.3s for the first page (3,889 matches) versus 427ms on the current session; an exact bill number stayed under 300ms. A trigram index is the follow-up if that keyword wait is too slow.
- **Check for new bills (PIP-1128):** The Bill Tracker header has an outline **Check for new bills** button and a **Runs** link to `/feed/sync`. The button always checks the 2025–2026 session. A quiet line under the title appears while that manual check is queued or running, and for 60 minutes after it finishes or fails. Scheduled syncs do not change the header. The runs page lists the latest 50 current-session scans; a row expands to the bills that scan found. The button stays on Checking bills… as soon as the POST returns, because that manual run is written into the runs cache before the click unlocks. A scheduled run that blocked the click stays on the notice and is not added to the manual list. Ship with the backend `POST /bills/sync` change. Apply `20261015210000_bill_scrape_run_on_demand.sql` before that API is deployed. The SPA does not read `bill_scrape_runs` directly, so generated Supabase types can wait until the migration is applied.
- **Personal tags replace Public/Private on the Bill Tracker (PIP-1127):** The Visibility control, feed badges, sidebar filter, and the private-bill alert email are gone. On a bill, a small **+ Add tag** button opens the field; Enter saves the tag (reused from that person's saved names) and the field closes. Tags are square chips. The feed filters by one tag; those tags stay private to them. Bills that were Private get a note, "Position kept private", when `20261015190000_personal_bill_tags.sql` is applied. Apply that migration only after this SPA is deployed, then undeploy `send-private-visibility-alert`. Position, priority, department, watch, and the other filters are unchanged.
- **Bill text reads as paragraphs in the chat side viewer (PIP-1353):** A bill opened from a chat citation, or on its `/regulation/{id}` page, showed every source line and every amendment fragment as its own paragraph ("training, / whenever / if / possible,"). Paragraphs now come from the bill page's HTML: each paragraph and subsection ((a), (h), (1), Sec. 57g) starts its own line, the three-line bill title reads as one, a paragraph cut by a page break is joined back, margin line numbers are gone, struck text shows as ~~struck~~ and new text in **bold** (as the legislature marks amendments), and fee tables render as tables. **Search document** still finds and highlights text, including struck words. Render-time only; the chat corpus is unchanged.
- **Chat side viewer bill text looks like the Full text tab (PIP-1353 follow-up):** Bill text in the chat side viewer and on `/regulation/{id}` now uses the Bill Tracker **Full text** layout: Courier, lines close together with each paragraph's first line indented, centered bold headings ("SUBSTITUTE FOR", "HOUSE BILL NO. 4001", "THE PEOPLE OF THE STATE OF MICHIGAN ENACT:"), and the bill title on its source lines. "Sec. 4." is no longer bolded, since the page does not bold it. Bills from 2017-2024 get the same layout, and their struck and new text is now marked too. Older bills keep each paragraph separate. **Search document** now highlights the current match and **next**/**previous** scroll to it, in every document that uses this viewer (the current match was never shown and the arrows did not move to it). A phrase running across two title lines no longer matches, the same as across any two paragraphs. A saved highlight on text now shown in capitals ("substitute for House BILL NO. 4001") still shows. The header shows the status label from the Bill Tracker chip ("Passed Senate", "In Committee") instead of `passed_senate`.
- **Short titles also cut before "Repeals" (PIP-1309 follow-up):** A title like HB 6224's "…tax act; repeal. Repeals 2025 PA 23 (MCL 205.901 - 205.913)." now shows "…tax act; repeal" on the feed card, the backfill row and the bill detail header (35 current-session bills). **Show full official title** still opens the whole title, with the repealed acts and any tie bar. A title that starts with "Repeals" is shown whole. Ship with the backend change so the summary prompt uses the same cut.
- **Fiscal analyses drop every page header and file code (PIP-1310 follow-up):** The House page header ("House Fiscal Agency HB 5356 (H-4) as adopted Page 3 of 5") was only removed when it ended in passed, enacted, reported, introduced, or enrolled. Headers ending "as referred from Health Policy", "as adopted", "(proposed H-3 substitute)", or with no stage at all stayed in the middle of sentences, and "from House committee" was left behind after "as reported". The footnote above such a header also stayed inline. The header is now read up to the page stamp that ends it, so all of these come out and their footnotes move to **Footnotes**. Senate file codes ("S1112\s824sa.", "floor\hb5807"), the older "Analysis available @ …michiganlegislature.org Page 1 of 3 Pages" letterhead, and "Mitchell Bean, Director" no longer show as text or in the title. Applies to the Analyses tab, the HFA/SFA citation page and chat side viewer, and analysis titles (51 of 2,751 checked titles lose a stray file-code number or gain a title they lacked).
- **"Unimportant" is a fourth priority (PIP-1352):** Bill detail, the feed Priority filter, and the `/expert-response` page offer **Unimportant** below Low, so bills with no impact can be told apart from meaningful but low-priority ones. Default feed views still show these bills; the filter only narrows. Setting it never changes Position or Watch. Bill detail also gets **Clear priority**, so a wrong pick can go back to unset (never triaged), which stays distinct from Low and Unimportant. The expert answer chip reads **Priority: <value>** in an outlined style so it is not mistaken for a second stance. The word is pending Cami's confirmation; do not ship to production until it is confirmed.
- **"Not enough data" bills now sort after scored bills (PIP-1323 fix):** The relevance sorts ordered by `bill_relevance_scores(not_enough_data)` without selecting that column in the embed, so PostgREST answered 42703 and the feed quietly fell back to ordering by score alone. The feed and the backfill page now select the column when sorting by relevance. No migration; `20261013090000_bill_relevance_not_enough_data.sql` is already applied on prod.
- **Bill detail header shows the short title (PIP-1309):** The header, feed card, and backfill row show the subject part of the title, cut before "Amends", "Creates", or "TIE BAR WITH". A **Show full official title** line under the header opens the full official title, so the section list and tie-bar text stay available. Titles with no marker are unchanged. Ship with the backend summary prompt change.
- **Bill Documents lists HFA/SFA analyses (PIP-1275):** The Documents tab includes House and Senate Fiscal Agency rows (badge **Fiscal analysis**) after the bill versions. View text opens the existing Analyses tab on that file. Analyses stays. The same PDF is not listed twice.
- **Fiscal analysis citation page (PIP-1275):** Opening an HFA/SFA citation (`/regulation/{id}` and the chat right-hand viewer) renders a staff-analysis memo — disclaimer, agency/stage/date, bills and Public Acts, official PDF, and sectioned body (Summary, Content, Rationale, Arguments, Fiscal Impact). The PDF extract is still one run-on string in Mongo; `formatFiscalAnalysis.ts` strips page letterhead and turns the known headers into markdown. Same formatter is used on the Bill Tracker Analyses tab.
- **Fiscal analysis citation badge (PIP-1275):** Chat/Library recently-viewed chips label `Michigan House and Senate Fiscal Agency Analyses` as Fiscal analysis. Ship with the backend corpus ingest.
- **Bill detail Analyses tab (PIP-1275):** Enacted-bill House and Senate Fiscal Agency analyses from `fiscal_agency_analyses`. List, extracted text, and the official PDF link. Missing tables render empty. Migration `20261002160000_fiscal_agency_analyses.sql` is already on prod.
- **Bill Tracker for external emails:** `@mackinac.org` logins still open Feed automatically, and that switch stays on. An admin can turn Bill Tracker on or off for any other email. The invite dialog can grant it when the address is not `@mackinac.org`. Migrations `20260930170000_bill_tracker_operator_allowlist.sql` and `20260930180000_bill_tracker_external_role.sql`. Redeploy `send-expert-request` and `send-private-visibility-alert` with this SPA, and ship with the backend that honors the `bill_tracker` role on `/bills/*`.
- **Bill Tracker is open to any `@mackinac.org` login (PIP-1244):** Feed, backfill, and the nav follow the account email. The Members switch shows Included or External and cannot grant or revoke access. The invite checkbox is gone. `/expert-response` stays public. Apply `20260930100000_open_bill_tracker_to_mackinac_org.sql` and redeploy `send-expert-request` and `send-private-visibility-alert` before this SPA. Ship with the backend that checks the same email on `/bills/*`.
- **Chat shows one answer after the agent's self-check (PIP-1242):** On the agentic stream's `answer_reset` frame, send, auto-send, and regenerate clear the streamed draft, and the `final` frame now replaces the streamed text, so a retried answer is no longer stitched onto the first draft. Classic chat never sends `answer_reset` and looks the same. `src/lib/api.ts` (`options.onAnswerReset`), `src/pages/ChatPage.tsx`. Ship with the backend change that emits the frame; older backends are unaffected.
- **Bill Tracker access (PIP-1126):** Feed is limited to Admins and Members granted `bill_tracker`. Settings can grant/revoke and copy a user list. `/expert-response` stays public. Railway `/bills/*` now sends a Supabase Bearer token.
- **Bills scrape-run table (PIP-1106, not applied):** Migration `20260918010000_bill_scrape_runs.sql` records each list-scan sync. Service-role writes only; the SPA does not read it. Apply before the backend `--push-supabase` sync job is turned on.
- **Ask-an-Expert position labels match bill detail:** The expert email CTAs and `/expert-response` buttons use Support / Oppose / Neutral / **No position** — the same four labels as the bill detail dropdown. Stored slugs are unchanged.
- **Ask-an-Expert priority matches bill detail:** `/expert-response` priority is High / Medium / Low only — the same three values as the bill detail dropdown. The extra **None** option is gone; the expert must pick one of those three.
- **Ask an expert on the Bill Tracker (PIP-1074):** Staffers can send a bill to one expert from under the AI suggestion. The expert answers on a no-login page (position, priority, optional reasoning). The answer sits next to the AI suggestion; it does not write the official MCPP position. Anyone can add/edit/deactivate experts (first name, last name, email). The feed card shows the assigned expert; the sidebar filters by expert.
- **Library AI summaries survive a refresh:** Opening a Library document loads the cached summary via `GET /summary/{doc_id}` instead of keeping it only in memory. Generate still POSTs; Regenerate still sends `force_regenerate=true`.
- **Library AI Summary generate/regenerate (PIP-1117):** Generate uses cached `POST /summary/{doc_id}`; Regenerate sends `force_regenerate=true`. Failures show the API message on the Summary tab instead of looking like “not generated yet.”
- **Bill Tracker Summary tab generates a direction-of-effect summary (PIP-1087):** Opening a bill no longer reprints the legislature digest under a fake “AI Summary” badge, and the scraped “Legislature analysis” block is gone. The tab POSTs `/bills/{id}/summary`, which writes a plain-English summary from stored bill HTML. Header duplicate of the digest is removed; feed cards still show the official description (renamed `officialDescription` so it cannot be relabeled AI). Empty AI Suggestion copy is “No suggestion generated yet.”
- **Bill Feed never hides topic-excluded bills (PIP-1086):** The default feed and stat tiles no longer filter on `relevance_excluded`. Floored bills show **Out of scope**, with the triggering topics, instead of disappearing or reading as a normal low score. Bill detail states the reason.

### Technical details
- Search all sessions freeze: migration `supabase/migrations/20261029000000_bill_tracker_rls_check_access_once.sql` rewrites the 40 `can_access_bill_tracker(auth.uid())` policies to `(select public.can_access_bill_tracker((select auth.uid())))`, so Postgres plans the check once per query. The two `bill_expert_flags` policies are altered only when that table exists (`20261027120000_expert_flags.sql` is already on production). `useBills` passes the React Query `signal` into `.abortSignal()`, retries a non-timeout failure once and does not retry `57014`, and `FeedPage` hides the previous list when the load fails. Measured on production before the change: the one-session feed query was 318 ms with the per-row check and 24 ms with the once-per-query check; all 81,597 bills finished in 672 ms with the once-per-query check.
- PIP-1382: `src/data/labelColors.ts` holds the category-to-color map (`LABEL_COLOR_FAMILIES`: a color, a name and a list of lower-case categories each), the 13 pill swatches, and one outlined `TAIL_SWATCH` for the long tail. `labelCategory()` reads the text before the first colon, lower-cased, ignoring a trailing colon, extra spaces, trailing commas and curly apostrophes, so "Congress:" and "Congress" match. `labelBadgeClass()` and `labelBorderClass()` replace `impactAreaBadgeClass()` and `impactAreaBorderClass()` in `src/data/bills.ts`; `BillCard.tsx` and `BillDetailSheet.tsx` call them. Tailwind needs whole class names in the source, so each color is written out in `SWATCHES`. Hues were picked from how often families share a bill in production, keeping the four colors people asked for fixed. `src/data/labelColors.test.ts` (run with `node --test`) covers the screenshot bill, normalization, the 20 most common categories, one family per category, State government vs the tail, and WCAG AA contrast of every pill against Tailwind's own colors on the card and on its hover background.
- PIP-1375: `keywordSearchFilter` in `src/lib/billSearch.ts`. `useBills` passes it to `.or()` for keyword searches. One word stays a single five-column `ILIKE` group. Several words become `and(or(...), or(...))`. Bill-number and sponsor-initial branches are unchanged. No migration.
- Ask an Expert test address: `EXPERT_EMAIL_EXCEPTIONS` in `src/data/bills.ts` and `supabase/functions/send-expert-request/index.ts`, and migration `supabase/migrations/20261016210000_expert_email_extra_test_address.sql`. The migration replaces `bill_experts_email_domain_check` and `bill_expert_requests_email_domain_check` with the same rule plus `i.saudshakeel@gmail.com`. No rows change.
- PIP-1327: all copy is in `supabase/functions/_shared/billDefinitions.ts` (no imports, so the edge runtime loads it in place); the SPA re-exports it from `src/data/billDefinitions.ts`. Terms use the app's labels ("No position", not the ticket's "No Position"), so the key matches the buttons beside it. `src/components/feed/DefinitionsHelp.tsx` has `HelpPopover` (Radix Popover opened on mouse hover or on click/tap, which pins it; focus never moves in or back to the trigger, so a hover never steals focus from a note being typed. Inside the clickable feed card its clicks are marked handled with `preventDefault`, which `BillCard` skips, rather than stopped, so a backfill row still becomes active; only Enter and Space are stopped, so the backfill page's other keyboard shortcuts still work) and the Position, Priority, Watching and Out of scope helpers. `RelevanceBadge` renders `OutOfScopeBadge` for `isExcluded`, so every surface that uses it (feed card, bill detail, backfill row) drops the percentage. The eye toggle keeps a native `title` rather than a Radix tooltip, because the sheet autofocuses that button on open and a focus-opened tooltip would pop up each time. The Watch filter's helper sits outside its `<label>` so clicking it does not toggle the filter. `ExpertRequestEmail.tsx` adds `positionKey()`, one table row per position with cell padding (Outlook keeps it), inset 8px to line up with the buttons. Unimportant's line in `PRIORITY_DEFINITIONS` is a placeholder, marked in the file; swap in Cami's wording from PIP-1352 when it is posted.
- PIP-883: `FeedFilterSidebar` checkbox under Watch; `FeedPage` `?skipped_committee=1`; `useBills` inner-joins `bill_status_history` on `skipped_committee = true` and embeds one matching history id.
- PIP-1354: `send-expert-request` reads the bill's active `ai_position_suggestions` row (newest with `superseded_by is null`, the same row the bill page shows; a failed read leaves the block out) and shortens `basis_summary` with `shortSuggestionText` in `supabase/functions/_shared/aiSuggestionText.ts` (strips `[1]`, `[1, 3]`, `[2-3]` of one or two digits, so "[2019]" stays; no sentence break after "U.S." or "Rec."). When `basis_summary` is empty it shortens `rationale` instead, without the backend's "Note: generated without full bill text" line; a "No position" row with neither gets the bill page's default text. On a resend without a note it uses `bill_expert_requests.note` and the `requested_by` profile's name for both the assigner line and the note label. A resend that carries a new note also sets `requested_by` to the sender, so the note and its author stay together (also on the expert landing page, which shows the requester). The email's database reads run in parallel. JACK's bill page shows the basis only, not the rationale or citations, so the email does not promise them. `ExpertRequestEmail.tsx` renders the note and the suggestion together in one one-cell table at the top (`bgcolor` and cell borders, which Outlook renders reliably; with both a note and a suggestion they sit in two rows of a nested table, split by the second cell's top border, since Outlook drops padding on divs), with the bill card's 10px corners (square in Outlook); the prop `assignerFirstName` is replaced by `noteAuthorFirstName` and `aiSuggestion`. Position values are the live set (`support`, `oppose`, `neutral`, `no_position`), not the `watching` / `no_position_found` the ticket lists. The position buttons, where PIP-1327 adds its definitions key, are unchanged. In the SPA, `useSendExpertRequest` (Assign dialog and Resend) first calls `POST /bills/{id}/position-suggestion` without `force`: the backend returns the stored suggestion at once and only generates when there is none, saving it as the active row that `send-expert-request` then reads. The wait is capped at 120 s; a failure or timeout is logged and the send goes ahead without a suggestion (a late result is still saved for the bill page). The new suggestion is written to the bill page's query cache, so the AI Suggestion panel shows it without a refresh.
- PIP-1247: `?all_sessions=1` in `FeedPage.tsx` and `FeedFilterSidebar.tsx`. `useBills` skips `.eq("legislative_cycle")` only when that flag is set. Bare bill numbers are paged with `.range()`, not capped at 16 (`src/lib/billNumberPage.ts`). `BillCard` shows `formatCycleLabel(bill.legislativeCycle)` when `showSession` is set.
- PIP-1128: `src/components/feed/FeedHeader.tsx`, `src/components/feed/BillSyncControls.tsx`, `src/pages/BillSyncRunsPage.tsx` (`/feed/sync`), `src/hooks/useBillSync.ts`, `src/lib/billSyncFormat.ts`, `src/lib/api.ts` (`startBillSync`, `listBillSyncRuns`). Migration `supabase/migrations/20261015210000_bill_scrape_run_on_demand.sql` (not applied; do not hand-edit `src/integrations/supabase/types.ts`). `useStartBillSync` seeds `["bill-sync-runs", 1, "manual"]` from a manual POST response. Also `supabase/migrations/20261016170000_one_active_bill_scrape_run.sql` (not applied).
- PIP-1127: migration `supabase/migrations/20261015190000_personal_bill_tags.sql` (notes for `is_published = false`, then drop `is_published`, `previous_is_published`, and `mcpp_positions_track_previous_visibility`; tables `bill_user_tags` and `bill_user_tag_bills` with owner-only RLS). SPA: `BillUserTags.tsx`, `useBillUserTags.ts`, feed `?tag=`, `is_published` removed from bill selects. Deleted `send-private-visibility-alert` and `PrivateVisibilityAlertEmail.tsx`.
- PIP-1353: `billHtmlBlocks` in `src/utils/billTextHtml.ts` reads `raw_data.html_content` with `DOMParser` into paragraph and table blocks (one per `<p>`; `BillTitle*` merged; `*partialparagraph` joined to the previous paragraph; `LineNumbering` dropped; one space between words across tags; `colspan` cells keep their columns; `FormattedStrike`/`<s>`/`<del>` and `FormattedNew` kept as marks). `formatBillBody` in `src/utils/formatBillDocument.ts` turns them into markdown, only when `hasReadableBillText` passes (as on the Full text tab); `documentFormatter` uses it for bill documents. Marked text is written as a link to `#~-` (struck) or `#~+` (new), and `ContentParser` renders those two as `<del>`/`<strong>` with search highlighting; `~~`/`**` cannot mark punctuation that touches a word, and 805 of the sampled marks are punctuation only. Every other link renders as before. Without HTML, `formatBillText` joins the plain-text lines into paragraphs at subsection and section markers and drops only counting runs of line numbers. `src/utils/markdownEscape.ts` is the shared escape helper for bill text and AG opinions (AG output unchanged). Checked against 600 current-session bill documents: rendered text matches the page text character for character in all 600, with no leftover markup or double spaces.
- PIP-1353 follow-up: `billHtmlBlocks` gives each paragraph a `layout`: `heading` (centered, bold), `centered`, `indent` (first line), or unset for a flush-left line that continues the paragraph above. `GET /documents/{uuid}` sends only the page body, so the page stylesheet never reaches the viewer. Layout comes from the legislature's Word template classes instead (`HEADING_CLASS`, `CENTERED_CLASS`, `FLUSH_CLASS`, `UPPERCASE_CLASS` in `src/utils/billTextHtml.ts`): the current template, checked against the stylesheets of 1,500 current-session bills where each class is styled the same in every bill, and the `mibill*` template of 2017-2024 (`mibillstrike`/`mibillnew` mark struck and new text there). Only the title's second and third lines and signature lines join the paragraph above; any other paragraph, including every class not listed (2003-2016 `MsoNormal` pages, resolutions, `<pre>` pages), starts its own, indented, so a missing class never merges paragraphs. Inline `style` overrides the class, and the class overrides the `align` attribute, as in the browser. A centered `h1`-`h6`, or a centered paragraph whose words are all `<b>`/`<strong>`/inline bold, is a bold heading. The page is still parsed in the app and never rendered, as before. `applyDocumentHighlights` falls back to a case-insensitive match (same length only) when the exact one fails, so highlights saved on text now uppercased still attach; highlights that matched before are unchanged. `ContentParser` renumbers its search marks in document order after render (React numbered them in render order: a paragraph's own text before its bold or struck children), reports the count of marks shown instead of matches in the markdown source, and scrolls within its own content. `BillTitle*` lines are no longer merged. `billBlocksToMarkdown` writes headings as h4/h5 and joins a flush line to the paragraph above with a hard break. `.prose.bill-text` in `src/index.css` sets Courier, line-height 1.5, no paragraph gap and a 3em first-line indent. The indent is CSS, not leading spaces, because `applyDocumentHighlights` measures whitespace per text node and leading spaces shifted saved highlights. `billStatusLabel` maps the raw status with `statusLabel` (`src/data/bills.ts`) for the viewer header and `BillTextFormatter`. Checked in the local app: HB 4001, HB 4548 (2023, `mibill*`), HB 4045 (2011), HB 5619 (1998, `<pre>`), SR 33 (2025 resolution) and 2026 PA 9 on `/regulation/{id}`, and SB 1189 opened from a chat citation in the side viewer ((h)–(k) each on their own line, "training, ~~whenever~~ **if** possible," inline). **Search document** counts equal the marks shown, marks are numbered in document order, and next/previous move the current match and scroll to it. Saved highlights across struck text, a paragraph break, the title lines and uppercased headings land on the selected text. The HB 4001 Analyses tab renders as before. Known, not changed here: 2003-2016 pages store one printed line per paragraph, and pre-2003 pages are one `<pre>` block with margin line numbers, so both still read line by line, as on `staging`.
- PIP-1310 follow-up: `RUNNING_HEADER_RE` in `src/utils/fiscalAnalysisLayout.ts` matches a header up to the "Page N of M" after it (99.7% of headers), a header ending in a date, or a bill list plus a stage (now also adopted, referred, discharged, re-reported, and "by/from (House) committee"). `stripLetterhead` in `src/utils/formatFiscalAnalysis.ts` removes the header before the page stamp, since a header with no stage is only found by that stamp. Checked against 2,751 production analyses: headers left in the text 394 → 0, footnotes moved 375 → 434, every removed fragment reviewed as a header, file code, or letterhead.
- PIP-1380: `PAGE_FOOTER_PATTERNS` in `src/utils/fiscalAnalysisLayout.ts` (`BARE_BILL_FOOTER_RE`, `PAGE_STAMP_RE`, `BILL_FOOTER_RE`, in that order) replaces the page stamp and single `sb\d+/\d{2,4}` pattern in `LETTERHEAD_PATTERNS` (`src/utils/formatFiscalAnalysis.ts`). `BILL_FOOTER_RE` takes bill numbers joined by `/`, `&`, `-` or `,`, where a later bill may repeat its chamber ("sb21&hb4524/9798"), with `(S-1)` marks and "et al." or "etc.", only when they end in a session pair with an odd start year ("2526"); a single bill keeps any 2-4 digit year as before. `BARE_BILL_FOOTER_RE` takes the same run (joined by `/`, `&`, `-`, `,` or a space) without its "sb"/"hb", only straight after "Page N of M (Pages)" or `senate.michigan.gov/sfa`, and only with a session pair, so a date opening the next page stays. Neither takes a match followed by a further `/digit`, so "SB 1-10/12/2025" and "HB 5/12/2025" stay as text. Tests in `src/utils/fiscalAnalysisLayout.test.ts` run the shared list.
- PIP-1352: `BillPriority` and `PRIORITY_OPTIONS` in `src/data/bills.ts` gain `unimportant`; the dropdown, feed filter, `?priority=` URL param, and expert page all read that list. `priorityLabel()` gives every SPA label from that list (feed card, expert chip); the expert email keeps its own copy (`PRIORITY_LABELS` in `send-expert-request`). `PRIORITY_UNSET` is the clear option's sentinel (writes NULL). `useUpsertMcppPosition` refetches the stat tiles after a priority or position save (Clear priority on a High bill used to leave the High priority tile stale until reload or 60 s), and shows a priority-specific toast when `mcpp_positions_priority_check` rejects a value instead of blaming Position. `submit-expert-response` accepts `unimportant`. Quorum's 2,937 Unimportant records stay in `quorum_position_history` (`label_tier = 'unimportant'`, training history), so there is no data to remap. The High priority tile counts `high` only.
- PIP-1323 fix: `src/hooks/useBills.ts` (`buildBillsQuery` adds `not_enough_data` to the relevance embed when `notEnoughDataLast` and a relevance sort are set; the 42703 fallback is unchanged).
- Short titles (PIP-1309): `trimFeedCardTitle` in `src/data/bills.ts` (mirrors backend `subject_title`) (`Creates` and `Repeals` match case-sensitively so a lowercase "creates" or "; repeal" in the subject is kept), `BillDetailSheet.tsx`, `BackfillRow.tsx`. Emails still send the full title.
- Analyses tab (PIP-1275): `BillAnalysesPanel.tsx`, `useBillDetail.ts`, `BillDetailSheet.tsx`; types in `src/integrations/supabase/types.ts`; migration `20261002160000_fiscal_agency_analyses.sql`. Documents tab lists the same rows with `fiscalAnalysisRowLabel` / a Fiscal analysis badge; View text selects that id and opens Analyses.
- Bill Tracker access (PIP-1244): migration `20260930100000_open_bill_tracker_to_mackinac_org.sql`; `src/lib/roles.ts`; `ProtectedRoute` `requireBillTracker`; Settings column is display-only; edge functions `send-expert-request` and `send-private-visibility-alert` check the email domain
- Bill Tracker access: migrations `20260921160000_add_bill_tracker_role.sql`, `20260921160001_bill_tracker_access.sql`; `src/lib/roles.ts`; `ProtectedRoute` `requiredAnyRole`; Settings switch + copy user list; edge functions `send-expert-request`, `send-private-visibility-alert`, `manage-user-roles`; `src/lib/api.ts` bills helpers send Bearer
- Supabase migration (not applied): `20260918010000_bill_scrape_runs.sql`
- Ask an expert: `src/components/feed/AskExpertModal.tsx`, `ExpertResponseCard.tsx`, `BillDetailSheet.tsx`, `BillCard.tsx`, `FeedFilterSidebar.tsx`, `src/pages/FeedPage.tsx`, `src/pages/ExpertResponsePage.tsx`, `src/hooks/useExperts.ts`, `src/hooks/useExpertRequest.ts`, `src/data/bills.ts`, `src/App.tsx`, `src/contexts/AuthContext.tsx`
- Cancel only clears `mcpp_positions.expert_id` when a pending row was actually cancelled; assignment-upsert failure stamps `email_error` so Resend shows (PIP-1074 review)
- Edge functions: `send-expert-request`, `get-expert-request`, `submit-expert-response` + `_shared/ExpertRequestEmail.tsx`
- Ask-an-Expert labels: `ExpertResponsePage.tsx` uses `POSITION_OPTIONS` and `PRIORITY_OPTIONS`; email CTAs take labels from `POSITION_LABELS` in `send-expert-request`; `submit-expert-response` requires `high` / `medium` / `low`
- Supabase migration: `20260915180000_expert_roster_and_requests.sql`
- Library summaries: `src/lib/api.ts` (`getCachedDocumentSummaryByDocId`, `getDocumentSummaryByDocId`), `src/hooks/useSummary.ts` (cancel in-flight GET before Generate/Regenerate), `src/pages/RegulationDetailsPage.tsx`, `src/components/feed/DocumentViewerPanel.tsx`
- Summary tab: `src/hooks/useBillSummary.ts`, `src/lib/api.ts` (`getBillSummary` / `generateBillSummary`), `src/components/feed/BillDetailSheet.tsx`
- Label audit: `src/data/bills.ts` (`FeedBill.officialDescription`), `BillCard.tsx`, `BackfillRow.tsx`, `AiSuggestionCard.tsx`
- Supabase migration: `20260914160000_bill_generated_summaries.sql`
- Types: `src/integrations/supabase/types.ts`
- Feed: `src/hooks/useBills.ts`, `src/components/feed/RelevanceBadge.tsx`, `src/components/feed/BillCard.tsx`, `src/components/feed/BillDetailSheet.tsx`, `src/data/bills.ts`, `src/lib/api.ts`
- Supabase migration (apply before the backend that writes `score=1` on floored rows):
  - `20260904120000_relevance_exclusion_score_floor.sql`

### Deployment notes
- Ask an Expert test address: apply `20261016210000_expert_email_extra_test_address.sql` before the SPA and before redeploying `send-expert-request`. Production and dev share one database, so the migration goes live for both at once. PIP-1354 (PR #163) is merged into this branch, so deploying the function from it keeps that email.
- PIP-1327: deploy the SPA and redeploy the edge function `send-expert-request` (it bundles `_shared/billDefinitions.ts`). No migration for the definitions themselves. PIP-1354 (PR #163) is merged into this branch, so deploying the function from it keeps that email.
- PIP-1354: redeploy the edge function `send-expert-request` (it bundles `_shared/ExpertRequestEmail.tsx` and `_shared/aiSuggestionText.ts`) and deploy the SPA, in either order. No migration. The SPA only calls the backend's existing `POST /bills/{id}/position-suggestion` before sending; with the old function the suggestion is generated and saved but not shown in the email. Edge functions live in the Supabase project that production and dev share, so the new email goes live for both at once.
- PIP-1128: apply `20261015210000_bill_scrape_run_on_demand.sql` and `20261016170000_one_active_bill_scrape_run.sql` (not applied), and deploy the matching API (with the On-Demand Railway service and its three env vars) before this SPA. The button stays quiet until that API is up; a click against an older API returns an error under the title.
- PIP-1352, in this order: (1) apply `20261014100000_priority_unimportant.sql`; (2) deploy the edge functions `submit-expert-response` and `send-expert-request`; (3) deploy the SPA. The migration swaps the two priority CHECK constraints (`mcpp_positions_priority_check`, `bill_expert_requests_response_priority_check`) for the same list plus `unimportant`; no rows change and it is safe to re-run. If the SPA goes out first, saving Unimportant shows "Priority save failed — this priority needs the latest Bill Tracker migration." If the functions go out after the SPA, an expert who picks Unimportant gets a 400 until they do. Production and dev share one database, so the migration goes live for both at once.
- Analyses tab (PIP-1275): migration already applied on prod. Apply `20261002160000_fiscal_agency_analyses.sql` on any other Supabase project before this SPA. Ship with the backend scraper PR so rows exist; an empty tab is fine if they do not.
- Bill Tracker access (PIP-1244): apply `20260930100000_open_bill_tracker_to_mackinac_org.sql` on staging, then prod, and redeploy `send-expert-request` and `send-private-visibility-alert` **before** the SPA that shows Feed to every `@mackinac.org` login. Ship with the backend that allows that email on `/bills/*`. The PIP-1126 role migrations stay applied; the role no longer opens the feed.
- Bill Tracker access (PIP-1126) is already applied and deployed on **prod** (`20260921160000_add_bill_tracker_role.sql`, `20260921160001_bill_tracker_access.sql`, plus `manage-user-roles`, `send-expert-request`, `send-private-visibility-alert`). On any other Supabase project, apply those two migrations and deploy those three functions **before** the SPA that hides Feed. Ship with backend PR 134 so `/bills/*` checks the JWT. Admins keep access without a `bill_tracker` row.
- Apply `20260915180000_expert_roster_and_requests.sql` **before** deploying this SPA. Then deploy edge functions `send-expert-request`, `get-expert-request`, and `submit-expert-response`. Reuses existing `RESEND_API_KEY` and `APP_BASE_URL` secrets. No new `VITE_*` variables. Redeploy `send-expert-request` for the “No position” email CTA (already-sent mail keeps the old “None” label until resend). Redeploy `submit-expert-response` so expert priority must be High / Medium / Low.
- Apply `20260914160000_bill_generated_summaries.sql` **before** the matching backend PIP-1087 deploy. Redeploy the SPA and API together.
- Apply the exclusion-floor migration above on staging, then prod, **before** backend scoring that writes `is_excluded` + `score=1`.
- Deploy with backend carrying `relevance-v1.2.0` (PIP-1086 floor). Then run the stale-only rescore so previously hidden bills reappear with a score.

---

## v0.3.13 (2026-09-04)

### Highlights
- **Think toggle next to Search (PIP-1034):** Chat input (welcome screen and in-thread) has a Think button beside Search. Same visual pattern as Search (ghost when off, primary fill when on). Defaults differ by design: Search ON, Think OFF. When Think is on, web search uses low-effort reasoning; when off, the faster path is used.
- **AG opinion informational-copy notice (PIP-1059):** When a cited source is a Michigan Attorney General opinion, the UI always shows the informational-copy disclaimer (the official version is the signed opinion on file). The notice is rendered by the app, not left to the model.

### Technical details
- Full commit range: `v0.3.12..v0.3.13`
- Diff summary: 11 files changed, 623 insertions(+), 212 deletions(-)
- Chat Think: `src/components/chat/StandardChatInput.tsx`, `src/components/chat/ChatWelcomeScreen.tsx`, `src/pages/ChatPage.tsx`, `src/lib/api.ts`
- AG notice: `src/constants/agOpinions.ts`, `src/pages/ChatPage.tsx`, `src/utils/sourceLabels.ts`
- Supabase migrations (already applied on prod):
  - `20260831200000_ag_opinion_scrape_tables.sql`
  - `20260901220000_ag_opinion_scrape_constraints.sql`
- Types: `src/integrations/supabase/types.ts` regenerated for the AG scrape tables

### Commits
- `890b13d` / `#105` - Add a Think toggle next to Search, off by default (PIP-1034).
- `37b2f95` / `#104` - Always show the AG opinion informational-copy notice (PIP-1059).
- `f5caa17` / `fb43578` / `#103` - AG opinion scrape tables migration and generated types (PIP-1059).

### Deployment notes
- No new environment variables. The two AG-opinion migrations above are already applied on the production Supabase project.
- Set `VITE_SENTRY_RELEASE=v0.3.13` at build/deploy time if using Sentry.
- Deploy with backend **v0.3.16** (AG opinions retrieval, MAC R-code lookup, web-search URL verify, reasoning flag).

---

## v0.3.12 (2026-08-31)

### Highlights
- **Bill Feed hides out-of-scope topics (PIP-978):** Bills gated by the topic exclusion rule leave the feed (`relevance_excluded`). The Relevance badge shows **Excluded** (with the triggering topics in the tooltip) instead of inviting a re-score.
- **Department replaces Director assignment (PIP-1013):** Bills are labeled by department rather than a named director. Clicking the Tracked stat tile clears the department filter so the tile count matches the list.
- **Bulk position backfill (PIP-1017):** New `/feed/backfill` page for entering many positions and notes in one sitting. Notes persist across sessions, autosave no longer double-inserts, and a legislative-cycle switcher is included.
- **Delete chat history by section (PIP-408):** The history panel can delete a whole date section after confirm, sending only the confirmed conversation IDs.

### Technical details
- Full commit range: `v0.3.11..v0.3.12`
- Diff summary: 25 files changed, 2129 insertions(+), 83 deletions(-)
- Exclusion / feed: `src/hooks/useBills.ts`, `src/hooks/useComputeRelevance.ts`, `src/data/bills.ts`, `src/components/feed/RelevanceBadge.tsx`, `src/components/feed/BillCard.tsx`, `src/pages/FeedPage.tsx`
- Department: `src/components/feed/FeedFilterSidebar.tsx`, `src/components/feed/BillDetailSheet.tsx`, `src/hooks/useMcppPosition.ts`, `src/pages/FeedPage.tsx`
- Backfill: `src/pages/BillBackfillPage.tsx`, `src/components/feed/BackfillRow.tsx`, `src/App.tsx`, `src/components/feed/FeedHeader.tsx`
- Chat history: `src/components/chat/ConversationHistoryPanel.tsx`, `src/pages/ChatPage.tsx`, `src/lib/api.ts`
- Supabase migrations (already applied on prod):
  - `20260827180000_bill_department_replaces_director.sql`
  - `20260828100000_mv_category_website_topic_map.sql`
  - `20260828110000_mackinac_topic_stance.sql`
  - `20260828120000_bill_relevance_exclusion_state.sql`
  - `20260828130000_relevance_excluded_trigger_and_stance_rls.sql`

### Commits
- `c8dbf26` / `b9ba67f` / `#101` - Exclusion state schema, topic stance table, and feed filter (PIP-978).
- `8cef27a` / `de0ae5d` / `65e0021` / `#100` - Replace Director assignment with Department field (PIP-1013).
- `44e3b00` / `6f8b7f4` / `ea99fc7` / `365cc18` / `#99` - Bulk position entry view for backfill sessions (PIP-1017).
- `039b48b` / `4dd2bd6` / `#98` - Per-section chat history deletion (PIP-408).

### Deployment notes
- No new environment variables. The five migrations above are already applied on the production Supabase project.
- Set `VITE_SENTRY_RELEASE=v0.3.12` at build/deploy time if using Sentry.
- Deploy with backend **v0.3.15** (topic exclusion gate, stance-driven relevance, bulk conversation delete).

---

## v0.3.11 (2026-08-26)

### Highlights
- **Bill Feed relevance sort fixed, with Most/Least relevant options (PIP-1038):** The relevance sort never actually ordered the feed (bills came back in insertion order); it now sorts by AI relevance score with unscored bills at the end. The single "Relevance" option is replaced by **Most relevant first** / **Least relevant first**, ties and the unscored tail fall back to latest-action date, and the feed re-sorts immediately after a score is computed — no hard refresh needed. Legacy `?sort=relevance` links map to most-relevant.
- **MCL references linked from the bill detail drawer (PIP-893):** The bill detail Summary tab now shows an "MCL references" chip row for the sections a bill amends. Chips open the section in the internal Library when it exists in the corpus, and fall back to the legislature.mi.gov page (external-link icon) when it doesn't. Bills without an Amends clause show no row.

### Technical details
- Full commit range: `v0.3.10..v0.3.11`
- Diff summary: 6 files changed, 136 insertions(+), 6 deletions(-)
- Feed sort: `src/hooks/useBills.ts`, `src/hooks/useComputeRelevance.ts`, `src/pages/FeedPage.tsx`, `src/data/bills.ts`
- MCL references: `src/components/feed/BillDetailSheet.tsx`, `src/hooks/useMclRefDocs.ts`

### Commits
- `a5312ec` / `#96` - PIP-1038: fix relevance sort ordering and add Most/Least relevant options.
- `834f412` / `#95` - PIP-893: link MCL references from bill detail drawer.

### Deployment notes
- No Supabase migrations and no new environment variables required for this release.
- Set `VITE_SENTRY_RELEASE=v0.3.11` at build/deploy time if using Sentry.
- Deploy with backend **v0.3.14** (act-wide statute retrieval, MCL section-range retrieval, current-law web-search ranking).

---

## v0.3.10 (2026-08-19)

### Highlights
- **Position workflow overhaul & Watch flag (PIP-993):** Human and AI position values aligned to `support / oppose / neutral / no_position`; Watch is now an independent flag (toggle next to Bill Detail close control, feed-card eye badge, stackable sidebar filter) instead of being tied to priority/visibility. Priority and Visibility default to unset placeholders, with Public/Private badges and a Visibility sidebar filter. "Positioned" now means a human stance is actually set. Relevance sort added to the feed toolbar; AI suggestion card simplified (Derived badge, Basis & Citations, and Regenerate removed).
- **Bill action history sort order:** The Action history timeline on the bill detail page now lists the newest action first instead of oldest first.
- **Private-visibility alert email (PIP-993):** The GA team now gets an email whenever a bill's MCPP position is marked Private, showing who changed it, the prior visibility, and a link to the bill. `billUrl` and the prior-visibility value are derived server-side from the database rather than trusted from the client request, closing a phishing/spoofing gap flagged in code review before merge.

### Technical details
- Full commit range: `v0.3.9..v0.3.10`
- Diff summary: 17 files changed, 731 insertions(+), 149 deletions(-)
- Position workflow: `src/components/feed/PositionSelect.tsx`, `src/components/feed/AiSuggestionCard.tsx`, `src/components/feed/BillCard.tsx`, `src/components/feed/FeedFilterSidebar.tsx`, `src/data/bills.ts`, `src/hooks/useMcppPosition.ts`, `src/hooks/useBills.ts`, `src/pages/FeedPage.tsx`
- Bill detail: `src/components/feed/BillDetailSheet.tsx`, `src/hooks/useBillDetail.ts`
- Private-visibility alert: `supabase/functions/send-private-visibility-alert/index.ts`, `supabase/functions/_shared/PrivateVisibilityAlertEmail.tsx`
- Supabase migrations (apply before or with deploy):
  - `20260818000000_position_workflow_watch_flag.sql`
  - `20260819000000_mcpp_positions_previous_visibility.sql` (already applied to the production project)

### Commits (selected)
- `3bbdd3d` / `#91` - Align MCPP position workflow with shared stance values and Watch flag.
- `9c0fcb7` / `#92` - Sort bill action history newest-first on the bill details page.
- `0dfbd9a` / `#93` - Send GA email alert when a bill's visibility is set to Private.
- `d453831` / `#93` - Derive `billUrl` and `previousVisibility` server-side (code-review security fix).

### Deployment notes
- **Supabase:** Apply `20260818000000_position_workflow_watch_flag.sql` before or with this deploy. `20260819000000_mcpp_positions_previous_visibility.sql` has already been applied to production.
- **Secrets:** `APP_BASE_URL` (new) and `GA_ALERT_EMAILS` must be set on the Supabase Edge Functions project for the private-visibility alert to send — already configured on production.
- Deploy with backend **v0.3.13** for the aligned four-value AI position-suggestion stance set and chat PDF table extraction (PIP-961).

---

## v0.3.9 (2026-08-17)

### Highlights
- **Bill Feed workspace (PIP-684 / BT-09):** Header, session stats strip, and sidebar filters so staff can scan the legislative cycle and narrow bills by position, priority, chamber, status, and topic.
- **Bill detail slide-over (PIP-686 / BT-11):** Completes the bill detail panel (pinned notes, position workflow, and remaining acceptance gaps).
- **MCPP position schema (PIP-675 / BT-02):** Aligns feed positions with proprietary `mcpp_positions`, bill notes, and cross-cycle links.
- **AI position suggestion (PIP-856 / PIP-855):** Generate a provisional Support / Oppose / Watching suggestion from *Policy Recommendations 2026*. Staff must accept or override — the AI never writes the official position.
- **Chat web search on by default (PIP-895):** New chats start with web search enabled.
- **Feed stability:** Cards no longer jump or reorder after a focus refetch (PIP-956); unrecognized MCPP position values no longer crash the feed.

### Technical details
- Full commit range: `v0.3.8..v0.3.9`
- Diff summary: 21 files changed, 2641 insertions(+), 538 deletions(-)
- Bill Feed UI: `src/pages/FeedPage.tsx`, `src/components/feed/FeedHeader.tsx`, `src/components/feed/FeedFilterSidebar.tsx`, `src/components/feed/SessionStatsStrip.tsx`, `src/components/feed/BillDetailSheet.tsx`, `src/components/feed/AiSuggestionCard.tsx`, `src/components/feed/PositionSelect.tsx`
- Hooks / API: `src/hooks/useBills.ts`, `src/hooks/useBillDetail.ts`, `src/hooks/useMcppPosition.ts`, `src/hooks/useAiPositionSuggestion.ts`, `src/lib/api.ts`, `src/data/bills.ts`
- Chat: `src/pages/ChatPage.tsx` defaults `webSearchEnabled` to true
- Supabase migrations (apply before or with deploy):
  - `20260811220000_bt02_cross_cycle_links_align_pip675.sql`
  - `20260812020000_bill_notes_is_pinned_pip686.sql`
  - `20260817000000_ai_position_suggestions_pip856.sql`

### Commits (selected)
- `af9a84b` / `#82` - BT-02 proprietary schema and feed position alignment.
- `126fc32` / `#83` - Bill Tracker feed header, session stats, and sidebar filters.
- `57f79f0` / `#84` - BT-11 bill detail slide-over acceptance gaps.
- `0eefd41` / `#85` - Fix bill feed cards reordering after focus refetch (PIP-956).
- `6a98f78` / `#86` - AI MCPP position suggestion UI and schema (PIP-856 / PIP-855).
- `fb0b34a` / `#87` - Default chat web search to on (PIP-895).
- `c036b11` / `#88` - Fix feed crash on unrecognized MCPP position values.
- `155f65d` / `#89` - Document file naming without ticket IDs in AGENTS.md.

### Deployment notes
- **Supabase:** Apply the three pending migrations listed above on production before (or as part of) the frontend deploy. AI suggestions depend on `ai_position_suggestions`.
- **Environment variables:** No new frontend `VITE_*` variables required.
- Deploy with backend **v0.3.12** for the position-suggestion API and the web-search factual-answer override.

---

## v0.3.8 (2026-08-11)

### Highlights
- **Bill relevance on Feed & Detail (PIP-853 / PIP-685):** Show a relevance pill when a score exists, or a compute control to request on-demand scoring; fall back cleanly when the `bill_relevance_scores` embed is unavailable.
- **MCPP position stamp (PIP-685):** Evolved BillCard / detail workflow with MCPP position select and bill notes support.
- **Fast topic aggregates (PIP-853):** `bill_relevance_topic_counts` RPC powers topic bill counts without scanning pages of bills.
- **MichiganVotes topic maps (PIP-908):** Website topic map tables + official MichiganVotes topic override for relevance categorization.
- **Legislature MCL refs (PIP-910):** `bills.mcl_refs` column for parsed statute citations used in scoring.
- **Publication density cache (PIP-911):** `bill_relevance_density_cache` table for c2 density inputs.
- **Position source registry (PIP-885):** `position_source_articles` table for cited / legislative testimony corpus sync.
- **Bill Feed polish:** Hide committee from feed/detail UI; restore pre-Figma bill card and detail color scheme after layout/workflow updates.

### Technical details
- Full commit range: `v0.3.7..v0.3.8`
- Diff summary: 21 files changed, 1888 insertions(+), 225 deletions(-)
- Bill Feed UI: `src/pages/FeedPage.tsx`, `src/components/feed/BillCard.tsx`, `src/components/feed/BillDetailSheet.tsx`, `src/components/feed/RelevanceBadge.tsx`, `src/components/feed/PositionSelect.tsx`, `src/components/feed/AiSuggestionCard.tsx`
- Hooks / API: `src/hooks/useBills.ts`, `src/hooks/useBillDetail.ts`, `src/hooks/useComputeRelevance.ts`, `src/hooks/useMcppPosition.ts`, `src/data/bills.ts`, `src/lib/api.ts`
- Supabase migrations (apply before or with deploy):
  - `20260731000000_position_source_articles.sql`
  - `20260804000000_mv_prefix_website_topic_map_pip908.sql`
  - `20260804120000_pip908_official_website_topics.sql`
  - `20260806000000_bills_mcl_refs_pip910.sql`
  - `20260807000000_bill_relevance_density_cache_pip911.sql`
  - `20260808000000_bill_relevance_scores_pip853.sql`
  - `20260808120000_bill_relevance_topic_counts_rpc.sql`
  - `20260808180000_mcpp_positions_bill_notes.sql`

### Commits (selected)
- `9e16d9f` / `#77` - Relevance pill or compute button on Bill Feed and Detail.
- `200279b` - Fall back when `bill_relevance_scores` embed is unavailable.
- `1205efc` / `#76` - `bill_relevance_scores` table (PIP-853).
- `11233fb` / `#78` - `bill_relevance_topic_counts` RPC for fast c1 aggregates.
- `38a294b` / `#75` - `bill_relevance_density_cache` (PIP-911).
- `1d563ab` / `#74` - `bills.mcl_refs` (PIP-910).
- `193b082` / `#72` - PIP-908 website topic map tables.
- `1eb56ba` / `#73` - Official MichiganVotes website topics override.
- `71691cd` / `#70` - `position_source_articles` registry (PIP-885).
- `1b5b5fb` / `#71` - Hide committee from bill feed and detail UI.
- `4f077cf` / `#79` - Bill Feed / Detail Figma MCPP workflow UI.
- `d20bccf` / `#80` - Restore pre-Figma bill card and detail color scheme.

### Deployment notes
- **Supabase:** Apply all pending migrations listed above on production before (or as part of) the frontend deploy. Relevance scoring and topic maps depend on them.
- **Environment variables:** No new frontend `VITE_*` variables required. Bill Tracker / relevance use existing Supabase client (`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`) and API base URL for compute-relevance.
- Optional (unchanged): `VITE_INACTIVITY_TIMEOUT_MINUTES`, `VITE_INACTIVITY_WARNING_MINUTES`.
- Deploy with backend **v0.3.11** for on-demand relevance scoring, MCL refs parsing, topic maps, and position-source jobs.
- Topic-map seed / position-source ingest / density backfill are backend ops — not required for the frontend container itself.

---

## v0.3.7 (2026-07-30)

### Highlights
- **Bill Tracker live feed (BT-01):** Bill Feed reads live legislature data from Supabase (`bills` / related tables), with multi-session cycle selection, bill detail sheet, and scraped bill text display.
- **Bulk-save MCL chapters and Public Acts (PIP-294):** From Library browse and statute detail pages, save an entire chapter or Public Act to a project as one resource; open it in Resources to browse underlying sections.
- **Library deep links (PIP-294 follow-up):** `/library?mode=mcl&chapter=750&statute=…` opens the Library pre-filtered to a chapter/Public Act — used by AI citation links for bulk-saved resources.
- **MCL/MAC codes in document headers (PIP-410):** Surface numeric statute codes in document viewers so researchers can see codes alongside section numbers.
- **Recently Viewed source badges (PIP-433):** Derive badges from real Mongo source metadata instead of guessing MAC/MCL from IDs; stop batch refresh from clobbering good sources.
- **Share link copy (PIP-424):** Copy share links to the clipboard before awaiting network calls so Microsoft browsers no longer delay or drop the copy.
- **Word paste cleanup (PIP-797):** Strip presentation styles from copied AI content so pasting into Word does not create unwanted borders.
- **Zotero / link hover popups:** Fix hover popups for docs and internal/external links.
- **In-app resource side panel (PIP-724):** Linked resources open in a side panel (synced from v0.3.6 / main).

### Technical details
- Full commit range: `v0.3.6..v0.3.7` (plus staging Bill Tracker / library work since last production cut)
- Diff summary (staging vs prior main baseline): 39 files changed, 3119 insertions(+), 436 deletions(-)
- Bill Tracker UI: `src/pages/FeedPage.tsx`, `src/hooks/useBills.ts`, `src/hooks/useBillDetail.ts`, `src/data/bills.ts`, `src/components/feed/BillCard.tsx`, `src/components/feed/BillDetailSheet.tsx`, `src/components/feed/BillTextPanel.tsx`
- Library / projects: `SaveToProjectDialog`, `BulkLinkSectionsDialog`, `RegulationDetailsPage`, `HomePage`, `RecentlyViewedTab`, `ViewHistoryContext`, `DocumentLinkWrapper`
- Supabase migrations (apply before or with deploy):
  - `20260717000000_add_bulk_link_scope.sql`
  - `20260722000000_bill_tracker_bt01_bills_schema.sql`
  - `20260724000000_legislative_cycles_view.sql`
  - `20260729000000_bill_michiganvotes_pip678.sql`
  - `20260730000000_position_docs_pip851.sql`
  - `20260730120000_mv_topic_issue_area_map_pip852.sql`

### Commits (selected)
- `26b72c9` / `#62` - Wire Bill Feed to live Supabase legislature data.
- `51accf7` / `#63` - Multi-session dropdown on Bill Feed.
- `1ae70e3` / `#65` - Show scraped bill HTML on bill detail sheet.
- `d45ec74` / `#60` - BT-01 Bill Tracker schema migration.
- `370342e` / `#66` - `bill_michiganvotes` enrichment table (PIP-678).
- `f48fa15` / `#67` - Position documents schema (PIP-851).
- `248366d` / `#68` - MV topic → Policy 2026 issue-area map (PIP-852).
- `11a8744` / `#57` - Bulk-save MCL chapters and Public Acts (PIP-294).
- `086e029` / `#52` - Surface MCL/MAC codes in document headers (PIP-410).
- `7e98800` / `#64` - Recently Viewed badges from real Mongo source (PIP-433).
- `98aba98` / `#61` - Share link clipboard copy before network (PIP-424).
- `1dd9778` / `#59` - Strip presentation styles on copy for Word (PIP-797).
- `c77606e` / `#58` - Zotero / link hover popup fixes.

### Deployment notes
- **Supabase:** Apply all pending migrations listed above on production before (or as part of) the frontend deploy. Bill Feed and relevance tables depend on them.
- **Environment variables:** No new frontend `VITE_*` variables required for this release. Bill Tracker uses the existing Supabase client (`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`).
- Optional (unchanged): `VITE_INACTIVITY_TIMEOUT_MINUTES`, `VITE_INACTIVITY_WARNING_MINUTES`.
- Deploy with backend **v0.3.10** for Bill Tracker scrapers, position-corpus tooling, and document source fixes.
- Seed / ETL jobs (MichiganVotes map, position docs) are backend ops — not required for the frontend container itself.

---

## v0.3.6 (2026-07-18)

### Highlights
- **In-app resource side panel (PIP-724):** Linked resources open in a side panel so researchers can preview statutes, PDFs, and archives without leaving chat or project context.
- **Project resources auto-update (PIP-659):** Saved resources and highlights appear in project lists automatically via sync instead of manual refresh or polling.
- **Chat uploaded-file viewer (PIP-727):** Uploaded files open in a dedicated in-chat viewer tab; filenames display correctly instead of long signed URLs, and viewer state resets cleanly when files change.

### Technical details
- Full commit range: `v0.3.5..v0.3.6`
- File scope: `src/components/ResourcePanel.tsx`, `src/contexts/ResourcePanelContext.tsx`, `src/utils/resourceUrl.ts`, `src/components/feed/ChatFileViewerPanel.tsx`, `src/hooks/useResourceSync.ts`, `src/contexts/ProjectsContext.tsx`, `src/contexts/HighlightsContext.tsx`, `src/utils/mergeById.ts`, `src/pages/ChatPage.tsx`, `src/components/feed/useDocumentTabs.ts`
- Diff summary: 17 files changed, 714 insertions(+), 202 deletions(-)

### Commits
- `205f7f5` - Open linked resources in an in-app side panel (PIP-724).
- `b22d6bf` - Add ChatFileViewerPanel for rendering uploaded files in chat.
- `477d975` - Reset viewer state on file URL/name change; improve signed-URL tab handling.
- `0c5ce2a` / `daa0629` - Add resource syncing for projects and highlights (PIP-659).
- `07de4ab` - Fix: display correct filenames for uploaded files in chat (PIP-727).
- `f86572a` - Merge pull request #55 (PIP-659).
- `a557bfa` - Merge pull request #54 (PIP-727).

### Deployment notes
- Deploy with backend **v0.3.9** for consistent uploaded-file citation formatting end-to-end.
- No database migrations required.

---

## v0.3.5 (2026-07-14)

### Highlights
- **Inactivity auto log-off (PIP-407):** Users are signed out automatically after a period of inactivity, with a warning modal and **Stay signed in** option to extend the session.
- **Chat rendering cleanup (PIP-729 / PIP-730):** Chat answers render with cleaner markdown; uploaded file links show readable titles instead of long raw storage URLs; shared `chatMarkdown` utility sanitizes assistant output.
- **Citation hover previews in project documents (PIP-299):** Hover over links in project docs (TipTap editor) to preview title, source type (Michigan Law, PDF, highlight, external site), date, and a text snippet before clicking.

### Technical details
- Full commit range: `v0.3.3..v0.3.5`
- File scope: `src/utils/chatMarkdown.ts`, `src/pages/ChatPage.tsx`, `src/components/ChatPanel.tsx`, `src/components/chat/ChatMessageBubble.tsx`, `src/components/InactivityMonitor.tsx`, `src/hooks/useInactivityTimeout.ts`, `src/components/projects/TipTapEditor.tsx`, `src/components/chat/CitationHoverCard.tsx`, `src/components/ui/hover-card.tsx`, `src/components/projects/ArchiveViewerPanel.tsx`
- Diff summary: 13 files changed, 884 insertions(+), 140 deletions(-)

### Commits
- `482adf8` - Add inactivity auto log-off with configurable timeout.
- `09eff23` - Fix PIP-729/PIP-730: clean chat markdown rendering and hide raw storage URLs.
- `3b33aca` / `41b1bea` - PIP-299: citation hover previews in project documents (TipTap link preview cards).
- `2d1ea20` - Merge pull request #48 (PIP-407 inactivity).
- `a689554` - Merge pull request #50 (PIP-729/PIP-730 chat rendering).
- `41b1bea` - Merge pull request #43 (PIP-299 hover previews).

### Deployment notes
- Optional env vars: `VITE_INACTIVITY_TIMEOUT_MINUTES` (default: 60); `VITE_INACTIVITY_WARNING_MINUTES` (default: 5).
- Deploy with backend **v0.3.6** for consistent chat citation formatting end-to-end.
- No database migrations required.

---

## v0.3.4 (2026-07-09)

### Highlights
- Added automatic sign-out after a period of inactivity so idle sessions do not stay open indefinitely.
- Users see a warning modal a few minutes before logout and can click **Stay signed in** to extend the session; mouse, keyboard, click, scroll, and touch activity all count as active use.

### Technical details
- Full commit range: `v0.3.3..v0.3.4`
- Diff summary: 4 files changed, 233 insertions(+)

### Commits
- 482adf8 - Add inactivity auto log-off with configurable timeout.
- 2d1ea20 - Merge pull request #48 from Pipeline-consulting/hassan/pip-407-inactivity-logout

### Deployment notes
- Optional env vars: `VITE_INACTIVITY_TIMEOUT_MINUTES` (default: 60); `VITE_INACTIVITY_WARNING_MINUTES` (default: 5, must be less than timeout).
- No backend or database changes required.

---

## v0.3.3 (2026-06-30)

### Highlights
- Resource finder and find similar results now open in archived snapshots instead of live iframes, fixing "refused to connect" and blank preview errors from sites that block embedding.
- Link previews appear as soon as a task completes — no more endless "Preparing preview…" spinners while archives are created on click.
- When a link was already archived during the task, adding it to project resources reuses that snapshot instead of archiving again.

### Technical details
- Full commit range: `v0.3.2..v0.3.3`
- Diff summary: 6 files changed, 125 insertions(+), 199 deletions(-)

### Commits
- 3716e65 - Fix resource finder previews by using pre-archived snapshots instead of live iframes.
- a7c592f - Merge pull request #46 from Pipeline-consulting/fix/resource-finder-link-preview

### Deployment notes
- Deploy with backend v0.3.4 or later so resource_finder tasks pre-archive links before completion.

---

## v0.3.2 (2026-06-20)

### Highlights
- Tasks created from the project Tasks tab now start running immediately instead of staying queued.
- AI-proposed tasks sent with `auto_run` when the user approves them, matching backend one-shot auto-run behavior.

### Technical details
- Full commit range: `v0.3.1..v0.3.2`
- Diff summary: 3 files changed, 18 insertions(+), 2 deletions(-)

### Commits
- 8db503b - Start tasks immediately when created from the Tasks tab.
- 0b25e71 - Use auto_run when approving AI-proposed tasks.
- 63eb3dc - Merge pull request #41 from Pipeline-consulting/fix/pip-557-tasks-auto-run

---

## v0.3.1 (2026-06-18)

### Highlights
- Improved reading and annotation in project resource viewers: zoom controls on PDF, archived PDF, and archived web snapshots; smarter highlight/copy tooltip placement; clickable links in archived text content.
- Fixed a crash when archived web snapshots navigate cross-origin inside the viewer.

### Technical details
- Full commit range: `v0.3.0..v0.3.1`
- Diff summary: 7 files changed, 271 insertions(+), 109 deletions(-)

### Commits
- 4d0730f - fixed the reading and annotaions for the mackinac
- 6d06fd1 - Merge pull request #38 from Pipeline-consulting/saud/pip-207-reading-annotation
- fb8bffc - Fix SecurityError when archived iframe navigates cross-origin.
- c2bc640 - Merge pull request #39 from Pipeline-consulting/fix/iframe-cross-origin-security-error

---

## v0.3.0 (2026-06-13)

### Highlights
- Added Sentry error and performance monitoring to the React frontend and all Supabase edge functions.
- Added scoped in-document search (Cmd/Ctrl+F) to project resource viewers — PDF, TipTap editor, and archived iframe content — with match navigation and highlight styling.
- Document and external links embedded in project content, chat, and document viewers now open in a dedicated popup/browser window instead of navigating away from the current view.

### Technical details
- Full commit range: `v0.2.9..v0.3.0`
- Diff summary: 46 files changed, 2330 insertions(+), 381 deletions(-)

### Commits
- 7c544c4 - Add Sentry error monitoring to the Mackinac frontend
- bb897df - Add Sentry error monitoring to Mackinac Supabase edge functions
- 1f99507 - Merge pull request #32 from Pipeline-consulting/feat/sentry-integration
- 34ba43b - Merge pull request #33 from Pipeline-consulting/feat/sentry-integration
- 91401ba - Add scoped in-document search to project resource viewers
- b285e4d - Merge pull request #34 from Pipeline-consulting/hassan/pip-341-feature-in-resource-text-search
- d2173ad - updated the color-filling logic for the text search
- 6f1e5f5 - implmeneted the embedded documents and links popup in a new browser
- 867fd35 - Merge pull request #35 from Pipeline-consulting/feat/embedded-link-popup
- cc70e80 - Merge pull request #36 from Pipeline-consulting/staging (production release)

### Deployment notes
- Set `VITE_SENTRY_DSN` (and related Sentry env vars) in frontend runtime config.
- Set `SENTRY_DSN` in Supabase edge function secrets for monitored functions.
- Redeploy edge functions after merge.

---

## v0.2.9 (2026-06-09)

### Highlights
- Fixed PDF preview in the project outcome section: PDF candidate resources now open directly in the archived PDF viewer (with text selection and highlighting) instead of a blocked live iframe, preferring archived PDF artifacts over HTML/text fallbacks.

### Technical details
- Full commit range: `v0.2.8..v0.2.9`
- Diff summary: 3 files changed, 96 insertions(+), 21 deletions(-)

### Commits
- 7d05f94 - fix the pdf viewer in outcome section
- b85e901 - Merge pull request #30 from Pipeline-consulting/improvement/PIP-438/pdf-viewer-blocked
- d31ddd8 - docs: fix punctuation in Docker README nginx section
- dc24d09 - test: Docker README staging deploy check

---

## v0.2.8 (2026-05-26)

### Highlights
- Added rerun/modify outcome flows in project task history to speed up iteration on previous runs.
- Updated project list resource-type counters for clearer at-a-glance project inventory visibility.
- Expanded archived PDF support: URL archives now render as PDF-first resources with stronger fallback handling and restored worker/module loading reliability.

### Technical details
- Full commit range: `v0.2.7..v0.2.8`
- Diff summary: 11 files changed, 624 insertions(+), 66 deletions(-)

### Commits
- 729d600 - Add rerun and modify flows for task history outcomes.
- 89e98a1 - Merge pull request #21 from Pipeline-consulting/hassan/pip-342-rerun-modify-history-tasks-frontend
- 4af7046 - Update project row resource count columns.
- e27d68d - Merge pull request #22 from Pipeline-consulting/hassan/pip-212-project-row-type-counts
- 2c1c794 - Add archived PDF rendering support for URL archives.
- cfad759 - Merge pull request #23 from Pipeline-consulting/pip-209-full-pdf-archive-frontend
- be228a3 - Harden archived PDF rendering fallback behavior.
- d8606e0 - Merge pull request #25 from Pipeline-consulting/pip-209-full-pdf-archive-frontend
- d63b617 - Treat source-PDF URL archives as file-like PDF-only views.
- f53e568 - Merge pull request #26 from Pipeline-consulting/pip-209-full-pdf-archive-followup
- 8cabd5b - Render archived PDFs in native iframe to fix worker race.
- 09a1c65 - Merge pull request #27 from Pipeline-consulting/pip-209-full-pdf-archive-followup
- de8617d - Serve .mjs as JS module and restore react-pdf archive viewer.
- ebcfb6d - Merge pull request #28 from Pipeline-consulting/pip-209-full-pdf-archive-followup

---

## v0.2.7 (2026-05-25)

### Highlights
- This mini release resolves a white-screen crash that could occur when opening citation links from chat.
- Improves reliability when reviewing referenced content from chat conversations.

### Technical details
- Full commit range: `v0.2.6..v0.2.7`
- Diff summary: 2 files changed, 39 insertions(+), 36 deletions(-)

### Commits
- f64fbdf - Fix white screen when opening chat citation links.
- 4d69760 - Merge pull request #19 from Pipeline-consulting/brian/pip-364-chat-crash-fix

---

## v0.2.6 (2026-05-25)

### Highlights
- Improved feedback review UX by keeping status changes visible instantly and aligning status filters with ticket options.
- Added feedback recording download support in the reviewer detail flow.
- Fixed project assistant answer-feedback failures.
- Improved document highlight behavior by scoping selection popups to the viewer and preserving scroll responsiveness while selecting/saving highlights.

### Database migrations
- `supabase/migrations/20260525100000_restore_message_feedback_user_policies.sql`

### Technical details
- Full commit range: `v0.2.5..v0.2.6`
- Diff summary: 17 files changed, 934 insertions(+), 561 deletions(-)

### Commits
- 1934f48 - Keep feedback status changes visible instantly while reviewing.
- 63d1a72 - Merge pull request #12 from Pipeline-consulting/fix/feedback-status-live-update
- d9d2c70 - Limit highlight popup to the document viewer pane.
- 9415394 - chore: update package-lock.json
- a685ecc - Keep document scrolling responsive when selecting and saving highlights.
- 5541348 - Fix project assistant answer feedback failing for users.
- 8154f2a - Let reviewers download feedback screen recordings from the detail view.
- 9e656be - Align feedback status filters with ticket status options.
- eb76090 - Merge pull request #13 from Pipeline-consulting/fix/PIP-360-chat-selection-popup
- 32142a4 - Merge branch 'staging' into fix/PIP-359-scroll-lock-on-highlight
- d3176c8 - Merge pull request #14 from Pipeline-consulting/fix/PIP-359-scroll-lock-on-highlight
- 6b9b228 - Merge pull request #15 from Pipeline-consulting/fix/PIP-288-feedback-error-banner
- 89ce07e - Merge pull request #16 from Pipeline-consulting/brian/pip-285-improvement-add-download-button-for-user-submitted-feedback
- ea9381c - Merge pull request #17 from Pipeline-consulting/brian/pip-283-improvement-feedback-status-options-are-misaligned

---

## v0.2.5 (2026-05-21)

### Highlights
- Conversation sharing now activates through the backend share endpoint before copying the chat link.
- Shared conversation loading now relies on backend response metadata (`is_shared`, `owner_user_id`) instead of the prior Supabase pre-check path.
- Shared-view state handling was tightened in chat load/error paths so read-only mode is consistently set for logged-in viewers.

### Technical details
- Full commit range: `v0.2.4..v0.2.5`
- Diff summary: 2 files changed, 58 insertions(+), 34 deletions(-)

### Commits
- 2b7a05b — Update chat sharing to use backend share access flow.

---

## v0.2.4 (2026-05-21)

### Highlights
- Sharing: users can share projects and conversations.
- Notifications: added an in-app notifications popout from the sidebar bell icon.
- Chat performance: startup is faster with paginated history loading and a non-blocking composer.
- Project access stability: updated project table policies to fix visibility and selection behavior.

### Database migrations
- `supabase/migrations/20260515110000_project_sharing.sql`
- `supabase/migrations/20260515120000_create_notifications_table.sql`
- `supabase/migrations/20260515130000_conversation_sharing.sql`
- `supabase/migrations/20260520030000_fix_project_select_rls_visibility.sql`

### Technical details
- Full commit range: `main..staging`
- Diff summary: 23 files changed, 1388 insertions(+), 294 deletions(-)

### Commits
- 4ae00dd — Merge incoming sharing and notifications work; reconcile migrations with prod
- ea3a2a2 — Merge pull request #9 from Pipeline-consulting/fix/new-project-issue
- db18bc7 — fix policies around project tables
- c42cf55 — Merge pull request #8 from Pipeline-consulting/improvement/chathistory-loading
- 8c8ba74 — Speed up chat startup with paginated history, non-blocking composer, and server-backed load more
- 502622d — Allow projects and conversations to be shared (#73)
- 862906d — Add in-app notification system with bell icon in sidebar (#72)

---

## v0.2.3 (2026-05-16)

### Highlights
- Projects chat and tasks now use agent templates, including template-based output flow updates.
- Fixed default template selection behavior in the projects assistant flow.
- Added schema support for task output instruction columns used by the template-driven task pipeline.

### Technical details
- Full commit range: `main..staging`
- Diff summary: 8 files changed, 264 insertions(+), 96 deletions(-)

### Commits
- 82f8e9d — Merge branch 'main' into staging
- bc5aa07 — Merge pull request #5 from Pipeline-consulting/feat/projects-chat-template
- 9f8e142 — fix set template default issue
- 5db2dd5 — enable agent templates for the projects ai assistant and tasks
- 4346b9a — update changelog

---

## v0.2.2 (2026-05-08)

### Highlights
- Archived web resources: updated archiving flow and viewer; clearer resource links and loading from the resource section.
- Archived web resources: removed the live website iframe from the archived resource viewer.
- Regulation pages: Mackinac Center articles show with correct images and author line; improved HTML display for that content.
- Chat: Mackinac Center articles opened from chat references display correctly.

### Technical details
- Full commit range: `v0.2.1..v0.2.2`
- Diff summary: 12 files changed, 1326 insertions(+), 906 deletions(-)

### Commits
- f39be01 — Show Mackinac website articles correctly when opened from chat references
- 0385dd9 — Merge pull request #2 from Pipeline-consulting/improve/url-archiving
- 48a86d4 — Remove live website iframe from archived resource viewer
- 5cda8ac — Merge pull request #1 from Pipeline-consulting/improve/url-archiving
- 386cc5d — changes for the new url archiving flow
- 4396936 — fix readability for the outcome resource link + website loading from the resource section
- 95f584a — Merge pull request #69 from dbirmler/improvement/regulation-page
- b3239c5 — Show Mackinac website articles on regulation pages with correct images and author line
- 7aa529d — update logic for displaying html content from the mackinac website

---

## v0.2.1 (2026-04-30)

### Highlights
- Recurring tasks: show runs history in the outcome section.
- Recurring tasks: allow setting recurring status via Projects chat.

### Technical details
- Full commit range: `v0.2.0..v0.2.1`
- Diff summary: 5 files changed, 473 insertions(+), 16 deletions(-)

### Commits
- 9d148e9 — set recurring status via projects chat
- 9614d48 — add runs history to the outcome section

---

## v0.2.0 (2026-04-27)

### Highlights
- Tasks: domain + UI + approvals; recurring scheduling.
- Chat: project-aware assistant; auto-apply; version history + restore; persisted chat history.
- Fix: approved task docs + resource links rendering.
- Ops: Docker updates; runtime env config support.

### Database migrations
- `supabase/migrations/20260413161000_create_tasks_domain_tables.sql`
- `supabase/migrations/20260422120000_recurring_tasks_scheduler.sql` (pg_cron recurring scheduler)

### Technical details
- Full commit range: `v0.1.0..v0.2.0`

### Commits
- b590f41 — persist chat history
- d2cef74 — (feat)-create tasks using chat assistant
- ecbf5ee — Merge pull request #65 from dbirmler/refactor/for-dockerfile
- 109b67d — changes for the dockerfile deployment
- cddef54 — feat(tasks): schedule recurring tasks via pg_cron and show next_run_at in UI
- 0c45456 — feat(chat): project-aware assistant with auto-apply edits, inline version history dropdown, and restore
- 78edbaf — fix(projects): render approved task documents and resource links correctly
- f9ab1c6 — wire Tasks tab to backend tasks API with live status and approval actions
- 8ba9b46 — add migration for tables related to tasks feature

---

## v0.1.0 (2026-04-15)

Initial frontend release from `main` after merging `staging`.

### Tag commit
- df97eb81 — v0.1.0 tag target

### Highlights
- Model dropdown moved into templates
- Model selection dropdown added

### Additional notable changes included around v0.1.0
- 32355a4 — Add PDF viewer with text highlighting support (#56)
- 4be16c4 — Add highlight support to document editor and streamline note creation UX (#57)
- c7501c7 — Add browser-like tabbed resource panel to project view (#62)
- 677ec0e — Simplify automations into a task runner with recurring scheduling (#63)
- 7697948 — Add iframe website rendering for archived URLs (#64)
- 3739629 — Add bill feed page for tracking Michigan legislature bills (#52)
