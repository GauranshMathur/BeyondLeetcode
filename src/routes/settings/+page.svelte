<script lang="ts">
import { LANGUAGES } from '#lib/languages.js';
import { parseTheme } from '#lib/theme.js';
import { enhance, type SubmitFunction } from '$app/forms';
import type { PageProps } from './$types';

let { data, form }: PageProps = $props();

let themeSelect = $state<HTMLSelectElement>();
let languageSelect = $state<HTMLSelectElement>();
let confirmBox = $state<HTMLDivElement>();

// Opening the confirm is a navigation, so focus would otherwise go to the top of the page.
$effect(() => {
	if (data.confirmingReset) confirmBox?.focus();
});

// The saved cookie only reaches the next render; apply the choice to this page now.
const applyTheme: SubmitFunction = ({ formData }) => {
	const chosen = parseTheme(formData.get('theme')?.toString());
	return async ({ result, update }) => {
		if (result.type === 'success') {
			if (chosen) document.documentElement.dataset.theme = chosen;
			else delete document.documentElement.dataset.theme;
		}
		await update({ reset: false });
		// A finished submission sends focus to the top of the page; the select was what was used.
		themeSelect?.focus();
	};
};

// Focus goes back to the select after a save and after a refusal alike.
const keepFocus: SubmitFunction =
	() =>
	async ({ update }) => {
		await update({ reset: false });
		languageSelect?.focus();
	};
</script>

<svelte:head>
	<title>Settings · BeyondLeetcode</title>
</svelte:head>

