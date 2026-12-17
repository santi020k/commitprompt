import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, test } from 'vitest'

import { COMMIT_MESSAGE_INSTRUCTIONS } from '../src/editor.js'
import { resolveZedSettingsPath, setupZed } from '../src/zed.js'

const temporaryDirectories: string[] = []

const createTemporaryDirectory = async (): Promise<string> => {
  const directory = await mkdtemp(join(tmpdir(), 'commitprompt-zed-'))

  temporaryDirectories.push(directory)

  return directory
}

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map(directory => rm(directory, { force: true, recursive: true })))
})

describe('resolveZedSettingsPath', () => {
  test('uses the standard macOS configuration directory', () => {
    expect(
      resolveZedSettingsPath({
        homeDirectory: '/Users/author',
        platform: 'darwin'
      })
    ).toBe('/Users/author/.config/zed/settings.json')
  })

  test('honors XDG_CONFIG_HOME on Linux', () => {
    expect(
      resolveZedSettingsPath({
        env: { XDG_CONFIG_HOME: '/configuration' },
        homeDirectory: '/home/author',
        platform: 'linux'
      })
    ).toBe('/configuration/zed/settings.json')
  })

  test('uses the default configuration directory on FreeBSD', () => {
    expect(
      resolveZedSettingsPath({
        env: {},
        homeDirectory: '/home/author',
        platform: 'freebsd'
      })
    ).toBe('/home/author/.config/zed/settings.json')
  })

  test('uses APPDATA on Windows', () => {
    expect(
      resolveZedSettingsPath({
        env: { APPDATA: String.raw`C:\Users\author\AppData\Roaming` },
        homeDirectory: String.raw`C:\Users\author`,
        platform: 'win32'
      })
    ).toBe(String.raw`C:\Users\author\AppData\Roaming\Zed\settings.json`)
  })

  test('falls back to the roaming AppData directory on Windows', () => {
    expect(
      resolveZedSettingsPath({
        env: {},
        homeDirectory: String.raw`C:\Users\author`,
        platform: 'win32'
      })
    ).toBe(String.raw`C:\Users\author\AppData\Roaming\Zed\settings.json`)
  })
})

