import { expect, test } from '@playwright/test'

import { formatCommitMessage } from '../../../packages/commitprompt/src/message'

for (const theme of ['dark', 'light'] as const) {
  test(`navigation keeps the ${theme} appearance and reinitializes controls`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })

    await page.goto('/')

    await page.evaluate(() => Object.defineProperty(window, '__commitpromptNavigationProbe', { value: true }))

    await page.getByRole('tab', { exact: true, name: 'npm' }).click()

    await page
      .getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('link', { exact: true, name: 'Docs' })
      .click()

    await expect(page).toHaveURL(/\/docs\/$/)

    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)

    await expect(
      page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { exact: true, name: 'Docs' })
    ).toHaveAttribute('aria-current', 'page')

    expect(await page.evaluate(() => '__commitpromptNavigationProbe' in window)).toBe(true)

    const installTabs = page.getByRole('tablist', { name: 'Install Commitprompt' })

    await expect(installTabs.getByRole('tab', { exact: true, name: 'npm' })).toHaveAttribute('aria-selected', 'true')

    await page.getByRole('button', { name: 'Toggle color theme' }).click()

    const nextTheme = theme === 'dark' ? 'light' : 'dark'

    await expect(page.locator('html')).toHaveAttribute('data-theme', nextTheme)

    await page.getByRole('banner').getByRole('link', { name: 'Commitprompt home' }).click()

    await expect(page).toHaveURL('/')

    await expect(page.locator('html')).toHaveAttribute('data-theme', nextTheme)

    await page.goBack()

    await expect(page).toHaveURL(/\/docs\/$/)

    await expect(page.locator('html')).toHaveAttribute('data-theme', nextTheme)
  })
}

test('install tabs support keyboard selection and copy the selected command', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])

  await page.goto('/')

  const tabs = page.getByRole('tablist', { name: 'Install Commitprompt' })

  await tabs.getByRole('tab', { exact: true, name: 'pnpm' }).focus()

  await page.keyboard.press('End')

  await expect(tabs.getByRole('tab', { name: 'Yarn' })).toBeFocused()

  await page.keyboard.press('Enter')

  await expect(tabs.getByRole('tab', { name: 'Yarn' })).toHaveAttribute('aria-selected', 'true')

  const panel = page.getByRole('tabpanel')

  await expect(panel).toContainText('yarn add --dev @santi020k/commitprompt')

  await panel.getByRole('button', { name: 'Copy code to clipboard' }).click()

  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe('yarn add --dev @santi020k/commitprompt')
})

test('documentation deep links update navigation and remain below the header', async ({ page }) => {
  await page.goto('/docs/#automation-ai')

  const navigation = page.getByRole('navigation', { exact: true, name: 'Documentation' })

  await expect
    .poll(async () => {
      const target = await page.locator('#automation-ai').boundingBox()

      return target !== null && target.y >= 111 && target.y <= 113
    })
    .toBe(true)

  await expect(navigation.getByRole('link', { name: 'Automation and AI' })).toHaveAttribute('aria-current', 'location')

  await navigation.getByRole('link', { name: 'Git hooks', exact: true }).click()

  await expect(page).toHaveURL(/#git-hooks$/)

  await expect(page.getByRole('progressbar', { name: 'Reading progress' })).toHaveAttribute('aria-valuenow', /[1-9]\d*/)

  await expect
    .poll(async () => {
      const target = await page.locator('#git-hooks').boundingBox()
      const header = await page.locator('.site-header').boundingBox()

      return target !== null && header !== null && target.y >= header.y + header.height && target.y <= 113
    })
    .toBe(true)

  await expect(navigation.getByRole('link', { name: 'Git hooks', exact: true })).toHaveAttribute(
    'aria-current',
    'location'
  )
})

test('reduced motion shows the finished mark and a visible focus ring', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })

  await page.goto('/')

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  await expect(page.locator('.hero-mark .brand-mark-echo').first()).toHaveCSS('animation-name', 'none')

  await page.getByRole('banner').getByRole('link', { name: 'Commitprompt home' }).focus()

  await page.keyboard.press('Tab')

  await expect(page.locator(':focus')).toHaveCSS('outline-style', 'solid')
})

