export class Reader {
  open(): string {
    return 'open';
  }
}

export class Writer {
  flush(lines: readonly string[]): string {
    const joined = lines.join(', ');
    const trimmed = joined.trim();

    return trimmed.toUpperCase();
  }

  close(): string {
    return 'closed';
  }
}
