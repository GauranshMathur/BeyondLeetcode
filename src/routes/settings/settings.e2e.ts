import { type Browser, expect, type Page, test } from '@playwright/test';
import { asLearner } from '../../lib/e2e-learner.ts';
import { gotoHydrated } from '../../lib/test/hydrated.ts';
import { chooseStartingLanguage } from '../../lib/test/starting-language.ts';

// This file acts as its own Learner, so it never depends on another file's leftovers.
test.use({ storageState: asLearner('e2e-settings') });

// The tests below make their own contexts as this one Learner, so the choice is made once, for all of them.
test.beforeAll(async ({ browser, baseURL }) => {
	const context = await browser.newContext({ baseURL, storageState: asLearner('e2e-settings') });
	try {
		await chooseStartingLanguage(await context.newPage());
	} finally {
		await context.close();
	}
});

const paper = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

// The choice only counts once Save is pressed and the server has answered: a goto right after loses it.
async function chooseTheme(page: Page, theme: 'light' | 'dark' | 'system') {
	await page.getByLabel('Theme').selectOption(theme);
	const saved = page.waitForResponse((r) => r.url().includes('?/theme'));
	await page.getByRole('button', { name: 'Save theme' }).click();
	await saved;
}

const LIGHT = 'rgb(243, 238, 228)';
const DARK = 'rgb(23, 21, 18)';

test('the nav links Local to Settings', async ({ page }) => {
	await gotoHydrated(page, '/');
	await page
		.getByRole('navigation', { name: 'Primary' })
		.getByRole('link', { name: 'Local' })
		.click();
	await expect(page).toHaveURL(/\/settings$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
	await expect(page.getByRole('link', { name: 'Local' })).toHaveAttribute('aria-current', 'page');
});

test('dark wins on the next load whatever the device prefers, and follow-my-device restores it', async ({
	browser
}) => {
	const context = await browser.newContext({
		storageState: asLearner('e2e-settings'),
		colorScheme: 'light'
	});
	const page = await context.newPage();
	await gotoHydrated(page, '/settings');
	expect(await paper(page)).toBe(LIGHT);

	await chooseTheme(page, 'dark');
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

	// Next load, another page: the server render is already dark.
	const response = await page.goto('/');
	expect(await response?.text()).toContain('data-theme="dark"');
	expect(await paper(page)).toBe(DARK);

	await gotoHydrated(page, '/settings');
	await chooseTheme(page, 'system');
	await gotoHydrated(page, '/');
	await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);
	expect(await paper(page)).toBe(LIGHT);
	await context.close();
});

test('light wins on a dark device', async ({ browser }) => {
	const context = await browser.newContext({
		storageState: asLearner('e2e-settings'),
		colorScheme: 'dark'
	});
	const page = await context.newPage();
	await gotoHydrated(page, '/');
	expect(await paper(page)).toBe(DARK);
	await gotoHydrated(page, '/settings');
	await chooseTheme(page, 'light');
	await gotoHydrated(page, '/');
	expect(await paper(page)).toBe(LIGHT);
	await context.close();
});

test('arrowing through the Theme select posts nothing until Save, and focus stays on the select', async ({
	page
}) => {
	const posts: string[] = [];
	page.on('request', (r) => {
		if (r.method() === 'POST') posts.push(r.url());
	});
	await gotoHydrated(page, '/settings');
	const select = page.getByLabel('Theme');
	await select.focus();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowUp');
	await expect(select).toBeFocused();
	expect(posts).toEqual([]);

	await page.getByRole('button', { name: 'Save theme' }).click();
	await expect.poll(() => posts.length).toBe(1);
	await expect(select).toBeFocused();

	await select.selectOption('system');
	await page.getByRole('button', { name: 'Save theme' }).click();
	await expect.poll(() => posts.length).toBe(2);
	await expect(select).toBeFocused();
});

test('opening Reset progress puts focus on its confirm', async ({ page }) => {
	await gotoHydrated(page, '/settings');
	await page.getByRole('button', { name: 'Reset progress' }).click();
	await expect(page.getByRole('group', { name: 'Reset progress' })).toBeFocused();
});

