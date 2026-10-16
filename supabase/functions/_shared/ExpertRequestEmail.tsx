import React from "npm:react@18.3.1";
import { POSITION_DEFINITIONS } from "./billDefinitions.ts";

export interface ExpertRequestEmailProps {
  expertFirstName: string;
  assignerName: string;
  assignerFirstName: string;
  billDisplay: string;
  billTitle: string;
  statusLabel: string;
  summary: string;
  summaryUnavailable: boolean;
  assignerNote: string | null;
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
  assignerFirstName,
  billDisplay,
  billTitle,
  statusLabel,
  summary,
  summaryUnavailable,
  assignerNote,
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
          assignerNote
            ? React.createElement(
                "div",
                { style: { marginBottom: "18px" } },
                React.createElement(
                  "div",
                  {
                    style: {
                      fontSize: "11px",
                      fontWeight: "700",
                      letterSpacing: ".1em",
                      color: "#64748b",
                      marginBottom: "6px",
                    },
                  },
                  `${assignerFirstName.toUpperCase()}'S NOTE`
                ),
                React.createElement(
                  "div",
                  { style: { fontSize: "14px", lineHeight: "1.6", color: "#334155" } },
                  assignerNote
                )
              )
            : null,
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
