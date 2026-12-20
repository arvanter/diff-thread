export class Reader {
  open(): string {
    return 'open';
  }

  flush(lines: readonly string[]): string {
    const joined = lines.join(', ');
    const trimmed = joined.trim();

    return trimmed.toUpperCase();
  }
}

export class Writer {
  close(): string {
    return 'closed';
  }
}
