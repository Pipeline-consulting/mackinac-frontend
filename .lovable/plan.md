
# Text Formatting Controls for Legal Documents

## Overview
Add a text formatting button to the document viewer that opens a popover with controls to customize the reading experience. This will make legal documents easier to read by allowing users to adjust font size, font family, and line spacing.

## UI Design

The new text formatting button will appear to the right of the search bar, showing a text/font icon. When clicked, it opens a popover with three control sections:

```text
+-------------------------------------------+
| Search document...          [Aa] [Text]   |
+-------------------------------------------+
                                   |
                                   v
                        +-------------------+
                        | Text Settings     |
                        +-------------------+
                        | Font Size         |
                        | [-] 16px [+]      |
                        +-------------------+
                        | Font              |
                        | [v Georgia      ] |
                        +-------------------+
                        | Line Spacing      |
                        | [-] 1.6 [+]       |
                        +-------------------+
```

## User Experience

- Default values match current legal document styling (Georgia, 16px, 1.6 line-height)
- Changes apply instantly to the document content
- Settings persist during the session (could be extended to localStorage later)
- Controls are intuitive with increment/decrement buttons for size and spacing
- Font selection uses a dropdown with common readable fonts

## Technical Implementation

### 1. Create TextSettingsPopover Component
**New file:** `src/components/feed/TextSettingsPopover.tsx`

A new component containing:
- Popover trigger button with a text/font icon (Type icon from lucide-react)
- Font size controls: decrease/increase buttons with current value display
- Font family dropdown: Georgia, Times New Roman, Merriweather, Lora, System UI
- Line spacing controls: decrease/increase buttons with current value display

### 2. Add Text Settings State to DocumentViewerPanel
**Modify:** `src/components/feed/DocumentViewerPanel.tsx`

- Add state for text settings: `fontSize`, `fontFamily`, `lineHeight`
- Import and render the new TextSettingsPopover component next to DocumentSearch
- Pass settings to RegulationTabs or wrap content in a styled container

### 3. Update Legal Document CSS with CSS Variables
**Modify:** `src/styles/legal-document.css`

- Add CSS custom properties for dynamic styling
- Update `.legal-document` and `.mcl-document` to use CSS variables
- Variables: `--doc-font-size`, `--doc-font-family`, `--doc-line-height`

### 4. Apply Dynamic Styles
**Modify:** `src/components/feed/DocumentViewerPanel.tsx`

- Apply inline CSS variables to the document container
- The legal document CSS will pick up these variables automatically

## Component Details

### TextSettingsPopover Props
```typescript
interface TextSettingsPopoverProps {
  fontSize: number;
  fontFamily: string;
  lineHeight: number;
  onFontSizeChange: (size: number) => void;
  onFontFamilyChange: (family: string) => void;
  onLineHeightChange: (height: number) => void;
}
```

### Available Font Options
- Georgia (default, serif)
- Times New Roman (serif)
- Merriweather (Google serif)
- System UI (sans-serif)
- Inter (modern sans-serif)

### Control Ranges
- Font size: 12px to 24px (step: 1px)
- Line height: 1.2 to 2.4 (step: 0.2)

## Files to Create/Modify

| File | Action |
|------|--------|
| `src/components/feed/TextSettingsPopover.tsx` | Create |
| `src/components/feed/DocumentViewerPanel.tsx` | Modify |
| `src/styles/legal-document.css` | Modify |