<main>
	<section class="intro">
		<span class="eyebrow">Settings</span>
		<h1>Settings</h1>
	</section>

	<section class="group">
		<div class="label">
			<h2>Theme</h2>
			<p>How the whole app looks.</p>
		</div>
		<form class="control" method="POST" action="?/theme" use:enhance={applyTheme}>
			<label>
				Theme
				<select name="theme" bind:this={themeSelect}>
					<option value="light" selected={data.theme === 'light'}>Light</option>
					<option value="dark" selected={data.theme === 'dark'}>Dark</option>
					<option value="system" selected={data.theme === null}>Follow my device</option>
				</select>
			</label>
			<button type="submit">Save theme</button>
			{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
		</form>
	</section>

	<section class="group">
		<div class="label">
			<h2>Starting Language</h2>
			<p>Which Language a new Topic opens in.</p>
		</div>
		<form class="control" method="POST" action="?/startingLanguage" use:enhance={keepFocus}>
			<label>
				Starting Language
				<select name="language" bind:this={languageSelect} aria-describedby="language-note">
					{#if data.startingLanguage === undefined}
						<option value="" disabled selected>Not chosen yet</option>
					{/if}
					{#each LANGUAGES as language (language.id)}
						<option value={language.id} selected={language.id === data.startingLanguage}>{language.name}</option>
					{/each}
				</select>
			</label>
			<p id="language-note" class="hint">Applies to Topics you have not started yet.</p>
			<button type="submit">Save Language</button>
			{#if form?.startingLanguageMessage}<p class="error" role="alert">{form.startingLanguageMessage}</p>{/if}
		</form>
	</section>

	<!-- Local only: a Multi-user Instance is already past this. -->
	{#if !data.multiUser}
		<section class="group">
			<div class="label">
				<h2>Multi-user</h2>
				<p>Give this instance accounts.</p>
			</div>
			<div class="control">
				<p class="lead">
					Your Local progress becomes the first admin's. This cannot be undone. Local has no sign-in, so
					anyone who can open this instance can do this and become the admin. If you lose the admin's
					password, run the <code>reset-admin-password</code> command on the server.
				</p>
				<a class="button outline" href="/setup?convert">Switch to Multi-user →</a>
			</div>
		</section>
	{/if}

	<section class="group" class:last={!data.multiUser}>
		<div class="label">
			<h2>Reset progress</h2>
			<p>Start over from the beginning.</p>
		</div>
		<div class="control">
			<p class="lead">
				Deletes the Chapters you have read, your saved code, your Submissions and the Hints you have revealed.
			</p>
			<form method="GET" action="/settings" data-sveltekit-reset="false">
				<button type="submit" name="reset" value="confirm" class="outline" aria-expanded={data.confirmingReset}>Reset progress</button>
			</form>
			{#if data.confirmingReset}
				<div class="confirm" role="group" aria-label="Reset progress" tabindex="-1" bind:this={confirmBox}>
					<div class="confirm-text">
						<span class="ask">Reset all progress?</span>
						<span id="reset-note" class="note">This cannot be undone. Your theme is kept.</span>
					</div>
					<div class="confirm-actions">
						<a class="cancel" href="/settings">Cancel</a>
						<form method="POST" action="?/reset">
							<button type="submit" class="small" aria-describedby="reset-note">Reset progress</button>
						</form>
					</div>
				</div>
			{/if}
		</div>
	</section>

	<!-- Passwords belong to Accounts, so the row is for a Multi-user Instance only, and for an Account that has one. -->
	{#if data.multiUser && data.hasPassword}
		<section class="group">
			<div class="label">
				<h2>Password</h2>
				<p>Change the password you sign in with.</p>
			</div>
			<div class="control">
				<a class="button outline" href="/account/password">Change password</a>
			</div>
		</section>
	{/if}

	<!-- Sign out is for a Multi-user Instance only: Local Mode has no accounts and no sign-in. -->
	{#if data.multiUser}
		<section class="group last">
			<div class="label">
				<h2>Session</h2>
			</div>
			<form class="control" method="POST" action="?/signout">
				<button type="submit" class="outline">Sign out</button>
				{#if form?.signOut}<p class="error" role="alert">{form.signOut}</p>{/if}
			</form>
		</section>
	{/if}
</main>

<style>
	main {
		padding-bottom: 96px;
	}
	.intro {
		display: flex;
		flex-direction: column;
		gap: 20px;
		padding: 64px clamp(16px, 6.7vw, 96px) 0;
	}
	.eyebrow {
		font-family: var(--font-mono);
		font-size: 13px;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--muted);
	}
	h1 {
		margin: 0;
		font-weight: 400;
		font-size: clamp(40px, 5vw, 64px);
		line-height: 1.04;
		letter-spacing: -0.015em;
	}
	.group {
		display: grid;
		grid-template-columns: repeat(12, minmax(0, 1fr));
		column-gap: 32px;
		row-gap: 24px;
		margin: 56px clamp(16px, 6.7vw, 96px) 0;
		padding-top: 32px;
		border-top: 1px solid var(--ink);
	}
	.label {
		grid-column: span 4;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.control {
		grid-column: 6 / span 6;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	@media (max-width: 800px) {
		.label,
		.control {
			grid-column: 1 / -1;
		}
	}
	h2 {
		margin: 0;
		font-weight: 400;
		font-size: 30px;
		line-height: 1.2;
	}
	.label p {
		margin: 0;
		font-size: 17px;
		line-height: 1.5;
		color: var(--muted);
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-family: var(--font-mono);
		font-size: 13px;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--muted);
	}
	select {
		height: 52px;
		box-sizing: border-box;
		max-width: 320px;
		padding: 0 16px;
		background: var(--field);
		border: 1px solid var(--ink);
		border-radius: 2px;
		color: var(--ink);
		font-family: var(--font-serif);
		font-size: 19px;
		letter-spacing: 0;
		text-transform: none;
	}
	button,
	.button {
		display: inline-flex;
		align-items: center;
		text-decoration: none;
		align-self: flex-start;
		height: 52px;
		padding: 0 28px;
		background: var(--ink);
		color: var(--on-ink);
		border: 0;
		border-radius: 2px;
		font-family: var(--font-mono);
		font-size: 15px;
		font-weight: 500;
	}
	.last {
		padding-bottom: 32px;
		border-bottom: 1px solid var(--ink);
	}
	.lead {
		margin: 0;
		font-size: 19px;
		line-height: 1.5;
		color: var(--body);
	}
	.outline {
		background: transparent;
		color: var(--ink);
		border: 1px solid var(--ink);
	}
	.confirm {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 24px;
		padding: 16px 24px;
		border-top: 1px solid var(--ink);
		border-bottom: 1px solid var(--ink);
	}
	.confirm-text {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.ask {
		font-family: var(--font-mono);
		font-size: 12px;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink);
	}
	.note {
		font-size: 16px;
		line-height: 1.5;
		color: var(--body);
	}
	.hint {
		margin: 0;
		font-size: 16px;
		line-height: 1.5;
		color: var(--muted);
	}
	.confirm-actions {
		display: flex;
		gap: 20px;
		align-items: center;
		flex-shrink: 0;
	}
	.cancel {
		padding: 12px 0;
		line-height: 20px;
		color: var(--ink);
		font-family: var(--font-mono);
		font-size: 14px;
		text-decoration: none;
	}
	.small {
		height: 44px;
		padding: 0 22px;
		background: transparent;
		color: var(--ink);
		border: 1px solid var(--ink);
		border-radius: 2px;
		font-family: var(--font-mono);
		font-size: 14px;
		font-weight: 500;
	}
	@media (max-width: 800px) {
		.confirm {
			flex-direction: column;
			align-items: flex-start;
		}
	}
	.error {
		margin: 0;
		color: var(--accent);
	}
</style>
