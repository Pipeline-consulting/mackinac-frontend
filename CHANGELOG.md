# Changelog

All notable changes to the Mackinaw Center frontend are documented in this file.

## v0.3.54 (2026-12-31)

### Highlights
- **Searching a section number lists that section first (PIP-1631, backend-owned, no frontend code):** Production reads documents from Supabase since 2026-12-31. In the Library, a Compiled Laws search for `380.1284` listed MCL 388.1760 first, because its title names "MCL 380.1284b", and MCL 380.1284 second. The database search function now puts a document whose own number is the query on top, then documents whose numbers hold every word of the query, then title matches.

### Technical details
- Full commit range: `v0.3.53..v0.3.54`
- Diff summary: 1 file changed, 242 insertions(+), plus this CHANGELOG entry. One migration, no frontend code, no edge function change.
- PIP-1631: `20261231130000_search_exact_citation_first.sql` is a `create or replace` of `search_research_documents` with the same arguments, return columns and grants. Only the first step (`head`, rows that hold every query word in the title or a citation field) changes: each row gets a score used before `ts_rank`: 2 when the query equals its `section_number`, `rule_start`, `article_number` or `opinion_label` (case and outer spaces ignored), 1 when every query word is in those fields, 0 for a title match. `chapter` is not used. Which rows are found, `rank` and `total` do not change.

### Commits
- `8fa370f` - PIP-1631: search lists the document whose own number is the query first

### Deployment notes
- **Merging to `main` applies `20261231130000_search_exact_citation_first.sql` to the production database** ("Deploy Supabase production"). Production search (Library and chat keyword search) uses the function, so the order of results changes as soon as it is applied. It replaces one function; no table, index or row is changed. It has been on the staging database since 2026-12-31.
- To go back, re-apply the function body of `20261230120000_search_ranks_rare_words_first.sql` in a new migration.
- The same job redeploys the edge functions: boot-check them afterwards (OPTIONS returns 200).
- No new environment variable.

## v0.3.53 (2026-12-31)

### Highlights
- **At most one active copy of an article in Supabase (PIP-1631, backend-owned, no frontend code):** `research_documents` keeps the old, inactive copies of an article so that old chat links still open, and one active row. Nothing in the database enforced "only one active", so two RSS runs at the same moment could both insert the same article, and chat and the Library would show it twice. A unique index now makes the second insert fail. This closes the last database item before the backend sets `CORPUS_STORE` to `dual`, which this release does not do.

### Technical details
- Full commit range: `v0.3.52..v0.3.53`
- Diff summary: 1 file changed, 39 insertions(+), plus this CHANGELOG entry. One migration, no frontend code, no edge function change.
- PIP-1631: `20261231120000_one_active_copy_per_article.sql` adds the unique index `research_documents_active_article_unique` on `research_documents (source, article_id)`, partial: `article_id is not null and is_active is not false and stale_marked_for_removal is not true`. Inactive and stale-marked copies are not limited; rows without an `article_id` are not in the index. The same file writes out the service-role-only grants of `search_research_documents` and extends its comment (corpus-wide word weights, the 40-word cap, where the previous body is). The function body is not changed.

### Commits
- `472b715` - PIP-1631: one active copy per article in research_documents, and search function grants written out

### Deployment notes
- **Merging to `main` applies `20261231120000_one_active_copy_per_article.sql` to the production database** ("Deploy Supabase production"). It builds one unique index on about 94,000 rows and changes no row. Production holds 0 duplicate active articles (checked 2026-12-31); the index would refuse to build otherwise. It has been on the staging database since 2026-12-31.
- It must be on production before `CORPUS_STORE` is set to `dual`.
- The same job redeploys the edge functions: boot-check them afterwards (OPTIONS returns 200).
- No new environment variable.

## v0.3.52 (2026-12-30)

### Highlights
- **Supabase keyword search finds the document a full question names (PIP-1631, backend-owned, no frontend code):** One migration replaces the database function `search_research_documents`. For a full chat question, its last step ranked the first rows it happened to find, so a question such as "What does MCL 380.1284 say about the minimum length of the school year?" rarely returned that section. That step now picks its candidates by how rare each word is, and counts a word in the title or citation twice more. Nothing in production calls the function until the backend sets `CORPUS_STORE` to `dual` or `supabase`, which this release does not do.

### Technical details
- Full commit range: `v0.3.51..v0.3.52`
- Diff summary: 1 file changed, 244 insertions(+), plus this CHANGELOG entry. One migration, no frontend code, no edge function change.
- PIP-1631: `20261230120000_search_ranks_rare_words_first.sql` is a `create or replace` of `search_research_documents` with the same arguments, return columns and grants (service role only). The phrase path and the first two steps (all words in the title or citation, then all words anywhere) are unchanged. The any-word step gives each word the weight `ln(1 + 100000 / documents holding it)` (the count stops at 20,001), takes up to 5,000 documents per word from each of the two indexes, and orders by the summed weight, divided by a length factor, plus twice the weight for a word in the title or citation. `rank` and `total` mean the same as before, so the backend needs no change.
- Measured on the staging database with backend v0.3.53 against Mongo, 50 real past chat questions: Mongo's first result is in the Supabase top 10 for 25 (was 4), the same first result for 11 (was 3). Library search is unchanged (25 of 30 terms). A search takes about 1.4 s (old function about 1.0 s, Mongo about 0.8 s). Ten chat questions answered on both stores cite the same main document.

### Commits
- `738b260` - PIP-1631: Supabase keyword search picks any-word matches by word rarity, not the first rows found

### Deployment notes
- **Merging to `main` applies `20261230120000_search_ranks_rare_words_first.sql` to the production database** ("Deploy Supabase production"). It only replaces one function; no table, index or row is changed. It has been on the staging database since 2026-12-30.
- No backend release is needed. Production does not call the function while `CORPUS_STORE` is unset. Re-run the side-by-side search test on production data before `CORPUS_STORE` is changed.
- The same job redeploys the edge functions: boot-check them afterwards (OPTIONS returns 200).
- No new environment variable.

## v0.3.51 (2026-12-30)

### Highlights
- **The Library search box keeps focus while typing (PIP-1666):** In Compiled Laws and Admin Code, the search box lost focus after every character, so a query like `380.1284` needed a click back into the box for each digit. The search box and the results list were components declared inside `HomePage`, so every state change rebuilt them and React replaced the input. They are now plain elements, and the same input stays focused while typing and after results load. Two more faults on the same page are fixed: each search start or clear was sent twice, and a slower earlier search (`380`) could finish last and replace the results of the newer one (`380.1284`). The results view also no longer resets when a search returns.
- **Document links in a saved chat answer open in the app (PIP-1713):** A saved answer keeps the host it was made on, so a document link in an older answer could open the Netlify staging site in a new tab. A `/regulation/<id>` or `/document/<id>` link with a Mongo or UUID id now counts as an app page on any host: the chat page opens it in the document tab, and Ask JACK, the side panel and the link menu open it on the current host. A page on another site with a different id shape, such as a Federal Register `/regulation/2025-01234`, is still an outside link and opens in a new tab.
- **Database functions for document search and the Library in Supabase (PIP-1631, backend-owned, no frontend code):** Three migrations add functions over `research_documents` for the backend's switch of documents, Library and search from Mongo to Supabase. Nothing calls them until the backend sets `CORPUS_STORE` to `dual` or `supabase`, which this release does not do.

### Technical details
- Full commit range: `v0.3.50..v0.3.51`
- Diff summary: 11 files changed, 485 insertions(+), 24 deletions(-), plus this CHANGELOG entry. Three migrations, no edge function change.
- PIP-1666: `src/pages/HomePage.tsx` only. `HeaderControls` and `DocumentListWithPagination` are replaced by the plain elements `searchBox` and `documentList`. `isSearching` is derived from `searchQuery` instead of being set inside the fetch effect it also triggered. The fetch effect ignores a reply from a search that has been replaced.
- PIP-1713: `src/utils/linkTransform.ts` (new `DOCUMENT_PAGE` pattern and `isAppDocumentPath`, used by `isAppUrl`; the rule trusts the id's shape, not the host), `src/utils/resourceUrl.ts` (`isWebsiteUrl` returns false for a document page on any host), `src/components/DocumentLinkWrapper.tsx` and `src/components/LinkActionMenu.tsx` (app links open as a path on the current host), with tests. No backend change.
- PIP-1631: `20261224120000_search_research_documents.sql`: `search_research_documents(q, phrases, slop, any_phrase, p_source, p_source_id, p_offset, p_limit, p_candidates)` (ranked full-text search; ranks at most `p_candidates` rows and `total` stops there; quoted phrases are checked against the text), plus `research_documents_head_tsv` and its GIN index over title and citation fields. `20261224120100_library_dropdowns.sql`: `library_dropdowns(p_source_id, p_kind, p_chapter, p_statute, p_department, p_bureau)` returns the Library dropdown lists in one call, in a fixed order. `20261224120200_corpus_helper_functions.sql`: `engaged_mcl_sections(p_source)`, `distinct_act_documents(p_source, p_name)`, and indexes on `article_number` and `chapter`. All are service-role only.

### Commits
- `48b2b19` - PIP-1631: database functions for document search and Library dropdowns in Supabase
- `6051488` - PIP-1666: Library search keeps focus while typing, sends each search once, and ignores late results
- `4f6a61a` - PIP-1666: derive isSearching from searchQuery instead of setting it in the fetch effect
- `c53ccce` - PIP-1666: derive isSearching from searchQuery instead of setting it in the fetch effect
- `440dfdf` - PIP-1666: derive isSearching from searchQuery again (c53ccce undid it)
- `970e779` - PIP-1713: chat document links open in the app whatever host the answer was made on
- `9484f2c` - PIP-1713: Ask Jack and the side panel open document links from another host in the app
- `f501f12` - PIP-1713: link menu opens app links from another host on this one

### Deployment notes
- **Merging to `main` applies the three `202612241200xx` migrations to the production database** ("Deploy Supabase production"). They only add functions and three indexes; no table and no row is changed. They have been on the staging database since 2026-12-24.
- Pairs with backend v0.3.53. The order does not matter: nothing calls the new functions until the backend's `CORPUS_STORE` is changed, and that is a later, separate step.
- The same job redeploys the edge functions: boot-check them afterwards (OPTIONS returns 200).
- No new environment variable.

## v0.3.50 (2026-12-22)

### Highlights
- **Two gaps in the new project chat are closed (PIP-1674 follow-up, New UI testers only):** Review of the project chat found two cases where the screen and the document could disagree. If the editor's save failed or hung, the question was never sent and nothing was shown; it is now sent after at most 3 seconds, and JACK answers from the last saved text. And pressing Stop after JACK had started saving an edit left the editor on the old text until a reload, with no "saved" message; the chat now checks 2 and 7 seconds after Stop for a version it was not told about, puts it in the editor and says so. Touched: `src/components/projects/ProjectAskJack.tsx`.
- **The project chat runs on the Ask JACK agent (PIP-1674, New UI testers only):** The chat on a project's page was a separate, older assistant: it could not search Michigan law, showed no sources, did not stream and forgot the chat on reload. With the New UI switch on, the same left panel now shows a chat on the Ask JACK agent. Answers stream with steps, Stop, Try again, New chat, a Sources list and a web search switch. JACK can search the library and read the text of the project's linked laws. The chat is saved: it is in chat history under the project's name and is shown again when the project is opened again in the same browser. What the old chat did is kept: JACK edits the open document (saved as a new version, with the "Applied" badge), the version menu restores a version, a task draft shows as a card with Approve, Reject and the repeat options, the Output template menu, and thumbs up and down with a comment. The page sends ids only (`page_context` kind `project`); JACK reads the saved document, so the chat waits for the editor's last save before it sends. The paperclip is not in the new chat: in the old one it uploaded a file the assistant never received. A task card from an earlier visit shows without Approve, so a task is not created twice. Everyone else keeps the old chat, unchanged. Needs backend PIP-1674 (steps 1 and 2). Touched: `src/components/projects/ProjectAskJack.tsx` and `TaskProposalCard.tsx` (new), `src/components/ask-jack/AskJackMessageList.tsx` (the panel's message list, moved out to be shared), `src/hooks/useAskJackChat.ts`, `src/hooks/useFollowAnswer.ts`, `src/lib/askJack.ts`, `src/types/askJack.ts`, `src/pages/ProjectDetailPage.tsx`.
- **Ask JACK in the Library (PIP-1090, New UI testers only):** The Ask JACK panel from the Bills page now also opens on the Library page and on a full document page. JACK knows the open law, rule, opinion, article, analysis or bill text, so "What does this say in plain words?" is enough. With no document open it knows the list on screen and its filters. Beside an open document, the Library's left column hides while the chat is open on screens narrower than 1440px. The Recently viewed tab has no button, because it has nothing to ask about. A chat goes on when moving between Bills and the Library. With the switch off nothing changes. Needs the Research API release that accepts `library_doc` and `library_list`; before it, JACK answers without knowing what is on screen.

### Technical details
- Full commit range: `v0.3.49..v0.3.50`
- Diff summary: 14 files changed, 1214 insertions(+), 180 deletions(-). No migration and no edge function change.
- Everything in this release is behind the New UI switch (`useNewUI`, `VITE_NEW_UI_EMAILS`). With the switch off, or for a user who is not a tester, the Library and the project page are as before, and the old project chat (`src/components/ChatPanel.tsx`) is not changed.
- PIP-1090 (Library): `src/pages/HomePage.tsx` and `src/pages/RegulationDetailsPage.tsx` register what they show (`library_doc`, `library_list`) and mount the Ask JACK button and panel.
- PIP-1674 (project chat): new `src/components/projects/ProjectAskJack.tsx` and `TaskProposalCard.tsx`; `src/pages/ProjectDetailPage.tsx` shows it in the left panel when the switch is on. The panel's message list moved to `src/components/ask-jack/AskJackMessageList.tsx` and `src/hooks/useFollowAnswer.ts` so both chats use it. `src/hooks/useAskJackChat.ts` takes two optional settings: `onAction` (a document edit or a task draft from the `final` frame) and `storageKey` (the chat's id is kept in `localStorage` per user and project and loaded again with `api.getConversation`).
- The page sends ids only (`page_context` kind `project`): the Research API reads the saved document, so the chat waits up to 3 seconds for the editor's last save before it sends.

### Commits
- `45188d6` - PIP-1090: Ask JACK in the Library, for New UI testers
- `7c06a24` - PIP-1674: the project chat runs on the Ask JACK agent (New UI testers only)
- `8e95d6a` - PIP-1674: project chat sends the question when a save fails, and shows an edit made before Stop

### Deployment notes
- Pairs with backend v0.3.52, which accepts the `library_doc`, `library_list` and `project` kinds and the project tools. Merge the backend first. Until it ships, a tester's Ask JACK in the Library answers without knowing what is open, and the new project chat answers but cannot edit.
- No migration. Merging to `main` still runs "Deploy Supabase production", which redeploys the edge functions: boot-check them afterwards (OPTIONS returns 200).
- No new environment variable. `VITE_NEW_UI_EMAILS` is already set on production.

## v0.3.49 (2026-12-16)

### Highlights
- **A chat opened again mid-answer no longer spins forever (PIP-1665, frontend half of PIP-1635):** Hassan Mehmood found an answer stuck on "Working on your question…" with the timer counting for minutes, while the server had saved it in 26 seconds. The chat page keeps a copy of the chat for the browser tab, and a chat page opened again (back from Library or Projects, or a second tab that copied the first) restored an answer still on its way as if it were streaming, with nothing to finish it. It now comes back as interrupted, with a Try again button, and the page looks for the saved answer on the server right away and again over about a minute (5 checks), so the answer usually replaces the notice on its own; the checks start again on a later visit, and stop when the reader asks something else, starts a new chat or leaves. A regenerate that was interrupted goes back to the earlier answer, with its own text and references only, and a note that the new one may still be saved (reopen the chat from History to see it); the note shows once. `/` and `/chat` now keep the same chat page, so an answer keeps streaming when the reader moves between them. Opening another conversation by link while an answer streams (a starred conversation in the sidebar) leaves the composer ready, and the answer left behind still finishes and is saved; if that conversation fails to load, the streaming answer keeps its Stop button. A question typed with a space or line break at the end now matches its saved answer, so Try again (PIP-1642) shows it instead of asking a second time. Known limits: Try again pressed before the server has saved the answer asks again, and after an earlier regenerate in the same chat the saved answer is not found (a regenerate stores its question again); a follow-up needs a turn id from the server.
- **A saved web page scrolls again when it was saved with a pop-up open (PIP-725):** Michael Van Beek saved a Detroit Free Press article to a project and could not scroll its Website view, and its PDF was shaded. The page had been captured while a "Special offer" subscription pop-up was showing, and the lock the site puts on the page while one is open (`overflow: clip`, `pointer-events: none`, `user-select: none` on `<html>`) was saved with it. The snapshot runs no script, so nothing could close it. As soon as the snapshot is parsed, the viewer lifts the lock on a page that carries a whole-page `pointer-events: none` (removing nothing yet), and once its images and stylesheets have loaded removes an open pop-up and any lock left, so the page scrolls and its text can be selected and highlighted. Its link handling now starts at the same early moment, so a click before the page has finished loading stays in the snapshot, and an in-page search runs again on load so its count leaves out the removed pop-up. A page with no pop-up keeps its own overflow and any fixed background of its own. A pop-up that is or holds an `<article>`/`<main>`, or holds a quarter of the page's text, is kept, a dialog wrapper with no box of its own (Headless UI) is removed when what it holds is showing, a page fixed in place by `<html>` as well as `<body>` is unlocked (a story opened as a modal over a feed is the page), a saved `<dialog open>` is left in place (it is the page's own, or no longer covers it), a shade with no z-index is removed too, a full-screen iframe, canvas, video or image (a document viewer, a map) and a layer framing one are the page and stay when the page has little text of its own (over an article it is a consent wall drawn in an iframe, and is removed), a pop-up slid off screen or faded out counts as closed while one still opening does not (a snapshot replays its slide or fade in; the page fading or sliding in itself, or a scroll-driven animation, opens nothing), a full-screen pop-up with no dialog role is still found on `load` after the early pass has lifted the page's lock, and a lifted lock never leaves `<body>` scrolling inside itself. This also fixes snapshots saved before. The Research API now removes the pop-up before it captures a page (mackinac-backend, same ticket). A PDF saved before still shows the shading; saving the link again makes a clean one.
- **Ask JACK on the Bills page (PIP-1090, New UI testers only):** Michael Van Beek wants to ask about a bill without leaving it and explaining which bill he means. With the New UI switch on, the Bill Tracker and each open bill have an **Ask JACK** button that opens a chat beside the page. It already knows the open bill (and the text version on screen), or, with no bill open, the list and its filters, so "What does this bill do?" is enough. It is the same agent as the Chat page, and the chat is saved in the normal history under a title such as "HB 4177: What does this bill do?". Opening another bill keeps the chat going and switches what JACK sees; each question shows which bill it was about. On a small screen the chat covers the bill, with a Back button. With the switch off nothing changes. Needs the Research API release that accepts `page_context`; before it, JACK answers without knowing what is on screen.
- **A bill the expert already answered leaves "waiting" in My bills (PIP-1664):** James Hohman answered three bills, but My bills still showed them as waiting. Only the reply form (the email link) marked a request as answered. Experts also answer by setting the bill's position or priority themselves, or by flagging the bill to another expert. A database trigger now counts both as the expert's answer: the bill's position and priority become the answer, and a flag is recorded as "Passed to <name>: <note>". The answer is kept current while the expert keeps editing on the bill page, and an answer sent through the reply form is never overwritten. A change by anyone other than the assigned expert leaves the request open. New column `bill_expert_requests.response_source` (`form`, `bill_page`, `flag`). The migration also closes the 5 requests stuck in production (3 for James, 2 for Michael Van Beek). Deploy: apply `20261215120000_expert_request_closes_on_bill_answer.sql`, then redeploy `submit-expert-response`.

### Technical details
- Full commit range: `v0.3.48..v0.3.49`
- Diff summary: 24 files changed, 1392 insertions(+), 65 deletions(-). One migration: `supabase/migrations/20261215120000_expert_request_closes_on_bill_answer.sql` (PIP-1664). One edge function change: `submit-expert-response`.
- PIP-1090: `src/contexts/AskJackContext.tsx`, `src/hooks/useAskJackChat.ts`, `src/components/ask-jack/` (button and panel), `src/lib/askJack.ts`; used in `FeedPage.tsx`, `FeedHeader.tsx` and `BillDetailSheet.tsx`. It shows only when `useNewUI()` is enabled: the email is in `VITE_NEW_UI_EMAILS` and the person turned the switch on.
- PIP-1664: the migration adds `bill_expert_requests.response_source` and triggers on `mcpp_positions` and `bill_expert_flags`. `submit-expert-response` now writes `response_source = 'form'`.
- PIP-725: `releaseSnapshotLocks()` in `src/utils/iframeSnapshotUtils.ts`, called from `src/components/projects/IframeArchivedView.tsx`. It follows the same rules as the Research API's capture.
- PIP-1665: `src/pages/ChatPage.tsx` restores a `chatPageSnapshot` message still marked `isStreaming` through `endUnfinishedAnswer` (`src/utils/unfinishedAnswer.ts`, with `failStreamingMessage` and tests): a first answer becomes `failed` with `CHAT_INTERRUPTED_TEXT`, a regenerate returns to the version before it, taking `content`, `answer`, `references` and `sources` from that version only and clearing `streamingAnswer`, `streamingReferences` and `streamSteps`. The corrected copy is written back to `sessionStorage` at once. `awaitedAnswer` drives the server checks (`AWAITED_ANSWER_CHECK_DELAYS_MS`, `savedAnswerForRetry`, `withSavedAnswer`); a restored notice with `CHAT_INTERRUPTED_TEXT` re-arms them. `loadConversationFromAPI` clears `streamAbortRef` and `isLoading` only after the conversation has loaded, for both the History panel and `?conversation=` links. `savedAnswerForRetry` compares the question trimmed, as the server stores it. `src/App.tsx` renders `/chat` as `<MobileAdvancementRedirect enabled={false}><ChatPage /></MobileAdvancementRedirect>`, the same tree as `/`, so React keeps one `ChatPage`; `MobileAdvancementRedirect` takes the new `enabled` prop (default `true`). No backend change.

### Commits
- `4cb57ef` - PIP-725: A saved web page with a pop-up open scrolls again - the Website view removes the pop-up and lifts its lock, so text can be selected and highlighted, including in pages saved before
- `3e7c7fd` - PIP-725: Review fixes - the viewer keeps a story opened as a pop-up over a feed and a dialog that belongs to the page, and removes a dark shade with no z-index (same rules as the capture); in-page search runs again once the page loads, so its count leaves out the removed pop-up; the early check stops after 10 seconds; the docs say what the early pass really does
- `f65189e` - PIP-1664: Count an expert's answer on the bill page or a flag as answering their request
- `0675b62` - PIP-1665: A chat opened again mid-answer no longer spins forever - it shows the answer as interrupted with Try again, then shows the saved answer once the server has it (a regenerate goes back to the earlier answer, with a toast); / and /chat keep the same chat page; a question typed with a trailing space now matches its saved answer, so Try again no longer asks it twice
- `cc017eb` - PIP-725: Review fixes - the viewer keeps a full-screen iframe, canvas or video page, leaves a pop-up slid off screen or faded out in place, and lifts a lock without leaving body scrolling inside itself (same rules as the capture)
- `9c03b7f` - PIP-725: Review fixes - the viewer removes a consent wall drawn in a full-screen iframe and a pop-up that fades in or appears after a delay again; a panel with no size yet still loses its dialog
- `baf7336` - PIP-725: Review fixes - the viewer removes a pop-up that slides in and a full-screen pop-up with no dialog role after its early pass lifted the lock; a failed cleanup no longer stops links and highlights from attaching
- `9645a7a` - PIP-725: Review fixes - the viewer leaves closed pop-ups alone when the page fades or slides in, or has a scroll-driven animation; only the pop-up itself opening counts
- `61e250b` - PIP-1665: Review fixes - a rolled-back regenerate no longer shows the half-written new text; opening another conversation by link while an answer streams leaves the composer ready; the check for the saved answer starts again on a later visit
- `ab625d9` - PIP-1665: Review fixes - a rolled-back regenerate shows only the earlier answer's own text and references and is saved back corrected, so its note shows once; a conversation link that fails to load keeps Stop; the note no longer invites a second regenerate; CHANGELOG entry added
- `232f479` - PIP-1090: Ask JACK on the Bills page, for New UI testers
- `6456568` - PIP-725: Review fixes - the viewer removes a pop-up whose dialog wrapper has no height, keeps an article that is itself the modal, and unlocks a page fixed in place by <html> (same rules as the capture)

