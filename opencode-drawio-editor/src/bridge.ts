import { Ipc } from "@opencode/plugin/gui"
import { Schema } from "effect"

export const CanvasIpc = Ipc.define({
  id: "drawio-editor.canvas",
  state: Schema.Struct({
    embedId: Schema.NullOr(Schema.String),
    ready: Schema.Boolean,
    loadError: Schema.NullOr(Schema.String),
  }),
  methods: {
    load: {
      input: Schema.Struct({
        docId: Schema.Number,
        payload: Schema.String,
        title: Schema.String,
        dark: Schema.Boolean,
        modified: Schema.Boolean,
      }),
    },
    setClean: {},
    reloadCanvas: {},
    exportFile: {
      input: Schema.Struct({
        format: Schema.Literals(["xml", "xmlsvg", "xmlpng"]),
        xml: Schema.NullOr(Schema.String),
      }),
      output: Schema.String,
    },
  },
  events: {
    loaded: Schema.Struct({ docId: Schema.Number, xml: Schema.String }),
    change: Schema.Struct({ docId: Schema.Number, xml: Schema.String }),
    save: Schema.Struct({ xml: Schema.String }),
  },
})
