declare module "electron" {
  export interface NativeImage {}

  export interface WebContents {
    loadURL(url: string): Promise<void>
    executeJavaScript<T = unknown>(code: string): Promise<T>
    isDestroyed(): boolean
    close(): void
    on(event: "console-message", listener: (event: { message?: string }, level?: number, message?: string) => void): this
    on(event: "did-fail-load", listener: (event: unknown, errorCode: number, errorDescription: string, validatedURL: string) => void): this
  }

  export class WebContentsView {
    readonly webContents: WebContents
    constructor(options?: { webPreferences?: { sandbox?: boolean; contextIsolation?: boolean; nodeIntegration?: boolean } })
  }

  export class BrowserWindow {
    readonly id: number
  }
}
