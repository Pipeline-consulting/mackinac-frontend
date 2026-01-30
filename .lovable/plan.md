
## Make Input and Textarea Backgrounds White by Default

### Overview
Update the base `Input` and `Textarea` UI components to have a white background by default, while preserving the current gray background appearance of the chat modal on the Chat page.

---

### Changes Required

#### 1. Input Component
**File: `src/components/ui/input.tsx`**

| Current | Updated |
|---------|---------|
| `bg-background` | `bg-white` |

The input will use `bg-white` instead of `bg-background` (which resolves to a light gray `0 0% 96%`).

---

#### 2. Textarea Component  
**File: `src/components/ui/textarea.tsx`**

| Current | Updated |
|---------|---------|
| `bg-background` | `bg-white` |

Same change for consistency - all form inputs will now be white by default.

---

#### 3. Preserve Chat Page Appearance
**File: `src/pages/ChatPage.tsx`**

The chat input textarea already has a wrapper with `bg-background`. To ensure the textarea itself doesn't override this with white, we'll explicitly add `bg-background` to the textarea's className:

| Line | Current | Updated |
|------|---------|---------|
| ~2049 | `className="min-h-[60px] max-h-[200px] resize-none border-0 focus-visible:ring-0 focus-visible:ring-offset-0 rounded-b-none"` | `className="min-h-[60px] max-h-[200px] resize-none border-0 focus-visible:ring-0 focus-visible:ring-offset-0 rounded-b-none bg-background"` |

This ensures the chat modal input retains the original gray background while all other inputs in the application become white.

---

### Summary of Files

| File | Change |
|------|--------|
| `src/components/ui/input.tsx` | `bg-background` → `bg-white` |
| `src/components/ui/textarea.tsx` | `bg-background` → `bg-white` |
| `src/pages/ChatPage.tsx` | Add explicit `bg-background` to chat textarea |

---

### Result
- All input fields across the app will have a white background
- The "Search files..." input shown in the screenshot will be white
- The chat page input will remain unchanged with its gray background
