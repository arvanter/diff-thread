export interface RepoRef {
  /**
   * The first non-blank of: the `repoId` option, the primary remote as
   * `host/owner/repo`, the top-level directory name.
   */
  id: string;
  /** As configured, credentials stripped. */
  remoteUrl?: string;
}
