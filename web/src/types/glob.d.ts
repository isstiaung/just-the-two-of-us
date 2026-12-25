// The one build-tool feature the extension registry relies on: "every file
// that matches this pattern, already imported". No match is an empty object.
interface ImportMeta {
  glob<T = unknown>(pattern: string, options: { eager: true }): Record<string, T>;
}
