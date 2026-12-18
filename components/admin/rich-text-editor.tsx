"use client";

import { useEffect, useRef, useState } from "react";
import { uploadBlogImageAction } from "@/app/admin/blog/actions";

/**
 * Article body editor: a visual view with a formatting toolbar, and an HTML
 * view for pasting or fixing markup. The HTML is sent in a hidden field named
 * `name`; the server sanitizes it on save (lib/sanitize.ts), so the toolbar
 * only needs to produce simple tags.
 */
type CommandId = "p" | "h2" | "h3" | "bold" | "italic" | "ul" | "ol" | "quote" | "link" | "unlink" | "image" | "clear";
const COMMANDS: { id: CommandId; label: string; title: string }[] = [
  { id: "p", label: "P", title: "Paragraph" },
  { id: "h2", label: "H2", title: "Heading" },
  { id: "h3", label: "H3", title: "Sub-heading" },
  { id: "bold", label: "B", title: "Bold" },
  { id: "italic", label: "I", title: "Italic" },
  { id: "ul", label: "List", title: "Bulleted list" },
  { id: "ol", label: "Numbers", title: "Numbered list" },
  { id: "quote", label: "Quote", title: "Quote" },
  { id: "link", label: "Link", title: "Add a link to the selected text" },
  { id: "unlink", label: "Unlink", title: "Remove the link" },
  { id: "image", label: "Image", title: "Upload an image into the text" },
  { id: "clear", label: "Clear", title: "Remove formatting from the selection" },
];

export function RichTextEditor({
  name,
  initialHtml,
  onChange,
  labelId,
}: {
  name: string;
  initialHtml: string;
  onChange?: (html: string) => void;
  labelId: string;
}) {
  const [html, setHtml] = useState(initialHtml);
  const [mode, setMode] = useState<"visual" | "html">("visual");
  const [message, setMessage] = useState("");
  const [uploading, setUploading] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const savedRange = useRef<Range | null>(null);

  // Fill the visual surface once, and again whenever we come back from HTML view.
  useEffect(() => {
    if (mode === "visual" && surface.current && surface.current.innerHTML !== html) {
      surface.current.innerHTML = html;
    }
    // html is read on purpose only when the view switches
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  function update(next: string) {
    setHtml(next);
    onChange?.(next);
  }

  function syncFromSurface() {
    if (surface.current) update(surface.current.innerHTML);
  }

  function rememberSelection() {
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0 && surface.current?.contains(selection.anchorNode)) {
      savedRange.current = selection.getRangeAt(0).cloneRange();
    }
  }

  function restoreSelection() {
    surface.current?.focus();
    const selection = window.getSelection();
    if (savedRange.current && selection) {
      selection.removeAllRanges();
      selection.addRange(savedRange.current);
    }
  }

  function exec(command: string, value?: string) {
    restoreSelection();
    // execCommand is old but still the simplest editing API every browser supports.
    document.execCommand(command, false, value);
    syncFromSurface();
    rememberSelection();
  }

  function addLink() {
    rememberSelection();
    const url = window.prompt("Link address (https://… or /destinations/japan)", "https://");
    if (!url || url === "https://") return;
    if (!/^(https?:\/\/|\/|mailto:|#)/i.test(url.trim())) {
      setMessage("Links must start with https://, / or mailto:.");
      return;
    }
    exec("createLink", url.trim());
  }

  async function uploadImage(file: File) {
    setUploading(true);
    setMessage("");
    const data = new FormData();
    data.set("file", file);
    const result = await uploadBlogImageAction(data);
    setUploading(false);
    if (!result.ok) {
      setMessage(result.error);
      return;
    }
    const alt = window.prompt("Describe the image for people who cannot see it (alt text)", "") ?? "";
    const safeAlt = alt.replace(/[<>"&]/g, "").trim();
    if (mode === "html") {
      update(`${html}\n<p><img src="${result.url}" alt="${safeAlt}" loading="lazy"></p>`);
    } else {
      exec("insertHTML", `<img src="${result.url}" alt="${safeAlt}" loading="lazy">`);
    }
    setMessage("Image added.");
  }

  function runCommand(id: CommandId) {
    switch (id) {
      case "p":
        return exec("formatBlock", "<p>");
      case "h2":
        return exec("formatBlock", "<h2>");
      case "h3":
        return exec("formatBlock", "<h3>");
      case "bold":
        return exec("bold");
      case "italic":
        return exec("italic");
      case "ul":
        return exec("insertUnorderedList");
      case "ol":
        return exec("insertOrderedList");
      case "quote":
        return exec("formatBlock", "<blockquote>");
      case "link":
        return addLink();
      case "unlink":
        return exec("unlink");
      case "image":
        rememberSelection();
        return fileInput.current?.click();
      case "clear":
        return exec("removeFormat");
    }
  }

  return (
    <div className="rte">
      <div className="rte-toolbar" role="toolbar" aria-label="Formatting">
        {mode === "visual"
          ? COMMANDS.map((command) => (
              <button
                key={command.id}
                type="button"
                className={`rte-button rte-${command.id}`}
                title={command.title}
                aria-label={command.title}
                disabled={uploading && command.id === "image"}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => runCommand(command.id)}
              >
                {command.id === "image" && uploading ? "Uploading…" : command.label}
              </button>
            ))
          : (
              <button type="button" className="rte-button" onClick={() => fileInput.current?.click()} disabled={uploading}>
                {uploading ? "Uploading…" : "Upload image"}
              </button>
            )}
        <span className="rte-spacer" />
        <div className="rte-modes" role="group" aria-label="Editor view">
          <button type="button" className={`rte-button${mode === "visual" ? " is-on" : ""}`} aria-pressed={mode === "visual"} onClick={() => setMode("visual")}>
            Visual
          </button>
          <button
            type="button"
            className={`rte-button${mode === "html" ? " is-on" : ""}`}
            aria-pressed={mode === "html"}
            onClick={() => {
              syncFromSurface();
              setMode("html");
            }}
          >
            HTML
          </button>
        </div>
      </div>

      {mode === "visual" ? (
        <div
          ref={surface}
          className="rte-surface blog-article-body"
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-labelledby={labelId}
          data-placeholder="Start writing your article…"
          onInput={syncFromSurface}
          onBlur={() => {
            rememberSelection();
            syncFromSurface();
          }}
          onKeyUp={rememberSelection}
          onMouseUp={rememberSelection}
        />
      ) : (
        <textarea
          className="rte-html"
          aria-labelledby={labelId}
          spellCheck={false}
          value={html}
          onChange={(event) => update(event.target.value)}
        />
      )}

      <input type="hidden" name={name} value={html} />
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void uploadImage(file);
        }}
      />
      <p className="muted small" aria-live="polite">
        {message || "Use H2 and H3 for headings: the article title is the page's only H1."}
      </p>
    </div>
  );
}
