import { join } from 'node:path'

import { type Document, isMap, isScalar, isSeq, parseDocument, Scalar, type YAMLMap, type YAMLSeq } from 'yaml'

import { readOptionalFile } from '../files.js'

import type {
  HookConfiguration,
  PackageManager,
  ProjectSetupAction,
  ProjectSetupActionId
} from './types.js'

const HOOK_STEP_NAME = 'Validate commit message with Commitprompt'

interface DesiredHookStep {
  args: string[]
  command: string
  name: string
  pass_hook_args: boolean
}

const normalizeHookStepName = (value: unknown): string | undefined => typeof value === 'string' ? value.trim() : undefined

const findExistingStepIndex = (
  steps: YAMLSeq,
  name: string
): number => {
  let existingIndex = -1

  for (const [index, item] of steps.items.entries()) {
    if (!isMap(item) || normalizeHookStepName(item.get('name')) !== name) continue

    if (existingIndex !== -1) {
      throw new Error('Cannot update duplicate managed Quality hook steps; keep one Commitprompt validation step.')
    }

    existingIndex = index
  }

  return existingIndex
}

const stepArgsMatch = (
  existingArgs: unknown,
  desiredArgs: readonly string[]
): boolean => {
  if (!isSeq(existingArgs)) return false

  const values = existingArgs.items.map(item => isScalar(item) ? item.value : undefined)

  return values.length === desiredArgs.length &&
    values.every((value, index) => value === desiredArgs[index])
}

const updateExistingStep = (
  step: YAMLMap,
  desiredStep: DesiredHookStep
): boolean => {
  let mutated = false

  if (step.get('command') !== desiredStep.command) {
    step.set('command', desiredStep.command)

    mutated = true
  }

  const existingArgs = step.get('args', true)

  if (!stepArgsMatch(existingArgs, desiredStep.args)) {
    if (isSeq(existingArgs)) {
      existingArgs.items = desiredStep.args.map(argument => new Scalar(argument))
    } else {
      step.set('args', desiredStep.args)
    }

    mutated = true
  }

  if (step.get('pass_hook_args') !== desiredStep.pass_hook_args) {
    step.set('pass_hook_args', desiredStep.pass_hook_args)

    mutated = true
  }

  return mutated
}

const assertHookNodeShape = (
  node: unknown,
  isValid: (value: unknown) => boolean,
  hookPath: string
): void => {
  if (node !== undefined && !isValid(node)) {
    throw new Error(`Cannot update invalid quality configuration: ${hookPath}`)
  }
}

const getHookSteps = (
  document: Document.Parsed,
  hookPath: string
): YAMLSeq | undefined => {
  if (document.errors.length > 0 ||
    (document.contents !== null && !isMap(document.contents))) {
    throw new Error(`Cannot update invalid quality configuration: ${hookPath}`)
  }

  const hooksNode = document.get('hooks', true)

  assertHookNodeShape(hooksNode, isMap, hookPath)

  const commitMsgNode = isMap(hooksNode) ? hooksNode.get('commit-msg', true) : undefined

  assertHookNodeShape(commitMsgNode, isMap, hookPath)

  const steps = isMap(commitMsgNode) ? commitMsgNode.get('steps', true) : undefined

  assertHookNodeShape(steps, isSeq, hookPath)

  return isSeq(steps) ? steps : undefined
}

const configureHookSteps = (
  document: Document.Parsed,
  steps: YAMLSeq | undefined,
  desiredStep: DesiredHookStep
): boolean => {
  if (steps === undefined) {
    document.setIn(['hooks', 'commit-msg', 'steps'], [desiredStep])

    return true
  }

  const existingIndex = findExistingStepIndex(steps, HOOK_STEP_NAME)

  if (existingIndex === -1) {
    steps.add(desiredStep)

    return true
  }

  const existingStep = steps.get(existingIndex, true)

  return isMap(existingStep) && updateExistingStep(existingStep, desiredStep)
}

const NPM_HOOK_SCRIPT = [
  'import { readFile } from \'node:fs/promises\'',
  'import { runAutomation } from \'@santi020k/commitprompt\'',
  'process.exitCode = await runAutomation({ command: \'validate\', cwd: process.cwd(), input: await readFile(process.argv[1], \'utf8\'), log: console.log, error: console.error, stripComments: true })'
].join('; ')

const createDesiredHookStep = (packageManager: PackageManager): DesiredHookStep => ({
  args: packageManager === 'npm' ?
    ['--input-type=module', '--eval', NPM_HOOK_SCRIPT, '--'] :
    [packageManager === 'yarn' ? 'run' : 'exec', 'commitprompt', 'validate', '--input'],
  command: packageManager === 'npm' ? 'node' : packageManager,
  name: HOOK_STEP_NAME,
  pass_hook_args: true
})

const seedQualityVersion = (document: Document.Parsed): boolean => {
  if (document.has('version')) return false

  document.set('version', 1)

  return true
}

export const analyzeQualityHook = async (
  cwd: string,
  packageManager: PackageManager,
  selectedActions: ReadonlySet<ProjectSetupActionId>
): Promise<HookConfiguration> => {
  if (!selectedActions.has('quality-hook')) return {}

  const hookPath = join(cwd, 'quality.yml')
  const originalHook = await readOptionalFile(hookPath)
  const document = parseDocument(originalHook ?? 'version: 1\n')
  const steps = getHookSteps(document, hookPath)
  const versionMissing = seedQualityVersion(document)
  const desiredStep = createDesiredHookStep(packageManager)
  const mutated = configureHookSteps(document, steps, desiredStep) || versionMissing
  const serializedHook = mutated ? document.toString() : originalHook ?? 'version: 1\n'

  const updatedHook = mutated && originalHook?.includes('\r\n') ?
    serializedHook.replaceAll('\n', '\r\n') :
    serializedHook

  const changed = updatedHook !== originalHook

  const action: ProjectSetupAction = {
    changed,
    id: 'quality-hook',
    path: hookPath
  }

  if (!changed) return { action }

  return {
    action,
    file: {
      path: hookPath,
      source: updatedHook
    }
  }
}
