export interface Request {
  query: Record<string, string>;
}

export interface Response {
  send(body: unknown): void;
}

export declare const router: {
  get(path: string, handler: (request: Request, response: Response) => void): void;
};
