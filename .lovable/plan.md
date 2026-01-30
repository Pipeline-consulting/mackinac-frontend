
# Plan: Make Library Search Results Responsive in Add File Modal

## Problem Analysis

The "Add File" modal's library search results are stretching horizontally when titles are long, causing the modal to expand beyond its intended `max-w-2xl` width. This is a CSS constraint chain issue where the inner content isn't being properly bounded.

Looking at the screenshot, long document titles like "286.705 Vegetable seed in containers of 1 pound or less and flower seed; required informa..." are pushing the width instead of being truncated.

## Root Cause

The CSS "constraint chain" has gaps. For text truncation to work properly, every parent element from the modal down to the text element must have explicit width constraints. Currently:

- `DialogContent` has `max-w-2xl overflow-hidden` 
- Results wrapper has `divide-y w-full` but no overflow constraint
- Row container has `overflow-hidden` but sits inside an unconstrained wrapper

## Solution

Strengthen the constraint chain by adding `overflow-hidden` at key container levels and ensuring `min-w-0` is applied to flex children that should truncate.

### Changes to `src/components/projects/AddFileDialog.tsx`

1. **Results wrapper div** (currently line 324): Add `overflow-hidden` to the `divide-y w-full` container

2. **Row container** (lines 328-336): Ensure it has proper constraints for flexbox truncation

3. **Title text element** (line 361): Already has `truncate`, but verify parent has `min-w-0`

### Specific Code Changes

**Line 313** - Add `overflow-hidden` to the outer scrollable container:
```tsx
// Before
<div className="border rounded-lg flex-1 overflow-y-auto min-h-0 w-full overflow-x-hidden">

// After (ensure overflow-x is properly hidden)
<div className="border rounded-lg flex-1 overflow-y-auto min-h-0 w-full overflow-x-hidden">
```
This is already correct.

**Line 324** - Add overflow control to the results wrapper:
```tsx
// Before
<div className="divide-y w-full">

// After
<div className="divide-y w-full overflow-hidden">
```

**Line 345** - The content container already has `flex-1 min-w-0 overflow-hidden`, which should work. However, the parent row (line 332) should also have `min-w-0`:
```tsx
// Before
"flex items-start gap-3 px-3 py-2.5 transition-colors w-full max-w-full overflow-hidden"

// After - Add min-w-0 for proper flex shrinking
"flex items-start gap-3 px-3 py-2.5 transition-colors w-full min-w-0 overflow-hidden"
```

## Summary of Changes

| Location | Change |
|----------|--------|
| Line 324 | Add `overflow-hidden` to `divide-y w-full` wrapper |
| Line 332 | Replace `max-w-full` with `min-w-0` on the row flex container |

These minimal changes will complete the constraint chain and ensure long titles truncate properly instead of stretching the modal.

## Technical Notes

- `min-w-0` is crucial for flex children because flexbox items have an implicit `min-width: auto` which prevents them from shrinking below their content size
- The `truncate` class (which applies `overflow: hidden; text-overflow: ellipsis; white-space: nowrap`) only works when the element has a defined width constraint from its parents
- This pattern follows the "constraint chain" methodology already documented in project memory for the Add File modal
