import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands"
import { cpp } from "@codemirror/lang-cpp"
import { css } from "@codemirror/lang-css"
import { html } from "@codemirror/lang-html"
import { javascript } from "@codemirror/lang-javascript"
import { json } from "@codemirror/lang-json"
import { markdown } from "@codemirror/lang-markdown"
import { python } from "@codemirror/lang-python"
import { bracketMatching, defaultHighlightStyle, HighlightStyle, StreamLanguage, syntaxHighlighting } from "@codemirror/language"
import { shell } from "@codemirror/legacy-modes/mode/shell"
import { tcl } from "@codemirror/legacy-modes/mode/tcl"
import { verilog } from "@codemirror/legacy-modes/mode/verilog"
import { yaml } from "@codemirror/legacy-modes/mode/yaml"
import { search, searchKeymap } from "@codemirror/search"
import { Compartment, EditorState, type Extension } from "@codemirror/state"
import { EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from "@codemirror/view"
import { tags } from "@lezer/highlight"

const darkHighlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword, tags.moduleKeyword], color: "#ff7b72" },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: "#8b949e", fontStyle: "italic" },
  { tag: [tags.string, tags.special(tags.string)], color: "#a5d6ff" },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], color: "#79c0ff" },
  { tag: [tags.function(tags.variableName), tags.labelName], color: "#d2a8ff" },
  { tag: [tags.typeName, tags.className, tags.namespace], color: "#ffa657" },
  { tag: [tags.propertyName, tags.attributeName], color: "#7ee787" },
  { tag: [tags.operator, tags.punctuation], color: "#c9d1d9" },
  { tag: tags.heading, color: "#79c0ff", fontWeight: "600" },
])

function languageFor(path: string): Extension {
  const dot = path.lastIndexOf(".")
  const ext = dot < 0 ? "" : path.slice(dot + 1).toLowerCase()
  switch (ext) {
    case "js":
    case "mjs":
    case "cjs":
      return javascript()
    case "jsx":
      return javascript({ jsx: true })
    case "ts":
    case "mts":
    case "cts":
      return javascript({ typescript: true })
    case "tsx":
      return javascript({ typescript: true, jsx: true })
    case "py":
      return python()
    case "json":
    case "jsonc":
      return json()
    case "md":
    case "markdown":
      return markdown()
    case "c":
    case "h":
    case "cc":
    case "cpp":
    case "cxx":
    case "hpp":
      return cpp()
    case "css":
      return css()
    case "html":
    case "htm":
    case "svg":
    case "xml":
      return html()
    case "v":
    case "vh":
    case "sv":
    case "svh":
      return StreamLanguage.define(verilog)
    case "tcl":
    case "sdc":
    case "xdc":
    case "upf":
      return StreamLanguage.define(tcl)
    case "sh":
    case "bash":
    case "zsh":
      return StreamLanguage.define(shell)
    case "yml":
    case "yaml":
      return StreamLanguage.define(yaml)
    default:
      return []
  }
}

function appearanceFor(dark: boolean, font: string): Extension {
  return [
    EditorView.theme(
      {
        "&": { height: "100%", fontSize: "13px", backgroundColor: "var(--background-base, Canvas)", color: "var(--text-base, CanvasText)" },
        ".cm-scroller": { overflow: "auto", fontFamily: font, lineHeight: "1.6" },
        ".cm-gutters": { backgroundColor: "var(--surface-base, Canvas)", color: "var(--text-weak, GrayText)", borderRight: "1px solid var(--border-weak-base)" },
        ".cm-activeLineGutter": { backgroundColor: "var(--surface-base-hover)" },
        ".cm-activeLine": { backgroundColor: "color-mix(in srgb, var(--surface-base-hover) 55%, transparent)" },
        ".cm-panels": { backgroundColor: "var(--surface-base, Canvas)", color: "var(--text-base, CanvasText)", borderColor: "var(--border-weak-base)" },
      },
      { dark },
    ),
    syntaxHighlighting(dark ? darkHighlight : defaultHighlightStyle),
  ]
}

export function mountCodeEditor(options: {
  parent: HTMLElement
  text: string
  path: string
  dark: boolean
  font: string
  onChange: (text: string) => void
  onSave: () => void
}) {
  const appearance = new Compartment()
  let currentDark = options.dark
  let currentFont = options.font

  function makeState(text: string, path: string) {
    return EditorState.create({
      doc: text,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        bracketMatching(),
        history(),
        search({ top: true }),
        keymap.of([
          { key: "Mod-s", run: () => (options.onSave(), true) },
          ...searchKeymap,
          ...historyKeymap,
          indentWithTab,
          ...defaultKeymap,
        ]),
        languageFor(path),
        appearance.of(appearanceFor(currentDark, currentFont)),
        EditorView.updateListener.of(update => {
          if (update.docChanged) options.onChange(update.state.doc.toString())
        }),
      ],
    })
  }

  const view = new EditorView({ state: makeState(options.text, options.path), parent: options.parent })

  return {
    setDoc(text: string, path: string) {
      view.setState(makeState(text, path))
    },
    setAppearance(dark: boolean, font: string) {
      currentDark = dark
      currentFont = font
      view.dispatch({ effects: appearance.reconfigure(appearanceFor(dark, font)) })
    },
    selection() {
      const main = view.state.selection.main
      return { text: view.state.doc.toString(), from: main.from, to: main.to }
    },
    destroy() {
      view.destroy()
    },
  }
}
