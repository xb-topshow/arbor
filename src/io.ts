export class ArborError extends Error {
  readonly exitCode: number;

  constructor(message: string, exitCode = 1) {
    super(message);
    this.name = 'ArborError';
    this.exitCode = exitCode;
  }
}

export interface IO {
  stdout: (chunk: string) => void;
  stderr: (chunk: string) => void;
}

export const stdio: IO = {
  stdout: (chunk) => {
    process.stdout.write(chunk);
  },
  stderr: (chunk) => {
    process.stderr.write(chunk);
  },
};

export function writeLine(io: IO, line = ''): void {
  io.stdout(line.endsWith('\n') ? line : `${line}\n`);
}

export function writeError(io: IO, line: string): void {
  io.stderr(line.endsWith('\n') ? line : `${line}\n`);
}
