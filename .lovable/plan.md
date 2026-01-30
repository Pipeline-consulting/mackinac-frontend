

## Overview

Implement a double-tap delete confirmation with animated feedback for the X (remove) buttons in the Files tab of project details. The X button will have a light red hover state, and require two clicks to confirm deletion - with the icon rotating 90 degrees after the first click.

## Changes

### 1. Create a Reusable Delete Button Component

Create a new component `src/components/projects/DeleteButton.tsx` that encapsulates the double-tap delete logic:

- **Initial state**: X icon with light red background on hover (`hover:bg-red-100 hover:text-red-600`)
- **First click (armed state)**:
  - X icon rotates 90 degrees with smooth animation
  - Background stays light red fill (`bg-red-100 text-red-600`)
  - Start a 3-second auto-reset timer
- **Second click**: Execute the actual delete callback
- **Auto-reset**: After 3 seconds, if no second click, reset to initial state (rotate back, remove red background)

### 2. Update ProjectFilesTab.tsx

Replace the three existing simple X button instances with the new `DeleteButton` component:

- **Line 267-280**: Remove button for library/linked documents
- **Line 362-373**: Remove button for URL links
- **Line 402-411**: Remove button for uploaded files

Each will use the new component, passing the appropriate `onDelete` callback.

### 3. Component Implementation Details

```text
DeleteButton Component Structure:
+----------------------------------+
| Props:                           |
|   - onDelete: () => void         |
|   - title?: string               |
+----------------------------------+
| State:                           |
|   - isArmed: boolean             |
|   - timeoutRef: for auto-reset   |
+----------------------------------+
| Behavior:                        |
|   Click 1 -> arm (rotate, red)   |
|   Click 2 -> execute delete      |
|   3s timeout -> reset to normal  |
+----------------------------------+
```

### 4. Styling Specifications

- **Default**: Ghost button, no background
- **Hover (not armed)**: `bg-red-100 text-red-600` (light red fill with dark red icon)
- **Armed state**: `bg-red-100 text-red-600` persists, X icon has `rotate-90` transform
- **Transition**: `transition-all duration-300` for smooth rotation

---

## Technical Notes

- The timeout cleanup will happen in a `useEffect` return function to prevent memory leaks
- The component will stop event propagation on click to prevent row click handlers from firing
- Uses the existing `X` icon from lucide-react
- Follows existing patterns in `NoteCard` and `HighlightCard` but adapted for inline button usage rather than dropdown menu items

