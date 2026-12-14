import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isUploadedFileUrl, sanitizeChatMarkdown, storageFileTab } from "./chatMarkdown.ts";

const STORAGE = "https://abc.supabase.co/storage/v1/object/sign/uploads/c94b/My%20Report.pdf?token=eyJhbGciOi";

describe("sanitizeChatMarkdown: well-formed anchors", () => {
  it("turns an anchor into a markdown link, whatever its attributes, quotes or case", () => {
    assert.equal(
      sanitizeChatMarkdown(`See <a class="x" href="https://example.com/a" target="_blank" rel="noopener">Site</a>.`),
      "See [Site](https://example.com/a)."
    );
    assert.equal(sanitizeChatMarkdown(`See <A HREF='https://example.com/a'>Site</A>.`), "See [Site](https://example.com/a).");
  });

  it("keeps the text of a label that holds other tags or lines", () => {
    assert.equal(
      sanitizeChatMarkdown(`<a href="https://example.com/a"><strong>Bold</strong> site</a>`),
      "[Bold site](https://example.com/a)"
    );
    assert.equal(sanitizeChatMarkdown(`<a href="https://example.com/a">One\ntwo</a>`), "[One\ntwo](https://example.com/a)");
  });

  it("converts each anchor of several on one line", () => {
    assert.equal(
      sanitizeChatMarkdown(`<a href="https://a.com/1">One</a> and <a href="https://a.com/2">Two</a>`),
      "[One](https://a.com/1) and [Two](https://a.com/2)"
    );
  });

  it("labels a storage link by its file name", () => {
    assert.equal(sanitizeChatMarkdown(`<a href="${STORAGE}">${STORAGE}</a>`), `[My Report.pdf](${STORAGE})`);
  });

  it("leaves an ordinary link in code as it was written", () => {
    const inline = 'Use `<a href="https://example.com">x</a>` here.';
    const fenced = '```html\n<a href="https://example.com">x</a>\n```';
    assert.equal(sanitizeChatMarkdown(inline), inline);
    assert.equal(sanitizeChatMarkdown(fenced), fenced);
  });
});

describe("sanitizeChatMarkdown: a storage address in code", () => {
  // Code is content: like an ordinary link, a storage address or anchor in it
  // stays exactly as written (before PIP-809 it was rewritten, which broke the span).
  it("leaves an inline code span as written", () => {
    const inline = "Use `" + STORAGE + "` here.";
    assert.equal(sanitizeChatMarkdown(inline), inline);
  });

  it("leaves a fenced block as written", () => {
    const fenced = "```\n" + STORAGE + "\n```";
    assert.equal(sanitizeChatMarkdown(fenced), fenced);
  });

  it("leaves a storage anchor shown as a code sample, and the text after it, alone", () => {
    const sample = 'Code: `<a href="' + STORAGE + '" target="_blank">` here.';
    assert.equal(sanitizeChatMarkdown(sample), sample);
  });
});

describe("sanitizeChatMarkdown: mangled storage anchors", () => {
  it("rescues a link whose token was cut off", () => {
    assert.equal(
      sanitizeChatMarkdown(`See <a href="${STORAGE}...  >My Report</a> for details.`),
      `See [My Report](${STORAGE}...) for details.`
    );
  });

  it("rescues a storage link written in the label of an anchor with an unquoted href", () => {
    assert.equal(sanitizeChatMarkdown(`See <a href=foo>${STORAGE}</a> now.`), `See [My Report.pdf](${STORAGE}) now.`);
  });

  it("does not take a link that is already closed for the storage URL after it", () => {
    assert.equal(
      sanitizeChatMarkdown(`<a href="https://example.com/a">One</a> and later ${STORAGE} here.`),
      `[One](https://example.com/a) and later [My Report.pdf](${STORAGE}) here.`
    );
  });
});

