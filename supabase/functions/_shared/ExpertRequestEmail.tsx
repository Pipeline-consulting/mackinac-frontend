import React from "npm:react@18.3.1";
import { POSITION_DEFINITIONS } from "./billDefinitions.ts";

/** JACK's active AI position suggestion, already labelled and shortened for the email. */
export interface ExpertEmailAiSuggestion {
  positionLabel: string;
  basis: string | null;
}

export interface ExpertRequestEmailProps {
  expertFirstName: string;
  assignerName: string;
  billDisplay: string;
  billTitle: string;
  statusLabel: string;
  summary: string;
  summaryUnavailable: boolean;
  assignerNote: string | null;
  /** Who wrote the note: the original requester on a resend; null when unknown. */
  noteAuthorFirstName: string | null;
  aiSuggestion: ExpertEmailAiSuggestion | null;
  currentPosition: string | null;
  currentPriority: string | null;
  fullTextUrl: string | null;
  jackUrl: string;
  supportUrl: string;
  opposeUrl: string;
  neutralUrl: string;
  noPositionUrl: string;
  supportLabel: string;
  opposeLabel: string;
  neutralLabel: string;
  noPositionLabel: string;
}

const UNAVAILABLE_SUMMARY =
  "A generated summary is not yet available for this bill. Please read the full bill text before taking a position.";

const SECTION_LABEL_STYLE = {
  fontSize: "11px",
  fontWeight: "700",
  letterSpacing: ".1em",
  color: "#64748b",
  marginBottom: "6px",
};

/**
 * A highlighted block as a one-cell table: Outlook (MCPP's client) renders
 * table cell backgrounds and borders reliably, which it does not for divs.
 * Corners match the bill card; Outlook draws them square. A cell's radius
 * only shows with separate borders.
 */
function calloutBlock(background: string, accent: string, children: React.ReactNode[]) {
  return React.createElement(
    "table",
    {
      role: "presentation",
      width: "100%",
      cellPadding: "0",
      cellSpacing: "0",
      style: { borderCollapse: "separate", borderSpacing: "0", marginBottom: "18px" },
    },
    React.createElement(
      "tbody",
      null,
      React.createElement(
        "tr",
        null,
        React.createElement(
          "td",
          {
            bgcolor: background,
            style: {
              background,
              borderLeft: `3px solid ${accent}`,
              borderRadius: "10px",
              padding: "14px 18px",
            },
          },
          ...children
        )
      )
    )
  );
}

/**
 * Two sections in one callout, split by a thin rule. The rule is a cell
 * border with cell padding, which Outlook keeps; it drops padding on divs.
 */
function dividedSections(top: React.ReactNode[], bottom: React.ReactNode[], ruleColor: string) {
  return React.createElement(
    "table",
    {
      key: "sections",
      role: "presentation",
      width: "100%",
      cellPadding: "0",
      cellSpacing: "0",
      style: { borderCollapse: "collapse" },
    },
    React.createElement(
      "tbody",
      null,
      React.createElement(
        "tr",
        null,
        React.createElement("td", { style: { paddingBottom: "12px" } }, ...top)
      ),
      React.createElement(
        "tr",
        null,
        React.createElement(
          "td",
          { style: { borderTop: `1px solid ${ruleColor}`, paddingTop: "12px" } },
          ...bottom
        )
      )
    )
  );
}

/** The note keeps the assigner's line breaks (Outlook ignores white-space: pre-wrap). */
function noteLines(note: string) {
  return note
    .split(/\r?\n/)
    .flatMap((line, i) => (i ? [React.createElement("br", { key: `br-${i}` }), line] : [line]));
}

function positionButton(href: string, label: string) {
  return React.createElement(
    "a",
    {
      href,
      style: {
        display: "block",
        padding: "14px 8px",
        border: "1.5px solid #cbd5e1",
        borderRadius: "9px",
        fontSize: "14.5px",
        fontWeight: "650",
        color: "#0f172a",
        textAlign: "center",
        textDecoration: "none",
      },
    },
    label
  );
}