### Deployment notes
- Pairs with backend v0.3.51, which accepts `page_context` (PIP-1090). Merge the backend first. Until it ships, JACK answers without knowing what is on screen.
- One migration: merging to `main` runs "Deploy Supabase production", which applies `20261215120000_expert_request_closes_on_bill_answer.sql` and then redeploys every edge function. That order matters: `submit-expert-response` writes the new column, so the reply form fails if the function ships without the migration.
- **PIP-1664 changes existing data:** the migration closes the expert requests that were already answered on the bill (5 when the ticket was written: 3 for James Hohman, 2 for Michael Van Beek).
- Boot-check the edge functions afterwards (OPTIONS returns 200).
- No new environment variable. `VITE_NEW_UI_EMAILS` is already set on production.

## v0.3.48 (2026-12-14)

### Highlights
- **Website links in a chat answer open the real page in a new tab (PIP-1626):** Michael Van Beek found that clicking a website link in the chat opened a side panel instead of the page. A click now opens the page itself in a new browser tab, with no panel, whether the link is in the answer, its References or its Sources. Nothing is copied or saved by a click: a copy of the page is made only when the user presses the Save icon after the link and picks a project (which already confirms the save, and says why if the page could not be copied). Links to JACK's own pages (laws, bills, library documents) and each source's "Original" link work as before. A file the user uploaded opens in the chat's file viewer from the References and Sources lists too, as it already did from the answer's text. Only a file on the app's own storage counts as one: a website link that merely looked like a file link (a `token=` or `signature=` in its address, or a file another site hosts) used to open in the viewer with no Save icon, and now opens its page like any other. Cmd/Ctrl-click, middle-click and Enter on a link open the new tab too. A link written with an upper-case scheme (`HTTPS://`) is now treated as any other web link; in a document's text it used to replace the app in the same tab. This applies to the main chat only: the project assistant's and a document's chat still open the preview panel, as do the other places that use it (document pages, the "Discussing" banner, a fiscal analysis's PDF link), because they have no Save icon yet.
- **New Memory tab in Settings (PIP-1640):** Michael Van Beek asked for JACK to remember things across chats. The Research API now saves short facts about each user after their chats (role, topics, answer preferences, bills, projects) and uses them in later chats and in the project assistant. Settings > Memory lists the facts grouped by tag. A user can edit or delete a fact, add one by hand, clear all (after a confirm), and turn memory off. Off means nothing new is saved and nothing is read into answers. The new migration `20261211120000_user_memories.sql` adds the owner-only table `user_memories` and `profiles.memory_enabled` (on by default). Until it is applied, the tab shows an empty list and the switch shows as on. Touched: `src/hooks/useMemories.ts`, `src/components/settings/MemorySettings.tsx`, `src/pages/SettingsPage.tsx`, the migration.
- **Old and non-current laws and bills carry one clear orange marker (PIP-1641):** Michael Van Beek read an old bill and could have taken it for a current one. Three kinds are now marked the same way: a historical session law ("Historical law"), a repealed Compiled Laws section ("Repealed") and a bill from a session that has ended ("Past session · 2023–2024"). The marker is a small solid orange badge, a colour no source badge uses, in the library results and chapter lists, Recently viewed, the chat's Sources list, and the Bill Tracker cards and bill header, and an orange "Not current" box above the text on a document page (full page and side panel) and under a past bill's header. Current laws and bills show nothing. A session law's notice used to sit as a "Disclaimer:" line at the bottom of the page; it is now at the top. Administrative Code rules have no marker of their own: the code holds only rules in force, so only a rule the backend flags as repealed would be marked. A bill is "past" when its session started before `DEFAULT_LEGISLATIVE_CYCLE`, so bills from the next session are not marked before that constant is moved on. The search dropdown and the prior-bills list use the same marker.
- **Archive projects from the Projects list (PIP-1636):** Michael Van Beek's Projects list kept growing, and deleting meant opening each project. Each row on Projects now has a ⋯ menu with **Archive** and, for a project you own, **Delete** (the same confirmation as inside the project, which now names everything that goes with it: documents, saved library documents (which stay in the library), links, files and notes, not only the documents written in it; counted when the dialog opens, so items added elsewhere since the page loaded are included). An archived project moves to the new **Archived** tab, where **Restore** brings it back; the toast after archiving also has **Undo**. Archiving is per person: it hides the project from your own list, the sidebar's Starred section and the "Save to project" pickers (links, library documents and highlights), not from the owner or other members, and a member can archive a shared project. A picker still shows an archived project that already holds the item or is the one selected. An archived project still opens by its link, with a bar that says it is archived and a **Restore** button. It keeps its star, its contents and its "Updated" time.
- **Links in chat answers no longer carry `utm_source=openai` (PIP-1638):** Michael Van Beek asked for clean links. The chat now removes that one parameter from the links in an answer and in its References list as they are shown, saved conversations included, in the main chat, the project assistant and document chat. Copying an answer gives the clean links too. Other `utm_` values are kept, because they belong to the source's own address. A link saved to a project before this change still shows as saved.

### Technical details
- Full commit range: `v0.3.47..v0.3.48`
- Diff summary: 52 files changed, 2015 insertions(+), 143 deletions(-). Two migrations: `supabase/migrations/20261210120000_project_archives.sql` (PIP-1636) and `supabase/migrations/20261211120000_user_memories.sql` (PIP-1640). No edge function change.
- PIP-1640: `src/hooks/useMemories.ts`, `src/components/settings/MemorySettings.tsx`, `src/pages/SettingsPage.tsx`. The migration adds the owner-only table `user_memories` and `profiles.memory_enabled` (on by default).
- PIP-1641: `src/utils/nonCurrent.ts` decides what is non-current and `src/components/NonCurrentMarker.tsx` draws the badge and the "Not current" box; used in the library, document view, chat Sources, Recently viewed and the Bill Tracker components.
- PIP-1636: `src/hooks/useProjectArchives.ts`, `src/lib/projectArchives.ts`, `src/components/projects/DeleteProjectDialog.tsx`, `src/pages/ProjectsPage.tsx`, `src/pages/ProjectDetailPage.tsx`. The migration adds the per-person table `project_archives`. The delete dialog counts what the project holds when it opens (`src/hooks/useProjectContents.ts`, `src/lib/projectContents.ts`).
- PIP-1626: `src/pages/ChatPage.tsx` no longer opens the preview panel for a website link; `src/utils/chatMarkdown.ts`, `src/utils/resourceUrl.ts` and `src/utils/linkTransform.ts` decide which links are web pages, app pages or uploaded files (only a file on the app's own storage opens in the file viewer); `src/components/DocumentLinkWrapper.tsx` takes a new `webLinksInNewTab` prop, set in the main chat, and checks the scheme without regard to case.
- PIP-1638: `src/utils/chatTracking.ts` removes the parameter after markdown parsing; `src/utils/savedLinks.ts` still matches links saved with it.

### Commits
- `e13c434` - PIP-1638: remove utm_source=openai from chat links as shown, including the References list; other tracking values stay
- `4f11c79` - PIP-1638: Botterfly fixes - leave fragments alone, remove repeated separators with the parameter, drop the string-built EMPTY_QUERY, assert References HTML exists before checking it
- `db55780` - PIP-1638: Hassan fixes - end the value at closing punctuation, emphasis, a table bar, quotes or another address; never take an entity's & as a separator; clean addresses with an apostrophe, repeated parameters, and wait for a streaming address to finish; skip ~~~ and double-backtick code
- `30f261c` - PIP-1638: Hassan fixes round 2 - clean links after markdown parsing instead of scanning text; old saved links with utm_source=openai still match; stopped answers cleaned; named entities no longer split the query
- `bba76f5` - PIP-1641: Mark historical session laws, repealed sections and past-session bills with one amber marker in the library, document view, chat Sources and Bill Tracker
- `1c9983d` - PIP-1641: Review fixes - session law notice shown once, next-session bills not marked past, banner kept out of highlights, marker in search and prior bills, stricter repeal match, session badge kept on My Bills cards
- `531663e` - PIP-1641: Botterfly fixes - compute the past-session marker once per render, explain the two session checks, mark range repeal headings, stop marking 'Repealed <year> legislation' catchlines
- `db5e5fe` - PIP-1641: Hassan fixes - chat Sources and Recently viewed read the session and repealed flag, more repeal wordings (PA, Eff., by Act), solid orange marker distinct from source badges
- `4fe6d6d` - PIP-1636: Archive projects from the Projects list - per-person project_archives table, Archive/Restore/Delete row actions, Archived tab, archived projects hidden from Starred and save pickers, restore bar on the project page
- `6fdcb3e` - PIP-1636: Review fixes - delete dialog keeps its text while closing, overlapping archive changes no longer undo each other, highlight keeps its own archived project, Projects says when archives fail to load, note on removed members' rows
- `f5acf57` - PIP-1636: Debugger fixes - copy search params before changing the tab, Archived tab link waits for the archive list instead of showing Active first
- `ab6a33e` - PIP-1640: Memory tab in Settings and user_memories migration
- `855a8ba` - PIP-1626: Website links in a chat answer open the real page in a new tab - no side panel and no snapshot on click; Save keeps a copy
- `cd63d46` - PIP-1626: Review fixes - uploaded files in References and Sources open in the file viewer, not a new tab; project delete message lists everything it deletes (PIP-1636 follow-up)
- `7a58807` - PIP-1626: Review fixes - upper-case web links no longer replace the app; project delete message says library documents are kept
- `4fa67e4` - PIP-1626: Review fixes - only files on our own storage open in the file viewer; project delete message counts in the database

### Deployment notes
- Pairs with backend v0.3.50, which saves and uses the memory facts (PIP-1640). Merge this release first, so the `user_memories` table exists before the API writes to it. Until the API ships, Settings > Memory shows an empty list.
- Two migrations to apply: merging to `main` runs "Deploy Supabase production", which applies `20261210120000_project_archives.sql` (PIP-1636, new table `project_archives`) and `20261211120000_user_memories.sql` (PIP-1640, new table `user_memories` and column `profiles.memory_enabled`). Both only add; no existing data changes.
- **PIP-1636:** until its migration runs, the SPA hides the archive controls and the Archived tab; Delete from the list works without it.
- The Deploy Supabase job still redeploys every edge function on merge; boot-check them afterwards (OPTIONS returns 200).

## v0.3.47 (2026-12-09)

### Highlights
- **A chat answer that fails shows a clear message and a "Try again" button (PIP-1642):** Michael Van Beek asked a follow-up question and the answer was only the words "network error". A backend release had cut the connection mid-answer, and the chat printed the browser's own error text as if it were the answer. Now a failed answer keeps whatever text had arrived and shows a notice under it: "The connection dropped before the answer finished. Please try again.", "The server could not answer this question (error 500). Please try again." or "The server ran into a problem answering this question. Please try again." The server's own error text (a model or database error) is no longer shown either; it goes to the browser console. **Try again** first checks whether the server finished and saved the answer anyway, and shows that answer if so. Otherwise it asks the same question again in the same place; the question is not added a second time, and the failed attempt is not kept as a version to page back to. An answer stream that ends early without an error, which used to leave the "working" state on screen, shows the same notice. The matching backend change lets a release finish the answers it is already writing.
- **The AG opinion notice in chat is a short grey footnote (PIP-1637):** Michael Van Beek said the long red box under an answer's sources was not needed. An answer that links an Attorney General opinion now shows a short note in muted text: an informational copy from michigan.gov, not the signed official opinion, and an interpretation of law, not enacted law or a Mackinac Center position. The historical (1838–1962) notice is shortened the same way. Which answers get a notice is unchanged, and the opinion's own document page keeps the full text.
- **Assigning a department or priority no longer stamps the position (PIP-1643):** Michael Van Beek set a department on SB 935 and a "Position set by" line appeared with no position chosen. Every save wrote who and when, so a department, priority or watch change could also replace the name of the person who had set the position. Now only a position save writes them, on one bill or a tie-barred package, and the line shows only when the bill has a position. Picking the position a bill already has (or applying it to a package where some bills have it) keeps the earlier name and time: a new database trigger, `mcpp_positions_keep_position_stamp`, keeps the stamp whenever a save leaves the position unchanged, so it also holds for a save that races someone else's change. Bills stamped wrongly with no position stop showing it. Where an earlier save already replaced the name or time on a real position, the original cannot be recovered.

### Technical details
- Full commit range: `v0.3.46..v0.3.47`
- Diff summary: 12 files changed, 513 insertions(+), 125 deletions(-). One migration: `supabase/migrations/20261207170000_mcpp_positions_keep_position_stamp.sql` (PIP-1643). No edge function change.
- PIP-1642: `api.simpleChatStream` no longer passes the browser's `error.message` or a server `error` frame's text to `onError`. A broken connection gives `CHAT_CONNECTION_LOST_MESSAGE`, a non-2xx response throws `ChatStreamHttpError` (the status is a property, not parsed from the text) and gives a message with the status, an `error` frame gives `CHAT_SERVER_ERROR_MESSAGE`, and a stream that ends with no `final`, `completion` or `error` frame is reported as a lost connection. The raw error is still logged to the console. In `ChatPage.tsx` the three stream error handlers call `failStreamingMessage`, which sets client-only `failed` and `errorText` on the message instead of writing the error into `content`. Try again calls `handleRetryFailedMessage`: it reads the saved conversation (`api.getConversation`) and shows the stored answer with `finalAnswerFields` when `savedAnswerForRetry` (`src/utils/savedAnswerForRetry.ts`, with unit tests) says it is this attempt's: the stored tail is this question followed by a finished answer, the stored conversation has as many user messages as the screen has up to this question, and no earlier answer on screen (current content or a version) is that same text. The count keeps an earlier turn with the same text ("continue") from being shown when this attempt never reached the server; the on-screen check covers a regenerate, which stores its question again while the screen keeps one bubble; otherwise, or when the read fails, it calls `handleRegenerateMessage`. `handleRegenerateMessage` starts a failed message with an empty version list, and its `onError` shows the failure again when there is no earlier version to restore (a toast otherwise). `failed` is not stored, so a reloaded chat does not show the notice.

### Commits
- `e4e17d7` - PIP-1643: only a position save stamps 'Position set by', so a department or priority change (one bill or a tie-bar package) no longer adds or replaces it; block a position save when the user can't be read, and skip the setter lookup on bills with no position
- `e43bd92` - PIP-1643: Botterfly fix - check that department and watch also save with no user
- `ecc8fd9` - PIP-1643: Hassan fix - re-picking a bill's current position keeps its 'Position set by'; the save hooks read the saved position first and leave unchanged bills out
- `6ccdf02` - PIP-1643: Hassan fixes - keep 'Position set by' in a database trigger when a save leaves the position unchanged; always write every bill and patch each with its own stamp
- `00dc825` - PIP-1637: show the AG opinion notice in chat as a short grey footnote instead of a long red box, for current and historical opinions
- `ae564d6` - PIP-1637: Botterfly fixes - header says one grey note per notice, historical note keeps 'michigan.gov', tests pin each legal point of the chat notes
- `6e0a1ac` - PIP-1642: a failed chat answer shows a clear message and a Try again button.
- `dd8ac85` - PIP-1642: review fixes for the failed-answer state.
- `bdd2440` - PIP-1642: Try again shows a saved answer only when it is this attempt's.
- `8c1d90f` - PIP-1642: Try again does not show an answer that is already on screen.

### Deployment notes
- Pairs with backend v0.3.49, which lets a release finish the answers it is already writing (PIP-1642). The frontend part works on its own: a failed answer shows a clear notice with Try again instead of "network error".
- One migration to apply: merging to `main` runs "Deploy Supabase production", which applies `20261207170000_mcpp_positions_keep_position_stamp.sql` (PIP-1643, a trigger on `mcpp_positions`; no data change).
- The Deploy Supabase job still redeploys every edge function on merge; boot-check them afterwards (OPTIONS returns 200).

## v0.3.46 (2026-12-04)

### Highlights
- **A stray link tag in a chat answer no longer deletes the text around it (PIP-809):** Follow-up to the chat clean-up of PIP-729/PIP-730. The chat turns a model's HTML links (`<a href>`) into ordinary links and hides signed storage addresses, and two of its checks read from a link's opening tag up to its end with no limit on what lay in between. When a model left a link tag open or cut it off, the clean-up ran on to the next link, tag or `>` and replaced everything in between, whole sentences and paragraphs, with one link or with nothing ("the ratio a > b holds" lost its first half). The same happened to an ordinary web link, not only a storage one. Every pass that reads a link tag now uses one rule for what a tag looks like: its attributes (a name, `=`, a value in quotes or without spaces; only `download` and the `rel` words may stand alone), never running across a blank line or into another link. A tag that never ends loses only itself and keeps the words after it, and a lone `<a` with no tag shape has its `<` escaped, so it shows as written and `0<a<1` or `if x<a` keeps its meaning (left raw, the chat page's HTML step opened a link there that ran over the rest of the answer); if its address is a signed storage address, that address becomes a normal named link rather than half-visible text. A link already closed is not taken for the owner of an address after it (`</abbr>` no longer counts as `</a>`). The storage-link rescue follows the same rule: a storage address belongs to a tag only as its `href` (after attributes of that shape, on one line or several) or as the first thing in its label, so the words between a stray `<a` and a later storage address are kept. After a storage address, only its closing quote and more attributes may come before the tag's `>`, so the words up to a later `>` ("where x > y holds") stay. A complete leftover tag is removed whole even with a flag (`hidden`, `data-foo`), a long title or a title over two lines, and an unfinished tag pointing at a signed address on another host keeps that address as a named link. A link label no longer runs across paragraphs. Code is left exactly as written by every pass, a storage address or anchor in it included (before, a storage anchor in code was rewritten and could break the code span). The sanitizer is also faster on long runs of broken tags (a run of unfinished storage links went from about 3 seconds to about 0.02). A comment in `ChatPage` now says why the sanitizer runs before `rehypeRaw` and why neither can replace the other, and the sanitizer has its first unit tests (`chatMarkdown.test.ts`). No backend change. **Prompt template audit (item 1 of the ticket):** the admin panel's prompt templates are in MongoDB (`prompt_templates`, `document_prompt_templates`), not Supabase. The agentic chat the app uses tells the model to ignore HTML or JSON in them and to reply in Markdown, and its answers are cleaned by the backend and again here, so a template asking for `<a href>` links cannot bring the old clutter back. The older `/simple_chat_stream` is not called by this app, and its prompt (`signatures.py`) still asks for HTML links and its answers are not cleaned by the backend. The report of raw HTML links on the "Testing-5.4" model (about Aug 20) is from before the October clean-up (PIP-1313); "5.4" is `gpt-5.4`, the default model, not a separate template. Touched: `src/utils/chatMarkdown.ts`, `src/pages/ChatPage.tsx`, `src/utils/chatMarkdown.test.ts` (new).
- **A link inside a project's saved resource offers "Open in new tab" and "Save to project" (PIP-522):** Michael Van Beek asked for a choice when he meets a link inside something saved in a project (PIP-440). Before, the same click did a different thing in each viewer and none could save: the Website view of a saved page showed a tooltip with only "Open in new tab", the Text view opened a new tab at once, and a linked library document or an uploaded PDF opened the app's side preview. Saving meant copying the address into Add URL or using the Chrome extension. Now a click on an external link in any of a project's saved resources (the Website and Text views of a saved page, a linked library document, an uploaded PDF), in the project or popped out into its own window, opens a small menu at the link with **Open in new tab** and **Save to project**. Save adds the link to the project you are in, the way Add URL and the chat's bookmark do: it is in Resources at once, its page is captured in the background, and a message says "Saved to <project>". A link saved in a popped-out window shows in the main window when you go back to it, and the other way round. A link the project already holds shows "Saved to this project" and cannot be saved twice, by the same rule as Add URL's duplicate warning (PIP-1618): "http://www." and "https://" are one page, while "#labor" and "#regulatory-competition" are two chapters. The same link in another project does not count. The saved title is the link's text (cut at 200 characters; an image link, a link with no text and a link whose text is its address are titled by the full address). Cmd/Ctrl, Shift and middle clicks on a link to another page open a new tab (on a jump link within the page they scroll to it), and Enter on a focused link opens the menu next to it with the keyboard in it (Escape closes it and gives the link its focus back). In the Website view, modified and middle clicks and Enter on a link did nothing before. A mailto link in a saved web page offers only Open, which opens the mail app without leaving an empty tab; in a library document it opens the mail app as before. A press on a highlight inside a named anchor or a jump link still opens the highlight, and the menu stays open while another panel (the project assistant streaming an answer) scrolls. Saving a link again while its first save is still on its way (the menu was put away and opened again) adds it once. Four faults found on the way are fixed. A jump link in a saved page ("#notes", a table of contents) sent the whole frame to the original website, which showed an error page in place of the saved page (the white screen of PIP-440): it now scrolls to the section inside the saved page. A right click on a link in a saved page no longer opens the menu over the browser's own. A click elsewhere in a saved page closes the menu. And the Text view no longer takes a sentence's final full stop into an address, which saved "…/page." as the link. Outside a project (the reader, chat answers, the project assistant's chat) links open the side preview as before, and the chat bookmark and its picker work as before, now on the shared `useSaveLinkToProject`. A linked library document's links in a project no longer open the side preview: use Open in new tab, or Save to project and open it from Resources. Notes and documents written in the editor are not changed. No migration, no backend change. Touched: `src/components/LinkActionMenu.tsx` (new), `src/contexts/LinkActionsContext.tsx` (new), `src/hooks/useSaveLinkToProject.ts` (new), `src/utils/linkActions.ts` (new), `src/components/DocumentLinkWrapper.tsx`, `src/components/projects/IframeArchivedView.tsx`, `src/components/projects/ArchiveViewerPanel.tsx`, `src/components/projects/ResourceTabContent.tsx`, `src/pages/ResourcePopoutPage.tsx`, `src/components/chat/SaveLinkButton.tsx`, `src/lib/urlSnapshots.ts` (`readCaptureFailure` exported for the shared save), tests.

### Technical details
- Full commit range: `v0.3.45..v0.3.46`
- Diff summary: 17 files changed, 1182 insertions(+), 162 deletions(-). No migration. No edge function change.

### Commits
- `17f5a0e` - PIP-522: offer Open in new tab and Save to project for links in a project's saved resources, and stop jump links in a saved page from leaving it
- `391c390` - PIP-522: Botterfly fixes - save a link once when it is saved again mid-save, read the project from one place, close a stale menu, scope the mailto and jump-link wording
- `3b430c8` - PIP-522: Hassan fixes - keep highlights in anchors clickable, match saved links like Add URL, sync the pop-out on focus, keep the menu open on unrelated scrolls, save long addresses whole, keep the menu above floating windows, open mailto links without an empty tab
- `fe57fbb` - PIP-809: stop a stray link tag from swallowing chat text or showing a signed URL, explain why the sanitizer runs before rehypeRaw, and add sanitizer tests
- `aeb1194` - PIP-809: drop a lone <a with no attributes so the chat page's HTML step cannot open a link over the rest of the answer
- `d0436b2` - PIP-809: Botterfly fixes - storage rescue needs a real tag before the address so a stray <a keeps its text, keep a code span's backtick around a signed URL, tighten timing tests
- `474fc62` - PIP-809: Hassan fixes - storage tag tail takes only attributes, escape a lone <a instead of deleting it, remove whole tags with flags or long titles, keep signed links on any host, stop labels at a paragraph, leave code as written, 2s timing ceiling

### Deployment notes
- No backend pairing needed (backend v0.3.48 ships separately).
- No migration to apply. The Deploy Supabase job still redeploys every edge function on merge; boot-check them afterwards (OPTIONS returns 200).

## v0.3.45 (2026-11-30)

### Highlights
- **The Zotero export includes library documents and combines duplicate links (PIP-1618):** The project's Zotero export (PIP-1102) held saved links only, so the laws, rules and Mackinac articles a researcher linked from the Library never reached Zotero (78 linked documents across 20 projects on staging), and a link saved twice came out as two items that Zotero then flagged (62 extra copies in 14 projects). The button is now **Export for Zotero** and also exports the project's linked library documents. A law or rule is a Zotero Statute (code "Michigan Compiled Laws" or "Michigan Administrative Code", section or rule range, and the law's legislature.mi.gov address; a rule has none stored, and none is made up); a Mackinac or Capitol Confidential article is a Web Page with its public address, published date and authors split into last and first name ("Van Beek, Michael"), each cleaned as the reader cleans a byline ("Skorup, nan" is "Skorup"); any other source is a Document. A whole chapter or act is a Statute of the Compiled Laws with its saved title, and a record the library can no longer find is a Document with its saved title, so the export never fails on it. The type comes from the record's own source, not the saved `mcl`/`mac` label, which reads `mcl` for an article saved from the reader. Copies of one source become one item: the same page under http or https, with or without `www.` or a trailing slash, in any host case. The query and the #fragment still tell pages apart, so the study chapters `S2019-04#labor` and `S2019-04#regulatory-competition` stay two. The kept item has the oldest copy's save day as its access date and the first real title among the copies (not a bare address, a missing-value word such as "nan", or the "Untitled" stand-in); a Web Page also takes the first author and date among them, while a law, rule or other record keeps its own, so a saved legislature page's byline never lands on a statute. A library document and a link to the same page export once, as the library document. Two library documents combine only when they are the same record, because different records can share an address (127 pairs of MCL sections on staging, such as the repealed 380.1341 and 380.1341a), and merging them would drop a section. The success message counts items and says how many duplicates were combined (a link saved twice or a document linked twice), and the button works for a project that has only library documents (its empty tooltip is now "Nothing to export"). Add URL now stops when the project already holds the address, under any of those spellings, and shows the saved title and date with **Add anyway** and **Cancel**; nothing is saved until the user picks, a second click while it saves does nothing, and a save that fails ("Failed to add link") keeps the dialog and the typed address open and starts no capture. The chat bookmark and automation's "Add to resources" are unchanged. Uploaded files (at Brian's request), notes and highlights are still not exported. Library details come from `POST /documents/metadata` in batches of 100, one at a time (see the backend change, which must deploy first); any failed request stops the export, and the rest of the batches, before a file is made. No migration. Touched: `src/lib/zoteroExport.ts`, `src/utils/zoteroExport.ts`, `src/utils/savedLinks.ts` (`duplicateLinkKey`, `findSavedLink`; `linkMatchKey` is unchanged), `src/components/projects/AddFileDialog.tsx`, `src/pages/ProjectDetailPage.tsx`, `src/types/index.ts`, tests.
- **The AI suggests a department on bill detail (PIP-1526):** On a bill with no department, a card under the Department control reads "AI suggests: Fiscal" with a short reason. **Accept** saves those departments; **Edit** opens the department list with them ticked. Both save through the normal department path, so the tie-bar "apply to package" offer still appears. The AI never sets a department itself. Migration `20261127120000_ai_department_suggestions.sql` adds the `ai_department_suggestions` table (read with Bill Tracker access; only the API writes) and a trigger on `mcpp_positions` that marks the bill's open suggestion `accepted` when the saved departments match it, or `edited` with the saved value when they do not. That is the record later suggestions learn from. Any error hides the card.
- **Export a project's saved links for Zotero (PIP-1102):** Michael Van Beek keeps his sources in Zotero and asked for a file he can import there, instead of the app building its own citation manager. A project's Resources panel has a new **Export saved links for Zotero** button (a download icon, after the type filter) that downloads the project's saved links as one CSL JSON file named after the project ("school-choice-research-zotero.json"). In Zotero, choose File > Import and pick the file: each link is a Web Page with its title, address, site, the day it was saved (in the user's time zone) as the access date and, when its capture found them, the author and published date. A link saved without a title uses its capture's title, unless that is a placeholder ("Just a moment...", "Untitled"), and otherwise its address. A byline drops a leading "By", an email and anything after "|"; names separated by semicolons are separate authors, and each stays as written in one field. A date is left out when it is a site's empty date ("0001-01-01") or could be read two ways ("01/07/2015"), except on michigan.gov, which writes month/day/year. The capture's description is not exported: it is the first 200 characters of the page, menus included. An address saved without "https://" gets it; a saved link that is not an address (a file's name such as "report.pdf" included) is left out, and the message says how many were. Only saved links are exported, not library documents, uploaded files, notes or highlights. The button is off with no saved links or while an export runs; if it fails, a message says so and nothing is downloaded. The file is built in the browser with one request per 1,000 links, so there is no new endpoint, migration or permission change. Touched: `src/utils/zoteroExport.ts` (new), `src/utils/zoteroExport.test.ts` (new), `src/lib/zoteroExport.ts` (new), `src/utils/downloadBlob.ts` (new, shared with table downloads), `src/utils/tableExport.ts`, `src/pages/ProjectDetailPage.tsx`.

### Technical details
- Full commit range: `v0.3.44..v0.3.45`
- Diff summary: 13 files changed. One migration: `supabase/migrations/20261127120000_ai_department_suggestions.sql` (PIP-1526). No edge function change.

### Commits
- `775d4a7` - PIP-1526: AI department suggestion on bill detail (accept or edit) and the table that records the choice
- `e9c7503` - PIP-1526: review fixes - re-request a suggestion naming an archived department, hide on error and while refetching, guard Accept double-clicks, explain an empty Edit, grant select
- `e88f33d` - PIP-1102: export a project's saved links as a CSL JSON file Zotero can import
- `5653cd6` - PIP-1102: clean up exported titles, authors, dates and addresses, drop the abstract, page by id, and share the download helper
- `f5d1d11` - PIP-1102: leave file names such as report.pdf out of the Zotero export
- `13ec511` - PIP-1102: skip an address the browser cannot read, trim what an email leaves in a byline, and keep a stable oldest-first order
- `a9dca8f` - PIP-1618: export library documents to Zotero, combine duplicate links, and warn when Add URL repeats a link
- `a18fb99` - PIP-1618: review fixes - clean article authors, give chapter and act links their code, guard Add anyway double-clicks, count all duplicates, start the library lookup earlier
- `7a893d6` - PIP-1618: Botterfly fixes - catch a failed Add URL save, test the metadata batching
- `dcf3111` - PIP-1618: Hassan fixes - keep Add URL open when the save fails, keep a statute's own author and date, replace Untitled and nan titles, send batches one at a time

### Deployment notes
- **Merge this release before backend v0.3.46.** Merging to `main` runs "Deploy Supabase production", which applies `20261127120000_ai_department_suggestions.sql` to production (already applied on staging). Backend v0.3.46 reads and writes that table (PIP-1526).

## v0.3.44 (2026-11-25)

### Highlights
- **Sponsor's party, district and hometown after their name (PIP-1564):** a sponsor on the session's legislator roster (PIP-1560) now reads "Bradley Slagh (R-85), Zeeland" on a feed card, in the bill detail header and Sponsor field, on a Backfill positions row, and in a Sponsor (A–Z) group heading. The name is still the sponsor link. Hovering the label spells it out ("Republican, House District 85, Zeeland"), and screen readers read it that way. A member with no hometown shows "(D-21)" alone. A sponsor with no roster match, a bill with no sponsor, or a session with no roster shows the name as before, with no error. A group heading shows the label only when its bills share one session, chamber and seat. If the roster lookup fails, the feed shows plain names. Cosponsors are not labelled.
- **External sources open at once; a snapshot is taken only on request (PIP-965):** clicking an external link (chat answer, Sources, the official-source banner, a fiscal analysis PDF link) used to start a server-side snapshot and show "Capturing a snapshot for preview…" for up to two minutes. Now the panel opens at once with no capture. A snapshot the user already took of that URL shows straight away, marked "Saved snapshot from <date>, not the live page", with **Take a new snapshot**. Otherwise the panel offers **Open in new tab** or **Preview here**, and only **Preview here** takes a snapshot.
- **Snapshot fallbacks and fixes (PIP-965):** a saved snapshot that is empty, unreadable or fails to display is skipped for the next newest (up to three), and a failed HTML page or PDF falls back to the snapshot's text. **Take a new snapshot** keeps the current one on screen until the new one is ready, and keeps it if the new one fails. Reopening a URL while its capture runs waits for that capture instead of starting a second, and a capture that finished after the panel closed shows on reopening. Captures and the panel cache are kept per user. A failed capture says why in plain words instead of "Edge Function returned a non-2xx status code". Closing the panel returns focus to the link it was opened from (Safari included). The chat page's toolbar, search bar and History panel no longer draw over the resource panel, and on a phone the History list ends above the bottom nav.

### Technical details
- Full commit range: `v0.3.43..v0.3.44`
- Diff summary: 21 files changed (`CHANGELOG.md` and 20 SPA source and test files). No migration, no edge function change, no backend change.
- PIP-1564 touched `src/lib/billSponsors.ts`, `src/lib/billSponsors.test.ts`, `src/components/feed/SponsorLink.tsx`, `src/components/feed/BillCard.tsx`, `src/components/feed/BillDetailSheet.tsx`, `src/components/feed/BackfillRow.tsx` and `src/pages/FeedPage.tsx`. It reads the `legislators` data that v0.3.43 added.
- PIP-965 moved the external preview to `src/components/ExternalResourcePreview.tsx` (new), with the snapshot data helpers in `src/lib/urlSnapshots.ts` (new). It also touched `src/components/ResourcePanel.tsx`, `src/contexts/ResourcePanelContext.tsx`, `src/components/projects/IframeArchivedView.tsx` (optional `htmlStoragePath` and `onLoadError`), `src/pages/ChatPage.tsx`, `src/utils/resourceUrl.ts`, `src/utils/captureFailure.ts` (new) and their tests, and `DocumentLinkWrapper.tsx`, `FiscalAnalysisFormatter.tsx` and `DocumentContextBanner.tsx` (each passes the clicked link). Project resources and the resource-finder review panel are unchanged: they show snapshots that were saved on purpose.

### Commits
- `45bdf89` - Show the sponsor's party, district and hometown after their name (PIP-1564).
- `5b30b10` - Changelog entry for the sponsor label (PIP-1564).
- `6f8839a` - Keep a heading's label when a roster lookup fails, full label for screen readers, trim Backfill names (PIP-1564).
- `65da295` - Open external sources at once and take a snapshot only when asked (PIP-965).
- `077bb55` - Skip empty snapshots, keep the old one when a new one fails, share an in-flight capture (PIP-965).
- `63ffdb9` - Share a running capture across trailing-slash spellings; fall back to an older snapshot (PIP-965).
- `cb69551` - Keep the snapshot on screen while a new one is taken; tie captures and the cache to the user (PIP-965).
- `2fd4c51` - Unstick the new-snapshot spinner, text fallback for PDFs, try three earlier snapshots (PIP-965).
- `1e205fd` - Show a snapshot that finished after the panel closed; keep the panel open while the session loads (PIP-965).
- `ad489cb` - Explain failed captures in plain words; return focus to the link (PIP-965).
- `e22cdc0` - Focus the clicked link on close (Safari included); History list above the bottom nav on a phone (PIP-965).

### Deployment notes
- No migration and no edge function change. Merging to `main` runs **Deploy Supabase production** as usual; it has no new migration to apply, and it redeploys the edge functions unchanged (the `@sentry/deno@11.15.0` pin from `main` is kept).
- No Netlify env change. Pairs with backend v0.3.45, which is docs only.
- Merging this pull request with a merge commit adds `## v0.3.44` on top of `main`. The release workflow tags `v0.3.44` on the merge commit, publishes this section as the GitHub Release, and posts Slack with the header "Mackinac frontend v0.3.44". Do not create the tag or post the note by hand.

## v0.3.43 (2026-11-24)

### Highlights
- **Save a link from a chat answer to a project (PIP-660):** Every web link in a finished chat answer now has a small bookmark button: in the answer text, in Sources and in References. It opens a project picker (with Create New Project) and saves the link as a project resource, the same way the project's own Add URL does. The page is captured in the background. A link already in a project shows a filled bookmark. If the page cannot be captured, the link stays saved and a warning says why, with its own Open project button. Mackinac Center article links now stay web pages, so they open and can be saved.
- **Sponsor party, district and hometown on bills (PIP-1560):** New `legislators` and `legislator_sponsor_names` tables hold the Michigan Legislature roster, loaded for the 103rd Legislature (2025-2026: 148 members, 168 sponsor spellings). The Bill Tracker feed and bill detail now read each sponsor's party, district, chamber and hometown. The feed looks sponsors up per page, so large lists stay fast. Nothing on screen changes yet; the display comes in PIP-1564.
- **Temporary search log for the pgvector trial (PIP-1500):** A new `vector_query_log` table lets the API log Pinecone searches for the pgvector replay comparison. It stores no question text and no user id, and only the service role can use it. A later migration drops it when the trial ends.

### Technical details
- Full commit range: `v0.3.42..v0.3.43`
- Diff summary: 20 files changed (`CHANGELOG.md`, 15 SPA source and test files, three migrations).
- PIP-660 touched `src/components/chat/SaveLinkButton.tsx` (new), `src/utils/savedLinks.ts` (new), `src/utils/chatReferences.ts`, `src/utils/linkTransform.ts`, `src/pages/ChatPage.tsx` and their tests. No migration.
- PIP-1560 touched `src/data/bills.ts`, `src/hooks/useBills.ts`, `src/hooks/useBillDetail.ts`, `src/lib/sponsorLegislators.ts` (new), `src/lib/supabaseErrors.ts` and their tests. `sponsor_legislator(bills)` is a computed relationship that matches a bill's sponsor to a member of the same chamber and session. The bill detail embeds it; the feed reads `legislator_sponsor_names` for each page instead. If the migration is missing, only the sponsor fields are left empty (retried after 5 minutes).
- `legislators` and `legislator_sponsor_names` have RLS on and are readable by Bill Tracker users only. `sponsor_legislator` can be run by `authenticated` only.
- `vector_query_log` has RLS on; `anon` and `authenticated` have no access, `service_role` has full access.

### Commits
- `2f24ddd` - Save links directly from chat answers to a project (PIP-660).
- `8dc47d5` - Picker, retry, Sources, References and saved-link index fixes (PIP-660).
- `d088730` - Keep mackinac.org article links as web pages; References titles and slow-save fixes (PIP-660).
- `53b48b9` - Capture warning gets its own Open project button; focus returns to the bookmark (PIP-660).
- `3af2b04` - Keep References on a stopped answer; treat public mackinac.org hosts as the web (PIP-660).
- `919d90f` - Legislator roster tables and sponsor party/district/hometown on bill queries (PIP-1560).
- `8d12e68` - Load the 103rd Legislature roster; order the table migration after staging (PIP-1560).
- `7cb7c9e` - Address review on the roster tables and lookup (PIP-1560).
- `c49ec1e` - Look up the feed's sponsors per page instead of embedding the roster (PIP-1560).
- `b913f30` - Temporary `vector_query_log` table for the pgvector replay (PIP-1500).

### Deployment notes
- Merging to `main` runs **Deploy Supabase production**, which applies these migrations in order and redeploys the edge functions. Do not apply them by hand if the workflow applies them. Staging already has all three.
  1. `20261123183000_legislator_roster.sql` (PIP-1560) adds `legislators`, `legislator_sponsor_names` and `sponsor_legislator(bills)`. Nothing in `bills` changes.
  2. `20261123191209_legislator_roster_2025_2026.sql` (PIP-1560) loads the 103rd Legislature roster (148 members, 168 sponsor spellings). It replaces this session's roster only.
  3. `20261124120000_vector_query_log.sql` (PIP-1500, temporary) adds `vector_query_log`, service role only. About 12 KB per row.
- After the deploy, check that the production migration list ends at `20261124120000`, that the edge functions boot (OPTIONS returns 200), and that `vector_query_log` is service-role only.
- No Netlify env change. No edge function code changes.
- Merging this pull request with a merge commit adds `## v0.3.43` on top of `main`. The release workflow tags `v0.3.43` on the merge commit, publishes this section as the GitHub Release, and posts Slack with the header "Mackinac frontend v0.3.43". Do not create the tag or post the note by hand.

## v0.3.42 (2026-11-23)

### Highlights
- **30-second statement limit for the service role (PIP-1500):** API requests made with the service key, which is what the backend uses, inherited the 8-second limit from `authenticator`. In the prod benchmark, filtered vector searches on bills (14 of 15) and court opinions (7 of 14) hit that limit and returned nothing. A new migration sets `statement_timeout = 30s` on `service_role`. The anon (3 s) and authenticated (8 s) limits do not change. Users see no change in the app.

### Technical details
- Full commit range: `v0.3.41..v0.3.42`
- Diff summary: 2 files changed (`CHANGELOG.md` and one migration).
- Migration `20261123150000_service_role_statement_timeout.sql` sets `statement_timeout = 30s` on `service_role` and sends `notify pgrst, 'reload config'`. `lock_timeout` does not change. No tables, rows or indexes change.
- PostgREST applies the impersonated role's settings on each request, so the new limit reaches API requests after the NOTIFY. No restart is needed.

### Commits
- `bebc1aa` - 30-second statement limit for the service role (PIP-1500, PR #252).
- `3fd52d1` - Explain how the `service_role` timeout reaches API requests (PIP-1500, PR #252).

### Deployment notes
- Merging to `main` runs **Deploy Supabase production**, which applies `20261123150000_service_role_statement_timeout.sql`. It only changes a role setting. There is no index build, so the 12:00 UTC window does not matter. Do not apply the migration by hand if the workflow applies it. Staging already has it.
- After the deploy, check that `select rolconfig from pg_roles where rolname = 'service_role'` shows `statement_timeout=30s`.
- Undo with `alter role service_role reset statement_timeout; notify pgrst, 'reload config';`.
- No SPA code change and no Netlify env change. No edge function changes.
- Merging this pull request with a merge commit adds `## v0.3.42` on top of `main`. The release workflow tags `v0.3.42` on the merge commit, publishes this section as the GitHub Release, and posts Slack with the header "Mackinac frontend v0.3.42". Do not create the tag or post the note by hand.

## v0.3.41 (2026-11-23)

### Highlights
- **One compact search index per library source (PIP-1500):** a search limited to one library source, such as "MCL only" or "AG opinions only", used to walk the whole library index. In the prod benchmark it missed close matches or timed out. A new migration adds four compact (binary HNSW) indexes on `vector_pilot`, one per library source: `vector_pilot_bq_mcl_idx` (Michigan Compiled Laws), `vector_pilot_bq_ag_opinions_idx`, `vector_pilot_bq_articles_idx` and `vector_pilot_bq_fiscal_idx`. Together they are about 0.12 GB. It also replaces `match_vector_pilot` with the same function plus a `match_source` argument, so a one-source search uses that source's index. Postgres keeps the indexes current on every write. No rows change, and nothing in the app calls the function yet, so users see no change.

### Technical details
- Full commit range: `v0.3.40..v0.3.41`
- Diff summary: 2 files changed (`CHANGELOG.md` and one migration).
- Migration `20261123120000_vector_pilot_source_indexes.sql` adds the four per-source `vector_pilot_bq_*` indexes and replaces `match_vector_pilot` with a version that takes `match_source`.

### Commits
- `53a738b` - One compact search index per library source (PIP-1500, PR #250).

### Deployment notes
- Merging to `main` runs **Deploy Supabase production**, which applies `20261123120000_vector_pilot_source_indexes.sql`. The index build takes a few minutes and blocks writes to `vector_pilot` only. Merge away from 12:00 UTC, when the RSS job writes. Do not apply the migration by hand if the workflow applies it. Staging already has it.
- After the deploy, check that `select indexname from pg_indexes where tablename = 'vector_pilot'` lists eight `vector_pilot_bq_*` indexes, and that the row count is unchanged.
- No SPA code change and no Netlify env change. No edge function changes.
- Merging this pull request with a merge commit adds `## v0.3.41` on top of `main`. The release workflow tags `v0.3.41` on the merge commit, publishes this section as the GitHub Release, and posts Slack with the header "Mackinac frontend v0.3.41". Do not create the tag or post the note by hand.

## v0.3.40 (2026-11-23)

### Highlights
- **Compact vector search on `vector_pilot` (PIP-1500, phase 2):** this is the search step before chat moves off Pinecone. A new migration adds one compact (binary-quantized) HNSW index per `vector_pilot` namespace, under 1 GB in total, and the service-role function `match_vector_pilot`. The function picks a short list from the compact index, re-ranks it by exact cosine, and returns `score = 1 - distance`, the same scale Pinecone uses. No rows change, and nothing in the app calls the function yet, so users see no change.

### Technical details
- Full commit range: `v0.3.39..v0.3.40`
- Diff summary: 2 files changed (`CHANGELOG.md` and one migration).
- Migration `20261122120000_vector_pilot_compact_search.sql` adds the `vector_pilot_bq_*` indexes and `match_vector_pilot`. Filters are a jsonpath on metadata.

### Commits
- `102e8ab` - Compact vector search on `vector_pilot` (PIP-1500, PR #248).

### Deployment notes
- Merging to `main` runs **Deploy Supabase production**, which applies `20261122120000_vector_pilot_compact_search.sql`. The index build reads every vector once. It takes a few minutes and blocks writes to `vector_pilot` only. Merge away from 12:00 UTC, when the RSS job writes. Do not apply the migration by hand if the workflow applies it. Staging already has it.
- After the deploy, check that `select indexname from pg_indexes where tablename = 'vector_pilot'` lists the four `vector_pilot_bq_*` indexes, and that the row count is unchanged.
- No SPA code change and no Netlify env change. No edge function changes.
- Merging this pull request with a merge commit adds `## v0.3.40` on top of `main`. The release workflow tags `v0.3.40` on the merge commit, publishes this section as the GitHub Release, and posts Slack with the header "Mackinac frontend v0.3.40". Do not create the tag or post the note by hand.

## v0.3.39 (2026-11-21)

### Highlights
- **Sign-in and other edge functions keep working after a deploy:** every edge function imported `npm:@sentry/deno` with no version. Version 11.16.0, released on 20 Nov, made every function that loads Sentry crash at startup, including sign-in (`send-otp`, `verify-otp`), password reset, `archive-url`, `manage-user-roles` and Ask-an-Expert. The v0.3.38 deploy picked it up. Production was fixed by hand the same evening; this pins `npm:@sentry/deno@11.15.0` in `supabase/functions/_shared/sentry.ts` so the next deploy does not bring 11.16.0 back.
- **The `vector_pilot` search index is dropped before the Pinecone copy:** about 848,000 vectors are about to be copied into `vector_pilot`. With its search index in place, every row would also update the index, which makes the copy slow and keeps the production database busy. Nothing reads `vector_pilot` yet, so users see no change. The index is built again in phase 2.

### Technical details
- Full commit range: `v0.3.38..v0.3.39`
- Diff summary: 2 files changed, 18 insertions(+), 1 deletion(-).
- Edge functions: `supabase/functions/_shared/sentry.ts` imports `npm:@sentry/deno@11.15.0`.
- Migration `20261121120000_vector_pilot_drop_hnsw_for_bulk_load.sql` drops only `vector_pilot_embedding_hnsw_idx`, before the Pinecone copy into `vector_pilot`. It changes no rows, and nothing in the app reads that table yet. Apply it to staging first, then production. The index is built again in phase 2, before chat reads pgvector.

### Commits
- `538ba54` - Pin `@sentry/deno` to 11.15.0; 11.16.0 crashes every edge function at startup.
- `4152096` - Drop the `vector_pilot` search index before the Pinecone copy (PR #246).

### Deployment notes
- **Deploy Supabase production** applies the migration (it only drops `vector_pilot_embedding_hnsw_idx`; no rows change) and redeploys the edge functions with the pin. Staging already has the migration.
- After the deploy, check that OPTIONS on `send-otp` answers 200.
- No Netlify env change.

## v0.3.38 (2026-11-20)

### Highlights
- **Download an AI table as Excel or CSV (PIP-290):** Michael LaFaive asked to download the data the AI gives as a file Excel opens. Every table in an AI answer now has a download button above it, with **Download Excel (.xlsx)** and **Download CSV (.csv)**: in the chat, the project assistant, the document chat, automation document drafts and Inbox reports. The file holds the table as shown (a link's label, not its URL) and is named `mackinac-table-YYYY-MM-DD`. The Excel file has a bold header row that stays in view, and keeps numbers as numbers in the format the table showed (`$1,200`, `12%`, `1,200%`, `1,234.50`). Identifiers stay text: a column whose header is made only of identifier words ("Section", "MCL Sec.", "Section(s)", "Statute/Section", "§", "Bill No.", "Public Act No.", "Docket #") or ends in ID, or one whose values are mostly section numbers with at least one lettered (`18.1364a`); any other word in the header ("Citation issued", "Bills passed", "Number of rules") makes it a quantity, and one value with a unit (`2.5M`) does not turn a number column into text, so MCL 324.10 is not turned into 324.1; so do codes with a leading zero (`01234`) and long ids. The CSV is plain text, so Excel applies its own number rules when it opens one; the Excel download is the one that keeps section numbers exact. The CSV starts with a byte order mark so Excel reads `§` and `—` correctly, and a cell Excel would read as a formula (starting with `=`, `@`, or a `+`/`-` that is not a plain number, such as `- first item` or `+1 517 555 0100`) is saved with a leading apostrophe; Excel shows that apostrophe when it opens a CSV, so for such text the Excel download is the cleaner choice. Merged cells in an HTML table keep the columns after them in place, and a cell with line breaks wraps in Excel. The button shows once the answer has finished (not on a stopped answer, whose table may be cut off), stays open while another answer streams, has no text of its own (chat search and highlights are unchanged), and is left out when the answer is copied. A copied answer's tables now keep a plain grid (borders and cell padding written into the copy): copy strips the app's styles, so before this Word and Gmail pasted a table with no borders, which read as loose lines of text (Apple Notes drew its own grid). The .xlsx is written in the browser with `jszip` (already in the app through `docx`, now a direct dependency), loaded only when a table is downloaded. Touched: `src/utils/tableExport.ts` (new), `src/utils/tableExport.test.ts` (new), `src/components/chat/DownloadableTable.tsx` (new), `src/components/chat/markdownTables.tsx` (new), `src/pages/ChatPage.tsx`, `src/components/ChatPanel.tsx`, `src/components/chat/ChatMessageBubble.tsx`, `src/components/projects/InboxReviewPanel.tsx`, `src/components/projects/ProjectAutomationCreatePanel.tsx`, `src/components/projects/RecurringEditPanel.tsx`, `src/utils/chatCopy.ts` (skips the download button, gives copied tables borders), `package.json`, `AGENTS.md` (AI answers render through the table override). No migration.
- **Every Research API call sends the user's login token (PIP-1231):** Until now only the Bill Tracker calls to the Railway API sent the Supabase token. Chat, conversations, library, agents, templates, QA, project documents, the project assistant, tasks, file processing and link previews sent nothing, and the API trusted the `user_id` the page passed. A new helper, `researchFetch` in `src/lib/apiAuth.ts`, now adds `Authorization: Bearer <access token>` to every Research API call. If the API answers 401, it refreshes the session once and tries again. The `archive-url` edge function now passes the user's token on to `POST /projects/render-url`. Two calls that had the production URL written into the code (the chat page's document lookup and saving an agent on the Agents page) now use `VITE_API_BASE_URL`. This pairs with the backend PR that starts rejecting calls without a token; release this one first, and redeploy the `archive-url` edge function.
- **New UI switch for testers only (PIP-1565):** emails listed in the build variable `VITE_NEW_UI_EMAILS` (comma-separated, any case) see a "New UI preview" bar with a switch at the top of Settings → Account, off by default and remembered per user per browser. Turning it on shows the redesigned UI (PIP-1561); until that lands it shows a small "Preview" marker in the sidebar. Everyone else never sees the bar. Adding or removing a tester means editing the variable on the host and rebuilding. The Bill Tracker switch on an admin's own row in Settings → Members now stays in its new state after a save, instead of showing the old state until a reload.
- **Step through MCL sections and open the whole chapter in the reader (PIP-1562):** a Compiled Laws section now has a bar above its text with the previous and next numbered sections of its chapter and a "Chapter N" button that opens every section of the chapter, grouped by Act, in number order (18.1364 < 18.1364a < 18.1365 < 18.1370), with the section being read marked and a filter by number or title. A second bar under the text has previous and next. The first and last sections of a chapter say "First section in this chapter" / "Last section in this chapter" instead of a link; a section the lookup does not find, or a failed lookup, shows no bar and the section reads as before; a chapter list that fails to load offers Try again. In the side reader (chat and Library), stepping or picking from the chapter replaces the current tab instead of opening one per step (a section already open in another tab is switched to, and the tab left keeps its place), while cross-references (PIP-1381) still open beside. On the full page it navigates, starts the new section at its top, keeps the way back to the chat, and mounts the page afresh per record (`RegulationDetailsRoute`), so the last section's search, selection and feedback do not carry over. A project's resource reader has no tabs, so there a section opens in a browser tab, as its cross-references do. The links are real `/regulation/<id>` links, so Cmd/Ctrl-click opens a browser tab. Labels read "MCL 18.1364", "MCL 712A.1" for a Probate Code number stored as "Section 712A.1", and "Const. art. IV, § 4" / "Const. Schedule § 10" in chapter 1 only (elsewhere every number reads as an MCL section); the chapter list's number column shows "712A.1", not the stored "Section 712A.1". `MclSectionFrame` (both bars around a reader's content), `MclSectionNav` and `MclChapterContents` (`src/components/mcl-navigation/`) take only a section, its record id and an `onOpenSection` callback, so the centered reader can use them as they are; the chapter filter is deferred so typing stays responsive in a 3,000-section chapter. Needs the backend's `/mcl/chapters/{chapter}` and `/mcl/sections/{section}/neighbors` (mackinac-backend, same ticket). Touched: `src/components/mcl-navigation/MclSectionNav.tsx` (new), `src/components/mcl-navigation/MclChapterContents.tsx` (new), `src/hooks/useMclNavigation.ts` (new), `src/utils/mclNavigation.ts` (new, + tests), `src/lib/api.ts`, `src/components/feed/useDocumentTabs.ts` (`replaceTab`, `stepTab`), `src/components/feed/DocumentViewerPanel.tsx`, `src/pages/ChatPage.tsx`, `src/pages/HomePage.tsx`, `src/pages/RegulationDetailsPage.tsx`, `src/App.tsx`.
- **Agents page model picker defaults to gpt-5.4 (PIP-1355):** OpenAI retires `gpt-4o`, `gpt-4o-mini`, `gpt-4.1`, and `gpt-4.1-mini` on 14 Jan 2027. When `VITE_CHAT_MODELS` is not set, the chat and document template pickers now offer `openai/gpt-5.4` instead of `openai/gpt-4.1`, and a new template starts on it. The deployed `VITE_CHAT_MODELS` list still needs the four retiring ids removed. Ship with the backend change that moves the API to `MAIN_MODEL`, `SMALL_MODEL`, and `VISION_MODEL`. Touched: `src/components/agents/ChatAgentDetail.tsx`, `src/components/agents/DocumentAgentDetail.tsx`, `docs/local-development.md`. No migration.
- **No more "By nan" in the document viewer (PIP-1426):** a Mackinac article whose author is missing showed the byline "By nan", the text an empty value becomes in the ingest data. The viewer now shows no byline when the author is unknown. Missing means an author value that is blank, `nan`, `none`, `null`, `n/a` or `na` in any capitalization, the same list the chat agent uses (`_MISSING_AUTHORS` in the backend). Authors are the items of a list or the parts of a string between semicolons, each checked as a whole, so "Jarrett Skorup; nan" reads "Jarrett Skorup"; a comma is part of a name, so "Na, Kim" and "Nan, Li" stay whole, and only pandas's lowercase empty part is dropped inside one ("Jarrett Skorup, nan" reads "Jarrett Skorup", "nan," is no author). Each author field is read once, as it displays (tags dropped, entities decoded), before it is split and checked, so `n&#97;n`, `N&#47;A`, `&nbsp;` or an empty tag is no author and never an empty "By", "O&#8217;Brien" is one name, and "AT&T; nan" and "Barnes&amp;Noble; nan" split the same as their plain spellings. The first field with a real author wins, so a top-level "N/A", encoded or not, cannot hide the raw copy's author. An article with no HTML body shows its own text from `raw_data`; when `raw_data` is present the top-level `content` (the API's "Source: … By: nan" summary) is never used, and without `raw_data` a summary-shaped `content` is not shown (`src/utils/mackinacArticleBody.ts`); an HTML or text cell of `nan` is no body. The title and byline are shown as text: entities still read correctly, but markup in a stored title or author is no longer rendered as HTML. In-document search in an article uses the shared highlighter (`highlightHtml`, PIP-1381) for the title, byline and body: a match is found in the text as it reads and never inside an entity (any `&name;` or `&#…;` is read as its character, or as one unit when unknown), so searching "amp", "8217", "quo" or "r" no longer breaks `&amp;`, `&#8217;` or `&rsquo;`, and the count is the number of matches marked; marks keep their dark-mode colors, and moving to the next or previous match only swaps the current mark's class instead of searching the whole article again; `highlightHtml` takes an optional first match number so the three parts share one sequence (the Compiled Laws viewer is unchanged). Stored authors are not changed; the backfill is separate. `escapeHtml` and the entity table are shared from `src/utils/htmlText.ts`, also used by the chat References list. Touched: `src/utils/authors.ts` (new, + tests), `src/utils/mackinacArticleBody.ts` (new, + tests), `src/utils/htmlText.ts` (new), `src/utils/htmlSearchHighlight.ts` (+ tests), `src/utils/chatReferences.ts`, `src/utils/documentFormatter.ts`, `src/components/MackinacArticleFormatter.tsx`.
- **Each chat source shows its date (PIP-222):** the Sources list under an answer now shows when each source was published, next to its title, so a reader can tell an old source from a new one (a 2014 commentary on "Proposal 1" from a current one): "Mar 4, 2014" for a day, "1973" for a year, "Introduced Mar 4, 2025" for a bill, and "Date unknown" for a source that should have a date and has none. Compiled Laws sections and Administrative Code rules are current law and show no date, and sources saved before dates were sent show none either. The order is unchanged (most relevant first). Dates are calendar days as written, never shifted by time zone. Needs the backend change that sends `metadata.published_date`, `published_precision` and `published_kind` with each source; a label shows only on a source with `published_kind`, so a raw `published_date` copied from search metadata (older or classic-chat sources) never shows, and until the backend is deployed the list looks as before. Touched: `src/utils/sourceDate.ts` (new, + tests), `src/pages/ChatPage.tsx`.
- **Unused API client functions are removed:** `src/lib/api.ts` no longer has `createAgent`, `getDocumentCommentary`, `getSourceCommentaryAgents`, `createCommentaryAgent`, `updateCommentaryAgent`, `deleteCommentaryAgent`, `getPromptTemplate`, or `getDocumentContext`. No screen called them, and the backend routes they called are removed in the paired backend PR. Nothing changes on screen. No migration.
- **The unused Bun lockfile is removed:** `bun.lockb` is deleted. npm and `package-lock.json` are the only install path. Nothing changes on screen.

### Technical details
- Full commit range: `v0.3.37..v0.3.38`
- Diff summary: 58 files changed, 2564 insertions(+), 471 deletions(-).
- Table download (PIP-290): `src/utils/tableExport.ts`, `src/components/chat/DownloadableTable.tsx`, `src/components/chat/markdownTables.tsx`, `src/utils/chatCopy.ts`, and the chat, project assistant, Inbox and automation screens. `jszip` is now a direct dependency (it was already installed through `docx`).
- Login token (PIP-1231): `src/lib/apiAuth.ts` (`researchFetch`), `src/lib/api.ts`, `src/lib/tasksApi.ts`, `src/lib/projectAssistantApi.ts`, `supabase/functions/archive-url/index.ts`.
- MCL reader navigation (PIP-1562): `src/components/mcl-navigation/`, `src/hooks/useMclNavigation.ts`, `src/utils/mclNavigation.ts`.
- Source dates (PIP-222): `src/utils/sourceDate.ts`, `src/pages/ChatPage.tsx`.
- Author bylines (PIP-1426): `src/utils/authors.ts`, `src/utils/mackinacArticleBody.ts`, `src/utils/htmlText.ts`, `src/utils/htmlSearchHighlight.ts`.
- PIP-1565: `src/lib/newUI.ts` (`newUIEmails`, `canSeeNewUI` by email from `VITE_NEW_UI_EMAILS`); `useNewUI()` in `src/hooks/useNewUI.ts` returns `{ canSeeToggle, enabled, setEnabled }` (localStorage `new-ui:<user id>`, synced across tabs). The redesign reads `const { enabled } = useNewUI()`. The switch is a bar at the top of the Account tab of `SettingsPage.tsx`; the sidebar shows only the Preview marker. The first version gated on a `new_ui` role with a Members column and a sidebar switch; that was replaced because the hard-coded hidden-accounts list in Settings hides the developer testers from Members. Migration `20261119120000_add_new_ui_role.sql` (already applied on staging) stays: the `new_ui` enum value is unused and harmless. `handleBillTrackerToggle` now calls `updateUser` for the signed-in admin only after `manage-user-roles` succeeds: calling it first changed `user`, which reloaded the member list before the write and showed the old roles.

### Commits
- `4bbd59b` / `450b8b8` / `61ef25a` / `6310627` - Download any table in an AI answer as Excel or CSV, and give copied tables borders (PIP-290, PR #236).
- `d27959a` / `6918531` - Send the Supabase token on every Research API call (PIP-1231, PR #235).
- `e014a32` / `290867a` / `6734c7a` - New UI switch for testers only, at the top of Settings → Account (PIP-1565, PRs #238, #239, #240).
- `6ea426b` / `edc47cb` - Previous/next section and whole-chapter navigation in the MCL reader (PIP-1562, PR #234).
- `3b61bee` - Default the Agents model picker to gpt-5.4 (PIP-1355, PR #233).
- `6e53684` / `c949951` / `b87d684` / `06eb0cc` / `c901de7` - Hide the byline when an article's author is missing (PIP-1426, PR #231).
- `7228806` / `b1962cc` / `16baa8e` - Show each chat source's date in the Sources list (PIP-222, PR #232).
- `dabcd7d` - Remove the unused Bun lockfile (PR #229).
- `784b299` - Remove eight unused API client functions (PR #228).

### Deployment notes
- Deploy this SPA from `main` **before** backend v0.3.41. The backend starts rejecting Research API calls with no token (PIP-1231); this release is the one that sends it. Set `VITE_SENTRY_RELEASE=v0.3.38` at build time if using Sentry. `package.json` stays `0.0.0`.
- Merging to `main` runs **Deploy Supabase production**. It applies `20261119120000_add_new_ui_role.sql` (adds the unused `new_ui` value to `app_role`; not yet on production) and redeploys the `archive-url` edge function, which now passes the user's token to `POST /projects/render-url`. Do not apply the migration by hand if the workflow applies it.
- PIP-1355: remove `openai/gpt-4o`, `openai/gpt-4o-mini`, `openai/gpt-4.1`, and `openai/gpt-4.1-mini` from the deployed `VITE_CHAT_MODELS` list, then rebuild.
- PIP-1565: set `VITE_NEW_UI_EMAILS` on the Netlify staging branch (e.g. `hassan@boostpanda.ai,dbirmler@gmail.com`) and rebuild; for prod, set it with Michael's email on the production build when he should get access. No migration or edge function deploy needed for the switch. The `new_ui` migration already ran on staging and will run on prod with the next release; it is unused.
- Merging this pull request with a merge commit adds `## v0.3.38` on top of `main`. The release workflow tags `v0.3.38` on the merge commit, publishes this section as the GitHub Release, and posts Slack with the header "Mackinac frontend v0.3.38". Do not create the tag or post the note by hand.

## v0.3.37 (2026-11-14)

### Highlights
- **Find a committee's bills (PIP-1535):** The Bill Tracker toolbar has a Committee filter next to Sponsor, and Sort has Committee (A–Z). The list shows every committee in the session with its bill count. Typing any part of the name finds it. No committee is first, for bills with none. Search all sessions lists every session's committees. Names that differ only in capitalization are one entry, and the filter matches every capitalization. Stored names are not changed. Committee (A–Z) heads each committee's bills with its name, newest first, and lists bills with no committee last under one "No committee" heading. A blank name and a missing name share that heading. The filter is the `committee` URL param (a name, or `none`). Saved views and links keep it. Toolbar Clear, the Bills tracked card, a sponsor link, a session change, and turning Search all sessions off all clear it. The paging button reads "Load more bills" for this sort. No migration.
- **Follow departments to see their bills in My Bills (PIP-1525):** My Bills has a My departments tab for every Bill Tracker user. Roster experts see it next to Assigned to me and On my radar. Everyone else sees it next to Assignments, which stays the default. Departments you follow is the department picker. Done saves the follows. Esc discards the change. Below it are this session's bills in any followed department, newest first, as feed cards that open the bill. Following sends no expert request and no email. A department an admin removes stays followed, shown as "(removed)", and can be unfollowed. It cannot be newly followed. Migration `20261112150247_bill_department_follows.sql` adds `bill_department_follows`. Each Bill Tracker user can read, add, and remove only their own follows. Until it is applied, the tab says following needs the database update.
- **Find a lawmaker's bills (PIP-1522):** A sponsor's name on a feed card, in the bill panel header, and in the Sponsor field shows that lawmaker's bills. It filters the feed to them and clears the search, Status, and the pane filters, keeping Search all sessions and the sort. The session is the bill's own. From Backfill positions the name links to the feed the same way and closes the panel. A bill with no sponsor is not a link. The toolbar has a Sponsor filter. It lists every lawmaker in the session with a bill count, found by typing any part of the name, including letters such as ł and ø. Search all sessions lists every session. Sort has Sponsor (A–Z), which heads each lawmaker's bills, newest first, and lists bills with no sponsor last. Changing the session, or turning Search all sessions off, clears the sponsor. The card title is the button that opens the bill, so the sponsor link is not nested inside another button. Migration `20261112160843_bill_sponsors.sql` adds `bills.sponsor_sort`, the sponsor trimmed, and `bill_sponsors(p_cycle)`, which returns each sponsor and their bill count. The filter, the sort, and the list all use that column, so " Smith" and "Smith" are one lawmaker. The function is SECURITY INVOKER. Only signed-in users may call it.

### Technical details
- Full commit range: `v0.3.36..v0.3.37`
- Diff summary: 34 files changed, 2180 insertions(+), 390 deletions(-).
- Committee (PIP-1535): `src/components/feed/CommitteeFilter.tsx`, `src/lib/billCommittees.ts`, `src/hooks/useBills.ts`, `src/pages/FeedPage.tsx`, `src/components/feed/SearchablePickFilter.tsx`, `src/lib/wordSearch.ts`, `src/data/bills.ts`, `src/hooks/useBillSync.ts`, `src/lib/billFeedQuery.ts`. Tests: `src/lib/billCommittees.test.ts`, `src/lib/billSponsors.test.ts`, `src/lib/billFeedQuery.test.ts`.
- Followed departments (PIP-1525): `src/components/feed/FollowedDepartmentsTab.tsx`, `src/hooks/useDepartmentFollows.ts`, `src/lib/departmentFollows.ts`, `src/pages/MyBillsPage.tsx`, `src/hooks/useMcppPosition.ts`, `src/components/feed/DepartmentMultiSelect.tsx`, `src/lib/billsFeedKey.ts`. Migration `supabase/migrations/20261112150247_bill_department_follows.sql`. Tests: `src/lib/departmentFollows.test.ts`, `src/lib/billsFeedKey.test.ts`.
- Sponsors (PIP-1522): `src/components/feed/SponsorFilter.tsx`, `src/components/feed/SponsorLink.tsx`, `src/components/feed/SearchablePickFilter.tsx`, `src/lib/billSponsors.ts`, `src/lib/wordSearch.ts`, `src/components/feed/BillCard.tsx`, `src/components/feed/BillDetailSheet.tsx`, `src/components/feed/OfficialCategoryFilter.tsx`, `src/lib/officialCategories.ts`, `src/hooks/useBills.ts`, `src/pages/FeedPage.tsx`. Migration `supabase/migrations/20261112160843_bill_sponsors.sql`. Tests: `src/lib/billSponsors.test.ts`, `src/lib/wordSearch.test.ts`, `src/lib/officialCategories.test.ts`.

### Commits
- `7542d1b` / `1284f3f` - Filter and sort the Bill Tracker by committee (PIP-1535, PR #226).
- `d2e081c` / `e4d10b7` - Follow departments to see their bills in My Bills (PIP-1525, PR #225).
- `54f424b` / `bc8e03b` - Filter and sort the Bill Tracker by sponsor, and link sponsor names to their bills (PIP-1522, PR #224).

### Deployment notes
- Deploy this SPA from `main`. Set `VITE_SENTRY_RELEASE=v0.3.37` at build time if using Sentry. `package.json` stays `0.0.0`. Ship alongside backend v0.3.40. The committee filter does not depend on the API. The sponsor filter and My departments depend on the two migrations below.
- Merging to `main` runs **Deploy Supabase production**. That workflow dry-runs without `--include-all`, refuses `20250901000000_local_baseline.sql`, then applies `20261112150247_bill_department_follows.sql` and `20261112160843_bill_sponsors.sql`. Neither is recorded on production. `20261112010000_session_law_acts_adjourned_session.sql` and earlier files through the last release are already on production. Do not apply those again, and do not apply the two new files by hand if the workflow applies them.
- Merging this pull request with a merge commit adds `## v0.3.37` on top of `main`. The release workflow tags `v0.3.37` on the merge commit, publishes this section as the GitHub Release, and posts Slack with the header "Mackinac frontend v0.3.37". Do not create the tag by hand, and do not post the note by hand. Use the merge-commit button. A squash whose subject starts with `chore(release):` skips the tag and the Slack post.

## v0.3.36 (2026-11-12)

### Highlights
- **Official Category lists every category (PIP-1521):** The Bill Tracker filter is named Official Category. It opens a search box over a list with a scrollbar that stays visible. Each typed word matches the start of a word in the category, in any order. With Search all sessions on, the list covers every session and draws the first 1,000 rows; typing finds the rest. The URL still uses `impact`, so saved views and old links keep working. Until migration `20261111154301_bill_official_categories.sql` is applied, the list falls back to paging the current session's bills.
- **Your tags and Priority lead the filter pane (PIP-1524):** The pane opens with Your tags and Priority. Official Category moves to the bottom. The order is Your tags, Priority, Search all sessions, Cycle, Department, Expert, Position, Watch, Skipped committee, Chamber, Official Category. The desktop pane is capped at the screen height and scrolls on its own, so the bottom filters stay reachable. The department list scrolls once it is taller than 60% of the screen. Clear All Filters clears Official Category. The Bills tracked card lights up only when no filter is narrowing the feed, and clicking it clears those filters. The search box keeps its own clear. Saved views stored in the old key order still match. No migration.
- **An adjourned session can be stored (PIP-1534):** Migration `20261112010000_session_law_acts_adjourned_session.sql` adds `adjourned` to the session-type check on `session_law_acts`. The unique key stays year, act number, and session type, so the 1837 adjourned acts can sit beside the regular acts that reuse the same numbers. No rows are inserted. No screen change.
- **A frontend release posts its own notes (PR #223):** Until now a merge to `main` updated this changelog and shipped the app, and that was the only record. There was no tag, no GitHub Release, and no Slack note, so a frontend release was easy to miss. The API already does all three from its changelog. This release adds the same path. `.github/workflows/release.yml` runs only on a push to `main`. `scripts/resolve_release_version.py` reads the changelog diff and releases only when that push adds a new `## vX.Y.Z` heading, that heading is the top of the file, and the tag does not exist yet. The workflow then tags `vX.Y.Z` on the merge commit, publishes that changelog section as the GitHub Release, and posts it to Slack. The Slack header is "Mackinac frontend vX.Y.Z". The message names the tag and the repo, includes the changelog section cut at 2,800 characters, and has a View release button. It uses the same org secret the API uses, `SLACK_RELEASE_WEBHOOK_URL`. If that secret is missing, the tag and the GitHub Release still succeed and the Slack step skips. An edit under an existing heading does not cut another release, so the untagged v0.3.35 already on `main` is not announced. A push to `staging` does not send a note. `package.json` stays `0.0.0` and is not the version. Do not create the tag by hand. The job does not run when the commit on `main` starts with `chore(release):`. The release commit itself has that prefix. The merge commit does not: it reads "Merge pull request #222...", the same shape as v0.3.35. Merge with a merge commit. A squash that keeps `chore(release):` as the subject skips the tag and the Slack post.

### Technical details
- Full commit range: `v0.3.35..v0.3.36`
- Diff summary: 18 files changed, 910 insertions(+), 115 deletions(-).
- Official Category (PIP-1521): `src/components/feed/OfficialCategoryFilter.tsx`, `src/lib/officialCategories.ts`, `src/hooks/useBills.ts`, `src/components/ui/scroll-area.tsx`, `src/components/feed/BillCard.tsx`. Migration `supabase/migrations/20261111154301_bill_official_categories.sql`. Tests: `src/lib/officialCategories.test.ts`.
- Filter pane (PIP-1524): `src/components/feed/FeedFilterSidebar.tsx`, `src/components/feed/DepartmentMultiSelect.tsx`, `src/components/feed/BillDetailSheet.tsx`, `src/pages/FeedPage.tsx`, `src/lib/billFeedQuery.ts`. Tests: `src/lib/billFeedQuery.test.ts`.
- Adjourned session (PIP-1534): `supabase/migrations/20261112010000_session_law_acts_adjourned_session.sql`.
- Release notes (PR #223): `.github/workflows/release.yml`, `scripts/resolve_release_version.py`, and a Releases note in `AGENTS.md`. The workflow triggers on `push` to `main` and needs `contents: write` so it can push the tag. The script diffs `HEAD~1` against `HEAD` for added `## vX.Y.Z` lines, checks that the top heading is one of those lines, fetches tags, and skips when `vX.Y.Z` already exists. It writes the section to `release-notes.md`, which becomes the GitHub Release body. The Slack payload matches the API workflow, with the header "Mackinac frontend vX.Y.Z" instead of "Mackinac Research API vX.Y.Z". A missing `SLACK_RELEASE_WEBHOOK_URL` exits 0 after the tag and the GitHub Release. The job is skipped when `github.event.head_commit.message` starts with `chore(release):`.

### Commits
- `8ec9057` / `046d91f` - List every Official Category, with a search box and a visible scrollbar (PIP-1521, PR #219).
- `810dea0` / `cc7bd21` - Put Your tags and Priority first, and cap the filter pane (PIP-1524, PR #220).
- `aba4d5c` - Allow an adjourned session on historical session laws (PIP-1534, PR #221).
- `ebf4221` - Post frontend release notes when a version lands on main (PR #223).

### Deployment notes
- Deploy this SPA from `main`. Set `VITE_SENTRY_RELEASE=v0.3.36` at build time if using Sentry. `package.json` stays `0.0.0`. Ship alongside backend v0.3.39, which teaches chat the 1837–1994 span and the adjourned label.
- Merging to `main` runs **Deploy Supabase production**. That workflow dry-runs without `--include-all`, refuses `20250901000000_local_baseline.sql`, then applies `20261111154301_bill_official_categories.sql` and `20261112010000_session_law_acts_adjourned_session.sql`. Neither is recorded on production. `20261110120000` and `20261111120000` are already on production. Do not apply those again, and do not apply the two new files by hand if the workflow applies them.
- This migration does not load the 1837–1962 acts. Production `session_law_acts` stays 1963–1994 until a later load.
- Merging this pull request with a merge commit adds `## v0.3.36` on top of `main`. That is a new heading, so the workflow tags `v0.3.36` on the merge commit, publishes this section as the GitHub Release, and posts Slack with the header "Mackinac frontend v0.3.36". Do not create the tag by hand, and do not post the note by hand. v0.3.35 has no tag and is not announced, because its heading was already on `main`. Use the merge-commit button, as v0.3.35 did (`5f3458f`). A squash whose subject is `chore(release): prepare v0.3.36 release notes for staging → main.` skips the job, and then there is no tag and no Slack note. A push of this branch to `staging` does not send a note. The Supabase production workflow is separate and still applies the two migrations above.

## v0.3.35 (2026-11-11)

### Highlights
- **Only admins change the Bill Tracker expert roster (PIP-1518):** In **Assign an expert**, **Add an expert** and **Manage experts** (edit, deactivate, reactivate) show only for admins. Anyone with the Bill Tracker still picks from the roster, flags an expert, or uses **Send to another email**, which does not change the roster. **Manage experts** has its own **Add an expert**, labeled **Add to roster**, which adds someone and returns to the list without sending a request. **Add an expert** from the list still adds them and selects them for the bill. Removing an expert deactivates the row. Requests and flags keep pointing at it, and there is no delete. `send-expert-request` refuses **Send to another email** when that address belongs to a deactivated expert ("That expert is deactivated"). When nobody on the roster is active, the list says so and points an admin to Reactivate or Add, and a non-admin to ask an admin. Back on the add and edit forms stays disabled while a save is in flight. If admin rights go away while a roster screen is open, the dialog returns to the expert list. A non-admin flagging an expert no longer sees an empty action bar. Migration `20261110120000_bill_experts_admin_writes.sql` lets only admins who also have the Bill Tracker insert or update `bill_experts`. Everyone with the Bill Tracker can still read it. The migration is on staging. It is not on production yet.
- **Admins rename, add, and remove Bill Tracker departments (PIP-1523):** The department picker, on a bill and in the feed filter, has **Manage departments** for admins. An admin renames a department in place, adds one (it goes last), and removes or restores one. Bills store the department slug, which never changes, so a rename keeps every bill's assignment and the new name shows on cards, pickers, the filter, and the package dialog. Removing archives the department: it leaves the pickers and the filter, bills that already have it keep it and show it as "removed", and it can be unticked or restored. Nothing is deleted. A link or saved view that names a department that does not exist is ignored. One that names a removed department still filters to the bills that have it. Applying departments to a tie-barred package keeps a removed department only on the bills in the package that already have it, and gives the others the rest, in one save. Opening a picker reads the list again. Esc while renaming cancels the rename and leaves the dialog open. A rename or remove the database rejects says nothing changed. If the department list cannot be read, a link's department filter is kept. A new name becomes a slug with accents removed (`Énergie` becomes `energie`). Migration `20261111120000_bill_departments.sql` adds `bill_departments`, seeded with the nine departments. Everyone with the Bill Tracker can read it. Only admins who also have the Bill Tracker can insert or update it. Nobody can delete. A trigger replaces the fixed nine-value check: every department on a bill must exist, and one newly added must be active. A slug cannot change, and two departments cannot share a name in any case. Until the migration is applied, the app uses the nine built-in departments and the dialog says editing needs the database update. `src/integrations/supabase/types.ts` is not edited by hand. The migration is on staging. It is not on production yet.

### Technical details
- Full commit range: `v0.3.34..v0.3.35`
- Diff summary: 16 files changed, 1140 insertions(+), 208 deletions(-).
- Expert roster (PIP-1518): `src/components/feed/AskExpertModal.tsx`, `src/lib/roles.ts`. Migration `supabase/migrations/20261110120000_bill_experts_admin_writes.sql`. Edge function `supabase/functions/send-expert-request/index.ts`. Tests: `src/lib/roles.test.ts`.
- Departments (PIP-1523): `src/hooks/useDepartments.ts`, `src/components/feed/ManageDepartmentsDialog.tsx`, `src/components/feed/DepartmentMultiSelect.tsx`, `src/components/feed/BillCard.tsx`, `src/components/feed/TieBarApplyDialog.tsx`, `src/hooks/useMcppPosition.ts`, `src/pages/FeedPage.tsx`, `src/data/bills.ts`. Migration `supabase/migrations/20261111120000_bill_departments.sql`. Tests: `src/data/billDepartments.test.ts`.

### Commits
- `30b8e68` - Only admins change the expert roster, including in the database (PIP-1518, PR #213).
- `b244699` - Let admins rename, add, and remove Bill Tracker departments (PIP-1523, PR #214).

### Deployment notes
- Deploy this SPA from `main`. Set `VITE_SENTRY_RELEASE=v0.3.35` at build time if using Sentry. `package.json` stays `0.0.0`. This release does not depend on backend v0.3.38.
- Merging to `main` runs **Deploy Supabase production**, because these migration files and `send-expert-request` changed. That workflow dry-runs without `--include-all`, refuses `20250901000000_local_baseline.sql`, then applies `20261110120000_bill_experts_admin_writes.sql` and `20261111120000_bill_departments.sql`, and deploys every edge function, including `send-expert-request`. The production GitHub environment may wait for approval. Approve that run so the database and the function land with the SPA.
- Both migrations are already on staging (applied 2026-11-10). They are not recorded on production. Do not apply them by hand if the workflow applies them. Do not apply `20261109220000_feedback_kudos.sql` or `20261108120000` through `20261108120500` again.
- Until `20261111120000` is applied, **Manage departments** says editing needs the database update and the nine built-in departments stay in use. Until `20261110120000` is applied, the screen hides roster edits from non-admins, and the database still allows those writes.

## v0.3.34 (2026-11-10)

### Highlights
- **Supabase migrations and edge functions deploy on merge.** A merge to `staging` applies migration files the staging database has not recorded yet, then deploys every edge function in the repo to project `cbhbaoloniafavgnqcqv`. A merge to `main` does the same for production `jcfjsvbdugtabrvrbvgk`. A change that stays outside `supabase/` and these workflows skips the job. A function that exists only on the hosted project stays deployed.

### Technical details
- Workflows: `.github/workflows/deploy-supabase-staging.yml` and `.github/workflows/deploy-supabase-production.yml`. Each links the GitHub Environment's project, then runs `supabase functions deploy --use-api`.
- Staging applies pending files with `supabase db push --include-all`. Production does not. Production dry-runs `supabase db push` with no `--include-all` and stops, applying nothing, if that plan includes `20250901000000_local_baseline.sql` or any other local file older than the newest migration production has recorded. Forward migrations still apply.
- `supabase/config.toml` sets `archive-url` to `verify_jwt = true`, which is how that function already runs in production.
- `AGENTS.md` records the deploy path. `project_id` stays the production ref.

### Commits
- `e331e12` - Deploy pending Supabase migrations and edge functions when staging or main updates. Same change as `fe37801` on staging.
- `75a9782` - Keep production from applying migration files it has not recorded. Same change as `7aa4f5b` on staging.

### Deployment notes
- Dry run on 2026-11-10: both databases already record all 105 migration files.
- Staging already ran this commit. The database was up to date, and all 17 functions deployed. One earlier attempt failed while npm was publishing `@sentry/core@11.12.0`; the rerun succeeded.
- Merging this release runs the production workflow. The dry run should list nothing, then the push should report that production is up to date, then the 17 functions deploy. It must not apply `20250901000000_local_baseline.sql`.
- No SPA change. Netlify keeps deploying the site.

## v0.3.33 (2026-11-09)

### Highlights
- **Kudos on the feedback portal (PIP-394):** The feedback page has a **Give Kudos** button beside **Submit**, and the sidebar Feedback menu has the same action. Kudos are a short "what went well" note with an optional part of the app. They show a green badge, have their own **Kudos** tab, and do not get a status or a vote. Comment notifications say "your kudos" or "your bug report". Migration `20261109220000_feedback_kudos.sql` is already on staging and production. Do not apply it again.
- **A larger, centered bill view (PIP-1319):** Bill detail can open in a large centered view, about 1000 px wide, from a control at the top right of the side panel. The choice is remembered in this browser. The view has its own link, `/feed?bill_id=<id>&expanded=1`. A link to a bill that does not exist says "Bill not found" at once. Below 768 px the view is full screen. No migration and no backend change.
- **Bill search suggests bills as you type (PIP-690):** The Bill Tracker search box is in the page header and lists up to 10 matching bills as you type. Picking one opens that bill. Enter still searches the feed. The same box links a bill to an earlier-session version from **Prior sessions** on the bill. `cross_cycle_links` is already on production. No migration.
- **One MCL link per paragraph (PIP-1070):** A plain "MCL 333.2221" is linked only at its first mention in each paragraph. This matches backend v0.3.37, which makes the words that name a source the link. No migration.
- **The chat shows the step it is on (PIP-425):** A long answer shows the current step, the steps already finished, and the time so far, instead of only a spinner. After 15 seconds it says it is still working. Ship with backend v0.3.37. No migration.
- **Mongo mirror tables are in the repo (PIP-1503):** `20261108120000` through `20261108120500` are the tables that hold the live Mongo data. They are already on staging and production. This release puts the files on `main`. Do not apply them again. The SPA does not read them.

### Technical details
- Full commit range: `v0.3.32..v0.3.33`
- Diff summary: 55 files changed, 2874 insertions(+), 248 deletions(-).
- Kudos (PIP-394): `src/pages/IdeasPage.tsx`, `src/components/ideas/SubmitIdeaDialog.tsx`, `src/components/ideas/IdeaCard.tsx`, `src/components/ideas/IdeaDetailDialog.tsx`, `src/components/ideas/TypeBadge.tsx`, `src/components/Sidebar.tsx`, `src/hooks/useIdeas.ts`, `src/constants/ideaType.ts`. Migration `supabase/migrations/20261109220000_feedback_kudos.sql` (already applied). Tests: `src/utils/feedbackFilters.test.ts`.
- Larger bill view (PIP-1319): `src/components/feed/BillDetailSheet.tsx`, `src/lib/billDetailView.ts`, `src/hooks/useBillDetailExpanded.ts`, `src/pages/FeedPage.tsx`. Tests: `src/lib/billDetailView.test.ts`.
- Bill search (PIP-690): `src/components/feed/BillSearchBar.tsx`, `src/hooks/useBillSuggestions.ts`, `src/components/feed/PriorBillLinks.tsx`, `src/lib/billSuggestions.ts`. Tests: `src/lib/billSuggestions.test.ts`, `src/lib/billSearch.test.ts`.
- One MCL link per paragraph (PIP-1070): `src/utils/mclReferences.ts`. Tests: `src/utils/mclReferences.test.ts`.
- Chat steps (PIP-425): `src/components/chat/StreamingStatus.tsx`, `src/utils/streamStatus.ts`, `src/hooks/useElapsedSeconds.ts`, `src/pages/ChatPage.tsx`. Tests: `src/utils/streamStatus.test.ts`.
- Mirror tables (PIP-1503): `supabase/migrations/20261108120000_research_corpus_tables.sql` through `20261108120500_project_document_chats.sql` (already applied).

### Commits
- `1225454` / `4d3de64` / `eefbff6` - Add kudos to the feedback portal (PIP-394, PR #209).
- `b324456` / `6f9db71` - Add a larger centered bill view (PIP-1319).
- `8e858f7` / `e41625b` - Suggest bills as you type, and link a prior-session bill (PIP-690).
- `2a22271` - Link an MCL section once per paragraph (PIP-1070).
- `2b06932` - Show the chat's current step during a long answer (PIP-425).
- `35cb5d0` / `1f2a54a` - Add the Supabase mirror tables (PIP-1503).

### Deployment notes
- Deploy this SPA from `main` with backend v0.3.37. Set `VITE_SENTRY_RELEASE=v0.3.33` at build time if using Sentry.
- `20261109220000_feedback_kudos.sql` is already on staging and production. Do not apply it again. A kudos can be saved as soon as this SPA is deployed.
- `20261108120000` through `20261108120500` are already on staging and production. Do not apply them again. They are in this release so `main` matches the database.
- Do not apply `20261104160000_court_opinions_msc_slip_keep_reason.sql` again. It shipped in v0.3.32.
- No edge-function redeploy.

## v0.3.32 (2026-11-05)

### Highlights
- **2016–2021 Supreme Court opinions can be stored (PIP-1404):** `court_opinions.keep_reason` allows `msc-2016-2021-slip`, for published opinions that had no Michigan Reports page in the 30 Sep 2026 CourtListener drop. Orders stay out. No screen changes. The 106 opinions are already in production. Ship with backend v0.3.36.

### Technical details
- Full commit range: `v0.3.31..v0.3.32`
- Diff summary: 2 files changed, 32 insertions(+).
- Migration: `supabase/migrations/20261104160000_court_opinions_msc_slip_keep_reason.sql` (already applied on staging and production).

### Commits
- `41b8247` - Allow `msc-2016-2021-slip` on `court_opinions` (PIP-1404).

### Deployment notes
- Do not apply `20261104160000_court_opinions_msc_slip_keep_reason.sql` again. It is already on staging and production. This release puts that file on `main` so the repo matches the database.
- No SPA redeploy is required. Nothing the browser loads changed.

## v0.3.31 (2026-11-04)

### Highlights
- **Bill Tracker is a switch for every user (PIP-1511):** An admin can turn Bill Tracker on or off for any account, including a `@mackinac.org` login. The switch used to stay on for those addresses, so only an outside email could be turned off. A new invite does not get the feed unless **Grant Bill Tracker** is checked. People who can open the feed today keep it: apply `20261104120000_bill_tracker_follows_role.sql` first, which grants them the role and then stops treating the Mackinac email as access. Ship this SPA with backend v0.3.34, and redeploy `send-expert-request` and `send-expert-flag` after the migration, or a user who was turned off can still send those emails. The public Ask an Expert answer page is unchanged and still needs no login. The admin role does not include the feed.
- **A document's original source is one click away, in a new tab (PIP-896):** The document viewer links the document's own page or file on the web as **Original source** (**Official PDF** for a fiscal analysis): the legislature page of an MCL section or MAC rule, the michigan.gov page of a current Attorney General opinion, the PDF of a House or Senate Fiscal Agency analysis, the legislature file of a bill version, and the mackinac.org page of an article ingested from RSS. The stored address comes first, so a statute opens the exact record rather than a page built from its section number. The link sits beside the source name. The full document page (`/regulation/:id`) uses the same rule and opens the original in a new tab. In chat, each item under **Sources** has an **Original** link beside its title. The title still opens the document in the reader. A historical bound-report letter, a court opinion, an older article with no stored address, and any link back into this app's own `/regulation/` page show no original. The address comes from `metadata.source_url` on backend v0.3.34. A chat saved before that still gets the legislature page of an MCL section or MAC rule from its citation label. No migration.
- **Statute cross-references in the side reader are links (PIP-1381):** When an MCL section is open in the reader, each explicit MCL citation, such as "MCL 388.1764l", is a link. Clicking one opens that section in a new reader tab beside the current one. Going back returns to the first section at the same place on the page. The place is kept per document and per Original/Summary sub-tab. A cited section the library does not hold is shown with a dotted underline and "Not in library", and clicking it does nothing. Lists, ranges, a section sign, a lettered section, and a non-breaking space between MCL and the number all work. A plain number, "section 364", or a public act does not become a link. The section being read is not linked to itself. Cmd, Ctrl, Shift, and middle-click keep the browser's own new tab. Where the reader has no tab bar, a section link opens in a browser tab. The in-document search finds a phrase that runs through a link, and it reads an HTML entity as the character the page shows. Saved highlights stay on the text. Front end only. Each section is looked up once per session with the same lookup that links statutes in chat (PIP-1420, already on production).
- **Attorney General notices follow the opinions an answer cites (PIP-1418):** The two red notices under an answer used to show whenever the search had returned an AG opinion, whether or not the answer used it. A notice now shows only for an opinion the answer itself links to. A current michigan.gov opinion shows the first notice, a bound-report letter the second, both kinds show both, and an opinion that is only in the Sources list shows none. A follow-up that cites an opinion found on an earlier turn shows the notice too. A live answer now keeps the sources and references its stream carried, so the lists and any notice appear without reopening the chat from history. The References list escapes link text and address and drops a `javascript:` or `data:` address. An old chat saved without sources shows no notice. Front end only.
- **Court opinions read as paragraphs in the viewer (PIP-1416):** An opinion such as Miller v. Michigan State Apple Commission (296 Mich. 248) showed every fragment on its own line and split reporter citations ("104 N. / Y. 306") across paragraphs. Display now joins lines of one paragraph and starts a new paragraph at a blank-line run, a first-line indent, a heading, a list marker, or a footnote. Page markers such as `*253` stay inside the sentence. PDF page numbers are dropped. Nothing stored changes, and no corpus reload is needed. The Search document box matches across what used to be a split. A highlight saved before this change may not re-anchor if its text crossed one of the old splits. Front end only.
- **Stop a chat answer that is still running (PIP-1415):** While an answer is being written, the send button becomes **Stop**. It ends the request at once. What had arrived stays on screen with a "Response stopped" note. The stopped answer is saved with the conversation, so a reload shows the question with that answer under it. Deploy backend v0.3.34 first: without it, Stop still ends the request, but a reloaded chat shows the question with no answer under it. Only the main chat has Stop. No migration.
- **Regenerate an AI position suggestion or summary on demand (PIP-1423):** On bill detail, the AI Suggestion and the Summary each end with the generated-on date and a **Regenerate** button. It asks the API with `force=true`. The new row is saved first and only then replaces the old one, which stays in the table as history. While it runs, the button reads "Regenerating…" and the earlier text stays. If it fails, the earlier text stays and the message names the bill. A bill with no suggestion still shows **Generate**. Anyone with Bill Tracker access can regenerate, and each click runs the model. It does not change Position, Priority, Department, the assigned expert, or flags. The API already supported `force=true`. After this SPA is deployed, the button is on production. Do not press it unless a new suggestion or summary should replace the stored one.
- **A bill can have more than one department (PIP-1421):** **Department** on the bill is a list of checkboxes. The choice is saved on **Done** or a click outside. **Esc** closes it without saving. A bill that had one department keeps it. **Fundamentals** can be combined with the others. The sidebar filter uses the same list and matches a bill that has any of the departments ticked. The feed URL carries them as `?department=labor,fiscal`. An old `?department=labor` link still works. Feed cards show the first two departments and a **+n** chip for the rest. The column was already a list. No migration.
- **Future journal dates read as upcoming (PIP-1351):** Bill detail labels a history date that has not arrived, and Newest First follows the latest action that has already occurred. `20261030140000_bill_feed_occurred_last_action.sql` and `20261030190000_refresh_null_occurred_last_action.sql` are already applied on production. Do not apply them again. Ship with backend v0.3.34 so the nightly sync keeps storing that occurred date.
- **Voice calls use the configured Supabase project (PIP-1500):** Chat voice transcription, the idea dialog's recording, and answer analysis call `groq-transcribe` and `groq-analyze-answers` on `VITE_SUPABASE_URL` instead of a hardcoded production URL. Production behavior is unchanged when that variable is the production project. No new variable. The same change adds migration `20261101150000_vector_pilot.sql`, an empty service-role table for the Pinecone-versus-pgvector trial. The SPA does not read it. It creates no rows. Do not copy vectors into it as part of this release.

### Technical details
- Full commit range: `v0.3.30..v0.3.31`
- Diff summary: 64 files changed, 3983 insertions(+), 464 deletions(-).
- Bill Tracker role (PIP-1511): `src/lib/roles.ts`, `src/pages/SettingsPage.tsx`, `src/components/ProtectedRoute.tsx`, `supabase/functions/_shared/billTrackerAccess.ts`. Migration `supabase/migrations/20261104120000_bill_tracker_follows_role.sql` (not applied on production).
- Original source (PIP-896): `src/utils/originalSource.ts`, `src/components/feed/DocumentViewerPanel.tsx`, `src/pages/RegulationDetailsPage.tsx`, `src/pages/ChatPage.tsx`, `src/components/DocumentLinkWrapper.tsx`. Tests: `src/utils/originalSource.test.ts`.
- Reader cross-references (PIP-1381): `src/utils/mclReaderLinks.ts`, `src/utils/htmlSearchHighlight.ts`, `src/utils/htmlParts.ts`, `src/utils/readerScroll.ts`, `src/hooks/useRetainedScroll.ts`, `src/components/MCLDocumentFormatter.tsx`, `src/components/feed/DocumentViewerPanel.tsx`, `src/components/highlights/HighlightedContent.tsx`. Tests alongside those utils.
- AG notices (PIP-1418): `src/constants/agOpinions.ts`, `src/utils/chatReferences.ts`, `src/utils/chatMarkdown.ts`, `src/pages/ChatPage.tsx`. Tests: `src/constants/agOpinions.test.ts`, `src/utils/chatReferences.test.ts`.
- Court opinions (PIP-1416): `src/utils/formatCourtOpinion.ts`, `src/utils/documentFormatter.ts`. Tests: `src/utils/formatCourtOpinion.test.ts`.
- Stop (PIP-1415): `src/pages/ChatPage.tsx`, `src/lib/api.ts`, `src/components/chat/StandardChatInput.tsx`.
- Regenerate (PIP-1423): `src/components/feed/AiGeneratedMeta.tsx`, `src/components/feed/AiSuggestionCard.tsx`, `src/components/feed/BillDetailSheet.tsx`, `src/hooks/useAiPositionSuggestion.ts`, `src/hooks/useBillSummary.ts`, `src/utils/aiGenerated.ts`. Tests: `src/utils/aiGenerated.test.ts`.
- Departments (PIP-1421): `src/components/feed/DepartmentMultiSelect.tsx`, `src/components/feed/BillDetailSheet.tsx`, `src/components/feed/FeedFilterSidebar.tsx`, `src/components/feed/BillCard.tsx`, `src/hooks/useBills.ts`, `src/lib/billFeedQuery.ts`. Tests: `src/data/billDepartments.test.ts`.
- Occurred last action (PIP-1351): `src/components/feed/BillDetailSheet.tsx`, `src/data/bills.ts`. Migrations `20261030140000_bill_feed_occurred_last_action.sql` and `20261030190000_refresh_null_occurred_last_action.sql` (already applied).
- Configured Supabase URL and the trial table (PIP-1500): `src/lib/supabase.ts` (`supabaseFunctionUrl`), `src/hooks/useVoiceTranscription.ts`, `src/hooks/useVoiceRecording.ts`, `src/components/ideas/SubmitIdeaDialog.tsx`. Migration `supabase/migrations/20261101150000_vector_pilot.sql` (not applied on production).

### Commits
- `5ce5354` / `#203` - Let admins turn Bill Tracker on or off for every user (PIP-1511).
- `8b82403` / `4495b7a` / `87f1872` / `a2964bd` / `#201` - Link each document's original source in a new tab (PIP-896).
- `f2f5776` / `4db7272` / `#200` - Link statute cross-references in the side reader (PIP-1381).
- `fa93539` / `e8c4d81` / `fb30616` / `#199` - Show an Attorney General notice only for an opinion the answer cites (PIP-1418).
- `72723f8` / `1fa8397` / `89319d2` / `#196` - Show court opinions as paragraphs in the viewer (PIP-1416).
- `affc1cf` / `e338937` / `6f62b1c` / `#193` - Add a Stop button that cancels a running chat answer (PIP-1415).
- `2ab071f` / `#197` - Regenerate an AI position suggestion or summary on demand (PIP-1423).
- `6bc7c97` / `0a26d4d` / `#194` - Let a bill have more than one department (PIP-1421).
- `14d0a1c` / `762e6c7` / `434c5db` / `#195` - Label future journal dates as upcoming (PIP-1351).
- `04e60b9` / `#198` - Add the pgvector trial table and point voice calls at the configured project (PIP-1500).

### Deployment notes
- Apply `20261104120000_bill_tracker_follows_role.sql` before this SPA and before backend v0.3.34. It grants `bill_tracker` to current `@mackinac.org` accounts, then access follows that role. A person applies it. This pull request does not run it. Do not deploy the SPA or the API first, or staff who only had access through the email shortcut lose the feed until the grant exists.
- Deploy this SPA from `main` with backend v0.3.34. Set `VITE_SENTRY_RELEASE=v0.3.31` at build time if using Sentry.
- Redeploy `send-expert-request` and `send-expert-flag` after the migration. Production and staging share those functions, so the redeploy updates both. The public expert answer page does not need a redeploy.
- `20261030140000_bill_feed_occurred_last_action.sql` and `20261030190000_refresh_null_occurred_last_action.sql` are already on production. Do not apply them again.
- `20261101150000_vector_pilot.sql` creates an empty table the SPA does not read. Apply it only if production should have that table. Do not copy Pinecone vectors into it as part of this release. No new `VITE_*` variable.
- Do not press **Regenerate** on a production bill unless the stored suggestion or summary should be replaced. The previous row is kept as history, and the click runs the model.

---

## v0.3.30 (2026-10-30)

### Highlights
- **MCL references in chat now link to the statute, and a wrong link is corrected (PIP-1420):** A statute named in plain text, such as "(MCL 333.2221)", is now a link to that section. In the main chat it opens in the side viewer. In a document chat or the project chat panel it opens the statute page in a new tab. This covers lettered sections, including two letters (MCL 388.1764l, MCL 205.54aa), a section sign or "Section", ranges (MCL 333.2221 to 333.2230, the short form 333.2221–.2230, and a short lettered continuation such as MCL 8.3a to 8.3b), and lists (MCLs 333.2221, 333.2301 and § 333.2305). The link text stays as the agent wrote it. A link labelled with an MCL section that opens some other document (MCL 500.3135 opening McCormick v. Carrier, and MCL 388.1618 sharing the OAG 6888 URL) is repointed to the statute record for that section, including when the link uses this page's host or localhost. A section the corpus does not hold stays plain text, and an in-app link that pointed at some other document is dropped to plain text. An external link such as legislature.mi.gov stays. An answer is linked once it finishes, so a half-typed number never links to the wrong section. A failed lookup still links sections this session already resolved. Each section is looked up once per session. Saved chats are covered, because the fix is made when the answer is displayed. Code blocks are left alone. Front end only.
- **AI suggestion text opens with the suggested position (PIP-1422):** The short explanation under the suggestion badge, the same text in the Assign an Expert email, and the My Bills suggestion tooltip now open with "The suggested position on this bill is Support" (or Oppose, Neutral, or No position). They used to open with "The answer recommends…". The badge, the position value, and any position a person already saved stay as they are. Suggestions already stored are rewritten when they are shown or emailed. They are not generated again. Redeploy `send-expert-request` with backend v0.3.33. The full agent paragraph is unchanged.
- **Search within a chat (PIP-1419):** A long chat can be searched without scrolling. Press **Ctrl+F** (**Cmd+F** on Mac; Ctrl+F on a Mac keeps its usual meaning) while you are in the chat, or click the magnifier next to Share. Typing highlights every match in the questions and the answers, shows how many there are ("3 of 12"), and scrolls to the first one. **Enter** and **Shift+Enter**, or the arrow buttons, move to the next and previous match and wrap at the ends. **Esc** or the X closes the bar. Matching ignores case, treats a run of spaces or line breaks as one space, finds a phrase even where bold or italic splits it, and never matches the address behind a link. A match does not run from one paragraph into the next. Hidden text is not counted until it is shown. More than 2,000 matches shows the first 2,000 and says so. The count updates while a reply is still streaming, without moving off the current match. Switching chats with the bar open starts at that chat's first match. On the welcome screen, and after a click in the side viewer or the history panel, Ctrl/Cmd+F stays the browser's. Starting a new chat closes the bar. Highlights use the CSS Custom Highlight API, so the chat is not rewritten. Chrome or Edge 105+, Safari 17.2+, or Firefox 140+ colour the matches. In an older browser the count and next/previous still work. The side viewer's own Search document box is unchanged apart from accessible labels. Front end only.

### Technical details
- Full commit range: `v0.3.29..v0.3.30`
- Diff summary: 21 files changed, 2100 insertions(+), 50 deletions(-)
- MCL links (PIP-1420): `src/utils/mclReferences.ts`, `src/utils/mclLookup.ts`, `src/hooks/useMclRefDocs.ts`, `src/pages/ChatPage.tsx`, `src/components/chat/ChatMessageBubble.tsx`, `src/components/ChatPanel.tsx`, `src/utils/linkTransform.ts`. Tests: `src/utils/mclReferences.test.ts`, `src/utils/mclLookup.test.ts`.
- Suggestion opening (PIP-1422): `supabase/functions/_shared/aiSuggestionText.ts` (`rewriteSuggestionOpening`), `supabase/functions/send-expert-request/index.ts`, `src/hooks/useExpertAssignments.ts`. Tests: `supabase/functions/_shared/aiSuggestionText.test.ts`.
- In-chat search (PIP-1419): `src/utils/chatSearch.ts`, `src/utils/chatSearchDom.ts`, `src/hooks/useChatSearch.ts`, `src/components/chat/ChatSearch.tsx`, `src/components/chat/ChatSearchBar.tsx`, `src/pages/ChatPage.tsx`, `src/components/DocumentSearch.tsx`, `src/index.css`. Tests: `src/utils/chatSearch.test.ts`.

### Commits
- `4404269` / `4b35a9a` / `#190` - Link plain-text MCL references in chat and repoint links that open another document (PIP-1420).
- `372d72e` / `#189` - Use the suggested-position opening in the expert email and My Bills (PIP-1422).
- `28126fa` / `#191` - Search for a word or phrase within a chat (PIP-1419).

### Deployment notes
- Deploy this SPA **with** backend **v0.3.33**. Redeploy `send-expert-request` in the same release. The email and the API must both rewrite the old "The answer recommends…" opening.
- No new migration. No new `VITE_*` variable. `20261029000000_bill_tracker_rls_check_access_once.sql` from v0.3.29 is already applied. Do not apply it again.
- Set `VITE_SENTRY_RELEASE=v0.3.30` at build time if using Sentry.
- MCL linking and in-chat search are applied when the page renders. Saved chats do not need a rewrite. Do not press Generate on a bill suggestion as part of this release.

---

## v0.3.29 (2026-10-29)

### Highlights
- **Search all sessions no longer freezes the Bill Tracker:** The access check ran once per bill, so a search across every session (about 81,600 bills) hit the 8-second statement timeout, the page retried it, and the next search stayed stuck. The Bill Tracker policies now check access once per query. Who can read or write does not change. A new search cancels the one already running. A statement timeout is not retried. When a search fails, the previous cards are hidden, and a timeout says to try a bill type or turn off Search all sessions. `20261029000000_bill_tracker_rls_check_access_once.sql` is already applied on production.

### Technical details
- Full commit range: `v0.3.28..v0.3.29`
- Diff summary: 4 files changed, 354 insertions(+), 12 deletions(-)
- Migration `supabase/migrations/20261029000000_bill_tracker_rls_check_access_once.sql` (already applied). It rewrites the `can_access_bill_tracker` policies, and the owner checks, to a once-per-query form. `src/hooks/useBills.ts` passes the abort signal and does not retry statement timeout `57014`. `src/pages/FeedPage.tsx` shows the timeout message and drops the previous cards on failure.

### Commits
- `8acc8db` / `#187` - Stop Search all sessions from freezing the Bill Tracker feed.

### Deployment notes
- `20261029000000_bill_tracker_rls_check_access_once.sql` is already applied on production. Do not apply it again.
- This SPA does not need backend v0.3.32.
- No edge function to redeploy. No new `VITE_*` variable. Set `VITE_SENTRY_RELEASE=v0.3.29` at build time if using Sentry.

---

## v0.3.28 (2026-10-28)

### Highlights
- **Flag an expert on a bill for awareness (PIP-1397):** The Assign an Expert dialog asks what you need: **Request their position** (still the default) or **Just make them aware**. A flag sends an FYI email with the bill, its status, the plain-English summary, who flagged it, an optional note, and a link to **On my radar**. It does not create a request, and it does not change position, priority, department, Watch, or the assigned expert. A bill can have several flagged experts and one assigned expert. Flagging the assigned expert, or one already flagged, is blocked. Assigning an expert who is flagged removes that flag. Bill detail lists **On their radar**. Feed cards show an amber **Flagged** chip. The Expert filter adds **Me** and **Assigned / Flagged / Either** (`expert_role`; assigned stays the default). A roster expert gets an **On my radar** tab in **My Bills**, and the nav item counts flags newer than the last time that tab was opened on this browser. The flag is saved before the email is sent. `20261027120000_expert_flags.sql` is already applied.
- **Copying a chat response no longer leaks internal links (PIP-1399):** **Copy** writes HTML with absolute links and plain text with link labels only. The conversation id and `from=chat` are left off, and the pasted HTML states its font weight so Gmail does not show the whole answer in bold. **Copy with sources** numbers each link and lists the URLs. Citation links in the answer and in References no longer carry the conversation id. Clicking still opens the document. This applies to the main chat and the project chat. Front end only.
- **My Bills for expert assignments (PIP-1095):** **My Bills** lists the bills you assigned to an expert, waiting first and longest-waiting at the top, then the answered ones. **Mine / Everyone** shows the whole team's assignments. Each row shows the expert, the note, JACK's current suggestion, and either the wait or the expert's answer. A failed email and an expired reply link are marked. An expert whose login is on the roster also gets **Assigned to me**. Waiting and answered rows are loaded separately, so the row cap does not drop the longest waits. A failed Assign an Expert email stores Resend's reason. The **On my radar** tab is the PIP-1397 flag list. No new migration for this view.

### Technical details
- Full commit range: `v0.3.27..v0.3.28`
- Diff summary: 41 files changed, 3672 insertions(+), 242 deletions(-)
- Flags (PIP-1397): `src/components/feed/AskExpertModal.tsx`, `src/components/feed/ExpertFlagList.tsx`, `src/components/feed/RadarFlagCard.tsx`, `src/hooks/useExpertFlags.ts`, `src/lib/expertFlags.ts`, `src/pages/MyBillsPage.tsx`, `src/components/Sidebar.tsx`, `src/components/feed/FeedFilterSidebar.tsx`, `src/hooks/useBills.ts`. Edge functions: `supabase/functions/send-expert-flag/index.ts`, `supabase/functions/_shared/ExpertFlagEmail.tsx`, `supabase/functions/_shared/expertEmailCommon.ts`, `supabase/functions/send-expert-request/index.ts`. Migration `supabase/migrations/20261027120000_expert_flags.sql` (already applied). `src/integrations/supabase/types.ts` includes `bill_expert_flags`.
- Copy (PIP-1399): `src/utils/chatCopy.ts`, `src/components/chat/CopyMessageButton.tsx`, `src/components/DocumentLinkWrapper.tsx`, `src/pages/ChatPage.tsx`, `src/components/ChatPanel.tsx`, `src/utils/linkTransform.ts`.
- My Bills (PIP-1095): `src/pages/MyBillsPage.tsx`, `src/hooks/useExpertAssignments.ts`, `src/components/feed/ExpertAssignmentCard.tsx`, `src/lib/expertAssignments.ts`, `src/App.tsx`, `src/components/Sidebar.tsx`, `src/hooks/useExpertRequest.ts`. `AGENTS.md` lists `/my-bills`.

### Commits
- `2d79c58` / `c977903` / `0065b2a` / `cb4fd31` / `#185` - Flag an expert on a bill for awareness (PIP-1397).
- `2cfa12a` / `67f6c95` / `7116959` / `#184` - Copy chat answers as clean text and real links (PIP-1399).
- `30c6951` / `f75730c` / `#182` - Add My Bills for expert assignments (PIP-1095).

### Deployment notes
- This SPA does not need backend v0.3.31. Flagging, My Bills, and chat copy are frontend and Supabase.
- `20261027120000_expert_flags.sql` is already applied on the shared database. Do not apply it again.
- Deploy `send-expert-flag` and redeploy `send-expert-request` with the SPA. Production and staging share those functions, so a redeploy updates both at once.
- No new `VITE_*` variable. Set `VITE_SENTRY_RELEASE=v0.3.28` at build time if using Sentry.

---

## v0.3.27 (2026-10-26)

### Highlights
- **Court Opinion badge (PIP-912):** Library → Recently Viewed labels `Michigan Court Opinions` as Court Opinion. Ship with the backend that serves those documents. `20261021140000_court_opinions.sql` is already applied.
- **Historical Attorney General letters (PIP-1258):** A letter or book from 1838–1962 shows as historical, with its book file and PDF pages. When the exact day was not read, the page says "Year of the book" and the subtitle leaves that year off. Chat shows the bound-report note when a cited source is historical, and the michigan.gov note when it is a current opinion. An answer that cites both shows both notes. `20261022180000_ag_opinion_historical_documents.sql` is already applied. Ship with the backend that writes `is_historical`.
- **Fiscal analysis rows in chat Sources (PIP-1378):** A House or Senate Fiscal Agency source whose id is a UUID now opens `/regulation/{id}`, the same way a Library document does. Snippets no longer show the `**` marks left in older saved conversations. Titles on conversations already saved come from the paired API change. Ship the two together.
- **Bill labels are colored by category (PIP-1382):** A label such as "Environmental protection: sewage" is colored by the words before the colon, so every label in that category shares one color. Related categories share a color: Education is orange, every tax category is red, Energy and Public utilities are yellow, Environment and natural resources are green, Health and human services are blue, Local government is indigo, Crime and the courts are pink, Labor and occupations are purple, Business and commerce are lime, Transportation is cyan, Elections and the legislature are teal, Appropriations are fuchsia, and State government is slate. Labels outside those groups are an outlined grey pill. The left edge of a bill card follows its first label. Front end only.
- **Senate analyses no longer show "/2526" in the middle of a sentence (PIP-1380):** The whole Senate Fiscal Agency page footer is removed, including a package list such as "sb357/358/2526", a footer that repeats the chamber, and one that lost its "sb" or "hb" in extraction. Rendering happens when the analysis is opened, so nothing is re-saved. House analyses are unchanged.
- **Set Priority from the bill list (PIP-1317):** Each Bill Tracker card has a Priority dropdown next to Position (High, Medium, Low, Unimportant, and Clear priority once one is set). It saves the same row as bill detail, including the tie-bar package choice. The list is not reloaded, and re-picking the current value on a single bill does not resave it. Front end only.
- **Tie-barred bill packages (PIP-1316):** Bills that only take effect together show as one package. Feed cards get a Tie-barred (n) badge. Bill detail has a Package row and previous / next through the package. A long list collapses behind Show all. Setting a position, priority, or department on a tie-barred bill can apply to the package: bills not set yet are ticked, and a bill already set to something different changes only if you tick it. Packages are read both ways from the "TIE BAR WITH" clause. Front end only.
- **Bill Tracker search matches every word (PIP-1375):** Searching `licensing occupations` requires each word, in any order, in the bill number, title, description, or sponsor. One word is unchanged. `SB 40` and `R. Miller` still use the exact-number and sponsor-initial search.
- **Bill Tracker keeps filters, and saved views (PIP-1315, PIP-1372):** Leaving the Bill Tracker and coming back restores the filters, sort, and search, including after a refresh or on another device. Saved views store that set under a name, and one view can be the default. A link that names a filter opens as written and does not replace what is saved. Escape on a rename keeps the menu open, and a second Enter while a view is saving is ignored. `20261019100000_bill_feed_views.sql` is already applied.
- **My Feedback opens on the newest item (PIP-1321):** My Feedback lists the most recently created item first. Editing a title or changing status does not move it. All Feedback still ranks by votes. Search ignores spaces before or after the text.
- **Close all document tabs (PIP-828):** The document tab bar in Chat and the Library gets a Close all button once two or more tabs are open. One click closes every tab. With one tab open the button is hidden. The Projects page tab bar is unchanged.

### Technical details
- Full commit range: `v0.3.26..v0.3.27`
- Diff summary: 55 files changed, 5065 insertions(+), 297 deletions(-)
- Court opinions (PIP-912): `src/utils/sourceLabels.ts`, `src/pages/HomePage.tsx`. Migration `supabase/migrations/20261021140000_court_opinions.sql` (already applied).
- Historical Attorney General letters (PIP-1258): `src/utils/formatAgOpinion.ts`, `src/components/AgOpinionFormatter.tsx`, `src/constants/agOpinions.ts`, `src/pages/ChatPage.tsx`, `src/pages/RegulationDetailsPage.tsx`. Migration `supabase/migrations/20261022180000_ag_opinion_historical_documents.sql` (already applied).
- Fiscal source links (PIP-1378): `src/pages/ChatPage.tsx`, `src/utils/formatFiscalAnalysis.ts`.
- Label colors (PIP-1382): `src/data/labelColors.ts`, `src/data/labelColors.test.ts`, `src/data/bills.ts`, `src/components/feed/BillCard.tsx`, `src/components/feed/BillDetailSheet.tsx`.
- Senate footers (PIP-1380): `src/utils/fiscalAnalysisLayout.ts`, `src/utils/formatFiscalAnalysis.ts`, `src/utils/fiscalAnalysisLayout.test.ts`.
- Priority on the card (PIP-1317): `src/components/feed/PrioritySelect.tsx`, `src/components/feed/BillCard.tsx`, `src/hooks/useMcppPosition.ts`.
- Tie-bar packages (PIP-1316): `src/lib/tieBars.ts`, `src/hooks/useTieBarPackages.ts`, `src/hooks/useTieBarApply.ts`, `src/components/feed/TieBarBadge.tsx`, `src/components/feed/TieBarPackageRow.tsx`, `src/components/feed/TieBarApplyDialog.tsx`.
- Search (PIP-1375): `src/lib/billSearch.ts`, `src/hooks/useBills.ts`.
- Saved filters and views (PIP-1315, PIP-1372): `src/hooks/useBillFeedPersistence.ts`, `src/hooks/useBillFeedViews.ts`, `src/components/feed/FeedSavedViews.tsx`, `src/pages/FeedPage.tsx`. Migration `supabase/migrations/20261019100000_bill_feed_views.sql` (already applied).
- My Feedback (PIP-1321): `src/hooks/useIdeas.ts`, `src/pages/IdeasPage.tsx`.
- Close all (PIP-828): `src/components/feed/DocumentTabs.tsx`, `src/components/feed/useDocumentTabs.ts`, `src/pages/ChatPage.tsx`.
- Local development only: `scripts/bootstrap-local.sh`, `supabase/migrations/20250901000000_local_baseline.sql`, `docs/local-development.md`. The bootstrap commit also vendors migrations that are already on production (`20260515110000_project_sharing.sql`, `20260515130000_conversation_sharing.sql`, `20260911150000_quorum_position_history.sql`, `20261019120000_project_files.sql`) so a local database can replay them.

### Commits
- `b5372e8` / `1fb49f6` / `#180` - Add the court opinions table and the Court Opinion badge (PIP-912).
- `0a374c8` / `418b633` / `49e6f4a` / `b51dd37` / `#179` - Show pre-1963 Attorney General letters as historical (PIP-1258).
- `d1a7fac` / `da1802c` / `#176` - Link fiscal analysis sources and hide search asterisks (PIP-1378).
- `18a9f94` / `#178` - Color bill labels by category (PIP-1382).
- `ada6eb6` / `4ae66ef` / `#177` - Strip the whole Senate analysis page footer (PIP-1380).
- `7db555e` / `a815f4c` / `#175` - Set Priority from the bill list (PIP-1317).
- `aa255fb` / `2009438` / `5729a33` / `#173` - Group tie-barred bills into packages (PIP-1316).
- `6d3c770` / `#174` - Require every word in Bill Tracker search (PIP-1375).
- `a673fa4` / `92634c9` / `#168` - Keep Bill Tracker filters and save named views (PIP-1315).
- `c39f80f` / `#181` - Keep the Saved views menu open when Escape cancels a rename (PIP-1372).
- `8b51bf1` / `#172` - Open My Feedback on the newest item (PIP-1321).
- `378ad46` / `#171` - Add Close all on the document tab bar (PIP-828).
- `d69b3ac` / `#170` - Add a local Supabase bootstrap for development.

### Deployment notes
- Ship this SPA with backend v0.3.30. Court opinions, historical Attorney General letters, and fiscal-analysis titles need both. The Bill Tracker changes do not need a new API.
- Already applied. Do not apply again: `20261019100000_bill_feed_views.sql`, `20261021140000_court_opinions.sql`, `20261022180000_ag_opinion_historical_documents.sql`.
- Do not apply `20250901000000_local_baseline.sql` to production. It is the local database bootstrap. The older migration files added beside it are already on production.
- No edge function to redeploy. No new `VITE_*` variable.
- Deploy the SPA. Set `VITE_SENTRY_RELEASE=v0.3.27` at build time if using Sentry.

---

## v0.3.26 (2026-10-19)

### Highlights
- **Definitions key for positions, priorities, Watching and Out of scope (PIP-1327):** An info icon next to **MCPP Position** and **Priority** on bill detail, and next to the **Position** and **Priority** filters in the feed, opens the definitions on hover or click (click keeps it open; Escape or a click outside closes it). The Position key ends with Watching, so the eye toggle is findable; the eye toggle, the **Watch** filter and the Watch chip on feed cards also explain Watching. The expert response page shows each definition under its position and priority choice, and the Assign an Expert email lists the four positions under the answer buttons. Bills at the relevance exclusion floor show **Out of scope** with no percentage on feed cards, bill detail and the backfill list. The bill detail line that names the excluded topics stays. Unimportant's definition is a placeholder ("Unimportant") until Cami's wording is posted on PIP-1352.
- **One more Ask an Expert test address:** `i.saudshakeel@gmail.com` can be assigned a bill, along with the existing test addresses `hassan@boostpanda.ai` and `brian@pipeline.app`. Any `@mackinac.org` address is unchanged.

### Technical details
- Full commit range: `v0.3.25..v0.3.26`
- Diff summary: 14 files changed, 524 insertions(+), 31 deletions(-)
- Definitions: `src/components/feed/DefinitionsHelp.tsx`, `supabase/functions/_shared/billDefinitions.ts`, `src/data/billDefinitions.ts`, `src/components/feed/BillDetailSheet.tsx`, `src/components/feed/FeedFilterSidebar.tsx`, `src/components/feed/RelevanceBadge.tsx`, `src/components/feed/BillCard.tsx`, `src/pages/ExpertResponsePage.tsx`, `supabase/functions/_shared/ExpertRequestEmail.tsx`.
- Test address: `src/data/bills.ts`, `supabase/functions/send-expert-request/index.ts`. Migration: `supabase/migrations/20261016210000_expert_email_extra_test_address.sql` (already applied).

### Commits
- `b21b1bf` / `#165` - Add the definitions key for positions, priorities, Watching and Out of scope (PIP-1327).
- `ac8baac` / `#165` - Allow `i.saudshakeel@gmail.com` to receive Ask an Expert test mail.
- `b57bc03` / `#165` - Drop the 1% score from the Unreleased PIP-1086 note.

### Deployment notes
- `20261016210000_expert_email_extra_test_address.sql` is already applied. Both email checks already allow `i.saudshakeel@gmail.com`. Do not apply it again.
- Redeploy `send-expert-request` so the email lists the four positions. Production and dev share that function, so the new email goes live for both at once.
- Deploy this SPA. No new `VITE_*` variable. Set `VITE_SENTRY_RELEASE=v0.3.26` at build time if using Sentry.
- This SPA does not require backend v0.3.29. They can ship together.

---

## v0.3.25 (2026-10-19)

### Highlights
- **Skipped Committee warning on the status timeline (PIP-883):** The Status tab shows a warning when any history row has `skipped_committee`, and marks those lines. The feed card is unchanged. Filters has a Skipped committee checkbox under Watch (`?skipped_committee=1`) that lists bills with at least one flagged history row. Clear All Filters turns it off. `20261016220000_bill_skipped_committee.sql` is already on production, and the backend backfill has already been run (3,291 bills flagged). Ship with the backend that writes the flag.
- **Assign an Expert email: note first, and JACK's suggested position (PIP-1354):** The assigner's note is the first block of the email, above the bill summary, labelled **Note from {first name}** and keeping its line breaks. When the bill has an active AI position suggestion, the email shows it under the note: the position, the same short basis the bill page shows (two sentences at most, without `[1]` citation markers), and the line "AI generated position". When the bill has no suggestion yet, **Send request** and **Resend email** first ask JACK to generate one, and the dialog says it can take a minute. If generation fails or takes over two minutes, the email goes without a suggestion. **Resend** keeps the stored note and names the person who made the request, even when someone else presses Resend. No migration. Redeploy `send-expert-request`.
- **Search all sessions on the Bill Tracker (PIP-1247):** A switch under Search, off by default, runs the current query across every session instead of the selected cycle. Cards then show the session next to the bill number. The cycle dropdown is disabled while the switch is on, and Clear All Filters turns it off. A bare bill number is paged, not capped at 16, so matches past the first session still appear. A keyword such as "insurance" across every session took 3.3s for the first page (3,889 matches) versus 427ms on the current session; an exact bill number stayed under 300ms. A trigram index is the follow-up if that keyword wait is too slow.
- **Check for new bills (PIP-1128):** The Bill Tracker header has an outline **Check for new bills** button and a **Runs** link to `/feed/sync`. The button always checks the 2025–2026 session. A quiet line under the title appears while that manual check is queued or running, and for 60 minutes after it finishes or fails. Scheduled syncs do not change the header. The runs page lists the latest 50 current-session scans; a row expands to the bills that scan found. The button stays on Checking bills… as soon as the POST returns, because that manual run is written into the runs cache before the click unlocks. A scheduled run that blocked the click stays on the notice and is not added to the manual list. Ship with the backend `POST /bills/sync` change.
- **Personal tags replace Public/Private on the Bill Tracker (PIP-1127):** The Visibility control, feed badges, sidebar filter, and the private-bill alert email are gone. On a bill, a small **+ Add tag** button opens the field; Enter saves the tag (reused from that person's saved names) and the field closes. Tags are square chips. The feed filters by one tag; those tags stay private to them. Bills that were Private get a note, "Position kept private". Position, priority, department, watch, and the other filters are unchanged.
- **Bill text in the chat side viewer reads like the Full text tab (PIP-1353):** A bill opened from a chat citation, or on its `/regulation/{id}` page, is built from the bill page's HTML instead of one paragraph per source line. Each paragraph and subsection starts its own line, the title stays on its source lines, a paragraph cut by a page break is joined back, and margin line numbers are dropped. Struck text and new text are marked, including on 2017–2024 bills. Headings such as "SUBSTITUTE FOR" and "THE PEOPLE OF THE STATE OF MICHIGAN ENACT:" are centered and bold, in Courier, with a first-line indent and no gap between paragraphs. **Search document** counts the matches on screen, highlights the current one, and next/previous scroll to it. A saved highlight on text now shown in capitals still lands. The header uses the Bill Tracker status label ("Passed Senate") instead of `passed_senate`. Bills from 2003–2016 and earlier still read line by line. The chat corpus is unchanged.
- **Short titles also cut before "Repeals" (PIP-1309 follow-up):** A title like HB 6224's "…tax act; repeal. Repeals 2025 PA 23 (MCL 205.901 - 205.913)." now shows "…tax act; repeal" on the feed card, the backfill row and the bill detail header (35 current-session bills). **Show full official title** still opens the whole title, with the repealed acts and any tie bar. A title that starts with "Repeals" is shown whole. Ship with the backend change so the summary prompt uses the same cut.
- **Fiscal analyses drop every page header and file code (PIP-1310 follow-up):** The House page header ("House Fiscal Agency HB 5356 (H-4) as adopted Page 3 of 5") was only removed when it ended in passed, enacted, reported, introduced, or enrolled. Headers ending "as referred from Health Policy", "as adopted", "(proposed H-3 substitute)", or with no stage at all stayed in the middle of sentences, and "from House committee" was left behind after "as reported". The footnote above such a header also stayed inline. The header is now read up to the page stamp that ends it, so all of these come out and their footnotes move to **Footnotes**. Senate file codes ("S1112\s824sa.", "floor\hb5807"), the older "Analysis available @ …michiganlegislature.org Page 1 of 3 Pages" letterhead, and "Mitchell Bean, Director" no longer show as text or in the title. Applies to the Analyses tab, the HFA/SFA citation page and chat side viewer, and analysis titles (51 of 2,751 checked titles lose a stray file-code number or gain a title they lacked).
- **"Unimportant" is a fourth priority (PIP-1352):** Bill detail, the feed Priority filter, and the `/expert-response` page offer **Unimportant** below Low, so bills with no impact can be told apart from meaningful but low-priority ones. Default feed views still show these bills; the filter only narrows. Setting it never changes Position or Watch. Bill detail also gets **Clear priority**, so a wrong pick can go back to unset (never triaged), which stays distinct from Low and Unimportant. The expert answer chip reads **Priority: <value>** in an outlined style so it is not mistaken for a second stance.

### Technical details
- Full commit range: `v0.3.24..v0.3.25`
- Diff summary: 49 files changed, 2478 insertions(+), 630 deletions(-)
- Skipped committee (PIP-883): `src/components/feed/BillDetailSheet.tsx`, `src/components/feed/FeedFilterSidebar.tsx`, `src/pages/FeedPage.tsx`, `src/hooks/useBills.ts`. Migration `20261016220000_bill_skipped_committee.sql` is already on production. `src/integrations/supabase/types.ts` was not hand-edited for this column.
- Assign an Expert email (PIP-1354): `supabase/functions/send-expert-request/index.ts`, `supabase/functions/_shared/ExpertRequestEmail.tsx`, `supabase/functions/_shared/aiSuggestionText.ts`, `src/hooks/useExpertRequest.ts`, `src/components/feed/AskExpertModal.tsx`. No migration. Redeploy `send-expert-request`.
- Search all sessions (PIP-1247): `?all_sessions=1` in `src/pages/FeedPage.tsx` and `src/components/feed/FeedFilterSidebar.tsx`. `useBills` skips `.eq("legislative_cycle")` only when that flag is set. Bare bill numbers are paged with `.range()` (`src/lib/billNumberPage.ts`). `BillCard` shows the session when `showSession` is set.
- On-demand check (PIP-1128): `src/components/feed/FeedHeader.tsx`, `src/components/feed/BillSyncControls.tsx`, `src/pages/BillSyncRunsPage.tsx` (`/feed/sync`), `src/hooks/useBillSync.ts`, `src/lib/billSyncFormat.ts`, `src/lib/api.ts` (`startBillSync`, `listBillSyncRuns`). Migrations: `20261015210000_bill_scrape_run_on_demand.sql` (already on production) and `20261016170000_one_active_bill_scrape_run.sql` (not applied). The SPA does not read `bill_scrape_runs` directly.
- Personal tags (PIP-1127): `src/components/feed/BillUserTags.tsx`, `src/hooks/useBillUserTags.ts`, feed `?tag=`. Migration `20261015190000_personal_bill_tags.sql` is already on production (notes for private bills, then drop `is_published`). Deleted `send-private-visibility-alert` and `PrivateVisibilityAlertEmail.tsx`.
- Bill text layout (PIP-1353): `src/utils/billTextHtml.ts`, `src/utils/formatBillDocument.ts`, `src/utils/documentFormatter.ts`, `src/utils/markdownEscape.ts`, `src/components/ContentParser.tsx`, `src/components/BillTextFormatter.tsx`, `src/index.css` (`.prose.bill-text`), `src/utils/applyDocumentHighlights.ts`.
- Repeals cut (PIP-1309): `trimFeedCardTitle` in `src/data/bills.ts`, `src/components/feed/BillCard.tsx`, `src/components/feed/BillDetailSheet.tsx`.
- Fiscal page headers (PIP-1310): `src/utils/formatFiscalAnalysis.ts`, `src/utils/fiscalAnalysisLayout.ts`.
- Unimportant (PIP-1352): `src/data/bills.ts`, `src/hooks/useMcppPosition.ts`, `src/components/feed/ExpertResponseCard.tsx`, `supabase/functions/send-expert-request/index.ts`, `supabase/functions/submit-expert-response/index.ts`. Migration `20261014100000_priority_unimportant.sql` is already on production.

### Commits
- `2c57e4c` / `#166` - Warn on the status timeline and filter bills that skipped committee (PIP-883).
- `49fd28f` / `0197798` / `0287200` / `d9291d9` / `#163` - Put the assigner's note first in the Assign an Expert email and add JACK's suggested position (PIP-1354).
- `6142d79` / `#167` - Require a problem and a solution in every pull request description.
- `109520e` / `7677312` / `#164` - Add a search-all-sessions toggle, and page bare bill numbers (PIP-1247).
- `d3fe7ac` / `ae1c7fe` / `6e50764` / `#161` - Add a feed button and runs log for on-demand bill checks (PIP-1128).
- `ed20a74` / `#160` - Replace bill visibility with personal tags (PIP-1127).
- `3500a94` / `#162` - Lay out chat side viewer bill text like the Full text tab (PIP-1353).
- `a378408` / `#159` - Build chat side viewer bill text from the page HTML (PIP-1353).
- `f2baecd` / `#157` - Cut short titles before Repeals, keeping the full title one click away (PIP-1309).
- `b8418bb` / `#156` - Strip every fiscal analysis page header and Senate file code (PIP-1310).
- `947fd41` / `#154` - Add Unimportant as a fourth priority, with Clear priority in bill detail (PIP-1352).

### Deployment notes
- Deploy this SPA **with** backend **v0.3.28**. Short titles and the summary prompt both cut before "Repeals". The Check for new bills button calls that API. The Skipped committee warning reads the flag that API writes.
- Already on production: `20261014100000_priority_unimportant.sql`, `20261015190000_personal_bill_tags.sql`, `20261015210000_bill_scrape_run_on_demand.sql`, and `20261016220000_bill_skipped_committee.sql`. The skipped-committee backfill has already been run. Apply `20261016170000_one_active_bill_scrape_run.sql` before the API. It is not applied, and it fails if two queued or running scrape rows already exist.
- PIP-1354: redeploy `send-expert-request` and deploy this SPA. Either order works. With the old function, a suggestion generated by the SPA is saved and still does not appear in the email. The function lives in the Supabase project that production and dev share, so the new email goes live for both at once.
- `20261015190000` already dropped `is_published`. The production SPA still selects that column, so the feed errors until this SPA is deployed. After this SPA is up, undeploy `send-private-visibility-alert`. It is still deployed, and this SPA no longer calls it.
- Redeploy `submit-expert-response` and `send-expert-request` so an expert can pick Unimportant. Position and Watch are unchanged. The staging note for PIP-1352 said the word Unimportant was still pending Cami's confirmation. It is in this release because that work is already on staging.
- PIP-1247, PIP-1310, and PIP-1353 are display and query changes. No new migration and no new `VITE_*` variable. Set `VITE_SENTRY_RELEASE=v0.3.25` at build time if using Sentry.

---

## v0.3.24 (2026-10-14)

### Highlights
- **Chat no longer shows raw JSON, HTML, or search-citation tokens (PIP-1313):** Finished and streaming answers unwrap a leaked `{"answer": ...}` payload, turn citation markers into links when a URL is known, and decode escaped newlines and anchors. A filter after `rehype-raw` removes script, iframe, event handlers, and `javascript:` / `data:` URLs. Closed code blocks stay as written. This is the browser side of the same cleanup in backend v0.3.27.
- **Attorney General opinions render as opinions (PIP-1324):** The side viewer and `/regulation/:id` show the informational-copy notice, opinion number, year, title, MCL citation chips, and the opinion text in paragraphs. Ingestion fields, content hashes, and raw JSON stay hidden. A `preservica:` path is no longer shown as a Source link. Titles longer than the real title are clamped.
- **Bill notes show the author, and only the author can edit or delete (PIP-1311):** Each note shows "Author · date · time", and an edited note shows when it was edited. Edit and Delete appear on your own notes. Pinning stays available to anyone with Bill Tracker access and does not mark a note edited. Migration `20261010100000_bill_notes_author_edit_delete.sql` enforces the same rules in the database and is already on production.
- **Full text opens on the most authoritative version (PIP-1322):** The Full text tab opens on the Public Act when the bill became law, otherwise enrolled, concurred, engrossed, then introduced. The tab names the version. A blank copy or a legislature firewall page falls through to the newest version that has readable text. Stored HTML analyses open from the Documents tab, so Full text shows bill text.
- **Bill detail shows the short title (PIP-1309):** The header, feed card, and backfill row show the subject of the title, cut before "Amends", "Creates", or "TIE BAR WITH". **Show full official title** under the header opens the complete title, including the section list and tie-bar text. Titles with no marker stay as they are. Ship with the backend summary prompt, which uses the same cut.
- **"Not enough data" bills sort after scored bills (PIP-1323):** Most relevant first and Least relevant first order by the `not_enough_data` flag, then by score. The feed selects that column, so the sort is applied. Unscored bills stay at the end of Most relevant first. Least relevant first still puts unscored bills first (PIP-1129). Migration `20261013090000_bill_relevance_not_enough_data.sql` is already on production.
- **Fiscal analyses open on the newest write-up, with cleaner headings (PIP-1310):** The viewer strips page letterhead, keeps footnotes, and turns `Sec.` headings into structure. The Analyses tab opens on the newest analysis. A substitute-bill summary is labeled reported. Migration `20261012120000_fiscal_analysis_substitute_stage.sql` is already on production.
- **Historical session laws have a source label (PIP-859):** `Michigan Historical Session Laws` shows as "Session Law (Historical)". Migration `20261012010000_session_law_acts.sql` is already on production and holds the 7,377 acts. Ship with backend v0.3.27, which serves those acts in chat.

### Technical details
- Full commit range: `v0.3.23..v0.3.24`
- Diff summary: 32 files changed, 2413 insertions(+), 216 deletions(-)
- Chat cleanup (PIP-1313): `src/utils/chatMarkdown.ts`, `src/utils/rehypeStripUnsafeHtml.ts`, `src/pages/ChatPage.tsx`, `src/components/ChatPanel.tsx`, `src/components/chat/ChatMessageBubble.tsx`.
- AG opinion viewer (PIP-1324): `src/components/AgOpinionFormatter.tsx`, `src/utils/formatAgOpinion.ts`, `src/utils/documentFormatter.ts`, `src/utils/urlUtils.ts`, `src/components/feed/DocumentViewerOriginalContent.tsx`, `src/components/feed/DocumentViewerPanel.tsx`, `src/pages/RegulationDetailsPage.tsx`.
- Notes (PIP-1311): `src/components/feed/BillDetailSheet.tsx`, `src/hooks/useBillDetail.ts`, `src/hooks/useMcppPosition.ts`, `src/data/bills.ts`. Migration: `20261010100000_bill_notes_author_edit_delete.sql`.
- Full text versions (PIP-1322): `src/data/bills.ts`, `src/components/feed/BillTextPanel.tsx`, `src/components/feed/BillDetailSheet.tsx`, `src/components/feed/BillDocumentText.tsx`, `src/utils/billTextHtml.ts`, `src/hooks/useBillDetail.ts`.
- Short titles (PIP-1309): `trimFeedCardTitle` in `src/data/bills.ts`, `BillDetailSheet.tsx`, `BackfillRow.tsx`. Expert and private-visibility emails still send the full title.
- Relevance sort (PIP-1323, PIP-1129): `src/hooks/useBills.ts`, `src/components/feed/RelevanceBadge.tsx`. Migration: `20261013090000_bill_relevance_not_enough_data.sql`.
- Fiscal analysis viewer (PIP-1310): `src/utils/fiscalAnalysisLayout.ts`, `src/utils/formatFiscalAnalysis.ts`, `BillDetailSheet.tsx`. Migration: `20261012120000_fiscal_analysis_substitute_stage.sql`.
- Session laws (PIP-859): `src/utils/sourceLabels.ts`, `src/integrations/supabase/types.ts`. Migration: `20261012010000_session_law_acts.sql`.
- `package.json` version stays `0.0.0`. The release version is this changelog entry.

### Commits
- `6edfaa4` / `16d2b10` / `e38c457` / `ef61980` / `#143` - Clean leaked JSON, anchors, and citation tokens in chat markdown (PIP-1313).
- `3a42076` / `8586052` / `#145` - Render AG opinions in the document viewer and hide ingestion fields (PIP-1324).
- `602bfa2` / `78d620d` / `#146` - Show note authors and let authors edit and delete their own notes (PIP-1311).
- `cadcd99` / `#147` - Add the session-law table, source label, and regenerated Supabase types (PIP-859).
- `85c7ad6` / `#148` - Clean fiscal-analysis headings and footnotes, and label substitute summaries as reported (PIP-1310).
- `c5d1806` / `#149` - Show unscored bills at the top of Least relevant first (PIP-1129).
- `ad29e14` / `87b1cf6` / `9ed76cf` / `#150` - Open Full text on the most authoritative version and keep analyses on Documents (PIP-1322).
- `5de958a` / `#151` - Sort Not enough data bills after scored bills (PIP-1323).
- `6cdfd61` / `#153` - Select `not_enough_data` so that relevance sort takes effect (PIP-1323).
- `48cf660` / `#152` - Show the short bill title, with the full official title one click away (PIP-1309).

### Deployment notes
- Deploy **with** backend **v0.3.27**.
- These migrations are already applied on production: `20261010100000_bill_notes_author_edit_delete.sql`, `20261012010000_session_law_acts.sql`, `20261012120000_fiscal_analysis_substitute_stage.sql`, `20261013090000_bill_relevance_not_enough_data.sql`.
- No new `VITE_*` variables. Set `VITE_SENTRY_RELEASE=v0.3.24` at build time if using Sentry.
- No edge-function redeploy is required for this release.

---

## v0.3.23 (2026-10-09)

### Highlights
- **Bill citations open the stored bill text (PIP-1280):** A chat citation for a Michigan bill opens `/regulation/<uuid>`. The page shows the version, status, sponsor, and links to Bill Tracker and the legislature. The body is the stored bill text. Keyword search ranks matches before the 300-row cap, and a refresh skips empty HTML. Ship with the backend that serves `GET /documents/{uuid}` for a bill id.
- **In-app Bill Tracker links show the bill instead of a failed archive:** A chat link such as `/feed?bill_id=...` was sent to `archive-url`, which cannot load our own pages and returned 502. The resource panel now renders that bill's stored text. An external site still uses the archive. Another same-origin page still opens as an in-app link.
- **Word search can read House and Senate Fiscal Agency analyses from Supabase:** Analyses that were never copied into Mongo are searchable through `fiscal_agency_analysis_search`. Only extracted rows with text are indexed. The table starts empty and fills when the backend sync runs with `--commit`. Overlapping refresh jobs upsert on `analysis_id` instead of failing on a primary-key error.

### Technical details
- Full commit range: `v0.3.22..v0.3.23`
- Diff summary: 14 files changed, 769 insertions(+), 17 deletions(-)
- Bill viewer (PIP-1280): `src/components/BillTextFormatter.tsx`, `src/utils/formatBillDocument.ts`, `src/pages/RegulationDetailsPage.tsx`, `src/components/feed/DocumentViewerPanel.tsx`, `src/components/feed/DocumentViewerOriginalContent.tsx`, `src/utils/documentFormatter.ts`, `src/utils/sourceLabels.ts`
- In-app bill links: `src/components/ResourcePanel.tsx`, `src/utils/resourceUrl.ts`
- Migrations: `20261009100000_bill_documents_full_text_search.sql`, `20261009120000_rank_bill_search_before_cap.sql`, `20261009180000_fiscal_agency_analysis_search.sql`, `20261009190000_fiscal_agency_analysis_search_upsert.sql`

### Commits
- `a6d1546` / `f3bb1a2` / `#140` - Show bill text in the regulation viewer and rank bill keyword search (PIP-1280).
- `3388f49` / `#142` - Show stored bill text for in-app Bill Tracker links.
- `7edd335` / `f5f9d26` / `#141` - Add Supabase full-text search for House and Senate Fiscal Agency analyses.

### Deployment notes
- Deploy **with** backend **v0.3.26**. That API serves bill text and Supabase analysis text to this viewer, and it fills the search tables.
- `20261009180000_fiscal_agency_analysis_search.sql` and `20261009190000_fiscal_agency_analysis_search_upsert.sql` are already applied on production.
- `bill_document_search` is already on production. `20261009100000` and `20261009120000` are not recorded in migration history. Record them before the next `supabase db push`. Apply `20261009120000` if the live search function still caps rows before ranking.
- No new `VITE_*` variables. Set `VITE_SENTRY_RELEASE=v0.3.23` at build time if using Sentry.

---

## v0.3.22 (2026-10-06)

### Highlights
- **Bill detail shows House and Senate Fiscal Agency analyses (PIP-1275):** The Analyses tab lists HFA and SFA files stored in `fiscal_agency_analyses`, with the extracted text and a link to the official PDF. A bill that never became law shows empty copy. The Documents tab lists those same files after the bill versions, with a **Fiscal analysis** badge. View text on an analysis opens the Analyses tab on that file. View text on a bill version still opens Full text. If the same PDF is already in `bill_documents`, only the fiscal row is shown.
- **Fiscal analysis citations render as staff memos (PIP-1275):** Opening an HFA/SFA citation (`/regulation/{id}` and the chat right-hand viewer) shows a disclaimer, the agency, stage, and date, the bills and Public Acts, the official PDF, and a sectioned body (Summary, Content, Rationale, Arguments, Fiscal Impact). The PDF extract is still one run-on string in Mongo. `formatFiscalAnalysis.ts` strips the page letterhead and turns the known headers into markdown. The same formatter is used on the Bill Tracker Analyses tab. Chat and Library recently-viewed chips label `Michigan House and Senate Fiscal Agency Analyses` as Fiscal analysis.
- **Ask an Expert emails stay on Mackinac addresses (PIP-1278):** A recipient must be `@mackinac.org`, except `hassan@boostpanda.ai` and `brian@pipeline.app`. The roster form, the one-off form, `send-expert-request`, and database checks on `bill_experts.email` and `bill_expert_requests.expert_email` all use that rule. JACK login is unchanged.
- **Ask an expert is now Assign an expert (PIP-1279):** The bill heading, the black button, and the popup title say **Assign an expert**. Send request, Cancel request, and the expert email are unchanged. On a bill that already has an expert, the heading and button stay hidden.

### Technical details
- Full commit range: `v0.3.21..v0.3.22`
- Diff summary: 17 files changed, 1357 insertions(+), 23 deletions(-)
- Analyses (PIP-1275): `src/components/feed/BillAnalysesPanel.tsx`, `src/components/feed/BillDetailSheet.tsx`, `src/hooks/useBillDetail.ts`, `src/data/bills.ts`, `src/utils/formatFiscalAnalysis.ts`, `src/components/FiscalAnalysisFormatter.tsx`, `src/pages/RegulationDetailsPage.tsx`, `src/utils/sourceLabels.ts`, `src/utils/documentFormatter.ts`
- Migration (already applied on production): `20261002160000_fiscal_agency_analyses.sql`. Types: `src/integrations/supabase/types.ts`
- Ask an Expert (PIP-1278, PIP-1279): `src/components/feed/AskExpertModal.tsx`, `src/hooks/useExperts.ts`, `supabase/functions/send-expert-request/index.ts`
- Migration (not yet on production): `20261001180000_expert_email_mackinac_org.sql` adds the email-domain check on `bill_experts` and `bill_expert_requests`

### Commits
- `71a1f34` / `6daf7cd` / `#137` - Show HFA/SFA analyses on bill detail and format citations as staff memos (PIP-1275).
- `3433d5f` / `#138` - List those analyses on the bill Documents tab (PIP-1275).
- `132d891` / `#135` - Limit Ask an Expert emails to `@mackinac.org` (PIP-1278).
- `0951986` / `#136` - Rename Ask an expert to Assign an expert (PIP-1279).

### Deployment notes
- Apply `20261001180000_expert_email_mackinac_org.sql` on production, and redeploy `send-expert-request`, **before** this SPA. `20261002160000_fiscal_agency_analyses.sql` is already applied.
- Deploy **with** backend **v0.3.25**. That API scrapes the analyses, stores them, and retrieves enacted-bill analyses in chat. Shipping this SPA first is safe: the Analyses tab is empty until rows exist.
- No new `VITE_*` variables. Set `VITE_SENTRY_RELEASE=v0.3.22` at build time if using Sentry.

---

## v0.3.21 (2026-09-30)

### Highlights
- **Admins can grant Bill Tracker to emails outside `@mackinac.org`:** A `@mackinac.org` login still opens Feed automatically. The Members switch stays on for those addresses and shows "Included with Mackinac account"; an admin cannot turn it off. For any other email, an admin can turn Bill Tracker on or off, and the invite dialog shows "Grant Bill Tracker" when the address is not `@mackinac.org`. Feed, `/feed/backfill`, and the nav follow that grant. `/expert-response` stays public.

### Technical details
- Full commit range: `v0.3.20..v0.3.21`
- Diff summary: 9 files changed, 175 insertions(+), 17 deletions(-)
- Migrations: `20260930170000_bill_tracker_operator_allowlist.sql`, then `20260930180000_bill_tracker_external_role.sql` (replaces `can_access_bill_tracker`: Mackinac domain, or the `bill_tracker` role)
- App: `src/lib/roles.ts` (`canAccessBillTracker`), `src/components/ProtectedRoute.tsx`, `src/pages/SettingsPage.tsx`
- Edge functions: `send-expert-request`, `send-private-visibility-alert` (`supabase/functions/_shared/billTrackerAccess.ts`)

### Commits
- `bbba217` / `#133` - Let admins grant Bill Tracker to emails outside `@mackinac.org`.

### Deployment notes
- Apply `20260930180000_bill_tracker_external_role.sql` on production, and redeploy `send-expert-request` and `send-private-visibility-alert`, **before** this SPA. Apply `20260930170000_bill_tracker_operator_allowlist.sql` first only if that migration is not already recorded; `20260930180000` replaces its function.
- Deploy **with** backend **v0.3.23**. That API allows a non-Mackinac email on `/bills/*` only when the account has the `bill_tracker` role. A `@mackinac.org` session is still allowed without the role.
- No new `VITE_*` variables. Set `VITE_SENTRY_RELEASE=v0.3.21` at build time if using Sentry.

---

## v0.3.20 (2026-09-30)

### Highlights
- **Bill Tracker is open to any `@mackinac.org` login (PIP-1244):** This reverses the PIP-1126 role gate. Feed, `/feed/backfill`, and the nav follow the account email. Case does not matter. A logged-in user whose email ends in `@mackinac.org` can open the feed, set a position, and use the bill AI tools without a `bill_tracker` row. The Members switch shows "Included with Mackinac account" or "External" and cannot grant or revoke access. The invite dialog no longer has "Grant Bill Tracker". An email outside `@mackinac.org` is sent back to chat, including an admin or someone who already has a `bill_tracker` row. `/expert-response` stays public. The migration replaces `can_access_bill_tracker`, so existing bill policies follow the email rule. `send-expert-request` and `send-private-visibility-alert` check that same email.

### Technical details
- Full commit range: `v0.3.19..v0.3.20`
- Diff summary: 10 files changed, 78 insertions(+), 132 deletions(-)
- Migration: `20260930100000_open_bill_tracker_to_mackinac_org.sql` replaces `can_access_bill_tracker`
- App: `src/lib/roles.ts`, `src/components/ProtectedRoute.tsx` (`requireBillTracker`), `src/App.tsx`, `src/pages/SettingsPage.tsx`
- Edge functions: `send-expert-request`, `send-private-visibility-alert` (`supabase/functions/_shared/billTrackerAccess.ts`)

### Commits
- `d4a2542` / `#131` - Open Bill Tracker to any `@mackinac.org` login (PIP-1244).

### Deployment notes
- Apply `20260930100000_open_bill_tracker_to_mackinac_org.sql` on production, and redeploy `send-expert-request` and `send-private-visibility-alert`, **before** this SPA.
- Deploy **with** backend **v0.3.22**. The PIP-1126 role migrations stay applied. The `bill_tracker` role no longer opens the feed.
- No new `VITE_*` variables. Set `VITE_SENTRY_RELEASE=v0.3.20` at build time if using Sentry.

---

## v0.3.19 (2026-09-28)

### Highlights
- **Chat shows one answer after the agent's self-check (PIP-1242):** On the agentic stream's `answer_reset` frame, send, auto-send, and regenerate clear the streamed draft, and the `final` frame now replaces the streamed text, so a retried answer is no longer stitched onto the first draft. Classic chat never sends `answer_reset` and looks the same.

### Technical details
- Full commit range: `v0.3.18..v0.3.19`
- Diff summary: 3 files changed, 40 insertions(+), 4 deletions(-)
- Chat stream: `src/lib/api.ts` (`options.onAnswerReset`), `src/pages/ChatPage.tsx` (send, auto-send, regenerate).

### Commits
- `e89f857` / `#129` - Drop the streamed draft when the agent retries (PIP-1242).

### Deployment notes
- Deploy **with** backend **v0.3.21**. This SPA clears the draft on `answer_reset` and shows the checked `final` answer. Shipping the SPA first is safe against the current API, which never sends that frame. Shipping the API first without this SPA leaves the corrected answer saved, while the screen keeps the streamed draft.
- No new `VITE_*` variables. Set `VITE_SENTRY_RELEASE=v0.3.19` at build time if using Sentry.

---

## v0.3.18 (2026-09-25)

### Highlights
- **Main chat uses the agentic stream:** New messages, prompts auto-sent from the URL, and regenerate call `POST /agentic_chat_stream`. `/simple_chat_stream` stays in the client for callers that do not pass agentic mode. `tool_call` SSE frames are ignored by the UI.

### Technical details
- Full commit range: `v0.3.17..v0.3.18`
- Diff summary: 2 files changed, 14 insertions(+), 5 deletions(-)
- Chat stream: `src/lib/api.ts` (`streamChat` `options.mode`), `src/pages/ChatPage.tsx` (send, auto-send, regenerate).

### Commits
- `d39b499` / `#127` - Point main chat at the agentic stream.

### Deployment notes
- Deploy **after or with** backend **v0.3.20**. This SPA calls `/agentic_chat_stream` for main chat. Shipping the SPA first, before that route exists, breaks send, auto-send, and regenerate.
- No new `VITE_*` variables. Set `VITE_SENTRY_RELEASE=v0.3.18` at build time if using Sentry.

---

## v0.3.17 (2026-09-23)

### Highlights
- **Bill Tracker access (PIP-1126):** Feed is limited to Admins and Members granted `bill_tracker`. Settings grants and revokes without reloading the table, and can copy a user list. `/expert-response` stays public. Railway `/bills/*` sends a Supabase Bearer token.
- **Relevance badges can move to Formula C (PIP-1078):** Scores from the previous formula stay on the card and can be clicked to regenerate. Excluded bills and low-data badges stay as they are.
- **Shorter Bill Feed cards (PIP-1125):** Cards no longer repeat the legislature digest, and the first clause is not buried under Amends or tie-bar text. Expert emails use assignment wording.
- **Bill search prefers the exact number (PIP-1124):** A bare number such as "40" surfaces HB/SB/HR 40 before title hits. "SB 40" resolves to that bill only. Sponsor initials such as "R. Miller" narrow to that legislator.
- **Bills scrape-run table (PIP-1106):** Migration `20260918010000_bill_scrape_runs.sql` records each list-scan sync. Service-role writes only; the SPA does not read it.

### Technical details
- Full commit range: `v0.3.16..v0.3.17`
- Diff summary: 28 files changed, 930 insertions(+), 97 deletions(-)
- Bill Tracker access: migrations `20260921160000_add_bill_tracker_role.sql`, `20260921160001_bill_tracker_access.sql`; `src/lib/roles.ts`; `ProtectedRoute` `requiredAnyRole`; Settings switch and copy-user-list; edge functions `send-expert-request`, `send-private-visibility-alert`, `manage-user-roles`; `src/lib/api.ts` bills helpers send Bearer.
- Formula C badges: `src/components/feed/RelevanceBadge.tsx`, `src/hooks/useComputeRelevance.ts`.
- Feed cards and search: `src/components/feed/BillCard.tsx`, `src/hooks/useBills.ts`, `src/lib/billSearch.ts`, `src/data/bills.ts`.
- Expert email wording: `supabase/functions/_shared/ExpertRequestEmail.tsx`.
- Supabase migration: `20260918010000_bill_scrape_runs.sql`.
- Also in this cut: `20260908020000_raw_scrape_layer.sql` (PIP-556 raw scrape tables, service-role only) and `20260911150000_quorum_position_history.sql` (already-applied stub; `SELECT 1`).

### Commits
- `e3c68bf` / `5c8b2cb` / `#122` - Restrict Bill Tracker to admin or `bill_tracker` (PIP-1126).
- `1ff0ba7` / `#124` - Flip Settings role and Bill Tracker without reloading the table (PIP-1126).
- `e8e68d9` / `#125` - Let old relevance badges recalculate with Formula C (PIP-1078).
- `e9613bb` / `#121` - Shorten feed cards and use assignment wording on expert emails (PIP-1125).
- `3a1bb73` / `#120` - Rank exact bill-number matches first and support sponsor initials (PIP-1124).
- `a778146` / `#119` - Add `bill_scrape_runs` for the nightly bills list-scan (PIP-1106).

### Deployment notes
- Deploy with backend **v0.3.19**. The SPA sends Bearer on `/bills/*`; the API checks it.
- PIP-1126 is already applied on prod (`20260921160000_add_bill_tracker_role.sql`, `20260921160001_bill_tracker_access.sql`, plus `manage-user-roles`, `send-expert-request`, and `send-private-visibility-alert`). On any other Supabase project, apply those two migrations and deploy those three functions before the SPA that hides Feed. Admins keep access without a `bill_tracker` row.
- Apply `20260918010000_bill_scrape_runs.sql` before the backend sync job is turned on with `--push-supabase`.
- Redeploy `send-expert-request` so expert emails use the assignment wording (PIP-1125).
- `20260911150000_quorum_position_history.sql` is a history stub for a migration already applied on prod. Do not re-apply it.
- Apply `20260908020000_raw_scrape_layer.sql` before any `RAW_STORE_BACKEND=supabase` cutover. The SPA does not read those tables. The API default remains Mongo.
- No new `VITE_*` variables. Set `VITE_SENTRY_RELEASE=v0.3.17` at build time if using Sentry.

---

## v0.3.16 (2026-09-16)

### Highlights
- **Ask-an-Expert position labels match bill detail:** The expert email CTAs and `/expert-response` buttons use Support / Oppose / Neutral / **No position** — the same four labels as the bill detail dropdown. Stored slugs are unchanged.
- **Ask-an-Expert priority matches bill detail:** `/expert-response` priority is High / Medium / Low only — the same three values as the bill detail dropdown. The extra **None** option is gone; the expert must pick one of those three.

### Technical details
- Full commit range: `v0.3.15..v0.3.16`
- Diff summary: 5 files changed, 53 insertions(+), 27 deletions(-)
- Ask-an-Expert labels: `ExpertResponsePage.tsx` uses `POSITION_OPTIONS` and `PRIORITY_OPTIONS`; email CTAs take labels from `POSITION_LABELS` in `send-expert-request`; `submit-expert-response` requires `high` / `medium` / `low`
- Edge functions: `send-expert-request`, `submit-expert-response` + `_shared/ExpertRequestEmail.tsx`

### Commits
- `997c0e3` / `#116` - Align Ask-an-Expert position labels with the bill detail dropdown.
- `6c7e235` / `#117` - Align Ask-an-Expert priority with the bill detail dropdown.

### Deployment notes
- No new environment variables and no new migrations.
- Redeploy edge functions `send-expert-request` (email CTA **No position**) and `submit-expert-response` (priority must be High / Medium / Low). Already-sent mail keeps the old **None** label until resend.
- Pair with backend **v0.3.18** (already on production). SPA-only release.
- Set `VITE_SENTRY_RELEASE=v0.3.16` at build/deploy time if using Sentry.

---

## v0.3.15 (2026-09-16)

### Highlights
- **Library AI summaries survive a refresh:** Opening a Library document loads the cached summary via `GET /summary/{doc_id}` instead of keeping it only in memory. Generate still POSTs; Regenerate still sends `force_regenerate=true`. An in-flight GET is cancelled before Generate/Regenerate so a slow cache fetch cannot overwrite the new text.

### Technical details
- Full commit range: `v0.3.14..v0.3.15`
- Diff summary: 5 files changed, 86 insertions(+), 49 deletions(-)
- Library summaries: `src/lib/api.ts` (`getCachedDocumentSummaryByDocId`), `src/hooks/useSummary.ts`, `src/pages/RegulationDetailsPage.tsx`, `src/components/feed/DocumentViewerPanel.tsx`

### Commits
- `bd984df` / `25e553e` / `#114` - Show the cached Library summary after a page refresh.

### Deployment notes
- No new environment variables and no new migrations.
- Deploy with backend **v0.3.18** (`GET /summary/{doc_id}`). Deploy the API first or together.
- Set `VITE_SENTRY_RELEASE=v0.3.15` at build/deploy time if using Sentry.

---

## v0.3.14 (2026-09-16)

### Highlights
- **Ask an expert on the Bill Tracker (PIP-1074):** Staffers can send a bill to one expert from under the AI suggestion. The expert answers on a no-login page (position, priority, optional reasoning). The answer sits next to the AI suggestion; it does not write the official MCPP position. Anyone can add/edit/deactivate experts (first name, last name, email). The feed card shows the assigned expert; the sidebar filters by expert.
- **Library AI Summary generate/regenerate (PIP-1117):** Generate uses cached `POST /summary/{doc_id}`; Regenerate sends `force_regenerate=true`. Failures show the API message on the Summary tab instead of looking like “not generated yet.”
- **Bill Tracker Summary tab generates a direction-of-effect summary (PIP-1087):** Opening a bill no longer reprints the legislature digest under a fake “AI Summary” badge, and the scraped “Legislature analysis” block is gone. The tab POSTs `/bills/{id}/summary`, which writes a plain-English summary from stored bill HTML. Header duplicate of the digest is removed; feed cards still show the official description (renamed `officialDescription` so it cannot be relabeled AI). Empty AI Suggestion copy is “No suggestion generated yet.”
- **Bill Feed never hides topic-excluded bills (PIP-1086):** The default feed and stat tiles no longer filter on `relevance_excluded`. Floored bills show `1% · Out of scope` (with the triggering topics) instead of disappearing or reading as a normal low score. Bill detail states the reason.

### Technical details
- Full commit range: `v0.3.13..v0.3.14`
- Diff summary: 34 files changed, 3636 insertions(+), 281 deletions(-)
- Ask an expert: `src/components/feed/AskExpertModal.tsx`, `ExpertResponseCard.tsx`, `BillDetailSheet.tsx`, `BillCard.tsx`, `FeedFilterSidebar.tsx`, `src/pages/FeedPage.tsx`, `src/pages/ExpertResponsePage.tsx`, `src/hooks/useExperts.ts`, `src/hooks/useExpertRequest.ts`, `src/data/bills.ts`, `src/App.tsx`, `src/contexts/AuthContext.tsx`
- Cancel only clears `mcpp_positions.expert_id` when a pending row was actually cancelled; assignment-upsert failure stamps `email_error` so Resend shows (PIP-1074 review)
- Edge functions: `send-expert-request`, `get-expert-request`, `submit-expert-response` + `_shared/ExpertRequestEmail.tsx`
- Supabase migration: `20260915180000_expert_roster_and_requests.sql`
- Library summaries: `src/lib/api.ts` (`getDocumentSummaryByDocId`), `src/hooks/useSummary.ts`, `src/pages/RegulationDetailsPage.tsx`, `src/components/feed/DocumentViewerPanel.tsx`
- Summary tab: `src/hooks/useBillSummary.ts`, `src/lib/api.ts` (`getBillSummary` / `generateBillSummary`), `src/components/feed/BillDetailSheet.tsx`
- Label audit: `src/data/bills.ts` (`FeedBill.officialDescription`), `BillCard.tsx`, `BackfillRow.tsx`, `AiSuggestionCard.tsx`
- Supabase migration: `20260914160000_bill_generated_summaries.sql`
- Types: `src/integrations/supabase/types.ts`
- Feed: `src/hooks/useBills.ts`, `src/components/feed/RelevanceBadge.tsx`, `src/components/feed/BillCard.tsx`, `src/components/feed/BillDetailSheet.tsx`, `src/data/bills.ts`, `src/lib/api.ts`
- Supabase migration (apply before the backend that writes `score=1` on floored rows):
  - `20260904120000_relevance_exclusion_score_floor.sql`

### Commits
- `d06208f` / `31efdee` / `#112` - Add Ask an expert on the Bill Tracker (PIP-1074).
- `50c12c4` / `4542caf` / `#111` - Generate and regenerate Library summaries, showing API errors (PIP-1117).
- `232901a` / `d61ebfd` / `aae60cf` / `#110` - Replace the fake AI Summary badge with a generated bill summary (PIP-1087).
- `4a62182` / `#108` - Keep excluded-topic bills in the feed with a score floor (PIP-1086).

### Deployment notes
- Apply `20260915180000_expert_roster_and_requests.sql` **before** deploying this SPA. Then deploy edge functions `send-expert-request`, `get-expert-request`, and `submit-expert-response`. Reuses existing `RESEND_API_KEY` and `APP_BASE_URL` secrets. No new `VITE_*` variables.
- Apply `20260914160000_bill_generated_summaries.sql` **before** the matching backend PIP-1087 deploy. Redeploy the SPA and API together.
- Apply the exclusion-floor migration above on staging, then prod, **before** backend scoring that writes `is_excluded` + `score=1`.
- Deploy with backend **v0.3.17** (Library summaries, generated bill summary, relevance floor, MCL RawStore / identity / conflict repair). Then run the stale-only rescore so previously hidden bills reappear with a score.
- Set `VITE_SENTRY_RELEASE=v0.3.14` at build/deploy time if using Sentry.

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
