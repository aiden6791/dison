export interface PluginManifest {
  readonly name: string;
  readonly version: string;
  readonly entry: string;
  readonly resourceRoot?: string;
  readonly permissions: readonly string[];
  readonly depend?: readonly string[];
  readonly softdepend?: readonly string[];
}
