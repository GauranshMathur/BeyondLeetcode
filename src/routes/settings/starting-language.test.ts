import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { loadCatalogue } from '#lib/server/content/catalogue.js';
import { createLearningCore, LearningError } from '#lib/server/learning/core.js';
import { createScriptedRunner } from '#lib/server/runner/fake.js';
import { createTestDb } from '#lib/server/test-db.js';
import { actions, load } from './+page.server';

function run(form: FormData | URLSearchParams, setStartingLanguage = vi.fn(async () => {})) {
	const cookies = { set: vi.fn(), delete: vi.fn(), get: vi.fn() };
	const result = actions.startingLanguage({
		request: { formData: async () => form },
		cookies,
		locals: { identity: {}, learning: { setStartingLanguage } }
	} as never);
	return { setStartingLanguage, cookies, result: Promise.resolve(result) };
}

async function outcome(result: Promise<unknown>) {
	try {
		return { returned: await result };
	} catch (thrown) {
		return { thrown };
	}
}

const fileForm = () => {
	const form = new FormData();
	form.set('language', new File(['go'], 'go.txt'));
	return form;
};
const bigForm = () => new URLSearchParams({ language: 'go'.repeat(100_000) });

describe('the starting-Language action in Settings', () => {
	it.each([
		['no language', () => new URLSearchParams({})],
		['a value that is not a Language', () => new URLSearchParams({ language: 'rust' })],
		['an empty string', () => new URLSearchParams({ language: '' })],
		['a file', fileForm],
		['an oversized string', bigForm]
	])('answers 400 and stores nothing for %s', async (_name, make) => {
		const { setStartingLanguage, cookies, result } = run(make());
		const { returned } = await outcome(result);

		expect(returned).toMatchObject({
			status: 400,
			data: { startingLanguageMessage: 'Choose a Language to continue.' }
		});
		expect(returned).not.toHaveProperty('data.message');
		expect(setStartingLanguage).not.toHaveBeenCalled();
		expect(cookies.set).not.toHaveBeenCalled();
	});

	it('stores a Language once, returns it and sets no cookie', async () => {
		const { setStartingLanguage, cookies, result } = run(
			new URLSearchParams({ language: 'typescript' })
		);
		const { returned } = await outcome(result);

		expect(setStartingLanguage).toHaveBeenCalledTimes(1);
		expect(setStartingLanguage).toHaveBeenCalledWith('typescript');
		expect(returned).toEqual({ startingLanguage: 'typescript' });
		expect(cookies.set).not.toHaveBeenCalled();
	});

	it('answers 404 when the core says NotFound', async () => {
		const { result } = run(
			new URLSearchParams({ language: 'go' }),
			vi.fn(async () => {
				throw new LearningError('NotFound');
			})
		);
		const { thrown } = await outcome(result);

		expect(thrown).toMatchObject({ status: 404 });
	});

	it('changes only the caller row when two Learners exist', async () => {
		const catalogue = await loadCatalogue(
			fileURLToPath(new URL('../../lib/server/content/fixture', import.meta.url))
		);
		const db = await createTestDb();
		const core = createLearningCore({ catalogue, db, runner: createScriptedRunner({ tests: {} }) });
		await db.learner.createMany({ data: [{ id: 'ann' }, { id: 'bob' }] });
		await actions.startingLanguage({
			request: { formData: async () => new URLSearchParams({ language: 'go' }) },
			cookies: { set: vi.fn() },
			locals: { identity: {}, learning: core.forLearner('ann') }
		} as never);

		const rows = await db.learner.findMany({ orderBy: { id: 'asc' } });
		expect(rows.map((r) => [r.id, r.startingLanguage])).toEqual([
			['ann', 'go'],
			['bob', null]
		]);
	});
});

describe('the Settings load shows the stored starting Language', () => {
	const at = (mode: string, startingLanguage: string | undefined) =>
		load({
			cookies: { get: () => undefined },
			url: new URL('http://localhost/settings'),
			request: { headers: new Headers() },
			locals: {
				instance: { mode: () => mode },
				identity: {},
				learning: { startingLanguage: async () => startingLanguage }
			}
		} as never);

	it.each(['local', 'multi'])('returns it as the core answers it in %s mode', async (mode) => {
		expect(await at(mode, 'go')).toMatchObject({ startingLanguage: 'go' });
		expect((await at(mode, undefined)) as { startingLanguage?: string }).toHaveProperty(
			'startingLanguage',
			undefined
		);
	});
});