export const ExpertRequestEmail = ({
  expertFirstName,
  assignerName,
  billDisplay,
  billTitle,
  statusLabel,
  summary,
  summaryUnavailable,
  assignerNote,
  noteAuthorFirstName,
  aiSuggestion,
  currentPosition,
  currentPriority,
  fullTextUrl,
  jackUrl,
  supportUrl,
  opposeUrl,
  neutralUrl,
  noPositionUrl,
  supportLabel,
  opposeLabel,
  neutralLabel,
  noPositionLabel,
}: ExpertRequestEmailProps): JSX.Element => {
  const summaryBody = summaryUnavailable ? UNAVAILABLE_SUMMARY : summary;

  const noteSection = assignerNote
    ? [
        React.createElement(
          "div",
          { key: "note-label", style: SECTION_LABEL_STYLE },
          noteAuthorFirstName ? `NOTE FROM ${noteAuthorFirstName.toUpperCase()}` : "NOTE"
        ),
        React.createElement(
          "div",
          { key: "note-body", style: { fontSize: "14.5px", lineHeight: "1.6", color: "#0f172a" } },
          ...noteLines(assignerNote)
        ),
      ]
    : null;

  const suggestionSection = aiSuggestion
    ? [
        React.createElement(
          "div",
          { key: "jack-label", style: SECTION_LABEL_STYLE },
          "JACK'S SUGGESTED POSITION (AI)"
        ),
        React.createElement(
          "div",
          {
            key: "jack-position",
            style: { fontSize: "15px", fontWeight: "700", color: "#0f172a", marginBottom: "4px" },
          },
          aiSuggestion.positionLabel
        ),
        aiSuggestion.basis
          ? React.createElement(
              "div",
              { key: "jack-basis", style: { fontSize: "14px", lineHeight: "1.6", color: "#334155" } },
              aiSuggestion.basis
            )
          : null,
        React.createElement(
          "div",
          {
            key: "jack-disclaimer",
            style: { fontSize: "12.5px", color: "#64748b", marginTop: "8px", fontStyle: "italic" },
          },
          "AI generated position"
        ),
      ]
    : null;

  return React.createElement(
    "html",
    null,
    React.createElement("head", null),
    React.createElement(
      "body",
      {
        style: {
          fontFamily: "Arial, sans-serif",
          lineHeight: "1.6",
          color: "#334155",
          margin: "0",
          padding: "0",
          backgroundColor: "#f1f5f9",
        },
      },
      React.createElement(
        "div",
        {
          style: {
            maxWidth: "560px",
            margin: "20px auto",
            background: "white",
            borderRadius: "8px",
            overflow: "hidden",
            border: "1px solid #e2e8f0",
          },
        },
        React.createElement(
          "div",
          {
            style: {
              padding: "14px 20px",
              borderBottom: "1px solid #e2e8f0",
              background: "#f8fafc",
            },
          },
          React.createElement(
            "div",
            { style: { fontSize: "13.5px", fontWeight: "650", color: "#0f172a" } },
            `${assignerName} assigned you ${billDisplay}`
          ),
          React.createElement(
            "div",
            { style: { fontSize: "12px", color: "#64748b" } },
            "JACK · notifications@mackinac.org"
          )
        ),
        React.createElement(
          "div",
          { style: { padding: "26px 28px 30px" } },
          React.createElement(
            "p",
            { style: { fontSize: "15px", margin: "0 0 18px" } },
            `${expertFirstName} — ${assignerName} assigned this bill to you for a position and priority.`
          ),
          // The notes come first: the assigner's note, then JACK's suggestion,
          // in one block. It is what the expert most needs to see.
          noteSection || suggestionSection
            ? calloutBlock(
                "#fffbeb",
                "#f59e0b",
                noteSection && suggestionSection
                  ? [dividedSections(noteSection, suggestionSection, "#fde68a")]
                  : noteSection ?? suggestionSection ?? []
              )
            : null,
          React.createElement(
            "div",
            {
              style: {
                border: "1px solid #e2e8f0",
                borderLeft: "3px solid #2563eb",
                borderRadius: "10px",
                padding: "16px 18px",
                background: "#f8fafc",
                marginBottom: "18px",
              },
            },
            React.createElement(
              "div",
              { style: { marginBottom: "8px" } },
              React.createElement(
                "span",
                {
                  style: {
                    fontSize: "16px",
                    fontWeight: "700",
                    color: "#2563eb",
                    marginRight: "9px",
                  },
                },
                billDisplay
              ),
              React.createElement(
                "span",
                {
                  style: {
                    padding: "3px 9px",
                    borderRadius: "999px",
                    background: "#fff",
                    border: "1px solid #e2e8f0",
                    color: "#475569",
                    fontSize: "11.5px",
                    fontWeight: "600",
                  },
                },
                statusLabel
              )
            ),
            React.createElement(
              "div",
              {
                style: {
                  fontSize: "14.5px",
                  fontWeight: "600",
                  lineHeight: "1.4",
                  color: "#0f172a",
                  marginBottom: "8px",
                },
              },
              billTitle
            ),
            React.createElement(
              "div",
              {
                style: {
                  fontSize: "14px",
                  lineHeight: "1.6",
                  color: summaryUnavailable ? "#64748b" : "#334155",
                  fontStyle: summaryUnavailable ? "italic" : "normal",
                },
              },
              summaryBody
            ),
            fullTextUrl
              ? React.createElement(
                  "a",
                  {
                    href: fullTextUrl,
                    style: {
                      display: "inline-block",
                      marginTop: "10px",
                      fontSize: "13px",
                      fontWeight: "650",
                      color: "#2563eb",
                      textDecoration: "none",
                    },
                  },
                  "Read the full bill text →"
                )
              : null,
            currentPosition || currentPriority
              ? React.createElement(
                  "div",
                  {
                    style: {
                      marginTop: "12px",
                      fontSize: "12.5px",
                      color: "#64748b",
                    },
                  },
                  [
                    currentPosition
                      ? `Current MCPP position: ${currentPosition}`
                      : null,
                    currentPriority ? `Priority: ${currentPriority}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                )
              : null
          ),
          React.createElement(
            "a",
            {
              href: jackUrl,
              style: {
                display: "inline-block",
                marginBottom: "18px",
                fontSize: "13px",
                fontWeight: "650",
                color: "#2563eb",
                textDecoration: "none",
              },
            },
            "Open in JACK →"
          ),
          React.createElement(
            "div",
            {
              style: {
                borderTop: "1px solid #e2e8f0",
                paddingTop: "16px",
              },
            },
            React.createElement(
              "div",
              {
                style: {
                  fontSize: "11px",
                  fontWeight: "700",
                  letterSpacing: ".1em",
                  color: "#0f172a",
                  marginBottom: "10px",
                },
              },
              "WHAT POSITION SHOULD MCPP TAKE?"
            ),
            React.createElement(
              "table",
              {
                width: "100%",
                cellPadding: "0",
                cellSpacing: "0",
                style: { borderCollapse: "separate", borderSpacing: "8px 8px" },
              },
              React.createElement(
                "tbody",
                null,
                React.createElement(
                  "tr",
                  null,
                  React.createElement("td", { width: "50%" }, positionButton(supportUrl, supportLabel)),
                  React.createElement("td", { width: "50%" }, positionButton(opposeUrl, opposeLabel))
                ),
                React.createElement(
                  "tr",
                  null,
                  React.createElement("td", { width: "50%" }, positionButton(neutralUrl, neutralLabel)),
                  React.createElement("td", { width: "50%" }, positionButton(noPositionUrl, noPositionLabel))
                )
              )
            ),
            positionKey(),
            React.createElement(
              "div",
              { style: { fontSize: "12.5px", color: "#64748b", marginTop: "4px" } },
              "Takes about a minute. You can also set priority and add a reason on the next page."
            )
          )
        )
      )
    )
  );
};

/**
 * What each answer means, under the buttons, so an expert can choose without
 * opening JACK (PIP-1327). One row per position in cells, with cell padding
 * Outlook keeps; the 8px inset lines it up with the buttons.
 */
function positionKey() {
  return React.createElement(
    "table",
    {
      role: "presentation",
      width: "100%",
      cellPadding: "0",
      cellSpacing: "0",
      style: { borderCollapse: "collapse" },
    },
    React.createElement(
      "tbody",
      null,
      ...POSITION_DEFINITIONS.map((item) =>
        React.createElement(
          "tr",
          { key: item.value },
          React.createElement(
            "td",
            {
              style: {
                padding: "2px 8px",
                fontSize: "12.5px",
                lineHeight: "1.5",
                color: "#475569",
              },
            },
            React.createElement("b", { style: { color: "#0f172a" } }, `${item.term}:`),
            ` ${item.definition}`
          )
        )
      )
    )
  );
}