test('the form works without JavaScript', async ({ browser }) => {
	const context = await browser.newContext({
		storageState: asLearner('e2e-settings'),
		javaScriptEnabled: false,
		colorScheme: 'light'
	});
	const page = await context.newPage();
	await page.goto('/settings');
	await page.getByLabel('Theme').selectOption('dark');
	await page.getByRole('button', { name: 'Save theme' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await context.close();
});

// The solution for stacks-push: the fixture's Reference Code, which passes all its Tests.
const correct = `import sys

items = []
for line in sys.stdin.read().splitlines():
    parts = line.split()
    if not parts:
        continue
    if parts[0] == "push":
        items.append(int(parts[1]))
    elif parts[0] == "size":
        print(len(items))
`;

async function solvePush(page: import('@playwright/test').Page) {
	await gotoHydrated(page, '/problems/stacks-push');
	const editor = page.getByLabel('Code: main.py');
	await editor.click();
	await expect(editor).toBeFocused();
	await page.keyboard.press('ControlOrMeta+a');
	await page.keyboard.press('Backspace');
	await page.keyboard.insertText(correct);
	await page.getByRole('button', { name: 'Submit' }).click();
	await expect(page.getByLabel('Verdict')).toContainText('Accepted', { timeout: 60_000 });
}

const solvedStacks = (page: import('@playwright/test').Page) =>
	page.getByRole('link', { name: 'Stacks, unlocked, 1 of 2 core problems solved' });

test('cancelling the Reset progress confirm changes nothing; confirming makes the Map new', async ({
	page
}) => {
	await solvePush(page);

	await gotoHydrated(page, '/settings');
	await expect(
		page.getByText(
			'Deletes the Chapters you have read, your saved code, your Submissions and the Hints you have revealed.'
		)
	).toBeVisible();
	await expect(page.getByRole('group', { name: 'Reset progress' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Reset progress' }).click();
	const confirm = page.getByRole('group', { name: 'Reset progress' });
	await expect(confirm).toContainText('Reset all progress?');
	await expect(confirm).toContainText('This cannot be undone. Your theme is kept.');

	await confirm.getByRole('link', { name: 'Cancel' }).click();
	await expect(page.getByRole('group', { name: 'Reset progress' })).toHaveCount(0);
	await gotoHydrated(page, '/');
	await expect(solvedStacks(page)).toBeVisible();

	await gotoHydrated(page, '/settings');
	await chooseTheme(page, 'dark');
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await page.getByRole('button', { name: 'Reset progress' }).click();
	await page
		.getByRole('group', { name: 'Reset progress' })
		.getByRole('button', { name: 'Reset progress' })
		.click();

	await expect(page).toHaveURL(/\/$/);
	await expect(
		page.getByRole('link', { name: 'Stacks, unlocked, 0 of 2 core problems solved' })
	).toBeVisible();
	// The theme is not progress.
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await gotoHydrated(page, '/settings');
	await chooseTheme(page, 'system');
	await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);
});

test('the Reset progress confirm works without JavaScript', async ({ browser }) => {
	const context = await browser.newContext({
		storageState: asLearner('e2e-settings'),
		javaScriptEnabled: false
	});
	const page = await context.newPage();
	await page.goto('/settings');
	await page.getByRole('button', { name: 'Reset progress' }).click();
	await expect(page.getByRole('group', { name: 'Reset progress' })).toBeVisible();
	await page.getByRole('link', { name: 'Cancel' }).click();
	await expect(page.getByRole('group', { name: 'Reset progress' })).toHaveCount(0);
	await context.close();
});

test('no response can be framed: a page and a form action refuse it', async ({ page, baseURL }) => {
	const refuses = (headers: Record<string, string>) => {
		expect(headers['content-security-policy']).toBe("frame-ancestors 'none'");
		expect(headers['x-frame-options']).toBe('DENY');
	};
	refuses((await page.request.get('/settings')).headers());
	const action = await page.request.post('/settings?/theme', {
		form: { theme: 'light' },
		headers: { origin: baseURL ?? '' }
	});
	expect(action.ok()).toBe(true);
	refuses(action.headers());
	// A redirect from an action carries them too.
	const redirect = await page.request.post('/settings?/reset', {
		form: {},
		headers: { origin: baseURL ?? '', accept: 'text/html' },
		maxRedirects: 0
	});
	expect(redirect.status()).toBe(303);
	refuses(redirect.headers());
});

// Each of these acts as a Learner nobody has been before: the time suffix gives a retry a new one too.
let learnerCount = 0;
const newLearner = () => asLearner(`e2e-settings-language-${Date.now()}-${learnerCount++}`);

async function openAsNewLearner(
	browser: Browser,
	baseURL: string | undefined,
	javaScriptEnabled: boolean,
	chosen?: 'python'
) {
	const context = await browser.newContext({
		baseURL,
		storageState: newLearner(),
		javaScriptEnabled
	});
	const page = await context.newPage();
	if (chosen) await chooseStartingLanguage(page, chosen);
	return { context, page };
}

test('without JavaScript the starting Language is shown, changed, kept, and used by a Topic not yet started', async ({
	browser,
	baseURL
}) => {
	const { context, page } = await openAsNewLearner(browser, baseURL, false, 'python');
	try {
		await page.goto('/settings');
		const select = page.getByLabel('Starting Language');
		await expect(select).toHaveValue('python');
		await expect(select).toHaveAccessibleDescription('Applies to Topics you have not started yet.');

		await select.selectOption('typescript');
		await page.getByRole('button', { name: 'Save Language' }).click();
		await expect(page.getByLabel('Starting Language')).toHaveValue('typescript');

		await page.goto('/settings');
		await expect(page.getByLabel('Starting Language')).toHaveValue('typescript');

		await page.goto('/problems/stacks-push');
		await expect(page.getByLabel('build language')).toHaveValue('typescript');
	} finally {
		await context.close();
	}
});

test('without JavaScript a Learner who has not chosen sees "Not chosen yet", and Save is refused', async ({
	browser,
	baseURL
}) => {
	const { context, page } = await openAsNewLearner(browser, baseURL, false);
	try {
		await page.goto('/settings');
		const select = page.getByLabel('Starting Language');
		await expect(select).toHaveValue('');
		const placeholder = select.getByRole('option', { name: 'Not chosen yet' });
		await expect(placeholder).toHaveJSProperty('disabled', true);
		await expect(placeholder).toHaveJSProperty('selected', true);
		for (const name of ['Python', 'TypeScript', 'Go']) {
			await expect(select.getByRole('option', { name })).toHaveJSProperty('selected', false);
		}

		const [response] = await Promise.all([
			page.waitForResponse((r) => r.request().method() === 'POST'),
			page.getByRole('button', { name: 'Save Language' }).click()
		]);
		expect(response.status()).toBe(400);
		await expect(page.getByRole('alert')).toHaveText('Choose a Language to continue.');

		await page.goto('/problems/stacks-push');
		await expect(page).toHaveURL(/\/language\?next=%2Fproblems%2Fstacks-push$/);
	} finally {
		await context.close();
	}
});

test('with JavaScript on, arrowing through the Starting Language select posts nothing; Save keeps focus on it', async ({
	browser,
	baseURL
}) => {
	const { context, page } = await openAsNewLearner(browser, baseURL, true, 'python');
	try {
		const posts: string[] = [];
		page.on('request', (r) => {
			if (r.method() === 'POST') posts.push(r.url());
		});
		await gotoHydrated(page, '/settings');
		const select = page.getByLabel('Starting Language');
		await select.focus();
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('ArrowUp');
		await expect(select).toBeFocused();
		expect(posts).toEqual([]);

		await select.selectOption('go');
		await page.getByRole('button', { name: 'Save Language' }).click();
		await expect.poll(() => posts.length).toBe(1);
		await expect(select).toHaveValue('go');
		await expect(select).toBeFocused();
	} finally {
		await context.close();
	}
});

test('with JavaScript on, Save with "Not chosen yet" shows the alert and keeps focus on the select', async ({
	browser,
	baseURL
}) => {
	const { context, page } = await openAsNewLearner(browser, baseURL, true);
	try {
		await gotoHydrated(page, '/settings');
		await page.getByRole('button', { name: 'Save Language' }).click();

		await expect(page.getByRole('alert')).toHaveText('Choose a Language to continue.');
		await expect(page.getByLabel('Starting Language')).toBeFocused();
	} finally {
		await context.close();
	}
});
