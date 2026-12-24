export interface Folder {
  name: string;
  documents: Document[];
}

export interface Document {
  title: string;
  folder: Folder;
}
