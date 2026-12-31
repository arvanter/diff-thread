import { ts } from 'ts-morph';
import { isInsideRoots, toCheckout, type SideContext } from './checkout-resolution.js';

export const DEFAULT_PROJECT_NAME = 'tsconfig.json';

export interface ReadConfig {
  parsed: ts.ParsedCommandLine | undefined;
  fatal: ts.Diagnostic[];
  readFiles: string[];
}

function configHost(context: SideContext, result: ReadConfig): ts.ParseConfigFileHost {
  const inside = (path: string): boolean => isInsideRoots(path, context);

  return {
    useCaseSensitiveFileNames: ts.sys.useCaseSensitiveFileNames,
    getCurrentDirectory: () => context.root,
    fileExists: (path) => inside(path) && ts.sys.fileExists(toCheckout(path, context)),
    readFile: (path) => {
      result.readFiles.push(path);

      return inside(path) ? ts.sys.readFile(toCheckout(path, context)) : undefined;
    },
    readDirectory: (...args) => (inside(args[0]) ? ts.sys.readDirectory(...args) : []),
    onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
      result.fatal.push(diagnostic);
    },
  };
}

export function readConfig(context: SideContext): ReadConfig {
  const result: ReadConfig = { parsed: undefined, fatal: [], readFiles: [] };

  result.parsed = ts.getParsedCommandLineOfConfigFile(
    `${context.root}/${context.project}`,
    {},
    configHost(context, result),
  );

  return result;
}
