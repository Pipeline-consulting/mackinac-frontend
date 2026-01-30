

## White Background for Note Editor Panel

### Overview
Update the NoteEditorPanel component so the entire right panel has a consistent white background from the header all the way down to the footer.

---

### Changes Required

**File: `src/components/projects/NoteEditorPanel.tsx`**

| Element | Current | Updated |
|---------|---------|---------|
| Main container | No background | `bg-white` |
| Header | `bg-muted/30` | `bg-white` |
| Footer (Unsaved changes) | `bg-muted/30` | `bg-white` |

---

### Technical Details

The main container wrapper at line 52 will receive a `bg-white` class:
```tsx
<div className="flex flex-col h-full bg-white">
```

The header section at line 54 will change from:
```tsx
<div className="flex items-center justify-between p-3 border-b border-border bg-muted/30">
```
To:
```tsx
<div className="flex items-center justify-between p-3 border-b border-border bg-white">
```

The footer section at line 105 will change from:
```tsx
<div className="px-4 py-2 border-t border-border bg-muted/30">
```
To:
```tsx
<div className="px-4 py-2 border-t border-border bg-white">
```

---

### Result

The entire note editor panel will have a clean, consistent white background throughout - header, content area, and footer - matching the design shown in the screenshot.

