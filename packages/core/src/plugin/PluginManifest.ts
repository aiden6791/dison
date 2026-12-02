export interface PluginManifest {
  readonly name: string;
  readonly version: string;
  readonly entry: string;
  readonly permissions: readonly string[];
}
