import React from "npm:react@18.3.1";

/**
 * The awareness email (PIP-1397): the bill, who flagged it and why. Nothing is
 * asked of the expert, so there are no response buttons. Built from the same
 * pieces as ExpertRequestEmail so the two read as one family.
 */
export interface ExpertFlagEmailProps {
  expertFirstName: string;
  flaggerName: string;
  billDisplay: string;
  billTitle: string;
  statusLabel: string;
  summary: string;
  summaryUnavailable: boolean;
  flaggerNote: string | null;
  fullTextUrl: string | null;
  jackUrl: string;
  radarUrl: string;
}

const UNAVAILABLE_SUMMARY =
  "A generated summary is not yet available for this bill.";

const SECTION_LABEL_STYLE = {
  fontSize: "11px",
  fontWeight: "700",
  letterSpacing: ".1em",
  color: "#64748b",
  marginBottom: "6px",
};

/** The note keeps the flagger's line breaks (Outlook ignores white-space: pre-wrap). */
function noteLines(note: string) {
  return note
    .split(/\r?\n/)
    .flatMap((line, i) => (i ? [React.createElement("br", { key: `br-${i}` }), line] : [line]));
}

/** A one-cell table: Outlook (MCPP's client) renders cell backgrounds and borders reliably. */
function noteCallout(note: string, flaggerFirstName: string) {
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
            bgcolor: "#fffbeb",
            style: {
              background: "#fffbeb",
              borderLeft: "3px solid #f59e0b",
              borderRadius: "10px",
              padding: "14px 18px",
            },
          },
          React.createElement(
            "div",
            { style: SECTION_LABEL_STYLE },
            `NOTE FROM ${flaggerFirstName.toUpperCase()}`
          ),
          React.createElement(
            "div",
            { style: { fontSize: "14.5px", lineHeight: "1.6", color: "#0f172a" } },
            ...noteLines(note)
          )
        )
      )
    )
  );
}

function linkStyle(marginBottom: string) {
  return {
    display: "inline-block",
    marginBottom,
    fontSize: "13px",
    fontWeight: "650",
    color: "#2563eb",
    textDecoration: "none",
  };
}

export const ExpertFlagEmail = ({
  expertFirstName,
  flaggerName,
  billDisplay,
  billTitle,
  statusLabel,
  summary,
  summaryUnavailable,
  flaggerNote,
  fullTextUrl,
  jackUrl,
  radarUrl,
}: ExpertFlagEmailProps): JSX.Element => {
  const flaggerFirstName = flaggerName.trim().split(/\s+/)[0] || flaggerName;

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
            `${flaggerName} flagged ${billDisplay} for you`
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
            `${expertFirstName} — ${flaggerName} put this bill on your radar. This is for your awareness only. No reply or position is needed.`
          ),
          flaggerNote ? noteCallout(flaggerNote, flaggerFirstName) : null,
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
              summaryUnavailable ? UNAVAILABLE_SUMMARY : summary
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
              : null
          ),
          React.createElement("a", { href: radarUrl, style: linkStyle("8px") }, "See everything on your radar →"),
          React.createElement("br", null),
          React.createElement("a", { href: jackUrl, style: linkStyle("0") }, "Open this bill in JACK →")
        )
      )
    )
  );
};