test('footer links navigate between the homepage and documentation', async ({ page }) => {
  await page.goto('/')

  await page.getByRole('contentinfo').getByRole('link', { name: 'Commit format' }).click()

  await expect(page).toHaveURL(/\/docs\/#commit-format$/)

  await page.getByRole('contentinfo').getByRole('link', { name: 'Commitprompt home' }).click()

  await expect(page).toHaveURL('/')

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('the composer copies the message the CLI formatter writes', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])

  await page.goto('/')

  const composer = page.locator('commit-composer')

  await composer.getByRole('radio', { name: 'fix' }).check()

  await expect(composer.locator('[data-type-description]')).toHaveText('A bug fix')

  await composer.getByLabel('Scope').fill('docs')

  await composer.getByLabel('Short imperative description').fill('  correct the hook example  ')

  await composer.getByRole('switch', { name: 'Includes a breaking change' }).check()

  await composer.getByLabel('Describe the breaking change').fill('rename the hook')

  const message = formatCommitMessage({
    body: '',
    breaking: 'rename the hook',
    issues: '',
    scope: 'docs',
    subject: 'correct the hook example',
    type: 'fix'
  })

  await expect(composer.locator('[data-header]')).toHaveText(message.split('\n')[0] ?? '')

  await expect(composer.getByRole('status')).toHaveText('Ready to commit.')

  await composer.getByRole('button', { name: 'Copy message' }).click()

  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(message)
})

test('the composer reports each rule a description breaks', async ({ page }) => {
  await page.goto('/')

  const composer = page.locator('commit-composer')
  const subject = composer.getByLabel('Short imperative description')

  const cases = [
    { rule: 'subject', value: '' },
    { rule: 'case', value: 'Add validation' },
    { rule: 'full-stop', value: 'add validation.' },
    { rule: 'length', value: 'a'.repeat(100) }
  ] as const

  for (const { rule, value } of cases) {
    await subject.fill(value)

    await expect(composer.locator('[data-passed="false"]')).toHaveCount(1)

    await expect(composer.locator(`[data-rule="${rule}"]`)).toHaveAttribute('data-passed', 'false')

    await expect(composer.getByRole('status')).toHaveText('Revise this commit.')
  }

  await subject.fill('add validation')

  await composer.getByRole('switch', { name: 'Includes a breaking change' }).check()

  await composer.getByLabel('Describe the breaking change').fill('')

  await expect(composer.getByRole('status')).toHaveText('Describe the breaking change to continue.')
})

test('the composer works after client navigation', async ({ page }) => {
  await page.goto('/docs/')

  await page.getByRole('banner').getByRole('link', { name: 'Commitprompt home' }).click()

  const composer = page.locator('commit-composer')

  await composer.getByLabel('Short imperative description').fill('Add validation')

  await expect(composer.getByRole('status')).toHaveText('Revise this commit.')
})

test('search finds guide sections by their content', async ({ page }) => {
  await page.goto('/')

  await page.getByRole('button', { name: 'Search' }).click()

  const dialog = page.getByRole('dialog', { name: 'Search the guide' })

  await dialog.getByRole('searchbox').fill('husky')

  await expect(dialog.getByRole('link').first()).toContainText('Project setup')

  await dialog.getByRole('searchbox').fill('ZED_COMMIT_MESSAGE_INSTRUCTIONS')

  await expect(dialog.getByRole('link').first()).toContainText('Upgrading from v1 to v2')

  await dialog.getByRole('searchbox').fill('no such section')

  await expect(dialog.getByRole('link')).toHaveCount(0)

  await dialog.getByRole('searchbox').fill('git hooks')

  await dialog.getByRole('link', { name: /^Git hooks/u }).click()

  await expect(page).toHaveURL(/\/docs\/#git-hooks$/)

  await expect(dialog).toBeHidden()
})

test('the phone menu opens the navigation and closes with Escape', async ({ page }) => {
  await page.setViewportSize({ height: 800, width: 390 })

  await page.goto('/')

  const menu = page.getByRole('button', { exact: true, name: 'Menu' })
  const navigation = page.getByRole('navigation', { name: 'Primary navigation' })

  await expect(navigation).toBeHidden()

  await menu.click()

  await expect(navigation.getByRole('link', { name: 'GitHub' })).toBeVisible()

  await page.keyboard.press('Escape')

  await expect(navigation).toBeHidden()

  await menu.click()

  await navigation.getByRole('link', { name: 'Docs' }).click()

  await expect(page).toHaveURL(/\/docs\/$/)
})
