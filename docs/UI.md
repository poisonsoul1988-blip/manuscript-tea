# UI

[AGENTS.md](../AGENTS.md#ui) defines component boundaries. Use the existing components and design tokens before adding a new pattern.

## Theme tokens

Edit [theme.json](../theme.json), then generate the CSS:

```bash
bun run theme
bun run theme -- --check
```

The generator updates marked sections of application CSS and the website font import. Do not edit those sections manually. Use the configuration and [generator](../scripts/theme.mjs) for supported values and contrast rules.

Add the chosen font package to the application before you run the generator. The generator does not install dependencies.

## Components and layout

Product components own their visual styles. Their props describe data, state, and actions. Parents control placement through layout wrappers. Do not forward `className`, `style`, or unrestricted DOM props into product components.

Use theme tokens for colors, fonts, and radius. Use the Tailwind spacing scale.

Use the application's `ui` script to add or update generated primitives. See the [webapp component command](../webapp/README.md#components). The script runs a pinned shadcn CLI version through `bunx`, so component updates are reproducible and the CLI dependency tree stays out of the project. Each application CSS file contains the ejected `shadcn/tailwind.css`. Update that section only together with the pinned CLI version. Keep product compositions outside `src/components/ui`.

Both applications use the `base-vega` registry and Base UI. Use the `render` prop for component composition. Do not add Radix UI or Vaul wrappers. Import `cn` from the `cn` package. Keep application-specific variants and sizing in product compositions, so registry updates do not remove them. Each application keeps its configured icon library and theme.

Review registry updates before overwriting primitives. Preserve the calendar day-button focus ref; DayPicker needs it for keyboard navigation. The Hugeicons spinner must use the icon component's prop type because native SVG props also accept string stroke widths.

The account and administration features use the shared browser primitives. Use `Typography` for webapp product text.

## Test selectors

Use `data-testid` for application elements. Name actions and fields by purpose. Keep the identifier stable when text, locale, visibility, or pending state changes. Include the database ID in identifiers for catalog cards and user rows. Do not use record names or list positions.

Shared primitives provide `ui-*` defaults. Scope these selectors to the relevant form, dialog, or row. Set an explicit identifier at the call site for product actions. Pass the required `testId` to `PasswordField` and `FutureAction`; these components apply it to the actual control and derive identifiers for their supporting elements.

Use Playwright `getByTestId` for application controls. Keep accessible selectors for third-party internals, such as Swagger UI. Its application-owned viewer container has a test identifier; the vendor owns its generated content.

## States and accessibility

Show loading, empty, error, and success states. Preserve input after errors and offer a retry. Pending writes need progress and duplicate-submit protection.

Show one actionable validation message per field. Give every user-facing schema constraint an explicit Russian message. Use `userErrorMessage` for request failures in product interfaces. Do not render raw exception messages, response bodies, or validation issue dumps. Swagger retains its normal developer-facing API responses.

Keep layouts usable at 375 px and 1280 px. Actions need keyboard access and visible focus. Inputs need labels and associated errors. Respect reduced motion. Do not invent sample metrics when data is unavailable. The user performs the final visual check.