describe("sanitizeChatMarkdown: a stray anchor does not swallow text (PIP-809)", () => {
  it("keeps the paragraph before a storage link, and links the storage anchor only", () => {
    assert.equal(
      sanitizeChatMarkdown(
        `Para one has a stray <a href="https://example.com/x and keeps going with real text.\n\nPara two cites <a href="${STORAGE}">Report</a> here.`
      ),
      `Para one has a stray  and keeps going with real text.\n\nPara two cites [Report](${STORAGE}) here.`
    );
  });

  it("keeps the words between a stray anchor and the next one in the same paragraph", () => {
    assert.equal(
      sanitizeChatMarkdown(`Intro <a href="https://example.com/x that never closes, then real words, then <a href="${STORAGE}">Report</a> end.`),
      `Intro  that never closes, then real words, then [Report](${STORAGE}) end.`
    );
  });

  it("does the same for an ordinary web link, not only a storage one", () => {
    assert.equal(
      sanitizeChatMarkdown(`Stray <a href="https://example.com/x and more.\n\nNext <a href="https://example.com/y">Y</a>.`),
      "Stray  and more.\n\nNext [Y](https://example.com/y)."
    );
  });

  it("treats a blank line with carriage returns as a paragraph break", () => {
    assert.equal(
      sanitizeChatMarkdown(`Stray <a href="https://example.com/x and more.\r\n\r\nNext <a href="https://example.com/y">Y</a>.`),
      "Stray  and more.\r\n\r\nNext [Y](https://example.com/y)."
    );
  });

  it("drops an anchor that was opened and never closed, and keeps what follows", () => {
    assert.equal(
      sanitizeChatMarkdown(`Open <a href="https://example.com/x">never closed. Then the next paragraph.\n\nSecond paragraph.`),
      "Open never closed. Then the next paragraph.\n\nSecond paragraph."
    );
  });

  it("removes only the attributes of an unfinished opening tag, not words that look like one", () => {
    assert.equal(
      sanitizeChatMarkdown(`Stray <a href="https://example.com/x title of the report goes on.`),
      "Stray  title of the report goes on."
    );
  });

  it("does not delete the text up to a later '>', tag or anchor", () => {
    assert.equal(
      sanitizeChatMarkdown(`Stray <a href="https://e.com/x and more, the ratio a > b holds.`),
      "Stray  and more, the ratio a > b holds."
    );
    assert.equal(
      sanitizeChatMarkdown(`Stray <a href="https://e.com/x and words.\n\nSecond para <strong>bold</strong> end.`),
      "Stray  and words.\n\nSecond para <strong>bold</strong> end."
    );
    assert.equal(
      sanitizeChatMarkdown(`Stray <a href="https://x.com/a and real words here, then <a href="https://y.com">label never closed.`),
      "Stray  and real words here, then label never closed."
    );
    // Its `<` is escaped: left in, rehype-raw opened a link there that ran over
    // the rest of the answer, and deleting it would change "0<a<1".
    assert.equal(sanitizeChatMarkdown(`Stray <a and then the ratio a > b holds.`), "Stray &lt;a and then the ratio a > b holds.");
    assert.equal(sanitizeChatMarkdown(`for 0<a<1 and b>2`), "for 0&lt;a<1 and b>2");
    assert.equal(sanitizeChatMarkdown(`if x<a then y`), "if x&lt;a then y");
    assert.equal(sanitizeChatMarkdown(`<abbr title="x">Hi</abbr> and <aside>note</aside>`), `<abbr title="x">Hi</abbr> and <aside>note</aside>`);
  });

  it("does not run an unclosed address across a blank line into a link", () => {
    assert.equal(
      sanitizeChatMarkdown(`Stray <a href="https://e.com/x more.\n\nPara two "word" >tail</a> end`),
      'Stray  more.\n\nPara two "word" >tail end'
    );
  });

  it("keeps the paragraph and the link when a storage address follows a stray tag", () => {
    assert.equal(
      sanitizeChatMarkdown(`Stray <a href="https://e.com/x text.\n\nSee ${STORAGE} <br> end`),
      `Stray  text.\n\nSee [My Report.pdf](${STORAGE}) <br> end`
    );
  });

  it("links the storage address of an unfinished tag whole, never showing it as text", () => {
    for (const tag of [`<a href="${STORAGE}`, `<a href=${STORAGE}`, `<a href='${STORAGE}`]) {
      assert.equal(sanitizeChatMarkdown(`See ${tag} and more text here.`), `See [My Report.pdf](${STORAGE}) and more text here.`);
    }
  });

  it("removes whole attributes of an unfinished tag, a quoted value with spaces included", () => {
    assert.equal(sanitizeChatMarkdown(`<a href="https://e.com/x" title="My doc" and text`), " and text");
    assert.equal(sanitizeChatMarkdown(`<a href="https://x.com/a" target=_blank and words`), " and words");
    assert.equal(sanitizeChatMarkdown(`Stray <a style="c" href="https://e.com/x and more text.`), "Stray  and more text.");
  });

  it("removes a complete leftover tag, with a written-out file name or bare rel words", () => {
    assert.equal(sanitizeChatMarkdown(`See <a href="https://x.com/My Report.pdf">Report and more.`), "See Report and more.");
    assert.equal(
      sanitizeChatMarkdown(`See <a href="https://x.com/a" target=_blank rel=noopener noreferrer>Label and more.`),
      "See Label and more."
    );
  });

  it("removes a complete leftover tag with a flag, a long title or a title over two lines", () => {
    for (const tag of [
      `<a href="https://x.com" hidden>`,
      `<a href="https://x.com" data-foo>`,
      `<a href="https://x.com" title="${"t".repeat(350)}">`,
      `<a href="https://x.com" title="two\nlines">`,
    ]) {
      assert.equal(sanitizeChatMarkdown(`${tag}Label more`), "Label more");
    }
  });

  it("keeps the words after an unfinished storage tag, up to a later '>'", () => {
    for (const tail of [` and more text, where x > y holds.`, `" and more text, where x > y holds.`]) {
      assert.equal(
        sanitizeChatMarkdown(`See <a href="${STORAGE}${tail}`),
        `See [My Report.pdf](${STORAGE}) and more text, where x > y holds.`
      );
    }
  });

  it("keeps a signed address on another host when its tag never ends", () => {
    assert.equal(
      sanitizeChatMarkdown(`<a href="https://cdn.example.com/object/sign/x.pdf?token=1 and more`),
      "[x.pdf](https://cdn.example.com/object/sign/x.pdf?token=1) and more"
    );
  });

  it("does not run a link label across paragraphs", () => {
    assert.equal(
      sanitizeChatMarkdown(`Open <a href="https://x.com">never closed.\n\nPara two.\n\nPara three ends</a>.`),
      "Open never closed.\n\nPara two.\n\nPara three ends."
    );
  });

  it("keeps the words between a stray <a and a storage address that a later '>' closes", () => {
    assert.equal(
      sanitizeChatMarkdown(`Intro <a and real words before ${STORAGE} >Report</a> end`),
      `Intro &lt;a and real words before [My Report.pdf](${STORAGE}) >Report end`
    );
    assert.equal(
      sanitizeChatMarkdown(`Intro <a href="https://e.com/x and real words before ${STORAGE} >Report</a> end`),
      `Intro  and real words before [My Report.pdf](${STORAGE}) >Report end`
    );
  });

  it("converts a storage anchor whose attributes wrap over several lines", () => {
    assert.equal(
      sanitizeChatMarkdown(`See <a\n  href="${STORAGE}"\n  target="_blank">Report</a> end`),
      `See [Report](${STORAGE}) end`
    );
    assert.equal(
      sanitizeChatMarkdown(`See <a\n  target="_blank"\n  href="${STORAGE}...  >Mangled</a> end`),
      `See [Mangled](${STORAGE}...) end`
    );
  });

  it("rescues a storage anchor whose label holds a closing tag that starts like </a", () => {
    assert.equal(
      sanitizeChatMarkdown(`<a href="x"><abbr>Rpt</abbr> ${STORAGE} done`),
      `<abbr>Rpt</abbr> [My Report.pdf](${STORAGE}) done`
    );
  });
});

