import type { Component, ComponentProps, Snippet } from 'svelte';

export class RenderComponentConfig<TComponent extends Component<any>> {
	constructor(
		public component: TComponent,
		public props: ComponentProps<TComponent> | Record<string, never> = {}
	) {}
}

export class RenderSnippetConfig<TProps> {
	constructor(
		public snippet: Snippet<[TProps]>,
		public params: TProps
	) {}
}

/** Renders a component from a column definition's `cell` or `header`. */
export function renderComponent<
	T extends Component<any>,
	Props extends ComponentProps<T>
>(component: T, props: Props = {} as Props) {
	return new RenderComponentConfig(component, props);
}

/** Renders a snippet from a column definition's `cell` or `header`. */
export function renderSnippet<TProps>(snippet: Snippet<[TProps]>, params: TProps = {} as TProps) {
	return new RenderSnippetConfig(snippet, params);
}
