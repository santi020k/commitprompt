import { join } from 'node:path'

import { readOptionalFile } from '../files.js'
import { replaceGuardedSection } from '../guarded-section.js'
import {
  AGENT_SKILL_TEMPLATE,
  INSTRUCTION_END_MARKER,
  INSTRUCTION_START_MARKER,
  PROJECT_INSTRUCTION_SECTION
} from '../instructions.js'

import type {
  PendingFile,
  ProjectSetupAction,
  ProjectSetupActionId
} from './types.js'

export const analyzeInstructionFiles = async (
  cwd: string,
  selectedActions: ReadonlySet<ProjectSetupActionId>
): Promise<{
  actions: ProjectSetupAction[]
  files: PendingFile[]
}> => {
  const instructionTargets = [
    {
      id: 'agents-instructions' as const,
      path: join(cwd, 'AGENTS.md')
    },
    {
      id: 'copilot-instructions' as const,
      path: join(cwd, '.github', 'copilot-instructions.md')
    },
    {
      id: 'agent-skill' as const,
      path: join(cwd, '.agents', 'skills', 'commitprompt', 'SKILL.md'),
      skill: true
    },
    {
      id: 'claude-skill' as const,
      path: join(cwd, '.claude', 'skills', 'commitprompt', 'SKILL.md'),
      skill: true
    }
  ]

  const actions: ProjectSetupAction[] = []
  const pendingFiles: PendingFile[] = []

  for (const target of instructionTargets) {
    if (!selectedActions.has(target.id)) continue

    const original = await readOptionalFile(target.path)

    const updated = target.skill ?
      AGENT_SKILL_TEMPLATE :
      replaceGuardedSection(
        original, PROJECT_INSTRUCTION_SECTION, INSTRUCTION_START_MARKER, INSTRUCTION_END_MARKER
      )

    const changed = updated !== original

    actions.push({
      changed,
      id: target.id,
      path: target.path
    })

    if (changed) pendingFiles.push({ path: target.path, source: updated })
  }

  return { actions, files: pendingFiles }
}