describe("sanitizeChatMarkdown: bounded work", () => {
  // These take a few milliseconds; the ceiling leaves room for a slow or busy
  // machine. The old backtracking took 3 seconds to a minute.
  const sanitizedWithin = (ms: number, input: string): string => {
    const start = Date.now();
    const output = sanitizeChatMarkdown(input);
    const took = Date.now() - start;
    assert.ok(took < ms, `took ${took}ms`);
    return output;
  };
  // Every storage address is a link destination, and no anchor markup is left.
  const clean = (output: string) => {
    assert.ok(!/<a\b/i.test(output), "anchor markup left");
    for (const match of output.matchAll(/https:\/\/abc\.supabase\.co/g)) {
      assert.equal(output.slice((match.index ?? 0) - 2, match.index), "](", "storage address shown as text");
    }
  };

  it("does not hang on a long run of anchors that open and never close", () => {
    clean(sanitizedWithin(2000, `<a href="https://example.com/xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx">label `.repeat(1700)));
  });

  it("does not hang on a long run of unfinished storage anchors", () => {
    clean(sanitizedWithin(2000, `<a href="${STORAGE.slice(0, 70)} `.repeat(1500)));
  });

  it("does not hang on a long run of anchor attributes before a storage URL", () => {
    clean(sanitizedWithin(2000, `<a href="https://example.com/x" `.repeat(3000) + "https://abc.supabase.co/storage/x"));
  });
});

