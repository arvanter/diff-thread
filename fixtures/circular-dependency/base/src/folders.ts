export interface Folder {
  documents: Document[];
}

export interface Document {
  folder: Folder;
}