describe('setupZed', () => {
  test('creates global settings for Zed commit generation', async () => {
    const directory = await createTemporaryDirectory()
    const settingsPath = join(directory, 'zed', 'settings.json')

    await expect(setupZed({ settingsPath })).resolves.toEqual({
      changed: true,
      settingsPath
    })

    const settings = JSON.parse(await readFile(settingsPath, 'utf8')) as {
      agent: {
        commit_message_instructions: string
      }
    }

    expect(settings.agent.commit_message_instructions).toBe(COMMIT_MESSAGE_INSTRUCTIONS)
  })

  test('preserves comments and existing commit instructions', async () => {
    const directory = await createTemporaryDirectory()
    const settingsPath = join(directory, 'settings.json')

    await writeFile(
      settingsPath,
      `{
  // Keep this model preference.
  "agent": {
    "commit_message_model": {
      "provider": "zed.dev",
      "model": "claude-sonnet"
    },
    "commit_message_instructions": "Mention issue references."
  }
}
`,
      'utf8'
    )

    await setupZed({ settingsPath })

    const source = await readFile(settingsPath, 'utf8')

    expect(source).toContain('// Keep this model preference.')
    expect(source).toContain('Mention issue references.')
    expect(source).toContain(COMMIT_MESSAGE_INSTRUCTIONS)
  })

  test('accepts Zed settings with trailing commas', async () => {
    const directory = await createTemporaryDirectory()
    const settingsPath = join(directory, 'settings.json')

    await writeFile(
      settingsPath,
      `{
  "agent": {
    "default_model": {
      "provider": "openai",
    },
  },
}
`,
      'utf8'
    )

    await expect(setupZed({ settingsPath })).resolves.toEqual({
      changed: true,
      settingsPath
    })

    const source = await readFile(settingsPath, 'utf8')

    expect(source).toContain('"provider": "openai",')
    expect(source).toContain(COMMIT_MESSAGE_INSTRUCTIONS)
  })

  test('does not duplicate an existing Commitprompt instruction', async () => {
    const directory = await createTemporaryDirectory()
    const settingsPath = join(directory, 'settings.json')
    const instructionKey = 'commit_message_instructions'

    await mkdir(directory, { recursive: true })
    await writeFile(
      settingsPath,
      JSON.stringify({
        agent: {
          [instructionKey]: COMMIT_MESSAGE_INSTRUCTIONS
        }
      }),
      'utf8'
    )

    await expect(setupZed({ settingsPath })).resolves.toEqual({
      changed: false,
      settingsPath
    })
  })

  test('replaces guarded repository instructions and preserves user text', async () => {
    const directory = await createTemporaryDirectory()
    const settingsPath = join(directory, 'settings.json')
    const instructionKey = 'commit_message_instructions'

    await writeFile(
      settingsPath,
      JSON.stringify(
        {
          agent: {
            [instructionKey]: [
              'Mention issue references.',
              '[commitprompt:start]',
              'Commitprompt repository rules: use feat.',
              '[commitprompt:end]'
            ].join('\n')
          }
        },
        undefined,
        2
      ),
      'utf8'
    )

    await setupZed({
      instructions: ['[commitprompt:start]', 'Commitprompt repository rules: use release.', '[commitprompt:end]'].join(
        '\n'
      ),
      settingsPath
    })

    const source = await readFile(settingsPath, 'utf8')

    expect(source).toContain('Mention issue references.')
    expect(source).not.toContain('use feat.')
    expect(source).toContain('use release.')
  })

  test('reports workspace drift without writing in check mode', async () => {
    const directory = await createTemporaryDirectory()
    const settingsPath = join(directory, 'settings.json')
    const source = '{\n  // Keep this.\n  "ui_font_size": 16,\n}\n'

    await writeFile(settingsPath, source, 'utf8')

    await expect(
      setupZed({
        check: true,
        instructions: 'Commitprompt repository rules: use release.',
        settingsPath
      })
    ).resolves.toEqual({
      changed: true,
      settingsPath
    })
    await expect(readFile(settingsPath, 'utf8')).resolves.toBe(source)
  })

  test('refuses to overwrite invalid settings', async () => {
    const directory = await createTemporaryDirectory()
    const settingsPath = join(directory, 'settings.json')

    await writeFile(settingsPath, '{ invalid', 'utf8')

    await expect(setupZed({ settingsPath })).rejects.toThrow('Cannot update invalid Zed settings')
    await expect(readFile(settingsPath, 'utf8')).resolves.toBe('{ invalid')
  })

  test.each(['null', '[]', '"zed"', '42'])('rejects a non-object settings root %s without writing', async source => {
    const directory = await createTemporaryDirectory()
    const settingsPath = join(directory, 'settings.json')

    await writeFile(settingsPath, source, 'utf8')

    await expect(setupZed({ settingsPath })).rejects.toThrow('Zed settings must be a JSON object')
    await expect(readFile(settingsPath, 'utf8')).resolves.toBe(source)
  })

  test.each([
    JSON.stringify({ agent: 'oops' }),
    JSON.stringify({ agent: [] }),
    JSON.stringify({ agent: 5 }),
    JSON.stringify({ agent: null })
  ])('rejects a non-object agent field %s without writing', async source => {
    const directory = await createTemporaryDirectory()
    const settingsPath = join(directory, 'settings.json')

    await writeFile(settingsPath, source, 'utf8')

    await expect(setupZed({ settingsPath })).rejects.toThrow('agent must be an object in Zed settings')
    await expect(readFile(settingsPath, 'utf8')).resolves.toBe(source)
  })

  test.each([
    JSON.stringify({ agent: { commit_message_instructions: 5 } }),
    JSON.stringify({ agent: { commit_message_instructions: ['a'] } }),
    JSON.stringify({ agent: { commit_message_instructions: null } }),
    JSON.stringify({ agent: { commit_message_instructions: {} } })
  ])('rejects a non-string commit_message_instructions field %s without writing', async source => {
    const directory = await createTemporaryDirectory()
    const settingsPath = join(directory, 'settings.json')

    await writeFile(settingsPath, source, 'utf8')

    await expect(setupZed({ settingsPath })).rejects.toThrow(
      'agent.commit_message_instructions must be a string in Zed settings'
    )
    await expect(readFile(settingsPath, 'utf8')).resolves.toBe(source)
  })

  test.each([
    '[commitprompt:end]\nSome notes',
    '[commitprompt:end]\n[commitprompt:start]',
    '[commitprompt:start]\n[commitprompt:start]\n[commitprompt:end]',
    '[commitprompt:start]\n[commitprompt:end]\n[commitprompt:end]'
  ])('refuses malformed guarded instructions without writing: %j', async instructions => {
    const directory = await createTemporaryDirectory()
    const settingsPath = join(directory, 'settings.json')
    const source = JSON.stringify({
      agent: { commit_message_instructions: instructions }
    })

    await writeFile(settingsPath, source, 'utf8')

    await expect(setupZed({ settingsPath })).rejects.toThrow(
      'Cannot update an incomplete guarded section in Zed settings'
    )
    await expect(readFile(settingsPath, 'utf8')).resolves.toBe(source)
  })

  test('detects a duplicated marker even when the new instructions already match', async () => {
    const directory = await createTemporaryDirectory()
    const settingsPath = join(directory, 'settings.json')
    const instructions = [
      '[commitprompt:start]',
      'Commitprompt repository rules: use release.',
      '[commitprompt:end]'
    ].join('\n')
    const existingInstructions = [
      instructions,
      '[commitprompt:start]',
      'stray duplicate block',
      '[commitprompt:end]'
    ].join('\n\n')
    const source = JSON.stringify({
      agent: { commit_message_instructions: existingInstructions }
    })

    await writeFile(settingsPath, source, 'utf8')

    await expect(setupZed({ instructions, settingsPath })).rejects.toThrow(
      'Cannot update an incomplete guarded section in Zed settings'
    )
    await expect(readFile(settingsPath, 'utf8')).resolves.toBe(source)
  })
})