const SUPABASE_URL = "https://abc.supabase.co";

describe("storageFileTab (PIP-1626)", () => {
  it("opens an uploaded file under its own name, keeping the signed address for the viewer", () => {
    const tab = storageFileTab(STORAGE, SUPABASE_URL);
    assert.equal(tab?.kind, "file");
    assert.equal(tab?.fileName, "My Report.pdf");
    assert.equal(tab?.title, "My Report.pdf");
    assert.equal(tab?.fileUrl, STORAGE);
  });

  it("gives a file the same tab when its link is signed again", () => {
    const signedAgain = STORAGE.replace(/token=.*/, "token=another");
    assert.notEqual(signedAgain, STORAGE);
    assert.equal(storageFileTab(signedAgain, SUPABASE_URL)?.id, storageFileTab(STORAGE, SUPABASE_URL)?.id);
    assert.ok(!storageFileTab(STORAGE, SUPABASE_URL)?.id.includes("token"));
  });

  it("is null for a web page or a page of the app", () => {
    assert.equal(storageFileTab("https://www.epa.gov/wetlands", SUPABASE_URL), null);
    assert.equal(storageFileTab("/regulation/abc", SUPABASE_URL), null);
    assert.equal(storageFileTab("", SUPABASE_URL), null);
  });
});

describe("isUploadedFileUrl (PIP-1626)", () => {
  it("is true for a file on the app's own storage, public or signed", () => {
    assert.equal(isUploadedFileUrl(STORAGE, SUPABASE_URL), true);
    assert.equal(isUploadedFileUrl("https://abc.supabase.co/storage/v1/object/public/chat-attachments/u/a.pdf", `${SUPABASE_URL}/`), true);
    assert.equal(isUploadedFileUrl("http://127.0.0.1:54331/storage/v1/object/public/a/b.pdf", "http://127.0.0.1:54331"), true);
  });

  it("is false for a website whose address only looks like a file's", () => {
    for (const url of [
      "https://www.michigan.gov/lara/bureau-list/bfs/storage-tanks?token=test",
      "https://www.mackinac.org/blog?signature=test&topic=energy-storage",
      "https://firebasestorage.googleapis.com/v0/b/demo.appspot.com/o/report.pdf?alt=media&token=abc",
      "https://example.supabase.co/storage/v1/object/public/reports/michigan-budget.pdf",
      "https://cdn.example.org/storage/v1/object/public/docs/bill-summary.pdf",
      "https://abc.supabase.co.evil.com/storage/v1/object/public/a.pdf",
      "https://example.org/?next=https://abc.supabase.co/storage/v1/object/public/a.pdf",
      "https://abc.supabase.co/functions/v1/x",
    ]) {
      assert.equal(isUploadedFileUrl(url, SUPABASE_URL), false, url);
    }
    assert.equal(isUploadedFileUrl(STORAGE, undefined), false);
    assert.equal(isUploadedFileUrl(undefined, SUPABASE_URL), false);
  });
});
