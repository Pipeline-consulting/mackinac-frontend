// Centralizes the pdf.js worker setup so it is initialized exactly once and
// every PDF viewer uses the same URL. Each component that renders react-pdf
// MUST import this module (the import itself triggers the side effect) BEFORE
// using react-pdf — see the warning in the react-pdf README about module
// execution order overwriting custom workerSrc values.
import { pdfjs } from "react-pdf";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();
