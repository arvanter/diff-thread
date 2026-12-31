import { AnalysisStage } from '@diffthread/core';

const LONG_STAGES: Readonly<Partial<Record<AnalysisStage, string>>> = {
  [AnalysisStage.resolveRevisions]: 'getting the code before and after the change',
  [AnalysisStage.loadProjects]: 'reading the code',
  [AnalysisStage.buildChangeGraph]: 'following what references what',
  [AnalysisStage.collectCode]: 'collecting the code to show',
};

export function progressPrinter(stderr: (text: string) => void): (stage: AnalysisStage) => void {
  return (stage) => {
    const doing = LONG_STAGES[stage];

    if (doing !== undefined) {
      stderr(`diffthread: ${doing}\n`);
    }
  };
}
