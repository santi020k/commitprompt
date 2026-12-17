import { DEFAULT_COMMIT_TYPES } from '../../../../packages/commitprompt/src/constants'
import { formatCommitMessage } from '../../../../packages/commitprompt/src/message'
import type { CommitAnswers } from '../../../../packages/commitprompt/src/types'

export const commitTypes = DEFAULT_COMMIT_TYPES

export const exampleAnswers: CommitAnswers = {
  body: '',
  breaking: '',
  issues: '',
  scope: 'cli',
  subject: 'add repository-aware validation',
  type: 'feat'
}

const headerLimit = 100

export interface HeaderPart {
  kind: 'breaking' | 'scope' | 'separator' | 'subject' | 'type'
  text: string
}

export interface PreviewRule {
  id: 'case' | 'full-stop' | 'length' | 'subject'
  label: string
  passed: boolean
}

export interface CommitPreview {
  details: string
  header: readonly HeaderPart[]
  message: string
  rules: readonly PreviewRule[]
  valid: boolean
}

const trimAnswers = (answers: CommitAnswers): CommitAnswers => ({
  body: answers.body.trim(),
  breaking: answers.breaking.trim(),
  issues: answers.issues.trim(),
  scope: answers.scope.trim(),
  subject: answers.subject.trim(),
  type: answers.type.trim()
})

const startsWithCapital = (value: string): boolean => /^\p{Lu}/u.test(value)
const endsWithFullStop = (value: string): boolean => value.endsWith('.') && !value.endsWith('...')

/** Formats answers with the CLI's own formatter and checks the header rules a first commit usually meets. */
export const previewCommit = (rawAnswers: CommitAnswers): CommitPreview => {
  const answers = trimAnswers(rawAnswers)
  const message = formatCommitMessage(answers)
  const [headerLine = ''] = message.split('\n', 1)

  const parts: HeaderPart[] = [
    { kind: 'type', text: answers.type },
    { kind: 'scope', text: answers.scope && `(${answers.scope})` },
    { kind: 'breaking', text: answers.breaking && '!' },
    { kind: 'separator', text: ': ' },
    { kind: 'subject', text: answers.subject }
  ]

  const rules: PreviewRule[] = [
    { id: 'subject', label: 'Has a description', passed: answers.subject !== '' },
    { id: 'case', label: 'Starts in lower case', passed: !startsWithCapital(answers.subject) },
    { id: 'full-stop', label: 'No full stop at the end', passed: !endsWithFullStop(answers.subject) },
    {
      id: 'length',
      label: `${headerLine.length} of ${headerLimit} characters`,
      passed: headerLine.length <= headerLimit
    }
  ]

  return {
    details: message.slice(headerLine.length).trim(),
    header: parts.filter(part => part.text !== ''),
    message,
    rules,
    valid: rules.every(rule => rule.passed)
  }
}
